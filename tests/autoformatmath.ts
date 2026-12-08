import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	Autoformat,
	ClassicEditor,
	ContextualBalloon,
	Paragraph,
	Typing,
	Undo,
	global,
	_getModelData as getModelData,
	_setModelData as setModelData
} from 'ckeditor5';
import Mathematics from '../src/math.js';
import AutoformatMath from '../src/autoformatmath.js';
import MathUI from '../src/mathui.js';

describe( 'AutoformatMath', () => {
	let editorElement: HTMLDivElement;
	let editor: ClassicEditor;
	let showUI: ReturnType<typeof vi.spyOn>;

	beforeEach( async () => {
		vi.useFakeTimers();

		editorElement = global.document.createElement( 'div' );
		global.document.body.appendChild( editorElement );

		editor = await ClassicEditor.create( editorElement, {
			licenseKey: 'GPL',
			plugins: [ Paragraph, Typing, Undo, Autoformat, Mathematics, AutoformatMath ],
			math: {
				engine: () => {}
			}
		} );

		// There is no point in positioning the balloon in these tests.
		const balloon = editor.plugins.get( ContextualBalloon );
		vi.spyOn( balloon.view, 'attachTo' ).mockReturnValue( false );
		vi.spyOn( balloon.view, 'pin' ).mockReturnValue();

		showUI = vi.spyOn( editor.plugins.get( MathUI ), '_showUI' );
	} );

	afterEach( async () => {
		vi.useRealTimers();
		editorElement.remove();
		await editor.destroy();
	} );

	// Block autoformat reacts to single characters typed by the user.
	function type( text: string ) {
		for ( const character of text ) {
			editor.model.change( writer => {
				writer.insertText( character, editor.model.document.selection.getFirstPosition()! );
			} );
		}
	}

	it( 'has proper name', () => {
		expect( AutoformatMath.pluginName ).to.equal( 'AutoformatMath' );
	} );

	for ( const trigger of [ '$$', '\\[' ] ) {
		it( `opens the math form in display mode after typing ${ trigger } in an empty paragraph`, () => {
			setModelData( editor.model, '<paragraph>[]</paragraph>' );

			type( trigger );

			expect( getModelData( editor.model ) ).to.equal( '<paragraph>[]</paragraph>' );
			expect( showUI ).not.toHaveBeenCalled();

			vi.advanceTimersByTime( 50 );

			const formView = editor.plugins.get( MathUI ).formView!;

			expect( showUI ).toHaveBeenCalledTimes( 1 );
			expect( editor.commands.get( 'math' )!.display ).to.be.true;
			expect( formView.displayButtonView.isOn ).to.be.true;
		} );
	}

	it( 'inserts a display equation when the form opened by the autoformat is saved', () => {
		setModelData( editor.model, '<paragraph>[]</paragraph>' );

		type( '$$' );
		vi.advanceTimersByTime( 50 );

		const formView = editor.plugins.get( MathUI ).formView!;
		formView.equation = 'x^2';
		formView.fire( 'submit' );

		expect( getModelData( editor.model ) ).to.equal(
			'[<mathtex-display display="true" equation="x^2" type="script"></mathtex-display>]'
		);
	} );

	it( 'does nothing when the trigger is not at the start of the paragraph', () => {
		setModelData( editor.model, '<paragraph>Foo []</paragraph>' );

		type( '$$' );
		vi.advanceTimersByTime( 50 );

		expect( getModelData( editor.model ) ).to.equal( '<paragraph>Foo $$[]</paragraph>' );
		expect( showUI ).not.toHaveBeenCalled();
	} );

	it( 'does nothing when the math command is disabled', () => {
		setModelData( editor.model, '<paragraph>[]</paragraph>' );
		editor.commands.get( 'math' )!.forceDisabled( 'test' );

		type( '$$' );
		vi.advanceTimersByTime( 50 );

		expect( getModelData( editor.model ) ).to.equal( '<paragraph>$$[]</paragraph>' );
		expect( showUI ).not.toHaveBeenCalled();
	} );
} );
