import { View, type Locale } from 'ckeditor5';
import type { KatexOptions } from '../typings-external.js';
import { renderEquation, type MathEngine } from '../utils.js';

export default class MathView extends View {
	public value: string;
	public display: boolean;
	public katexRenderOptions: KatexOptions;
	public engine: MathEngine;
	public lazyLoad: undefined | ( () => Promise<void> );

	constructor(
		engine: MathEngine,
		lazyLoad: undefined | ( () => Promise<void> ),
		locale: Locale,
		previewClassName: Array<string>,
		katexRenderOptions: KatexOptions
	) {
		super( locale );

		this.engine = engine;
		this.lazyLoad = lazyLoad;
		this.katexRenderOptions = katexRenderOptions;

		this.set( 'value', '' );
		this.value = '';
		this.set( 'display', false );
		this.display = false;

		this.on( 'change', () => {
			if ( this.isRendered ) {
				this.updateMath();
			}
		} );

		this.setTemplate( {
			tag: 'div',
			attributes: {
				class: [
					'ck',
					'ck-math-preview',
					// The `.ck-reset_all` styles of the editor UI break the rendered equation, so exclude the preview from them.
					'ck-reset_all-excluded',
					...previewClassName
				]
			}
		} );
	}

	public updateMath(): void {
		if ( this.element ) {
			void renderEquation(
				this.value,
				this.element,
				this.engine,
				this.lazyLoad,
				this.display,
				true,
				this.katexRenderOptions
			);
		}
	}

	public override render(): void {
		super.render();
		this.updateMath();
	}
}
