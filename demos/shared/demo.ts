/**
 * Shared code of the demo pages published on GitHub Pages: creates the page layout, the editor
 * and a rendered preview of the editor data, the way it would be shown on a website.
 */

import {
	Autoformat,
	BalloonEditor,
	BlockQuote,
	BlockToolbar,
	Bold,
	ClassicEditor,
	Code,
	CodeBlock,
	Essentials,
	Heading,
	HtmlDataProcessor,
	Italic,
	Link,
	List,
	Markdown,
	Paragraph,
	type Editor,
	type EditorConfig
} from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import { Math, AutoformatMath, MathMarkdown } from '../../src/index.js';
import type { MathJax3 } from '../../src/typings-external.js';
import './demo.css';

export interface DemoOptions {
	editor: 'classic' | 'balloon-block';
	engine: 'katex' | 'mathjax';

	/**
	 * Whether the editor data is Markdown (with the `Markdown` and `MathMarkdown` plugins) instead of HTML.
	 */
	markdown?: boolean;
}

type MathJaxGlobal = MathJax3 & {
	startup: { promise: Promise<void> };
	chtmlStylesheet: () => HTMLStyleElement;
};

const demoWindow = window as unknown as {
	katex?: unknown;
	MathJax?: MathJaxGlobal | Record<string, unknown>;
	editor?: Editor;
};

const ENGINE_NAMES = { katex: 'KaTeX', mathjax: 'MathJax' };
const EDITOR_NAMES = { 'classic': 'Classic editor', 'balloon-block': 'Balloon block editor' };

const EXAMPLES = [
	[ 'Math', 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}' ],
	[ 'Chemistry', '\\ce{CH4 + 2 O2 -> CO2 + 2 H2O}' ],
	[ 'Paste a display equation', '\\[ \\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2} \\]' ],
	[ 'Paste an inline equation', '\\( x+\\sqrt{1-x^2} \\)' ]
];

const INITIAL_DATA = `
	<h2>Inline and display equations</h2>
	<p>
		The solutions of <script type="math/tex">ax^2+bx+c=0</script> are
		<script type="math/tex">x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}</script>.
		Methane burns as <script type="math/tex">\\ce{CH4 + 2 O2 -> CO2 + 2 H2O}</script>.
	</p>
	<script type="math/tex; mode=display">\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}</script>
	<p>CKEditor 4 style equations are supported too: <span class="math-tex">\\( \\sqrt{1-x^2} \\)</span></p>
	<span class="math-tex">\\[ \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} \\]</span>
`;

const INITIAL_MARKDOWN = `## Equations in Markdown

The solutions of $ax^2+bx+c=0$ are $x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$.
Underscores and asterisks stay in the equations: $a_1 * b_2$.

$$
\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}
$$

> Display equations work in block quotes too:
>
> $$
> \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}
> $$

Dollar signs that are not equations, like $5, are kept and escaped when saved. Code is not touched: \`$x$\`.
`;

