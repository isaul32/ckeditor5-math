import globals from 'globals';
import { defineConfig } from 'eslint/config';
import eslintConfigCKEditor5 from 'eslint-config-ckeditor5';
import eslintPluginCKEditor5Rules from 'eslint-plugin-ckeditor5-rules';

export default defineConfig( [
	eslintConfigCKEditor5,
	{
		name: 'Ignored files config',
		ignores: [
			'dist/**',
			'dist-demos/**',
			'coverage/**'
		]
	},
	{
		name: 'Base config',
		languageOptions: {
			ecmaVersion: 'latest',
			sourceType: 'module',
			globals: {
				...globals.browser
			}
		},
		linterOptions: {
			reportUnusedInlineConfigs: 'error',
			reportUnusedDisableDirectives: 'error'
		},
		plugins: {
			'ckeditor5-rules': eslintPluginCKEditor5Rules
		},
		rules: {
			// Allow `void promise` to explicitly mark intentionally floating promises.
			'no-void': [ 'error', { allowAsStatement: true } ],

			// As required by the ECMAScript (ESM) standard, all imports must include a file extension.
			'ckeditor5-rules/require-file-extensions-in-imports': [ 'error', {
				extensions: [ '.ts', '.js', '.json' ]
			} ]
		}
	},
	{
		// The rules for the CSS shipped with CKEditor 5 packages do not apply to the demo site.
		name: 'Demo site CSS config',
		files: [ 'demos/**/*.css' ],
		rules: {
			'css/prefer-logical-properties': 'off',
			'css/use-baseline': 'off',
			'ckeditor5-rules/no-disallowed-color-formats': 'off'
		}
	},
	{
		name: 'Node.js scripts config',
		files: [ 'scripts/**' ],
		languageOptions: {
			globals: {
				...globals.node
			}
		}
	}
] );
