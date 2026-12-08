import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
	ClassicEditor,
	Paragraph,
	Undo,
	global,
	_getModelData as getModelData,
	_setModelData as setModelData
} from 'ckeditor5';
import MathEditing from '../src/mathediting.js';
import type MathCommand from '../src/mathcommand.js';

describe( 'MathCommand', () => {
	let editorElement: HTMLDivElement;
	let editor: ClassicEditor;
	let command: MathCommand;

	beforeEach( async () => {
		editorElement = global.document.createElement( 'div' );
		global.document.body.appendChild( editorElement );

		editor = await ClassicEditor.create( editorElement, {
			licenseKey: 'GPL',
			plugins: [ MathEditing, Paragraph, Undo ],
			math: {
				engine: () => {}
			}
		} );

		// Another inline object, to check that the command is disabled when it is selected.
		editor.model.schema.register( 'otherObject', { allowWhere: '$text', isInline: true, isObject: true } );
		editor.conversion.elementToElement( { model: 'otherObject', view: 'other-object' } );

		command = editor.commands.get( 'math' )!;
	} );

	afterEach( async () => {
		editorElement.remove();
		await editor.destroy();
	} );

	describe( 'execute()', () => {
		it( 'inserts an inline equation at the selection', () => {
			setModelData( editor.model, '<paragraph>Foo[]bar</paragraph>' );

			command.execute( 'x^2', false );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph>Foo<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>[]bar</paragraph>'
			);
		} );

		it( 'inserts a display equation and splits the paragraph', () => {
			setModelData( editor.model, '<paragraph>Foo[]bar</paragraph>' );

			command.execute( 'x^2', true );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph>Foo</paragraph>' +
				'[<mathtex-display display="true" equation="x^2" type="script"></mathtex-display>]' +
				'<paragraph>bar</paragraph>'
			);
		} );

		it( 'inserts a new equation with the given output type', () => {
			setModelData( editor.model, '<paragraph>[]</paragraph>' );

			command.execute( 'x^2', false, 'span' );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph><mathtex-inline display="false" equation="x^2" type="span"></mathtex-inline>[]</paragraph>'
			);
		} );

		it( 'replaces the selected equation and keeps its output type', () => {
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="a" type="span"></mathtex-inline>]</paragraph>'
			);

			command.execute( 'b', false, 'script' );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph><mathtex-inline display="false" equation="b" type="span"></mathtex-inline>[]</paragraph>'
			);
		} );

		it( 'replaces the selected equation with the given output type when it is forced', () => {
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="a" type="span"></mathtex-inline>]</paragraph>'
			);

			command.execute( 'b', false, 'script', true );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph><mathtex-inline display="false" equation="b" type="script"></mathtex-inline>[]</paragraph>'
			);
		} );

		it( 'changes a selected inline equation to a display equation', () => {
			setModelData( editor.model,
				'<paragraph>Foo[<mathtex-inline display="false" equation="a" type="script"></mathtex-inline>]bar</paragraph>'
			);

			command.execute( 'a', true );

			expect( getModelData( editor.model ) ).to.equal(
				'<paragraph>Foo</paragraph>' +
				'[<mathtex-display display="true" equation="a" type="script"></mathtex-display>]' +
				'<paragraph>bar</paragraph>'
			);
		} );

		it( 'can be undone in one step', () => {
			setModelData( editor.model, '<paragraph>Foo[]</paragraph>' );

			editor.execute( 'math', 'x^2' );
			editor.execute( 'undo' );

			expect( getModelData( editor.model ) ).to.equal( '<paragraph>Foo[]</paragraph>' );
		} );
	} );

	describe( 'refresh()', () => {
		it( 'is enabled and has no value for a text selection', () => {
			setModelData( editor.model, '<paragraph>F[oo]</paragraph>' );

			expect( command.isEnabled ).to.be.true;
			expect( command.value ).to.be.null;
			expect( command.display ).to.be.false;
		} );

		it( 'takes the value and the display mode from a selected inline equation', () => {
			setModelData( editor.model,
				'<paragraph>[<mathtex-inline display="false" equation="x^2" type="script"></mathtex-inline>]</paragraph>'
			);

			expect( command.isEnabled ).to.be.true;
			expect( command.value ).to.equal( 'x^2' );
			expect( command.display ).to.be.false;
		} );

		it( 'takes the value and the display mode from a selected display equation', () => {
			setModelData( editor.model, '[<mathtex-display display="true" equation="y" type="script"></mathtex-display>]' );

			expect( command.value ).to.equal( 'y' );
			expect( command.display ).to.be.true;
		} );

		it( 'is disabled when another object is selected', () => {
			setModelData( editor.model, '<paragraph>[<otherObject></otherObject>]</paragraph>' );

			expect( command.isEnabled ).to.be.false;
			expect( command.value ).to.be.null;
		} );
	} );
} );