export async function createDemo( { editor: editorType, engine, markdown = false }: DemoOptions ): Promise<Editor> {
	const root = document.querySelector<HTMLElement>( '#demo' )!;
	root.innerHTML = createLayout( editorType, engine, markdown );

	const render = await setUpEngine( engine );
	const editorElement = root.querySelector<HTMLElement>( '#editor' )!;
	const editor = await ( editorType == 'classic' ? ClassicEditor : BalloonEditor ).create( editorElement, {
		...getEditorConfig( editorType, markdown ),
		licenseKey: 'GPL',
		initialData: markdown ? INITIAL_MARKDOWN : INITIAL_DATA,
		math: {
			engine,
			lazyLoad: render.lazyLoad,
			outputType: 'script'
		}
	} );

	demoWindow.editor = editor;

	const preview = root.querySelector<HTMLElement>( '#preview' )!;
	const data = root.querySelector<HTMLElement>( '#data' )! as HTMLElement & { value: string };
	const htmlProcessor = new HtmlDataProcessor( editor.data.viewDocument );
	let timeoutId: ReturnType<typeof setTimeout> | undefined;

	const update = () => {
		// With Markdown, the preview is rendered from the HTML of the same content.
		const html = markdown ?
			htmlProcessor.toData( editor.data.toView( editor.model.document.getRoot()! ) ) :
			editor.getData();

		if ( markdown ) {
			data.value = editor.getData();
		} else {
			data.textContent = html;
		}

		void renderPreview( preview, html, render.render );
	};

	// With Markdown, the data can be edited and loaded back to the editor.
	root.querySelector( '#load-data' )?.addEventListener( 'click', () => editor.setData( data.value ) );

	editor.model.document.on( 'change:data', () => {
		clearTimeout( timeoutId );
		timeoutId = setTimeout( update, 300 );
	} );
	update();

	// `?inspector` attaches the CKEditor 5 inspector, as in the development environment.
	if ( new URLSearchParams( location.search ).has( 'inspector' ) ) {
		const { default: CKEditorInspector } = await import( '@ckeditor/ckeditor5-inspector' );
		CKEditorInspector.attach( editor );
	}

	document.body.dataset.ready = 'true';

	return editor;
}

function createLayout( editorType: DemoOptions[ 'editor' ], engine: DemoOptions[ 'engine' ], markdown: boolean ) {
	const examples = EXAMPLES
		.map( ( [ label, tex ] ) => `<dt>${ label }</dt><dd><code>${ escapeHtml( tex ) }</code></dd>` )
		.join( '' );

	const usage = editorType == 'classic' ?
		'Click the <b>Insert math</b> button in the toolbar' :
		'Click the block toolbar button (<b>⠿</b>) next to an empty paragraph, or select some text and use the balloon toolbar,';

	const title = markdown ?
		`Markdown editor with ${ ENGINE_NAMES[ engine ] }` :
		`${ EDITOR_NAMES[ editorType ] } with ${ ENGINE_NAMES[ engine ] }`;

	const markdownUsage = markdown ? `
		<p>
			The editor loads and saves Markdown with the <code>MathMarkdown</code> plugin. Inline equations are written as
			<code>$x^2$</code> and display equations as <code>$$x^2$$</code>, usually on lines of their own.
			Edit the Markdown below and load it to the editor to try it.
		</p>
	` : '';

	const data = markdown ? `
		<p>The editor data as Markdown. It is updated when the editor content changes.</p>
		<textarea id="data" class="data" rows="16" spellcheck="false" aria-label="Markdown"></textarea>
		<p><button id="load-data" type="button">Load the Markdown to the editor</button></p>
	` : '<pre id="data" class="data"></pre>';

	return `
		<nav><a href="../">ckeditor5-math demos</a></nav>
		<h1>${ title }</h1>
		<p>
			${ usage } or press <kbd>Ctrl</kbd>+<kbd>M</kbd> to insert an equation. Click an equation to edit it.
			Type <code>$$</code> or <code>\\[</code> at the start of an empty paragraph to insert a display equation,
			or paste TeX with delimiters.
		</p>
		${ markdownUsage }
		<h2>Example TeX</h2>
		<dl class="examples">${ examples }</dl>
		<h2>Editor</h2>
		<div class="editor-container editor-container_${ editorType }"><div id="editor"></div></div>
		<h2>Preview</h2>
		<p>The editor data rendered with ${ ENGINE_NAMES[ engine ] }, as a website would show it.</p>
		<div id="preview" class="preview"></div>
		<h2>Data</h2>
		${ data }
	`;
}

