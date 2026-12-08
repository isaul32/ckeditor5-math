/**
 * Takes the screenshots shown in the README from the built demo site (`npm run build:demos`)
 * and saves them to `dist-demos/screenshots/`, so that they are published with the demos.
 *
 * Usage: npm run build:demos && npm run screenshots
 */

import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { chromium } from 'playwright';

const outDir = resolve( import.meta.dirname, '../dist-demos/screenshots' );

// Hide the blinking caret and tooltips, and disable transitions, so that the screenshots do not depend on timing.
const STABILIZING_CSS = `
	*, *::before, *::after {
		caret-color: transparent !important;
		transition: none !important;
		animation: none !important;
	}
	.ck.ck-tooltip,
	.ck.ck-balloon-panel.ck-tooltip {
		display: none !important;
	}
`;

const SCREENSHOTS = [
	{
		// The math form with a preview, opened for an inline equation.
		name: 'classic-katex',
		page: 'classic-katex/',
		async prepare( page ) {
			await page.locator( '.ck-editor__editable .ck-math-tex-inline' ).nth( 1 ).click();
			await page.locator( '.ck-math-form' ).waitFor();
			await page.locator( 'div[id^="math-preview-"] .katex' ).waitFor();
		},
		clip: page => unionOf( page, [ '.ck-editor', '.ck-balloon-panel_visible:has(.ck-math-form)' ] )
	},
	{
		// A chemical equation (mhchem) edited with MathJax.
		name: 'classic-mathjax',
		page: 'classic-mathjax/',
		async prepare( page ) {
			await page.locator( '.ck-editor__editable .ck-math-tex-inline' ).nth( 2 ).click();
			await page.locator( '.ck-math-form' ).waitFor();
			await page.locator( 'div[id^="math-preview-"] mjx-container' ).waitFor();
		},
		clip: page => unionOf( page, [ '.ck-editor', '.ck-balloon-panel_visible:has(.ck-math-form)' ] )
	},
	{
		// The block toolbar of the balloon block editor with the math button.
		name: 'balloon-block-katex',
		page: 'balloon-block-katex/',
		async prepare( page ) {
			await page.locator( '.ck-editor__editable p' ).first().click();
			await page.locator( '.ck-block-toolbar-button' ).click();
			await page.locator( '.ck-balloon-panel_visible.ck-toolbar-container' ).waitFor();
		},
		clip: page => unionOf( page, [
			'.ck-editor__editable', '.ck-block-toolbar-button', '.ck-balloon-panel_visible.ck-toolbar-container'
		] )
	},
	{
		// The development environment with the CKEditor 5 inspector.
		name: 'development-environment',
		page: 'classic-katex/?inspector',
		viewport: { width: 1000, height: 800 },
		async prepare( page ) {
			await page.locator( '.ck-inspector' ).waitFor();
			await page.locator( '.ck-editor__editable .ck-math-tex-inline' ).first().click();
			await page.keyboard.press( 'Escape' );

			// Inspect the selected equation in the model tree of the inspector.
			await page.locator( '.ck-inspector-tree-node__name', { hasText: 'mathtex-inline' } ).first().click();

			// Show the whole editor below the top of the viewport (not the sticky toolbar).
			await page.locator( '.ck-editor' ).evaluate( element => {
				window.scrollTo( 0, element.getBoundingClientRect().top + window.scrollY - 16 );
			} );
		}
	}
];

async function unionOf( page, selectors ) {
	const rects = [];

	for ( const selector of selectors ) {
		for ( const locator of await page.locator( selector ).all() ) {
			if ( await locator.isVisible() ) {
				rects.push( await locator.boundingBox() );
			}
		}
	}

	const margin = 8;
	const left = Math.min( ...rects.map( rect => rect.x ) ) - margin;
	const top = Math.min( ...rects.map( rect => rect.y ) ) - margin;
	const right = Math.max( ...rects.map( rect => rect.x + rect.width ) ) + margin;
	const bottom = Math.max( ...rects.map( rect => rect.y + rect.height ) ) + margin;

	return { x: Math.max( left, 0 ), y: Math.max( top, 0 ), width: right - Math.max( left, 0 ), height: bottom - Math.max( top, 0 ) };
}

const server = await preview( {
	mode: 'demos',
	preview: { port: 4174, strictPort: true, open: false }
} );
const baseUrl = server.resolvedUrls.local[ 0 ];
const browser = await chromium.launch();

try {
	await mkdir( outDir, { recursive: true } );

	for ( const screenshot of SCREENSHOTS ) {
		const page = await browser.newPage( { viewport: screenshot.viewport ?? { width: 1000, height: 1000 } } );

		await page.goto( new URL( screenshot.page, baseUrl ).href );
		await page.addStyleTag( { content: STABILIZING_CSS } );
		await page.locator( 'body[data-ready="true"]' ).waitFor();
		await page.locator( '.ck-editor__editable .ck-math-tex' ).first().scrollIntoViewIfNeeded();
		await screenshot.prepare( page );
		// Move the mouse away, so that no tooltip is shown.
		await page.mouse.move( 0, 0 );
		await page.evaluate( () => document.fonts.ready );

		const path = resolve( outDir, `${ screenshot.name }.png` );
		await page.screenshot( { path, clip: screenshot.clip ? await screenshot.clip( page ) : undefined } );
		await page.close();

		console.log( `Saved ${ path }` );
	}
} finally {
	await browser.close();
	await server.close();
}
