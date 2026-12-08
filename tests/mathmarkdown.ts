import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	BlockQuote,
	ClassicEditor,
	Code,
	CodeBlock,
	Image,
	Link,
	List,
	Markdown,
	Paragraph,
	_getModelData as getModelData
} from 'ckeditor5';
import Math from '../src/math.js';
import MathMarkdown, { replaceMarkdownEquations } from '../src/mathmarkdown.js';

describe( 'MathMarkdown', () => {
	let element: HTMLDivElement;
	let editor: ClassicEditor;

	async function createEditor( outputType: 'script' | 'span' = 'script', plugins: Array<typeof Markdown> = [ Markdown ] ) {
		editor = await ClassicEditor.create( element, {
			licenseKey: 'GPL',
			plugins: [ ...plugins, Paragraph, BlockQuote, List, Code, CodeBlock, Link, Image, Math, MathMarkdown ],
			math: {
				engine: () => {},
				outputType,
				forceOutputType: true
			}
		} );
	}

	function getModel() {
		return getModelData( editor.model, { withoutSelection: true } );
	}

	// Loads the Markdown, and checks that the editor saves it as the expected Markdown and that it
	// loads the saved Markdown to the same content.
	function expectRoundTrip( markdown: string, expectedMarkdown = markdown ) {
		editor.setData( markdown );
		const model = getModel();

		expect( editor.getData() ).to.equal( expectedMarkdown );

		editor.setData( editor.getData() );

		expect( getModel() ).to.equal( model );
	}

	beforeEach( () => {
		element = document.createElement( 'div' );
		document.body.appendChild( element );
	} );

	afterEach( async () => {
		element.remove();
		await editor?.destroy();
		vi.restoreAllMocks();
	} );

	describe( 'with the Markdown plugin', () => {
		beforeEach( () => createEditor() );

		it( 'loads inline equations', () => {
			editor.setData( 'Energy $E=mc^2$ and $a_1 * b_2$.' );

			expect( getModel() ).to.equal(
				'<paragraph>Energy ' +
				'<mathtex-inline display="false" equation="E=mc^2" type="script"></mathtex-inline> and ' +
				'<mathtex-inline display="false" equation="a_1 * b_2" type="script"></mathtex-inline>.' +
				'</paragraph>'
			);
		} );

		it( 'loads display equations', () => {
			editor.setData( 'Before\n\n$$\n\\int_0^1 x\\,dx\n$$\n\nAfter' );

			expect( getModel() ).to.equal(
				'<paragraph>Before</paragraph>' +
				'<mathtex-display display="true" equation="\\int_0^1 x\\,dx" type="script"></mathtex-display>' +
				'<paragraph>After</paragraph>'
			);
		} );

		it( 'loads a display equation on one line', () => {
			editor.setData( '$$x^2$$' );

			expect( getModel() ).to.equal( '<mathtex-display display="true" equation="x^2" type="script"></mathtex-display>' );
		} );

		it( 'splits a paragraph at a display equation on its own line', () => {
			editor.setData( 'Text\n$$z$$\nmore' );

			expect( getModel() ).to.equal(
				'<paragraph>Text</paragraph>' +
				'<mathtex-display display="true" equation="z" type="script"></mathtex-display>' +
				'<paragraph>more</paragraph>'
			);
		} );

		it( 'saves inline and display equations', () => {
			expectRoundTrip( 'Energy $E=mc^2$ and $a_1 * b_2$.\n\n$$\n\\int_0^1 x\\,dx\n$$\n\nAfter' );
		} );

		it( 'saves a multiline display equation', () => {
			expectRoundTrip( '$$\n\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}\n$$' );
		} );

		it( 'saves a multiline inline equation on one line', () => {
			editor.setData( 'Text' );
			editor.model.change( writer => {
				const equation = writer.createElement( 'mathtex-inline', { equation: 'a +\nb', type: 'script', display: false } );
				writer.insert( equation, editor.model.document.getRoot()!.getChild( 0 )!, 'end' );
			} );

			expect( editor.getData() ).to.equal( 'Text$a + b$' );
		} );

		it( 'saves display equations in block quotes', () => {
			expectRoundTrip( '> Quote\n>\n> $$\n> a \\\\\n> b\n> $$' );
		} );

		it( 'loads a display equation in a list item', () => {
			editor.setData( '- $$\n  a \\\\\n  b\n  $$' );

			expect( getModel() ).to.equal( '<mathtex-display display="true" equation="a \\\\\nb" type="script"></mathtex-display>' );
		} );

		it( 'keeps dollar signs that are not equations and escapes them when saving', () => {
			editor.setData( 'Costs $5 and $10, escaped \\$x\\$.' );

			expect( getModel() ).to.equal( '<paragraph>Costs $5 and $10, escaped $x$.</paragraph>' );

			expectRoundTrip( 'Costs $5 and $10, escaped \\$x\\$.', 'Costs \\$5 and \\$10, escaped \\$x\\$.' );
		} );

		it( 'keeps code spans and code blocks as they are', () => {
			editor.setData( 'Code `$x$` here.\n\n```\n$$ y $$\n```' );

			expect( getModel() ).to.equal(
				'<paragraph>Code <$text code="true">$x$</$text> here.</paragraph>' +
				'<codeBlock language="plaintext">$$ y $$</codeBlock>'
			);

			expectRoundTrip( 'Code `$x$` here.\n\n```plaintext\n$$ y $$\n```' );
		} );

		it( 'keeps dollar signs in link URLs', () => {
			editor.setData( 'A [link](https://example.com/?p=$a&q=$b) and $x$.' );

			expect( getModel() ).to.equal(
				'<paragraph>A <$text linkHref="https://example.com/?p=$a&q=$b">link</$text> and ' +
				'<mathtex-inline display="false" equation="x" type="script"></mathtex-inline>.</paragraph>'
			);

			// The Markdown plugin escapes `&` in URLs.
			expectRoundTrip( 'A [link](https://example.com/?p=$a&q=$b) and $x$.', 'A [link](https://example.com/?p=$a\\&q=$b) and $x$.' );
		} );

		it( 'keeps dollar signs in image descriptions', () => {
			editor.setData( '![Area $x^2$](image.png)' );

			expect( getModel() ).to.include( 'alt="Area $x^2$"' );
			expect( getModel() ).to.not.include( 'ckmath' );
		} );

		it( 'keeps dollar signs in HTML code', () => {
			const processor = editor.data.processor as unknown as { keepHtml: ( element: string ) => void };

			processor.keepHtml( 'code' );
			editor.setData( 'Code <code>$x$</code> here.' );

			expect( getModel() ).to.equal( '<paragraph>Code <$text code="true">$x$</$text> here.</paragraph>' );
		} );

		it( 'passes keepHtml() to the Markdown data processor', () => {
			const processor = editor.data.processor as unknown as { keepHtml: ( element: string ) => void };

			processor.keepHtml( 'sup' );

			// The `<sup>` tag is kept in the output instead of being removed.
			expect( editor.data.processor.toData( editor.data.processor.toView( 'a<sup>2</sup>' ) ) ).to.equal( 'a<sup>2</sup>' );
		} );
	} );

	it( 'saves equations of the span output type', async () => {
		await createEditor( 'span' );

		expectRoundTrip( 'Inline $x$ and\n\n$$\ny\n$$' );
		expect( getModel() ).to.include( 'type="span"' );
	} );

	it( 'warns and does nothing without the Markdown plugin', async () => {
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );

		await createEditor( 'script', [] );

		expect( warn ).toHaveBeenCalledWith( expect.stringContaining( 'math-markdown-missing-markdown-plugin' ), expect.anything() );

		editor.setData( '<p>Text</p>' );
		expect( editor.getData() ).to.equal( '<p>Text</p>' );
	} );
} );