function getEditorConfig( editorType: DemoOptions[ 'editor' ], markdown: boolean ): EditorConfig {
	const plugins = [
		Essentials, Paragraph, Heading, Bold, Italic, Link, List, BlockQuote, Autoformat, Math, AutoformatMath
	];

	if ( markdown ) {
		return {
			plugins: [ Markdown, ...plugins, Code, CodeBlock, MathMarkdown ],
			toolbar: [
				'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'code', 'link', '|', 'math', '|',
				'bulletedList', 'numberedList', 'blockQuote', 'codeBlock'
			]
		};
	}

	if ( editorType == 'classic' ) {
		return {
			plugins,
			toolbar: [
				'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'link', '|', 'math', '|',
				'bulletedList', 'numberedList', 'blockQuote'
			]
		};
	}

	return {
		plugins: [ ...plugins, BlockToolbar ],
		blockToolbar: [ 'heading', '|', 'math', 'bulletedList', 'numberedList', 'blockQuote' ],
		toolbar: [ 'bold', 'italic', 'link', '|', 'math' ]
	};
}

interface EngineSetup {
	lazyLoad?: () => Promise<void>;
	render: ( tex: string, element: HTMLElement, display: boolean ) => Promise<void>;
}

async function setUpEngine( engine: DemoOptions[ 'engine' ] ): Promise<EngineSetup> {
	if ( engine == 'katex' ) {
		const { default: katex } = await import( 'katex' );
		await import( 'katex/contrib/mhchem' );
		await import( 'katex/dist/katex.min.css' );

		// The plugin looks for the typesetting engine on `window`.
		demoWindow.katex = katex;

		return {
			render: async ( tex, element, display ) => {
				katex.render( tex, element, { displayMode: display, throwOnError: false } );
			}
		};
	}

	// MathJax is loaded from a CDN only when the first equation is rendered, using the `lazyLoad` option.
	// Until then `window.MathJax` holds the configuration.
	demoWindow.MathJax = {
		options: {
			enableMenu: false
		},
		startup: {
			typeset: false
		}
	};

	let loading: Promise<void> | undefined;

	const lazyLoad = () => {
		loading ??= new Promise<void>( ( resolve, reject ) => {
			const script = document.createElement( 'script' );
			script.src = `https://cdn.jsdelivr.net/npm/mathjax@${ __MATHJAX_VERSION__ }/tex-chtml.js`;
			script.async = true;
			script.onload = () => {
				( demoWindow.MathJax as MathJaxGlobal ).startup.promise.then( resolve, reject );
			};
			script.onerror = () => reject( new Error( `Failed to load ${ script.src }` ) );
			document.head.appendChild( script );
		} );

		return loading;
	};

	return {
		lazyLoad,
		render: async ( tex, element, display ) => {
			await lazyLoad();

			const mathJax = demoWindow.MathJax as MathJaxGlobal;
			element.appendChild( await mathJax.tex2chtmlPromise!( tex, { display } ) );

			// `tex2chtmlPromise()` does not add the CSS that the rendered equations need to the page.
			const stylesheet = mathJax.chtmlStylesheet();

			if ( !stylesheet.isConnected ) {
				document.head.appendChild( stylesheet );
			}
		}
	};
}

// Renders the equations of the editor data (both output formats of the plugin) in the preview element.
async function renderPreview( preview: HTMLElement, html: string, render: EngineSetup[ 'render' ] ) {
	preview.innerHTML = html;

	const equations = Array.from( preview.querySelectorAll<HTMLElement>( 'script[type^="math/tex"], span.math-tex' ) );

	await Promise.all( equations.map( async element => {
		let tex = element.textContent!.trim();
		let display = element.getAttribute( 'type' )?.includes( 'mode=display' ) ?? false;

		const delimiters = tex.match( /^\\([[(])([\s\S]*)\\[\])]$/ );

		if ( element.tagName == 'SPAN' && delimiters ) {
			display = delimiters[ 1 ] == '[';
			tex = delimiters[ 2 ].trim();
		}

		const target = document.createElement( display ? 'div' : 'span' );
		element.replaceWith( target );

		await render( tex, target, display );
	} ) );
}

function escapeHtml( text: string ) {
	return text.replace( /[&<>"]/g, character => `&#${ character.charCodeAt( 0 ) };` );
}
