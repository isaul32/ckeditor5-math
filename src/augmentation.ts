import type { KatexOptions } from './typings-external.js';
import type { MathEngine } from './utils.js';
import type {
	Math,
	AutoformatMath,
	AutoMath,
	MathEditing,
	MathUI,
	MathCommand,
	MathMarkdown
} from './index.js';

declare module '@ckeditor/ckeditor5-core' {
	interface EditorConfig {
		math?: {
			engine?: MathEngine | undefined;
			lazyLoad?: undefined | ( () => Promise<void> );
			outputType?: 'script' | 'span' | undefined;
			className?: string | undefined;
			forceOutputType?: boolean | undefined;
			enablePreview?: boolean | undefined;
			previewClassName?: Array<string> | undefined;
			popupClassName?: Array<string> | undefined;
			katexRenderOptions?: Partial<KatexOptions> | undefined;
		};
	}

	interface PluginsMap {
		[ Math.pluginName ]: Math;
		[ AutoformatMath.pluginName ]: AutoformatMath;
		[ AutoMath.pluginName ]: AutoMath;
		[ MathEditing.pluginName ]: MathEditing;
		[ MathUI.pluginName ]: MathUI;
		[ MathMarkdown.pluginName ]: MathMarkdown;
	}

	interface CommandsMap {
		math: MathCommand;
	}
}
