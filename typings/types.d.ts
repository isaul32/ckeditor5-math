declare module '*.svg' {
	const content: string;
	export default content;
}

// Version of the `mathjax` package, defined by Vite in the demos (see `vite.config.ts`).
declare const __MATHJAX_VERSION__: string;
