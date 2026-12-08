import {
	BalloonPanelView,
	CKEditorError,
	global,
	type Editor,
	type ModelElement,
	type ModelDocumentSelection,
	type PositioningFunction
} from 'ckeditor5';
import type { Katex, KatexOptions, MathJax2, MathJax3 } from './typings-external.js';

/**
 * A typesetting engine: KaTeX, MathJax or a custom function that renders the equation to the element.
 * `preview` is true when the equation is rendered to the preview of the equation form.
 */
export type MathEngine =
	| 'katex'
	| 'mathjax'
	| ( ( equation: string, element: HTMLElement, display: boolean, preview: boolean ) => void );

export function getSelectedMathModelWidget(
	selection: ModelDocumentSelection
): null | ModelElement {
	const selectedElement = selection.getSelectedElement();

	if (
		selectedElement &&
		( selectedElement.is( 'element', 'mathtex-inline' ) ||
			selectedElement.is( 'element', 'mathtex-display' ) )
	) {
		return selectedElement;
	}

	return null;
}

// Simple MathJax 3+ version check (MathJax 4 shares the same promise based API).
export function isMathJaxVersion3( MathJax: unknown ): MathJax is MathJax3 {
	return (
		MathJax != null && typeof MathJax == 'object' && 'version' in MathJax && typeof MathJax.version == 'string' &&
		Number( MathJax.version.split( '.' )[ 0 ] ) >= 3
	);
}

// Simple MathJax 2 version check
export function isMathJaxVersion2( MathJax: unknown ): MathJax is MathJax2 {
	return (
		MathJax != null && typeof MathJax == 'object' && 'Hub' in MathJax );
}

// Check if equation has delimiters.
export function hasDelimiters( text: string ): RegExpMatchArray | null {
	return text.match( /^(\\\[.*?\\\]|\\\(.*?\\\))$/ );
}

// Find delimiters count
export function delimitersCounts( text: string ): number | undefined {
	return text.match( /(\\\[|\\\]|\\\(|\\\))/g )?.length;
}

// Extract delimiters and figure display mode for the model
export function extractDelimiters( equation: string ): {
	equation: string;
	display: boolean;
} {
	equation = equation.trim();

	// Remove delimiters (e.g. \( \) or \[ \])
	const hasInlineDelimiters =
		equation.includes( '\\(' ) && equation.includes( '\\)' );
	const hasDisplayDelimiters =
		equation.includes( '\\[' ) && equation.includes( '\\]' );
	if ( hasInlineDelimiters || hasDisplayDelimiters ) {
		equation = equation.substring( 2, equation.length - 2 ).trim();
	}

	return {
		equation,
		display: hasDisplayDelimiters
	};
}

export async function renderEquation(
	equation: string,
	element: HTMLElement,
	engine: MathEngine | undefined = 'katex',
	lazyLoad?: () => Promise<void>,
	display = false,
	preview = false,
	katexRenderOptions: KatexOptions = {}
): Promise<void> {
	// Read the engines from `window` so that a missing (e.g. not yet lazy loaded) engine
	// does not throw a `ReferenceError` and falls through to the lazy load branch instead.
	// `window.MathJax` may also be a plain configuration object before MathJax itself is loaded.
	const MathJax = global.window.MathJax;
	const katex = ( global.window as { katex?: Katex } ).katex;

	if ( engine == 'mathjax' && isMathJaxVersion3( MathJax ) ) {
		renderMathJax3( equation, element, display );
	} else if ( engine == 'mathjax' && isMathJaxVersion2( MathJax ) ) {
		// Fixme: MathJax typesetting cause occasionally math processing error without asynchronous call
		global.window.setTimeout( () => {
			renderMathJax2( equation, element, display );
		} );
	} else if ( engine === 'katex' && katex != null ) {
		katex.render( equation, element, {
			throwOnError: false,
			displayMode: display,
			...katexRenderOptions
		} );
	} else if ( typeof engine === 'function' ) {
		engine( equation, element, display, preview );
	} else {
		if ( lazyLoad != null ) {
			try {
				global.window.CKEDITOR_MATH_LAZY_LOAD ??= lazyLoad();
				element.innerHTML = equation;
				await global.window.CKEDITOR_MATH_LAZY_LOAD;
				await renderEquation(
					equation,
					element,
					engine,
					undefined,
					display,
					preview,
					katexRenderOptions
				);
			} catch ( err ) {
				element.innerHTML = equation;
				console.error(
					`math-tex-typesetting-lazy-load-failed: Lazy load failed: ${ String( err ) }`
				);
			}
		} else {
			element.innerHTML = equation;
			console.warn(
				`math-tex-typesetting-missing: Missing the mathematical typesetting engine (${ String( engine ) }) for tex.`
			);
		}
	}
}

