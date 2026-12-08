import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { Locale, global } from 'ckeditor5';
// The styles are needed to measure the height of the input.
import 'ckeditor5/ckeditor5.css';

import MainFormView from '../src/ui/mainformview.js';

describe( 'MainFormView', () => {
	let view: MainFormView;
	let engine: Mock<( equation: string, element: HTMLElement, display: boolean ) => void>;

	function createView( previewEnabled: boolean ) {
		engine = vi.fn();
		view = new MainFormView( new Locale(), engine, undefined, previewEnabled, [ 'my-preview' ], [], {} );
		view.render();

		// Like the editor's body collection, which contains the balloon with the form.
		const container = global.document.createElement( 'div' );
		container.className = 'ck ck-reset_all';
		container.appendChild( view.element! );
		global.document.body.appendChild( container );
	}

	function typeInInput( value: string ) {
		const input = view.mathInputView.fieldView.element!;
		input.value = value;
		input.dispatchEvent( new Event( 'input' ) );
	}

	function pressKey( init: KeyboardEventInit ) {
		const event = new KeyboardEvent( 'keydown', { cancelable: true, ...init } );
		view.mathInputView.fieldView.element!.dispatchEvent( event );

		return event;
	}

	afterEach( () => {
		view.element!.parentElement!.remove();
		view.destroy();
	} );

	describe( 'with preview', () => {
		beforeEach( () => createView( true ) );

		it( 'gives the input an accessible name and description', () => {
			const input = view.mathInputView.fieldView.element!;
			const description = document.getElementById( input.getAttribute( 'aria-describedby' )! );

			expect( input.getAttribute( 'aria-label' ) ).to.equal( 'Equation in TeX format' );
			expect( description!.textContent ).to.equal( 'Insert equation in TeX format.' );
		} );

		it( 'creates the preview', () => {
			expect( view.mathView ).to.not.be.undefined;
			expect( view.element!.querySelector( '.ck-math-preview' ) ).to.equal( view.mathView!.element );
		} );

		it( 'renders the preview in the form, excluded from the editor UI styles', () => {
			typeInInput( 'x^2' );

			const previewElement = view.mathView!.element!;

			expect( engine ).toHaveBeenLastCalledWith( 'x^2', previewElement, false, true );
			expect( previewElement.classList.contains( 'ck-reset_all-excluded' ) ).to.be.true;
			expect( previewElement.classList.contains( 'my-preview' ) ).to.be.true;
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
			expect( engine ).toHaveBeenLastCalledWith( 'x^2', expect.any( HTMLElement ), false, true );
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

		it( 'submits the equation with Enter', () => {
			const submit = vi.fn();
			view.on( 'submit', submit );
			typeInInput( 'x^2' );

			const event = pressKey( { key: 'Enter' } );

			expect( submit ).toHaveBeenCalledTimes( 1 );
			expect( event.defaultPrevented ).to.be.true;
		} );

		it( 'does not submit an empty equation with Enter', () => {
			const submit = vi.fn();
			view.on( 'submit', submit );
			typeInInput( '' );

			const event = pressKey( { key: 'Enter' } );

			expect( submit ).not.toHaveBeenCalled();
			expect( event.defaultPrevented ).to.be.true;
		} );

		it( 'adds a new line with Shift+Enter', () => {
			const submit = vi.fn();
			view.on( 'submit', submit );
			typeInInput( 'x^2' );

			const event = pressKey( { key: 'Enter', shiftKey: true } );

			expect( submit ).not.toHaveBeenCalled();
			expect( event.defaultPrevented ).to.be.false;
		} );

		it( 'grows the input with the equation', () => {
			view.equation = 'x';
			const singleLineHeight = view.mathInputView.fieldView.element!.getBoundingClientRect().height;

			view.equation = 'a \\\\\nb \\\\\nc \\\\\nd \\\\\ne';

			expect( view.mathInputView.fieldView.element!.getBoundingClientRect().height ).to.be.above( singleLineHeight );
			expect( view.mathView!.value ).to.equal( view.equation );
			expect( view.saveButtonView.isEnabled ).to.be.true;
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
