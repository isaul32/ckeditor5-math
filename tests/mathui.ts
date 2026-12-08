import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import sinon, { type SinonSpy, type SinonStub } from 'sinon';
import {
	BalloonPanelView,
	ClassicEditor,
	ClickObserver,
	ContextualBalloon,
	ButtonView,
	View,
	Paragraph,
	keyCodes,
	_getModelData as getModelData,
	_setModelData as setModelData
} from 'ckeditor5';

// The real styles of the editor UI, for the tests of the balloon position.
import 'ckeditor5/ckeditor5.css';

import MathUI from '../src/mathui.js';
import MainFormView from '../src/ui/mainformview.js';

// The form is shown below the equation if it fits, and above it otherwise.
function expectedPositions() {
	const defaultPositions = BalloonPanelView.defaultPositions;

	return [
		defaultPositions.southArrowNorth,
		defaultPositions.southArrowNorthWest,
		defaultPositions.southArrowNorthEast,
		defaultPositions.northArrowSouth,
		defaultPositions.northArrowSouthWest,
		defaultPositions.northArrowSouthEast
	];
}

async function waitForFrames( count: number ) {
	for ( let i = 0; i < count; i++ ) {
		await new Promise( resolve => requestAnimationFrame( resolve ) );
	}
}

describe( 'MathUI', () => {
	let editorElement: HTMLDivElement;
	let editor: ClassicEditor;
	let mathUIFeature: MathUI;
	let mathButton: ButtonView;
	let balloon: ContextualBalloon;
	let formView: MainFormView | null;

	beforeEach( async () => {
		editorElement = document.createElement( 'div' );
		document.body.appendChild( editorElement );

		return ClassicEditor
			.create( editorElement, {
				licenseKey: 'GPL',
				plugins: [ MathUI, Paragraph ],
				math: {
					engine: ( equation, element, display ) => {
						if ( display ) {
							element.innerHTML = '\\[' + equation + '\\]';
						} else {
							element.innerHTML = '\\(' + equation + '\\)';
						}
					}
				}
			} )
			.then( newEditor => {
				editor = newEditor;
				mathUIFeature = editor.plugins.get( MathUI );
				mathButton = editor.ui.componentFactory.create( 'math' ) as ButtonView;
				balloon = editor.plugins.get( ContextualBalloon );
				formView = mathUIFeature.formView;

				// There is no point to execute BalloonPanelView attachTo and pin methods so lets override it.
				sinon.stub( balloon.view, 'attachTo' ).returns( false );
				sinon.stub( balloon.view, 'pin' ).returns();

				formView?.render();
			} );
	} );

	afterEach( () => {
		editorElement.remove();

		return editor.destroy();
	} );

	describe( 'init', () => {
		it( 'should register click observer', () => {
			expect( editor.editing.view.getObserver( ClickObserver ) ).to.be.instanceOf( ClickObserver );
		} );

		it( 'should create #formView', () => {
			expect( formView ).to.be.instanceOf( MainFormView );
		} );

		describe( 'math toolbar button', () => {
			it( 'should be registered', () => {
				expect( mathButton ).to.be.instanceOf( ButtonView );
			} );

			it( 'should be toggleable button', () => {
				expect( mathButton.isToggleable ).to.be.true;
			} );

			it( 'should be bound to the math command', () => {
				const command = editor.commands.get( 'math' );

				if ( !command ) {
					throw new Error( 'Missing math command' );
				}

				command.isEnabled = true;
				command.value = '\\sqrt{x^2}';

				expect( mathButton.isEnabled ).to.be.true;

				command.isEnabled = false;
				command.value = null;

				expect( mathButton.isEnabled ).to.be.false;
			} );

			it( 'should call #_showUI upon #execute', () => {
				const spy = sinon.stub( mathUIFeature, '_showUI' ).returns( );

				mathButton.fire( 'execute' );
				sinon.assert.calledOnce( spy );
			} );
		} );
	} );

	describe( '_showUI()', () => {
		let balloonAddSpy: SinonSpy;

		beforeEach( () => {
			balloonAddSpy = sinon.spy( balloon, 'add' );
			editor.editing.view.document.isFocused = true;
		} );

		it( 'should not work if the math command is disabled', () => {
			setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );

			const command = editor.commands.get( 'math' )!;

			command.isEnabled = false;

			mathUIFeature._showUI();

			expect( balloon.visibleView ).to.be.null;
		} );

		it( 'should not throw if the UI is already visible', () => {
			setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );

			mathUIFeature._showUI();

			expect( () => {
				mathUIFeature._showUI();
			} ).to.not.throw();
		} );

		it( 'should add #mainFormView to the balloon and attach the balloon to the selection when text fragment is selected', () => {
			setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );

			mathUIFeature._showUI();

			expect( balloon.visibleView ).to.equal( formView );
			sinon.assert.calledOnce( balloonAddSpy );

			const { view, position } = balloonAddSpy.firstCall.args[ 0 ];

			expect( view ).to.equal( formView );
			expect( position.target ).to.be.instanceOf( Range );
			expect( position.positions ).to.deep.equal( expectedPositions() );
		} );

		it( 'should add #mainFormView to the balloon and attach the balloon to the selection when selection is collapsed', () => {
			setModelData( editor.model, '<paragraph>f[]oo</paragraph>' );

			mathUIFeature._showUI();

			expect( balloon.visibleView ).to.equal( formView );
			sinon.assert.calledOnce( balloonAddSpy );

			const { view, position } = balloonAddSpy.firstCall.args[ 0 ];

			expect( view ).to.equal( formView );
			expect( position.target ).to.be.instanceOf( Range );
			expect( position.positions ).to.deep.equal( expectedPositions() );
		} );

		it( 'should attach the balloon to the selected equation', () => {
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
			);

			mathUIFeature._showUI();

			const { position } = balloonAddSpy.firstCall.args[ 0 ];

			expect( position.target ).to.equal(
				editor.editing.view.domConverter.mapViewToDom( editor.editing.view.document.selection.getSelectedElement()! )
			);
			expect( position.positions ).to.deep.equal( expectedPositions() );
		} );

		it( 'should show the form above the equation when there is no room below it', () => {
			// Use the real positioning of the balloon panel.
			( balloon.view.attachTo as SinonStub ).restore();
			( balloon.view.pin as SinonStub ).restore();

			// Place the editor at the bottom of the viewport.
			Object.assign( editor.ui.element!.style, { position: 'fixed', left: '0', bottom: '0', width: '400px' } );
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
			);

			mathUIFeature._showUI();

			expect( balloon.view.position ).to.match( /^arrow_s/ );
		} );

		it( 'should show the form below the equation when there is room for it', () => {
			( balloon.view.attachTo as SinonStub ).restore();
			( balloon.view.pin as SinonStub ).restore();

			Object.assign( editor.ui.element!.style, { position: 'fixed', left: '0', top: '0', width: '400px' } );
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
			);

			mathUIFeature._showUI();

			expect( balloon.view.position ).to.match( /^arrow_n/ );
		} );

		it( 'should keep the form above the equation when the form grows', async () => {
			( balloon.view.attachTo as SinonStub ).restore();
			( balloon.view.pin as SinonStub ).restore();

			Object.assign( editor.ui.element!.style, { position: 'fixed', left: '0', bottom: '0', width: '400px' } );
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
			);

			mathUIFeature._showUI();

			// E.g. a preview of a long equation.
			formView!.element!.style.paddingBottom = '100px';
			await waitForFrames( 2 );

			const equationElement = editor.editing.view.domConverter.mapViewToDom(
				editor.editing.view.document.selection.getSelectedElement()!
			)!;

			expect( balloon.view.position ).to.match( /^arrow_s/ );
			expect( balloon.view.element!.getBoundingClientRect().bottom )
				.to.be.at.most( equationElement.getBoundingClientRect().top );
		} );

		it( 'should disable #mainFormView element when math command is disabled', () => {
			setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );

			mathUIFeature._showUI();
			formView!.equation = 'x^2';

			const command = editor.commands.get( 'math' )!;

			command.isEnabled = true;

			expect( formView!.mathInputView.isReadOnly ).to.be.false;
			expect( formView!.saveButtonView.isEnabled ).to.be.true;
			expect( formView!.cancelButtonView.isEnabled ).to.be.true;

			command.isEnabled = false;

			expect( formView!.mathInputView.isReadOnly ).to.be.true;
			expect( formView!.saveButtonView.isEnabled ).to.be.false;
			expect( formView!.cancelButtonView.isEnabled ).to.be.true;
		} );

		describe( '_hideUI()', () => {
			beforeEach( () => {
				mathUIFeature._showUI();
			} );

			it( 'should remove the UI from the balloon', () => {
				expect( balloon.hasView( formView! ) ).to.be.true;

				mathUIFeature._hideUI();

				expect( balloon.hasView( formView! ) ).to.be.false;
			} );

			it( 'should focus the `editable` by default', () => {
				const spy = sinon.spy( editor.editing.view, 'focus' );

				mathUIFeature._hideUI();

				// First call is from _removeFormView.
				sinon.assert.calledTwice( spy );
			} );

			it( 'should focus the `editable` before before removing elements from the balloon', () => {
				const focusSpy = sinon.spy( editor.editing.view, 'focus' );
				const removeSpy = sinon.spy( balloon, 'remove' );

				mathUIFeature._hideUI();

				expect( focusSpy.calledBefore( removeSpy ) ).to.equal( true );
			} );

			it( 'should not throw an error when views are not in the `balloon`', () => {
				mathUIFeature._hideUI();

				expect( () => {
					mathUIFeature._hideUI();
				} ).to.not.throw();
			} );

			it( 'should clear ui#update listener from the ViewDocument', () => {
				const spy = sinon.spy();

				mathUIFeature.listenTo( editor.ui, 'update', spy );
				mathUIFeature._hideUI();
				editor.ui.fire( 'update' );

				sinon.assert.notCalled( spy );
			} );

			it( 'should update the balloon position on ui#update while the form is shown', () => {
				const spy = sinon.spy( balloon, 'updatePosition' );

				editor.ui.fire( 'update' );

				sinon.assert.calledOnce( spy );
				expect( spy.firstCall.args[ 0 ]!.positions ).to.deep.equal( expectedPositions() );
			} );

			it( 'should not update the balloon position on ui#update after the form was closed', () => {
				const spy = sinon.spy( balloon, 'updatePosition' );

				formView!.fire( 'cancel' );
				editor.ui.fire( 'update' );

				sinon.assert.notCalled( spy );
			} );

			it( 'should not update the balloon position on ui#update after the form was removed from a selected equation', () => {
				mathUIFeature._hideUI();
				setModelData( editor.model,
					'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
				);
				mathUIFeature._showUI();
				const spy = sinon.spy( balloon, 'updatePosition' );

				formView!.fire( 'cancel' );
				editor.ui.fire( 'update' );

				sinon.assert.notCalled( spy );
			} );
		} );

		describe( 'keyboard support', () => {
			it( 'should show the UI on Ctrl+M keystroke', () => {
				const spy = sinon.stub( mathUIFeature, '_showUI' ).returns( );
				const command = editor.commands.get( 'math' )!;

				command.isEnabled = false;

				const keydata = {
					keyCode: keyCodes.m,
					ctrlKey: true,
					altKey: false,
					shiftKey: false,
					metaKey: false,
					preventDefault: sinon.spy(),
					stopPropagation: sinon.spy()
				};

				editor.keystrokes.press( keydata );

				sinon.assert.notCalled( spy );

				command.isEnabled = true;

				editor.keystrokes.press( keydata );
				sinon.assert.calledOnce( spy );
			} );

			it( 'should prevent default action on Ctrl+M keystroke', () => {
				const preventDefaultSpy = sinon.spy();
				const stopPropagationSpy = sinon.spy();

				const keyEvtData = {
					altKey: false,
					ctrlKey: true,
					shiftKey: false,
					metaKey: false,
					keyCode: keyCodes.m,
					preventDefault: preventDefaultSpy,
					stopPropagation: stopPropagationSpy
				};

				editor.keystrokes.press( keyEvtData );

				sinon.assert.calledOnce( preventDefaultSpy );
				sinon.assert.calledOnce( stopPropagationSpy );
			} );

			it( 'should make stack with math visible on Ctrl+M keystroke - no math', () => {
				const command = editor.commands.get( 'math' )!;

				command.isEnabled = true;

				balloon.add( {
					view: new View(),
					stackId: 'custom'
				} );

				const keyEvtData = {
					keyCode: keyCodes.m,
					ctrlKey: true,
					altKey: false,
					shiftKey: false,
					metaKey: false,
					preventDefault: sinon.spy(),
					stopPropagation: sinon.spy()
				};

				editor.keystrokes.press( keyEvtData );

				expect( balloon.visibleView ).to.equal( formView );
			} );

			it( 'should make stack with math visible on Ctrl+M keystroke - math', () => {
				setModelData( editor.model, '<paragraph><$text equation="x^2">f[]oo</$text></paragraph>' );

				const customView = new View();

				balloon.add( {
					view: customView,
					stackId: 'custom'
				} );

				expect( balloon.visibleView ).to.equal( customView );

				editor.keystrokes.press( {
					keyCode: keyCodes.m,
					ctrlKey: true,
					altKey: false,
					shiftKey: false,
					metaKey: false,
					// @ts-expect-error - preventDefault
					preventDefault: sinon.spy(),
					stopPropagation: sinon.spy()
				} );

				expect( balloon.visibleView ).to.equal( formView );
			} );

			it( 'should hide the UI after Esc key press (from editor) and not focus the editable', () => {
				const spy = sinon.spy( mathUIFeature, '_hideUI' );
				const keyEvtData = {
					altKey: false,
					ctrlKey: false,
					shiftKey: false,
					metaKey: false,
					keyCode: keyCodes.esc,
					preventDefault: sinon.spy(),
					stopPropagation: sinon.spy()
				};

				// Balloon is visible.
				mathUIFeature._showUI();
				editor.keystrokes.press( keyEvtData );

				sinon.assert.calledWithExactly( spy );
			} );

			it( 'should not hide the UI after Esc key press (from editor) when UI is open but is not visible', () => {
				const spy = sinon.spy( mathUIFeature, '_hideUI' );
				const keyEvtData = {
					altKey: false,
					shiftKey: false,
					ctrlKey: false,
					metaKey: false,
					keyCode: keyCodes.esc,
					preventDefault: sinon.spy(),
					stopPropagation: sinon.spy()
				};

				const viewMock = new View();
				sinon.stub( viewMock, 'render' );
				sinon.stub( viewMock, 'destroy' );

				mathUIFeature._showUI();

				// Some view precedes the math UI in the balloon.
				balloon.add( { view: viewMock } );
				editor.keystrokes.press( keyEvtData );

				sinon.assert.notCalled( spy );
			} );
		} );

		describe( 'mouse support', () => {
			it( 'should hide the UI and not focus editable upon clicking outside the UI', () => {
				const spy = sinon.spy( mathUIFeature, '_hideUI' );

				mathUIFeature._showUI();
				document.body.dispatchEvent( new Event( 'mousedown', { bubbles: true } ) );

				sinon.assert.calledWithExactly( spy );
			} );

			it( 'should not hide the UI upon clicking inside the the UI', () => {
				const spy = sinon.spy( mathUIFeature, '_hideUI' );

				mathUIFeature._showUI();
				balloon.view.element!.dispatchEvent( new Event( 'mousedown', { bubbles: true } ) );

				sinon.assert.notCalled( spy );
			} );
		} );

		describe( 'clicking an equation', () => {
			it( 'should show the UI when an equation is selected', () => {
				const spy = sinon.spy( mathUIFeature, '_showUI' );
				setModelData( editor.model,
					'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
				);

				editor.editing.view.document.fire( 'click', { preventDefault() {}, stopPropagation() {} } );

				expect( spy.calledOnce ).to.be.true;
				expect( balloon.visibleView ).to.equal( formView );
				expect( formView!.equation ).to.equal( 'x^2' );
			} );

			it( 'should not show the UI when text is selected', () => {
				const spy = sinon.spy( mathUIFeature, '_showUI' );
				setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );

				editor.editing.view.document.fire( 'click', { preventDefault() {}, stopPropagation() {} } );

				expect( spy.called ).to.be.false;
			} );
		} );

		describe( 'math form view', () => {
			it( 'should mark the editor UI as focused when the #formView is focused', () => {
				mathUIFeature._showUI();
				expect( balloon.visibleView ).to.equal( formView );

				editor.ui.focusTracker.isFocused = false;
				formView!.element!.dispatchEvent( new Event( 'focus' ) );

				expect( editor.ui.focusTracker.isFocused ).to.be.true;
			} );

			describe( 'binding', () => {
				beforeEach( () => {
					setModelData( editor.model, '<paragraph>f[o]o</paragraph>' );
				} );

				it( 'should bind mainFormView.mathInputView#value to math command value', () => {
					const command = editor.commands.get( 'math' );

					expect( formView!.mathInputView.value ).to.null;

					command!.value = 'x^2';
					expect( formView!.mathInputView.value ).to.equal( 'x^2' );
				} );

				it( 'should execute math command on mainFormView#submit event', () => {
					const executeSpy = sinon.spy( editor, 'execute' );

					formView!.equation = 'x^2';
					expect( formView!.mathInputView.fieldView.element!.value ).to.equal( 'x^2' );
					expect( formView!.saveButtonView.isEnabled ).to.be.true;

					formView!.fire( 'submit' );

					expect( executeSpy.calledOnce ).to.be.true;
					expect( executeSpy.calledWith( 'math', 'x^2' ) ).to.be.true;
				} );

				it( 'should hide the balloon on mainFormView#cancel if math command does not have a value', () => {
					mathUIFeature._showUI();
					formView!.fire( 'cancel' );

					expect( balloon.visibleView ).to.be.null;
				} );

				it( 'should hide the balloon after Esc key press if math command does not have a value', () => {
					const keyEvtData = {
						altKey: false,
						shiftKey: false,
						metaKey: false,
						ctrlKey: false,
						keyCode: keyCodes.esc,
						preventDefault: sinon.spy(),
						stopPropagation: sinon.spy()
					};

					mathUIFeature._showUI();

					formView!.keystrokes.press( keyEvtData );

					expect( balloon.visibleView ).to.be.null;
				} );

				it( 'should remove the form and keep the equation selected on mainFormView#cancel if math command has a value', () => {
					setModelData( editor.model,
						'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
					);
					mathUIFeature._showUI();
					formView!.fire( 'cancel' );

					expect( balloon.hasView( formView! ) ).to.be.false;
					expect( editor.model.document.selection.getSelectedElement()!.name ).to.equal( 'mathtex-inline' );
				} );

				it( 'should update the selected equation on mainFormView#submit', () => {
					setModelData( editor.model,
						'<paragraph>[<mathtex-inline display="false" equation="x^2" type="span"></mathtex-inline>]</paragraph>'
					);
					mathUIFeature._showUI();

					formView!.equation = 'y^2';
					formView!.fire( 'submit' );

					expect( getModelData( editor.model ) ).to.equal(
						'<paragraph><mathtex-inline display="false" equation="y^2" type="span"></mathtex-inline>[]</paragraph>'
					);
					expect( balloon.hasView( formView! ) ).to.be.false;
				} );

				it( 'should blur math input element before hiding the view', () => {
					mathUIFeature._showUI();

					const focusSpy = sinon.spy( formView!.saveButtonView, 'focus' );
					const removeSpy = sinon.spy( balloon, 'remove' );

					formView!.fire( 'cancel' );

					expect( focusSpy.calledBefore( removeSpy ) ).to.equal( true );
				} );
			} );
		} );
	} );
} );
