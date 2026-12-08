/**
 * Visual regression tests: render equations with the real typesetting engines (KaTeX and MathJax 4)
 * and compare screenshots against the reference images in `tests/__screenshots__/visual.ts/`.
 *
 * Reference images are platform specific (fonts are rasterized differently on each OS), so the
 * file names end with `-chromium-<platform>.png`. Update them with `npm run test:update-screenshots`
 * after an intentional visual change, and check the new images before committing them.
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { page } from 'vitest/browser';
import { ClassicEditor, Essentials, Paragraph, global } from 'ckeditor5';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import 'ckeditor5/ckeditor5.css';
import '../theme/mathform.css';
import Mathematics from '../src/math.js';
import type MathUI from '../src/mathui.js';

const testWindow = window as unknown as { katex?: unknown; MathJax?: unknown };

const INITIAL_DATA =
	'<p>Inline equation <script type="math/tex">e^{i\\pi} + 1 = 0</script> in a sentence.</p>' +
	'<script type="math/tex; mode=display">x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}</script>' +
	'<p>Matrix <script type="math/tex">\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}</script> and a sum ' +
	'<script type="math/tex">\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}</script>.</p>';

// Remove sources of nondeterminism: the blinking caret, transitions and animations.
const STABILIZING_CSS = `
	*, *::before, *::after {
		caret-color: transparent !important;
		transition: none !important;
		animation: none !important;
	}
	body { margin: 0; padding: 16px; background: #fff; }
	.editor-container { width: 640px; }
`;

let mathJaxLoad: Promise<void> | undefined;

// Load MathJax 4 (CommonHTML output) from the local `mathjax` package, the same way a page would load it.
function loadMathJax(): Promise<void> {
	mathJaxLoad ??= new Promise<void>( ( resolve, reject ) => {
		testWindow.MathJax = {
			// Load only the TeX input and CommonHTML output, without the accessibility
			// components whose speech web worker cannot be served by Vite.
			loader: {
				load: [ 'input/tex', 'output/chtml' ],
				paths: { 'mathjax-newcm': '/node_modules/@mathjax/mathjax-newcm-font' }
			},
			// Disable the menu and the accessibility extensions (speech runs in a web worker).
			options: {
				enableMenu: false,
				enableEnrichment: false,
				enableSpeech: false,
				enableBraille: false,
				enableExplorer: false
			},
			startup: {
				typeset: false,
				ready() {
					const mathJax = testWindow.MathJax as { startup: { defaultReady(): void; promise: Promise<void> } };
					mathJax.startup.defaultReady();
					void mathJax.startup.promise.then( resolve, reject );
				}
			}
		};

		const script = document.createElement( 'script' );
		script.src = '/node_modules/mathjax/startup.js';
		script.onerror = () => reject( new Error( 'Failed to load MathJax.' ) );
		document.head.appendChild( script );
	} );

	return mathJaxLoad;
}

describe( 'Visual', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor;

	beforeAll( async () => {
		await page.viewport( 800, 600 );

		const style = document.createElement( 'style' );
		style.textContent = STABILIZING_CSS;
		document.head.appendChild( style );
	} );

	beforeEach( () => {
		container = global.document.createElement( 'div' );
		container.className = 'editor-container';
		global.document.body.appendChild( container );
	} );

	afterEach( async () => {
		await editor?.destroy();
		container.remove();
	} );

	async function createEditor( engine: 'katex' | 'mathjax' ) {
		const element = global.document.createElement( 'div' );
		container.appendChild( element );

		editor = await ClassicEditor.create( element, {
			licenseKey: 'GPL',
			plugins: [ Essentials, Paragraph, Mathematics ],
			toolbar: [ 'math' ],
			initialData: INITIAL_DATA,
			math: { engine }
		} );
	}

	// Waits until every equation in the editing view has been typeset by the engine.
	async function waitForTypesetting( selector: string, count: number ) {
		await expect.poll( () => container.querySelectorAll( `.ck-math-tex ${ selector }` ).length ).toBe( count );
		await document.fonts.ready;
	}

	describe( 'KaTeX', () => {
		beforeAll( () => {
			testWindow.katex = katex;
		} );

		it( 'renders inline and display equations in the editor', async () => {
			await createEditor( 'katex' );
			await waitForTypesetting( '.katex', 4 );

			await expect.element( page.elementLocator( container ) ).toMatchScreenshot( 'katex-editor' );
		} );

		it( 'renders the edit form with the preview', async () => {
			await createEditor( 'katex' );
			await waitForTypesetting( '.katex', 4 );

			// Select the display equation and open the form.
			editor.model.change( writer => {
				writer.setSelection( editor.model.document.getRoot()!.getChild( 1 )!, 'on' );
			} );
			editor.editing.view.focus();
			( editor.plugins.get( 'MathUI' ) as MathUI )._showUI();

			// The preview is rendered outside of the editor UI (see "Preview workaround" in the README)
			// and positioned over the form, so the screenshot covers the whole page.
			await expect.poll( () => document.querySelectorAll( '[id^="math-preview-"] .katex' ).length ).toBe( 1 );
			await document.fonts.ready;

			await expect.element( page.elementLocator( document.body ) ).toMatchScreenshot( 'katex-form' );
		} );
	} );

	describe( 'MathJax 4', () => {
		beforeAll( async () => {
			delete testWindow.katex;
			await loadMathJax();
		} );

		it( 'renders inline and display equations in the editor', async () => {
			await createEditor( 'mathjax' );
			await waitForTypesetting( 'mjx-container', 4 );

			await expect.element( page.elementLocator( container ) ).toMatchScreenshot( 'mathjax-editor' );
		} );
	} );
} );