describe( 'replaceMarkdownEquations()', () => {
	function replace( markdown: string ) {
		return replaceMarkdownEquations( markdown, ( equation, display ) => display ? `[D:${ equation }]` : `[I:${ equation }]` );
	}

	it( 'replaces inline and display equations', () => {
		expect( replace( 'a $x$ b $$y$$ c' ) ).to.equal( 'a [I:x] b [D:y] c' );
	} );

	it( 'gives the Markdown of the equations to the callback', () => {
		const sources: Array<string> = [];

		replaceMarkdownEquations( 'a $x$ b $$\ny\n$$', ( _equation, _display, source ) => {
			sources.push( source );

			return '';
		} );

		expect( sources ).to.deep.equal( [ '$x$', '$$\ny\n$$' ] );
	} );

	it( 'replaces display equations that span lines', () => {
		expect( replace( '$$\na\nb\n$$' ) ).to.equal( '[D:a\nb]' );
	} );

	it( 'does not replace dollar signs that do not form an inline equation', () => {
		expect( replace( '$5 and $10' ) ).to.equal( '$5 and $10' );
		expect( replace( '$ x$ and $x $' ) ).to.equal( '$ x$ and $x $' );
		expect( replace( '$x\ny$' ) ).to.equal( '$x\ny$' );
		expect( replace( '$$' ) ).to.equal( '$$' );
		expect( replace( '$$ $$ and $' ) ).to.equal( '$$ $$ and $' );
	} );

	it( 'keeps escaped dollar signs', () => {
		expect( replace( '\\$x\\$ and $a\\$b$' ) ).to.equal( '\\$x\\$ and [I:a\\$b]' );
	} );

	it( 'keeps code spans', () => {
		expect( replace( '`$x$` and ``a`$y$`b`` and `unclosed $z$' ) ).to.equal( '`$x$` and ``a`$y$`b`` and `unclosed [I:z]' );
	} );

	it( 'does not end an inline equation in a code span', () => {
		expect( replace( '$10 and `$code$`' ) ).to.equal( '$10 and `$code$`' );
	} );

	it( 'keeps fenced code blocks', () => {
		expect( replace( '$a$\n```\n$b$\n```\n$c$\n~~~~\n$d$\n~~~\n$e$\n~~~~\n$f$' ) )
			.to.equal( '[I:a]\n```\n$b$\n```\n[I:c]\n~~~~\n$d$\n~~~\n$e$\n~~~~\n[I:f]' );
	} );

	it( 'keeps an unclosed fenced code block to the end', () => {
		expect( replace( '$a$\n```\n$b$' ) ).to.equal( '[I:a]\n```\n$b$' );
	} );

	it( 'removes block quote markers and list indentation from display equations', () => {
		expect( replace( '> $$\n> a\n>  b\n> $$' ) ).to.equal( '> [D:a\n b]' );
		expect( replace( '- $$\n  a\n    b\n  $$' ) ).to.equal( '- [D:a\n  b]' );
	} );
} );
