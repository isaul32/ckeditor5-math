import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import {
	ClassicEditor,
	Paragraph,
	global,
	_getModelData as getModelData,
	_setModelData as setModelData,
	isWidget,
	type EditorConfig,
	type ViewElement
} from 'ckeditor5';
import MathEditing from '../src/mathediting.js';

type MathConfig = NonNullable<EditorConfig[ 'math' ]>;
type Engine = ( equation: string, element: HTMLElement, display: boolean ) => void;

describe( 'MathEditing', () => {
	let editorElement: HTMLDivElement;
	let editor: ClassicEditor;
	let engine: Mock<Engine>;

	async function createEditor( mathConfig: Partial<MathConfig> = {} ) {
		engine = vi.fn<Engine>( ( equation, element ) => {
			element.textContent = equation;
		} );

		editor = await ClassicEditor.create( editorElement, {
			licenseKey: 'GPL',
			plugins: [ MathEditing, Paragraph ],
			math: {
				engine,
				...mathConfig
			}
		} );
	}

	beforeEach( () => {
		editorElement = global.document.createElement( 'div' );
		global.document.body.appendChild( editorElement );
	} );

	afterEach( async () => {
		editorElement.remove();
		await editor.destroy();
	} );

	it( 'has proper name', async () => {
		await createEditor();

		expect( MathEditing.pluginName ).to.equal( 'MathEditing' );
	} );

	describe( 'schema', () => {
		beforeEach( () => createEditor() );

		it( 'allows inline equations where text is allowed', () => {
			expect( editor.model.schema.checkChild( [ '$root', 'paragraph' ], 'mathtex-inline' ) ).to.be.true;
			expect( editor.model.schema.checkChild( [ '$root' ], 'mathtex-inline' ) ).to.be.false;
		} );

		it( 'allows display equations where blocks are allowed', () => {
			expect( editor.model.schema.checkChild( [ '$root' ], 'mathtex-display' ) ).to.be.true;
			expect( editor.model.schema.checkChild( [ '$root', 'paragraph' ], 'mathtex-display' ) ).to.be.false;
		} );

		it( 'registers both elements as objects', () => {
			expect( editor.model.schema.isObject( 'mathtex-inline' ) ).to.be.true;
			expect( editor.model.schema.isObject( 'mathtex-display' ) ).to.be.true;
		} );
	} );

	describe( 'data pipeline', () => {
		describe( 'with the default configuration', () => {
			beforeEach( () => createEditor() );

			it( 'converts an inline MathJax script', () => {
				editor.setData( '<p>Foo<script type="math/tex">\\sqrt{x}</script>bar</p>' );

				expect( getModelData( editor.model, { withoutSelection: true } ) ).to.equal(
					'<paragraph>Foo<mathtex-inline display="false" equation="\\sqrt{x}" type="script"></mathtex-inline>bar</paragraph>'
				);
				expect( editor.getData() ).to.equal( '<p>Foo<script type="math/tex">\\sqrt{x}</script>bar</p>' );
			} );

			it( 'converts a display MathJax script', () => {
				editor.setData( '<script type="math/tex; mode=display">\\sqrt{x}</script>' );

				expect( getModelData( editor.model, { withoutSelection: true } ) ).to.equal(
					'<mathtex-display display="true" equation="\\sqrt{x}" type="script"></mathtex-display>'
				);
				expect( editor.getData() ).to.equal( '<script type="math/tex; mode=display">\\sqrt{x}</script>' );
			} );

			it( 'trims the equation', () => {
				editor.setData( '<p><script type="math/tex">  x^2  </script></p>' );

				expect( editor.getData() ).to.equal( '<p><script type="math/tex">x^2</script></p>' );
			} );

			it( 'converts an inline CKEditor 4 style span', () => {
				editor.setData( '<p><span class="math-tex">\\( x^2 \\)</span></p>' );

				expect( getModelData( editor.model, { withoutSelection: true } ) ).to.equal(
					'<paragraph><mathtex-inline display="false" equation="x^2" type="span"></mathtex-inline></paragraph>'
				);
				expect( editor.getData() ).to.equal( '<p><span class="math-tex">\\(x^2\\)</span></p>' );
			} );

			it( 'converts a display CKEditor 4 style span', () => {
				editor.setData( '<p><span class="math-tex">\\[ x^2 \\]</span></p>' );

				expect( getModelData( editor.model, { withoutSelection: true } ) ).to.equal(
					'<mathtex-display display="true" equation="x^2" type="span"></mathtex-display>'
				);
				expect( editor.getData() ).to.equal( '<span class="math-tex">\\[x^2\\]</span>' );
			} );

			it( 'converts a Quill formula to an inline script', () => {
				editor.setData( '<p><span class="ql-formula" data-value=" x^2 ">x²</span></p>' );

				expect( editor.getData() ).to.equal( '<p><script type="math/tex">x^2</script></p>' );
			} );

			it( 'ignores an empty script', () => {
				editor.setData( '<p>Foo<script type="math/tex"></script></p>' );

				expect( editor.getData() ).to.equal( '<p>Foo</p>' );
			} );

			it( 'does not convert spans without the configured class', () => {
				editor.setData( '<p><span class="other">\\( x^2 \\)</span></p>' );

				expect( editor.getData() ).to.equal( '<p>\\( x^2 \\)</p>' );
			} );
		} );

		it( 'uses the configured class name for span input and output', async () => {
			await createEditor( { className: 'my-math' } );

			editor.setData( '<p><span class="my-math">\\(x\\)</span><span class="math-tex">\\(y\\)</span></p>' );

			expect( editor.getData() ).to.equal( '<p><span class="my-math">\\(x\\)</span>\\(y\\)</p>' );
		} );

		it( 'converts all input formats to the configured output type when forceOutputType is set', async () => {
			await createEditor( { outputType: 'span', forceOutputType: true } );

			editor.setData(
				'<p><script type="math/tex">a</script>' +
				'<span class="ql-formula" data-value="b"></span></p>' +
				'<script type="math/tex; mode=display">c</script>'
			);

			expect( editor.getData() ).to.equal(
				'<p><span class="math-tex">\\(a\\)</span><span class="math-tex">\\(b\\)</span></p>' +
				'<span class="math-tex">\\[c\\]</span>'
			);
		} );

		it( 'keeps the input format when forceOutputType is not set', async () => {
			await createEditor( { outputType: 'span' } );

			editor.setData( '<p><script type="math/tex">a</script><span class="math-tex">\\(b\\)</span></p>' );

			expect( editor.getData() ).to.equal( '<p><script type="math/tex">a</script><span class="math-tex">\\(b\\)</span></p>' );
		} );
	} );

	describe( 'editing pipeline', () => {
		beforeEach( () => createEditor() );

		it( 'renders an inline equation as an inline widget', () => {
			setModelData( editor.model,
				'<paragraph>[]<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline></paragraph>'
			);

			const viewElement = ( editor.editing.view.document.getRoot()!.getChild( 0 ) as ViewElement ).getChild( 0 ) as ViewElement;

			expect( viewElement.name ).to.equal( 'span' );
			expect( Array.from( viewElement.getClassNames() ) ).to.include.members( [ 'ck-math-tex', 'ck-math-tex-inline' ] );
			expect( viewElement.getStyle( 'display' ) ).to.equal( 'inline-block' );
			expect( isWidget( viewElement ) ).to.be.true;
		} );

		it( 'renders a display equation as a block widget', () => {
			setModelData( editor.model,
				'<paragraph>[]</paragraph><mathtex-display display="true" equation="x^2" type="script"></mathtex-display>'
			);

			const viewElement = editor.editing.view.document.getRoot()!.getChild( 1 ) as ViewElement;

			expect( viewElement.name ).to.equal( 'div' );
			expect( Array.from( viewElement.getClassNames() ) ).to.include.members( [ 'ck-math-tex', 'ck-math-tex-display' ] );
			expect( viewElement.hasStyle( 'display' ) ).to.be.false;
			expect( isWidget( viewElement ) ).to.be.true;
		} );

		it( 'maps view positions inside the widget outside of the model element', () => {
			setModelData( editor.model,
				'<paragraph>a<mathtex-inline display="false" equation="x" type="script"></mathtex-inline>[]b</paragraph>'
			);

			const viewElement = ( editor.editing.view.document.getRoot()!.getChild( 0 ) as ViewElement ).getChild( 1 ) as ViewElement;
			const modelPosition = editor.editing.mapper.toModelPosition( editor.editing.view.createPositionAt( viewElement, 0 ) );

			expect( modelPosition.path ).to.deep.equal( [ 0, 1 ] );
		} );

		it( 'renders the equation with the configured engine', () => {
			setModelData( editor.model,
				'<paragraph><mathtex-inline display="false" equation="a" type="script"></mathtex-inline></paragraph>' +
				'<mathtex-display display="true" equation="b" type="script"></mathtex-display>'
			);

			expect( engine ).toHaveBeenCalledWith( 'a', expect.any( HTMLElement ), false, false );
			expect( engine ).toHaveBeenCalledWith( 'b', expect.any( HTMLElement ), true, false );

			const rendered = Array.from( editor.ui.getEditableElement()!.querySelectorAll( '.ck-math-tex' ) )
				.map( element => element.textContent );

			expect( rendered ).to.deep.equal( [ 'a', 'b' ] );
		} );
	} );
} );
