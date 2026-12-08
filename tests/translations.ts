import { describe, it, expect } from 'vitest';
import { ClassicEditor, Paragraph, type ButtonView } from 'ckeditor5';
import MathUI from '../src/mathui.js';

type Dictionary = Record<string, string>;

const sources = import.meta.glob<string>( '../src/**/*.ts', { query: '?raw', import: 'default', eager: true } );
const contexts = Object.values( import.meta.glob<Dictionary>( '../lang/contexts.json', { import: 'default', eager: true } ) )[ 0 ]!;
const translations = Object.fromEntries(
	Object.entries( import.meta.glob<Dictionary>( '../lang/translations/*.json', { import: 'default', eager: true } ) )
		.map( ( [ path, dictionary ] ) => [ path.match( /([\w-]+)\.json$/ )![ 1 ]!, dictionary ] )
);

// Messages that CKEditor 5's own translations contain, so the plugin does not translate them.
const ckeditorMessages = [ 'Save', 'Cancel' ];

function getPluginMessages() {
	const messages = new Set<string>();

	for ( const source of Object.values( sources ) ) {
		for ( const match of source.matchAll( /\bt\( '([^']+)' \)/g ) ) {
			messages.add( match[ 1 ]! );
		}
	}

	return [ ...messages ].filter( message => !ckeditorMessages.includes( message ) ).sort();
}

describe( 'Translations', () => {
	it( 'describe every message of the plugin in lang/contexts.json', () => {
		expect( getPluginMessages() ).to.have.length.above( 0 );
		expect( Object.keys( contexts ).sort() ).to.deep.equal( getPluginMessages() );
	} );

	it( 'exist for some languages', () => {
		expect( Object.keys( translations ) ).to.include.members( [ 'de', 'fi', 'fr', 'vi' ] );
	} );

	for ( const [ language, dictionary ] of Object.entries( translations ) ) {
		it( `translate every message of the plugin to "${ language }"`, () => {
			expect( Object.keys( dictionary ).sort() ).to.deep.equal( getPluginMessages() );

			for ( const translation of Object.values( dictionary ) ) {
				expect( translation.trim() ).to.not.equal( '' );
			}
		} );
	}

	it( 'translate the user interface of the editor', async () => {
		const element = document.createElement( 'div' );
		document.body.appendChild( element );

		const editor = await ClassicEditor.create( element, {
			licenseKey: 'GPL',
			plugins: [ MathUI, Paragraph ],
			language: 'fi',
			// Like `dist/translations/fi.js`, built from `lang/translations/fi.json`.
			translations: [ { fi: { dictionary: translations.fi! } } ]
		} );

		try {
			const button = editor.ui.componentFactory.create( 'math' ) as ButtonView;
			const formView = editor.plugins.get( MathUI ).formView!;
			formView.render();

			expect( button.label ).to.equal( 'Lisää kaava' );
			expect( formView.displayButtonView.label ).to.equal( 'Erillinen kaava' );
			expect( formView.mathInputView.fieldView.element!.getAttribute( 'aria-label' ) ).to.equal( 'Kaava TeX-muodossa' );
		} finally {
			element.remove();
			await editor.destroy();
		}
	} );
} );
