/**
 * Builds the translations of the plugin from `lang/translations/<language>.json` to `dist/translations`, in the
 * same formats as CKEditor 5 itself:
 *
 * - `<language>.js` – an ES module for the npm build, passed to the `translations` editor option,
 * - `<language>.umd.js` – a script for the browser (CDN) build, which adds the translations to `window.CKEDITOR_TRANSLATIONS`,
 * - `<language>.d.ts` – the type definition of the ES module.
 *
 * "Save" and "Cancel" are not translated here, because CKEditor 5's own translations already contain them.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const root = resolve( import.meta.dirname, '..' );
const sourceDir = resolve( root, 'lang/translations' );
const outputDir = resolve( root, 'dist/translations' );

mkdirSync( outputDir, { recursive: true } );

const languages = readdirSync( sourceDir )
	.filter( file => file.endsWith( '.json' ) )
	.map( file => basename( file, '.json' ) );

for ( const language of languages ) {
	const dictionary = JSON.parse( readFileSync( resolve( sourceDir, `${ language }.json` ), 'utf8' ) );
	const translations = JSON.stringify( { [ language ]: { dictionary } } );
	const languageKey = JSON.stringify( language );

	writeFileSync( resolve( outputDir, `${ language }.js` ), `export default ${ translations };\n` );

	writeFileSync( resolve( outputDir, `${ language }.umd.js` ), [
		'( e => {',
		`const { [ ${ languageKey } ]: { dictionary } } = ${ translations };`,
		`e[ ${ languageKey } ] ||= { dictionary: {}, getPluralForm: null };`,
		`e[ ${ languageKey } ].dictionary = Object.assign( e[ ${ languageKey } ].dictionary, dictionary );`,
		'} )( window.CKEDITOR_TRANSLATIONS ||= {} );',
		''
	].join( '\n' ) );

	writeFileSync( resolve( outputDir, `${ language }.d.ts` ), [
		'import type { Translations } from \'ckeditor5\';',
		'declare const translations: Translations;',
		'export default translations;',
		''
	].join( '\n' ) );
}

console.log( `Built the translations to dist/translations: ${ languages.join( ', ' ) }.` );
