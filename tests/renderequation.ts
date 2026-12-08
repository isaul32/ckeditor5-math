import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderEquation } from '../src/utils.js';

// Loosely typed view of `window`, so that the tests can install fake engines and configuration objects.
const testWindow = window as unknown as {
	katex?: unknown;
	MathJax?: unknown;
	CKEDITOR_MATH_LAZY_LOAD?: Promise<void>;
};

function createMathJax3( version: string ) {
	return {
		version,
		tex2chtmlPromise: vi.fn( async ( equation: string, options: { display: boolean } ) => {
			const node = document.createElement( 'mjx-container' );
			node.textContent = equation;
			node.setAttribute( 'display', String( options.display ) );

			return node;
		} )
	};
}

function flush(): Promise<void> {
	return new Promise( resolve => setTimeout( resolve, 0 ) );
}

describe( 'renderEquation()', () => {
	let element: HTMLElement;

	beforeEach( () => {
		element = document.createElement( 'div' );
		document.body.appendChild( element );
	} );

	afterEach( () => {
		element.remove();
		delete testWindow.katex;
		delete testWindow.MathJax;
		delete testWindow.CKEDITOR_MATH_LAZY_LOAD;
		vi.restoreAllMocks();
	} );

	it( 'renders with KaTeX from window.katex', async () => {
		const render = vi.fn();
		testWindow.katex = { render };

		await renderEquation( 'x^2', element, 'katex', undefined, true, false, '', [], { leqno: true } );

		expect( render ).toHaveBeenCalledWith( 'x^2', element, {
			throwOnError: false,
			displayMode: true,
			leqno: true
		} );
	} );

	for ( const version of [ '3.2.2', '4.0.0' ] ) {
		it( `renders with MathJax ${ version } (promise API)`, async () => {
			const mathJax = createMathJax3( version );
			testWindow.MathJax = mathJax;

			await renderEquation( 'x^2', element, 'mathjax', undefined, false );
			await flush();

			expect( mathJax.tex2chtmlPromise ).toHaveBeenCalledWith( 'x^2', { display: false } );
			expect( element.querySelector( 'mjx-container' )!.textContent ).to.equal( 'x^2' );
		} );
	}

	it( 'adds the MathJax stylesheet to the page after rendering', async () => {
		const stylesheet = document.createElement( 'style' );
		const mathJax = { ...createMathJax3( '4.0.0' ), chtmlStylesheet: vi.fn( () => stylesheet ) };
		testWindow.MathJax = mathJax;

		await renderEquation( 'x^2', element, 'mathjax', undefined, false );
		await flush();
		await renderEquation( 'y^2', element, 'mathjax', undefined, false );
		await flush();

		expect( mathJax.chtmlStylesheet ).toHaveBeenCalledTimes( 2 );
		expect( stylesheet.parentNode ).to.equal( document.head );
		expect( document.head.querySelectorAll( 'style' ) ).to.satisfy(
			( styles: NodeListOf<HTMLStyleElement> ) => [ ...styles ].filter( style => style === stylesheet ).length === 1
		);

		stylesheet.remove();
	} );

	it( 'renders with MathJax SVG output when CHTML output is not available', async () => {
		const stylesheet = document.createElement( 'style' );
		const { tex2chtmlPromise, ...mathJax } = {
			...createMathJax3( '3.2.2' ),
			svgStylesheet: vi.fn( () => stylesheet )
		};
		const tex2svgPromise = tex2chtmlPromise;
		testWindow.MathJax = { ...mathJax, tex2svgPromise };

		await renderEquation( 'x^2', element, 'mathjax', undefined, true );
		await flush();

		expect( tex2svgPromise ).toHaveBeenCalledWith( 'x^2', { display: true } );
		expect( mathJax.svgStylesheet ).toHaveBeenCalledTimes( 1 );
		expect( element.querySelector( 'mjx-container' ) ).to.not.be.null;

		stylesheet.remove();
	} );

	it( 'renders with MathJax 2 (Hub.Queue)', async () => {
		const queue = vi.fn();
		const mathJax = { Hub: { Queue: queue } };
		testWindow.MathJax = mathJax;

		await renderEquation( 'x^2', element, 'mathjax', undefined, true );
		await flush();

		expect( element.innerHTML ).to.equal( '\\[x^2\\]' );
		expect( queue ).toHaveBeenCalledWith( [ 'Typeset', mathJax.Hub, element ] );
	} );

	it( 'calls lazyLoad once when window.MathJax is only a configuration object', async () => {
		testWindow.MathJax = { tex: { inlineMath: [ [ '$', '$' ] ] } };
		const mathJax = createMathJax3( '3.2.2' );
		const lazyLoad = vi.fn( async () => {
			testWindow.MathJax = mathJax;
		} );

		await renderEquation( 'x^2', element, 'mathjax', lazyLoad, false );
		await flush();

		const secondElement = document.createElement( 'div' );
		await renderEquation( 'y^2', secondElement, 'mathjax', lazyLoad, false );
		await flush();

		expect( lazyLoad ).toHaveBeenCalledTimes( 1 );
		expect( mathJax.tex2chtmlPromise ).toHaveBeenCalledTimes( 2 );
		expect( element.querySelector( 'mjx-container' )!.textContent ).to.equal( 'x^2' );
	} );

	it( 'calls lazyLoad when KaTeX is not loaded yet (instead of throwing)', async () => {
		const render = vi.fn();
		const lazyLoad = vi.fn( async () => {
			testWindow.katex = { render };
		} );

		await renderEquation( 'x^2', element, 'katex', lazyLoad, false );

		expect( lazyLoad ).toHaveBeenCalledTimes( 1 );
		expect( render ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'logs an error and shows the source if lazyLoad fails', async () => {
		const error = vi.spyOn( console, 'error' ).mockImplementation( () => {} );

		await renderEquation( 'x^2', element, 'katex', () => Promise.reject( new Error( 'offline' ) ), false );

		expect( element.innerHTML ).to.equal( 'x^2' );
		expect( error ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'warns and shows the source when the engine is missing and there is no lazyLoad', async () => {
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );

		await renderEquation( 'x^2', element, 'mathjax', undefined, false );

		expect( element.innerHTML ).to.equal( 'x^2' );
		expect( warn ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'uses a custom engine function', async () => {
		const engine = vi.fn();

		await renderEquation( 'x^2', element, engine, undefined, true );

		expect( engine ).toHaveBeenCalledWith( 'x^2', element, true );
	} );

	describe( 'preview', () => {
		const previewUid = 'math-preview-render-test';

		afterEach( () => {
			document.getElementById( previewUid )?.remove();
		} );

		it( 'renders into a preview element placed over the given element', async () => {
			const render = vi.fn( ( equation: string, target: HTMLElement ) => {
				target.textContent = equation;
			} );
			testWindow.katex = { render };

			await renderEquation( 'x^2', element, 'katex', undefined, false, true, previewUid, [ 'my-preview' ] );

			const previewEl = document.getElementById( previewUid )!;

			expect( previewEl.parentNode ).to.equal( document.body );
			expect( previewEl.classList.contains( 'my-preview' ) ).to.be.true;
			expect( render ).toHaveBeenCalledWith( 'x^2', previewEl, expect.any( Object ) );
			expect( element.textContent ).to.equal( '' );
			expect( previewEl.style.position ).to.equal( 'absolute' );
			expect( previewEl.style.visibility ).to.equal( 'visible' );
			expect( parseFloat( element.style.width ) ).to.be.closeTo( previewEl.getBoundingClientRect().width, 0.01 );
		} );

		it( 'reuses the preview element', async () => {
			testWindow.katex = { render: vi.fn() };

			await renderEquation( 'a', element, 'katex', undefined, false, true, previewUid );
			await renderEquation( 'b', element, 'katex', undefined, false, true, previewUid );

			expect( document.querySelectorAll( `#${ previewUid }` ) ).to.have.length( 1 );
		} );

		it( 'shows the preview after MathJax has rendered it', async () => {
			testWindow.MathJax = createMathJax3( '4.0.0' );

			await renderEquation( 'x^2', element, 'mathjax', undefined, false, true, previewUid );
			await flush();

			const previewEl = document.getElementById( previewUid )!;

			expect( previewEl.querySelector( 'mjx-container' ) ).to.not.be.null;
			expect( previewEl.style.visibility ).to.equal( 'visible' );
		} );

		// https://github.com/isaul32/ckeditor5-math/issues/145
		it( 'does not show the preview when the element was removed before the rendering finished', async () => {
			testWindow.MathJax = createMathJax3( '4.0.0' );

			const rendering = renderEquation( 'x^2', element, 'mathjax', undefined, false, true, previewUid );
			// E.g. the form was closed while MathJax was still rendering.
			element.remove();
			await rendering;
			await flush();

			const previewEl = document.getElementById( previewUid )!;

			expect( previewEl.querySelector( 'mjx-container' ) ).to.not.be.null;
			expect( previewEl.style.visibility ).to.equal( 'hidden' );
		} );

		// https://github.com/isaul32/ckeditor5-math/issues/138
		it( 'follows the element when a scrollable container is scrolled', async () => {
			testWindow.katex = {
				render: ( equation: string, target: HTMLElement ) => {
					target.textContent = equation;
				}
			};

			const container = document.createElement( 'div' );
			Object.assign( container.style, { height: '100px', overflow: 'auto' } );
			element.style.marginTop = '150px';
			container.appendChild( element );
			container.appendChild( Object.assign( document.createElement( 'div' ), { style: 'height: 300px' } ) );
			document.body.appendChild( container );

			try {
				await renderEquation( 'x^2', element, 'katex', undefined, false, true, previewUid );

				const previewEl = document.getElementById( previewUid )!;
				const scrolled = new Promise( resolve => container.addEventListener( 'scroll', resolve, { once: true } ) );

				container.scrollTop = 100;
				await scrolled;
				await new Promise( resolve => requestAnimationFrame( resolve ) );

				expect( parseFloat( previewEl.style.top ) ).to.be.closeTo( element.getBoundingClientRect().top + window.scrollY, 0.5 );
			} finally {
				container.remove();
			}
		} );
	} );
} );