export function getBalloonPositionData( editor: Editor ): {
	target: Range | HTMLElement;
	positions: Array<PositioningFunction>;
} {
	const view = editor.editing.view;
	const defaultPositions = BalloonPanelView.defaultPositions;

	// Show the form below the equation (or selection) if it fits, and above it otherwise,
	// e.g. when the editor is close to the bottom of the viewport.
	const positions = [
		defaultPositions.southArrowNorth,
		defaultPositions.southArrowNorthWest,
		defaultPositions.southArrowNorthEast,
		defaultPositions.northArrowSouth,
		defaultPositions.northArrowSouthWest,
		defaultPositions.northArrowSouthEast
	];

	const selectedElement = view.document.selection.getSelectedElement();
	if ( selectedElement ) {
		return {
			target: view.domConverter.viewToDom( selectedElement ),
			positions
		};
	} else {
		const viewDocument = view.document;
		const firstRange = viewDocument.selection.getFirstRange();
		if ( !firstRange ) {
			/**
			* Missing first range.
			* @error math-missing-range
					*/
			throw new CKEditorError( 'math-missing-range' );
		}
		return {
			target: view.domConverter.viewRangeToDom(
				firstRange
			),
			positions
		};
	}
}

function renderMathJax3( equation: string, element: HTMLElement, display: boolean ) {
	let promiseFunction: undefined | ( ( input: string, options: { display: boolean } ) => Promise<HTMLElement> ) = undefined;
	let stylesheetFunction: undefined | ( () => HTMLStyleElement ) = undefined;
	const MathJax = global.window.MathJax;
	if ( !isMathJaxVersion3( MathJax ) ) {
		return;
	}
	if ( MathJax.tex2chtmlPromise ) {
		promiseFunction = MathJax.tex2chtmlPromise;
		stylesheetFunction = MathJax.chtmlStylesheet;
	} else if ( MathJax.tex2svgPromise ) {
		promiseFunction = MathJax.tex2svgPromise;
		stylesheetFunction = MathJax.svgStylesheet;
	}

	if ( promiseFunction != null ) {
		void promiseFunction( equation, { display } ).then( ( node: Element ) => {
			if ( element.firstChild ) {
				element.removeChild( element.firstChild );
			}
			element.appendChild( node );
			updateMathJaxStylesheet( stylesheetFunction );
		} );
	}
}

// Unlike `MathJax.typeset()`, the `tex2*Promise()` conversion functions do not add MathJax's CSS to
// the page. The stylesheet also grows with every new character that is rendered, so it is updated
// after each conversion and added to the page if it is not there yet.
function updateMathJaxStylesheet( stylesheetFunction?: () => HTMLStyleElement ) {
	const stylesheet = stylesheetFunction?.();

	if ( stylesheet && !stylesheet.isConnected ) {
		global.document.head.appendChild( stylesheet );
	}
}

function renderMathJax2( equation: string, element: HTMLElement, display?: boolean ) {
	const MathJax = global.window.MathJax;
	if ( isMathJaxVersion2( MathJax ) ) {
		if ( display ) {
			element.innerHTML = '\\[' + equation + '\\]';
		} else {
			element.innerHTML = '\\(' + equation + '\\)';
		}
		// eslint-disable-next-line
		MathJax.Hub.Queue(['Typeset', MathJax.Hub, element]);
	}
}
