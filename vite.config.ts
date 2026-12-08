import { readFileSync } from 'node:fs';
import { resolve, isAbsolute, extname } from 'node:path';
import { defineConfig, mergeConfig, type ViteUserConfig } from 'vitest/config';
import svg from 'vite-plugin-svgo';
import { playwright } from '@vitest/browser-playwright';
import pkgJson from './package.json' with { type: 'json' };

/**
 * This configuration uses Vite's "mode" to differentiate between builds. By default only the shared
 * configuration is used (development server and Vitest). With "--mode npm" the configuration for the
 * npm (ESM) build is merged in, with "--mode browser" the configuration for the browser bundles, and with
 * "--mode demos" the configuration of the demo site published on GitHub Pages.
 */
export default defineConfig( ( { mode } ) => {
	const entry = resolve( import.meta.dirname, 'src/index.ts' );

	function externals( externalPackages: Record<string, string> ): ( id: string ) => boolean {
		const externalNames = Object.keys( externalPackages );
		const extensions = [ '.ts', '.mts', '.mjs', '.js', '.json', '.node' ];

		return ( id: string ) => {
			// Bundle relative and absolute imports.
			if ( id.startsWith( '.' ) || isAbsolute( id ) ) {
				return false;
			}

			// Don't bundle imports that exactly match the `external` list.
			if ( externalNames.includes( id ) ) {
				return true;
			}

			const packageName = id
				.split( '/' )
				.slice( 0, id.startsWith( '@' ) ? 2 : 1 )
				.join( '/' );

			const extension = extname( id );

			// Don't bundle, unless the import has a non-JS or non-TS file extension (for example `.css`).
			return externalNames.includes( packageName ) && ( !extension || extensions.includes( extension ) );
		};
	}

	/**
	 * Configuration shared between all builds.
	 */
	const sharedConfig: ViteUserConfig = {
		root: resolve( import.meta.dirname, 'sample' ),
		plugins: [
			svg()
		],

		build: {
			emptyOutDir: false,
			target: 'es2023'
		},

		test: {
			root: resolve( import.meta.dirname ),
			include: [
				'tests/**/*.[jt]s'
			],
			browser: {
				enabled: true,
				instances: [
					{ browser: 'chromium' }
				],
				provider: playwright(),
				headless: true,
				ui: false
			},
			coverage: {
				provider: 'v8',
				include: [ 'src/**' ],
				exclude: [ 'src/augmentation.ts', 'src/typings-external.ts' ],
				reporter: [ 'text', 'html' ]
			},
			globals: true,
			watch: false
		}
	};

	/**
	 * Settings specific to the npm build (ESM).
	 */
	const npmConfig: ViteUserConfig = {
		build: {
			minify: false,
			outDir: resolve( import.meta.dirname, 'dist' ),
			lib: {
				entry,
				formats: [ 'es' ],
				cssFileName: 'index',
				fileName: ( format: string, name: string ) => name + '.js'
			},
			rolldownOptions: {
				external: externals( pkgJson.peerDependencies )
			}
		}
	};

	/**
	 * Settings specific to the browser builds (ESM and UMD).
	 */
	const browserConfig: ViteUserConfig = {
		build: {
			minify: true,
			outDir: resolve( import.meta.dirname, 'dist/browser' ),
			lib: {
				entry,
				name: 'CKEDITOR_MATH',
				formats: [ 'es', 'umd' ],
				cssFileName: 'index',
				fileName: ( format: string, name: string ) => name + '.' + format + '.js'
			},
			rolldownOptions: {
				external: externals( pkgJson.peerDependencies ),
				output: {
					codeSplitting: false,
					globals: {
						'ckeditor5': 'CKEDITOR'
					}
				}
			}
		}
	};

	/**
	 * Settings of the demo site (`demos/`), which is published on GitHub Pages.
	 */
	const demosRoot = resolve( import.meta.dirname, 'demos' );
	const mathJaxPackage = JSON.parse(
		readFileSync( resolve( import.meta.dirname, 'node_modules/mathjax/package.json' ), 'utf8' )
	) as { version: string };

	const demosConfig: ViteUserConfig = {
		root: demosRoot,
		// Relative URLs, so that the site works in any subdirectory (e.g. https://<user>.github.io/<repo>/).
		base: './',
		define: {
			// The demos load the same MathJax version from a CDN as the tests use.
			__MATHJAX_VERSION__: JSON.stringify( mathJaxPackage.version )
		},
		build: {
			outDir: resolve( import.meta.dirname, 'dist-demos' ),
			emptyOutDir: true,
			// CKEditor 5 alone is larger than the default limit.
			chunkSizeWarningLimit: 2000,
			rolldownOptions: {
				input: {
					'index': resolve( demosRoot, 'index.html' ),
					'classic-katex': resolve( demosRoot, 'classic-katex/index.html' ),
					'classic-mathjax': resolve( demosRoot, 'classic-mathjax/index.html' ),
					'balloon-block-katex': resolve( demosRoot, 'balloon-block-katex/index.html' ),
					'markdown-katex': resolve( demosRoot, 'markdown-katex/index.html' )
				}
			}
		}
	};

	const BUILD_SETTINGS: Record<string, ViteUserConfig> = {
		npm: npmConfig,
		browser: browserConfig,
		demos: demosConfig
	};

	return mergeConfig(
		sharedConfig,
		BUILD_SETTINGS[ mode ] || {}
	);
} );
