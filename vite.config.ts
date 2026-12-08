import { resolve, isAbsolute, extname } from 'node:path';
import { defineConfig, mergeConfig, type ViteUserConfig } from 'vitest/config';
import svg from 'vite-plugin-svgo';
import { playwright } from '@vitest/browser-playwright';
import pkgJson from './package.json' with { type: 'json' };

/**
 * This configuration uses Vite's "mode" to differentiate between builds. By default only the shared
 * configuration is used (development server and Vitest). With "--mode npm" the configuration for the
 * npm (ESM) build is merged in, and with "--mode browser" the configuration for the browser bundles.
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

	const BUILD_SETTINGS: Record<string, ViteUserConfig> = {
		npm: npmConfig,
		browser: browserConfig
	};

	return mergeConfig(
		sharedConfig,
		BUILD_SETTINGS[ mode ] || {}
	);
} );
