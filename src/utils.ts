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
	engine:
		| 'katex'
		| 'mathjax'
		| undefined
		| ( (
			equation: string,
			element: HTMLElement,
			display: boolean,
		) => void ) = 'katex',
	lazyLoad?: () => Promise<void>,
	display = false,
	preview = false,
	previewUid = '',
	previewClassName: Array<string> = [],
	katexRenderOptions: KatexOptions = {}
): Promise<void> {
	// Read the engines from `window` so that a missing (e.g. not yet lazy loaded) engine
	// does not throw a `ReferenceError` and falls through to the lazy load branch instead.
	// `window.MathJax` may also be a plain configuration object before MathJax itself is loaded.
	const MathJax = global.window.MathJax;
	const katex = ( global.window as { katex?: Katex } ).katex;

	if ( engine == 'mathjax' && ( isMathJaxVersion3( MathJax ) || isMathJaxVersion2( MathJax ) ) ) {
		if ( isMathJaxVersion3( MathJax ) ) {
			selectRenderMode(
				element,
				preview,
				previewUid,
				previewClassName,
				el => {
					renderMathJax3( equation, el, display, () => {
						if ( preview ) {
							showPreviewElement( element, el );
						}
					} );
				}
			);
		} else {
			selectRenderMode(
				element,
				preview,
				previewUid,
				previewClassName,
				el => {
					// Fixme: MathJax typesetting cause occasionally math processing error without asynchronous call
					global.window.setTimeout( () => {
						renderMathJax2( equation, el, display );

						// Move and scale after rendering
						if ( preview && isMathJaxVersion2( MathJax ) ) {
							// eslint-disable-next-line new-cap
							MathJax.Hub.Queue( () => {
								showPreviewElement( element, el );
							} );
						}
					} );
				}
			);
		}
	} else if ( engine === 'katex' && katex != null ) {
		selectRenderMode(
			element,
			preview,
			previewUid,
			previewClassName,
			el => {
				katex.render( equation, el, {
					throwOnError: false,
					displayMode: display,
					...katexRenderOptions
				} );
				if ( preview ) {
					showPreviewElement( element, el );
				}
			}
		);
	} else if ( typeof engine === 'function' ) {
		engine( equation, element, display );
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
					previewUid,
					previewClassName,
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

function selectRenderMode(
	element: HTMLElement,
	preview: boolean,
	previewUid: string,
	previewClassName: Array<string>,
	cb: ( previewEl: HTMLElement ) => void
) {
	if ( preview ) {
		createPreviewElement(
			element,
			previewUid,
			previewClassName,
			previewEl => {
				cb( previewEl );
			}
		);
	} else {
		cb( element );
	}
}

function renderMathJax3( equation: string, element: HTMLElement, display: boolean, cb: () => void ) {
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
			cb();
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

function createPreviewElement(
	element: HTMLElement,
	previewUid: string,
	previewClassName: Array<string>,
	render: ( previewEl: HTMLElement ) => void
): void {
	const previewEl = getPreviewElement( element, previewUid, previewClassName );
	render( previewEl );
}

function getPreviewElement(
	element: HTMLElement,
	previewUid: string,
	previewClassName: Array<string>
) {
	let previewEl = global.document.getElementById( previewUid );
	// Create if not found
	if ( !previewEl ) {
		previewEl = global.document.createElement( 'div' );
		previewEl.setAttribute( 'id', previewUid );
		previewEl.classList.add( ...previewClassName );
		previewEl.style.visibility = 'hidden';
		global.document.body.appendChild( previewEl );

		let ticking = false;

		const renderTransformation = () => {
			if ( !ticking ) {
				global.window.requestAnimationFrame( () => {
					if ( previewEl ) {
						updatePreviewPosition( element, previewEl );
						ticking = false;
					}
				} );

				ticking = true;
			}
		};

		// Follow the element when the page or any scrollable element in it is scrolled. Scroll events
		// do not bubble, so the listener is added in the capture phase.
		global.window.addEventListener( 'resize', renderTransformation );
		global.window.addEventListener( 'scroll', renderTransformation, { capture: true, passive: true } );
	}
	return previewEl;
}

// Shows the rendered preview over its element and resizes the element to the size of the preview.
function showPreviewElement( element: HTMLElement, previewEl: HTMLElement ) {
	updatePreviewPosition( element, previewEl );

	const domRect = previewEl.getBoundingClientRect();
	element.style.width = domRect.width + 'px';
	element.style.height = domRect.height + 'px';
}

/**
 * Places the preview, which is rendered outside of the editor UI (see "Preview workaround" in the README),
 * over its element in the form. The preview is shown only while the element is: not after the form was
 * closed (e.g. when a slow engine finishes rendering after that) nor while the balloon is hidden.
 */
export function updatePreviewPosition( element: HTMLElement, previewEl: HTMLElement ): void {
	if ( !element.getClientRects().length ) {
		previewEl.style.visibility = 'hidden';

		return;
	}

	moveElement( element, previewEl );
	previewEl.style.visibility = 'visible';
}

function moveElement( parent: HTMLElement, child: HTMLElement ) {
	const domRect = parent.getBoundingClientRect();
	const left = global.window.scrollX + domRect.left;
	const top = global.window.scrollY + domRect.top;
	child.style.position = 'absolute';
	child.style.left = left + 'px';
	child.style.top = top + 'px';
	child.style.zIndex = 'var(--ck-z-panel)';
	child.style.pointerEvents = 'none';
}
