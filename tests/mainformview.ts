import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { Locale, global } from 'ckeditor5';
import MainFormView from '../src/ui/mainformview.js';

describe( 'MainFormView', () => {
	const previewUid = 'math-preview-test';
	let view: MainFormView;
	let engine: Mock<( equation: string, element: HTMLElement, display: boolean ) => void>;

	function createView( previewEnabled: boolean ) {
		engine = vi.fn();
		view = new MainFormView( new Locale(), engine, undefined, previewEnabled, previewUid, [], [], {} );
		view.render();
		global.document.body.appendChild( view.element! );
	}

	function typeInInput( value: string ) {
		const input = view.mathInputView.fieldView.element!;
		input.value = value;
		input.dispatchEvent( new Event( 'input' ) );
	}

	afterEach( () => {
		view.element!.remove();
		view.destroy();
		global.document.getElementById( previewUid )?.remove();
	} );

	describe( 'with preview', () => {
		beforeEach( () => createView( true ) );

		it( 'creates the preview', () => {
			expect( view.mathView ).to.not.be.undefined;
			expect( view.element!.querySelector( '.ck-math-preview' ) ).to.not.be.null;
		} );

		it( 'disables the save button while the input is empty', () => {
			typeInInput( '   ' );
			expect( view.saveButtonView.isEnabled ).to.be.false;

			typeInInput( 'x' );
			expect( view.saveButtonView.isEnabled ).to.be.true;
		} );

		it( 'updates the preview while typing', () => {
			typeInInput( 'x^2' );

			expect( view.mathView!.value ).to.equal( 'x^2' );
			expect( engine ).toHaveBeenLastCalledWith( 'x^2', expect.any( HTMLElement ), false );
		} );

		it( 'removes display delimiters from the input and switches to display mode', () => {
			typeInInput( '\\[ x^2 \\]' );

			expect( view.equation ).to.equal( 'x^2' );
			expect( view.displayButtonView.isOn ).to.be.true;
			expect( view.mathView!.value ).to.equal( 'x^2' );
		} );

		it( 'removes inline delimiters from the input and switches to inline mode', () => {
			view.displayButtonView.isOn = true;

			typeInInput( '\\(y\\)' );

			expect( view.equation ).to.equal( 'y' );
			expect( view.displayButtonView.isOn ).to.be.false;
		} );

		it( 'toggles the display mode of the preview', () => {
			view.displayButtonView.fire( 'execute' );

			expect( view.displayButtonView.isOn ).to.be.true;
			expect( view.mathView!.display ).to.be.true;

			view.displayButtonView.fire( 'execute' );

			expect( view.displayButtonView.isOn ).to.be.false;
			expect( view.mathView!.display ).to.be.false;
		} );

		it( 'fires submit when the form is submitted', () => {
			const submit = vi.fn();
			view.on( 'submit', submit );

			view.element!.dispatchEvent( new Event( 'submit', { cancelable: true } ) );

			expect( submit ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'fires cancel when the cancel button is executed', () => {
			const cancel = vi.fn();
			view.on( 'cancel', cancel );

			view.cancelButtonView.fire( 'execute' );

			expect( cancel ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'without preview', () => {
		beforeEach( () => createView( false ) );

		it( 'does not create the preview', () => {
			expect( view.mathView ).to.be.undefined;
			expect( view.element!.querySelector( '.ck-math-preview' ) ).to.be.null;
			expect( engine ).not.toHaveBeenCalled();
		} );

		it( 'still handles delimiters in the input', () => {
			typeInInput( '\\[x\\]' );

			expect( view.equation ).to.equal( 'x' );
			expect( view.displayButtonView.isOn ).to.be.true;
		} );

		it( 'toggles the display mode', () => {
			view.displayButtonView.fire( 'execute' );

			expect( view.displayButtonView.isOn ).to.be.true;
		} );
	} );
} );
