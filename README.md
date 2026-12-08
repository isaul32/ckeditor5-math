# CKEditor 5 mathematical feature &middot; [![GitHub license](https://img.shields.io/badge/license-ISC-blue.svg)](https://github.com/isaul32/ckeditor5-math/blob/master/LICENSE) [![npm version](https://img.shields.io/npm/v/@isaul32/ckeditor5-math.svg?style=flat)](https://www.npmjs.com/package/@isaul32/ckeditor5-math)

ckeditor5-math is a TeX-based mathematical plugin for CKEditor 5. You can use it to insert, edit, and view mathematical equations and formulas. This plugin supports [MathJax], [KaTeX] and custom typesetting engines.

[mathjax]: https://www.mathjax.org/
[katex]: https://katex.org/

## Table of contents

-   [Features](#features)
-   [Demos](#demos)
-   [Screenshots](#screenshots)
-   [Requirements](#requirements)
-   [Installation](#installation)
    -   [npm (recommended)](#npm-recommended)
    -   [CDN / browser build](#cdn--browser-build)
-   [Migrating from 43.x and older](#migrating-from-43x-and-older)
-   [Configuration & Usage](#configuration--usage)
    -   [Plugin options](#plugin-options)
    -   [Available typesetting engines](#available-typesetting-engines)
    -   [Supported input and output formats](#supported-input-and-output-formats)
    -   [Translations](#translations)
-   [Paste support](#paste-support)
    -   [From plain text](#from-plain-text)
-   [Autoformat support](#autoformat-support)
-   [Markdown support](#markdown-support)
-   [Development](#development)

## Features

-   Written in TypeScript, ships compiled ES modules with type definitions
-   Supports the CKEditor 5 [new installation methods](https://ckeditor.com/docs/ckeditor5/latest/updating/nim-migration/migration-to-new-installation-methods.html) (npm and CDN)
-   TeX syntax
-   Inline and display equations
-   Multiline equation input that grows with the equation (Enter saves, Shift+Enter adds a new line)
-   Preview view
-   Multiple typesetting engines (MathJax 2/3/4, KaTeX, custom)
-   Multiple input and output formats
-   Paste support
    -   from plain text
-   Autoformat support
-   Markdown support (`$...$` and `$$...$$`)
-   Translations to 13 languages

## Demos

The demos are built from the latest source code and published on [GitHub Pages](https://isaul32.github.io/ckeditor5-math/):

-   [Classic editor with MathJax](https://isaul32.github.io/ckeditor5-math/classic-mathjax/)
-   [Classic editor with KaTeX](https://isaul32.github.io/ckeditor5-math/classic-katex/)
-   [Balloon block editor with KaTeX](https://isaul32.github.io/ckeditor5-math/balloon-block-katex/)
-   [Markdown editor with KaTeX](https://isaul32.github.io/ckeditor5-math/markdown-katex/)

## Screenshots

The screenshots are taken from the demos when they are published.

![Classic editor with KaTeX: editing an equation](https://isaul32.github.io/ckeditor5-math/screenshots/classic-katex.png "Classic editor with KaTeX")

![Classic editor with MathJax: editing a chemical equation](https://isaul32.github.io/ckeditor5-math/screenshots/classic-mathjax.png "Classic editor with MathJax")

![Balloon block editor with KaTeX: block toolbar](https://isaul32.github.io/ckeditor5-math/screenshots/balloon-block-katex.png "Balloon block editor with KaTeX")

## Requirements

-   CKEditor 5 **v47.0.0 or newer**, installed with the `ckeditor5` package (new installation methods).
-   A typesetting engine (MathJax or KaTeX) loaded on the page as `window.MathJax` / `window.katex`,
    or a custom `engine` function, or a `lazyLoad` callback that loads one.

`ckeditor5` is a peer dependency: the plugin always uses the editor version installed in your project.
For CKEditor 5 v43 and older (legacy installation methods, DLL builds) use version
[43.2.0](https://github.com/isaul32/ckeditor5-math/tree/v43.2.0) of this package.

## Installation

### npm (recommended)

```bash
npm install ckeditor5 @isaul32/ckeditor5-math
```

```js
import { ClassicEditor, Essentials, Paragraph, Autoformat } from 'ckeditor5';
import { Math, AutoformatMath } from '@isaul32/ckeditor5-math';

import 'ckeditor5/ckeditor5.css';
import '@isaul32/ckeditor5-math/index.css';

ClassicEditor.create( document.querySelector( '#editor' ), {
	licenseKey: 'GPL', // Or your commercial license key.
	plugins: [ Essentials, Paragraph, Autoformat, Math, AutoformatMath ],
	toolbar: [ 'math', '|', 'undo', 'redo' ],
	math: {
		engine: 'katex'
	}
} );
```

### CDN / browser build

The package also ships browser builds in `dist/browser/` (`index.es.js`, `index.umd.js` and `index.css`).
They expect CKEditor 5 to be available as the `ckeditor5` module (ESM) or the `CKEDITOR` global (UMD).
The UMD build exposes the plugins as the `CKEDITOR_MATH` global.

```html
<link rel="stylesheet" href="https://cdn.ckeditor.com/ckeditor5/49.2.0/ckeditor5.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@isaul32/ckeditor5-math/dist/browser/index.css">

<script type="importmap">
{
	"imports": {
		"ckeditor5": "https://cdn.ckeditor.com/ckeditor5/49.2.0/ckeditor5.js",
		"@isaul32/ckeditor5-math": "https://cdn.jsdelivr.net/npm/@isaul32/ckeditor5-math/dist/browser/index.es.js"
	}
}
</script>
<script type="module">
	import { ClassicEditor, Essentials, Paragraph } from 'ckeditor5';
	import { Math } from '@isaul32/ckeditor5-math';

	ClassicEditor.create( document.querySelector( '#editor' ), {
		licenseKey: 'GPL',
		plugins: [ Essentials, Paragraph, Math ],
		toolbar: [ 'math' ]
	} );
</script>
```

## Migrating from 43.x and older

-   Import from the package entry point instead of `src/` files:

    ```diff
    - import Math from '@isaul32/ckeditor5-math/src/math';
    - import AutoformatMath from '@isaul32/ckeditor5-math/src/autoformatmath';
    + import { Math, AutoformatMath } from '@isaul32/ckeditor5-math';
    ```

-   Import the stylesheet: `import '@isaul32/ckeditor5-math/index.css';`
    (it is no longer injected automatically, and the Lark theme files are no longer needed).
-   The DLL build (`build/math.js`) has been removed. Use the npm package or the browser build instead.
-   Predefined builds (`@ckeditor/ckeditor5-build-*`) are not supported, as CKEditor 5 has discontinued them.

## Configuration & Usage

### Plugin options

```js
ClassicEditor.create( element, {
	// ...
	math: {
		engine: 'mathjax', // or katex or function. E.g. (equation, element, display, preview) => { ... }
		lazyLoad: undefined, // async () => { ... }, called once before rendering first equation if engine doesn't exist. After resolving promise, plugin renders equations.
		outputType: 'script', // or span
		className: 'math-tex', // class name to use with span output type, change e.g. MathJax processClass (v2) / processHtmlClass (v3) is set
		forceOutputType: false, // forces output to use outputType
		enablePreview: true, // Enable preview view
		previewClassName: [], // Class names to add to previews
		popupClassName: [], // Class names to add to math popup balloon
		katexRenderOptions: {}  // KaTeX only options for katex.render(ToString)
	}
} );
```

### Available typesetting engines

**MathJax**

-   Supports **2.7**
-   Supports **3.x** and **4.x** (**CHTML** and **SVG** output, using `tex2chtmlPromise` / `tex2svgPromise`)

[<img src="https://www.mathjax.org/badge/badge-square.svg" width="130" alt="KaTeX">](https://www.mathjax.org/)

**KaTeX**

-   Tested with version **0.19**

[<img src="https://katex.org/img/katex-logo-black.svg" width="130" alt="KaTeX">](https://katex.org/)

-   `katexRenderOptions` - pass [options](https://katex.org/docs/options.html).

    ```js
    const editorConfig = {
    	// ...
    	math: {
    		engine: 'katex',
    		katexRenderOptions: {
    			macros: {
    				"\\neq": "\\mathrel{\\char`≠}",
    			},
    		},
    	}
    }
    ```

**Custom typesetting**

Custom typesetting is possible to implement with engine config. For example, custom typesetting feature can be used when use back end rendering.

```js
const editorConfig = {
	// ...
	math: {
		engine: ( equation, element, display, preview ) => {
			// ...
		}
	}
}
```

-   **equation** is equation in TeX format without delimiters.
-   **element** is DOM element reserved for rendering.
-   **display** is boolean. Typesetting should be inline when false.
-   **preview** is boolean. True when the equation is rendered to the preview of the equation form.

### Supported input and output formats

Supported input and output formats are:

```html
<!-- MathJax style http://docs.mathjax.org/en/v2.7-latest/advanced/model.html#how-mathematics-is-stored-in-the-page -->
<script type="math/tex">\sqrt{\frac{a}{b}}</script>
<script type="math/tex; mode=display">\sqrt{\frac{a}{b}}</script>

<!-- CKEditor 4 style https://ckeditor.com/docs/ckeditor4/latest/features/mathjax.html -->
<span class="math-tex">\( \sqrt{\frac{a}{b}} \)</span>
<span class="math-tex">\[ \sqrt{\frac{a}{b}} \]</span>
```

### Translations

The user interface of the plugin is translated to Chinese (Simplified), Dutch, Finnish, French, German, Italian, Japanese,
Polish, Portuguese (Brazilian), Russian, Spanish, Swedish and Vietnamese. Load the translations of the plugin together with
the ones of CKEditor 5:

```js
import { ClassicEditor } from 'ckeditor5';
import { Math } from '@isaul32/ckeditor5-math';
import coreTranslations from 'ckeditor5/translations/fi.js';
import mathTranslations from '@isaul32/ckeditor5-math/translations/fi.js';

ClassicEditor.create( element, {
	language: 'fi',
	translations: [ coreTranslations, mathTranslations ],
	// ...
} );
```

With the browser build, import `https://cdn.jsdelivr.net/npm/@isaul32/ckeditor5-math/dist/translations/fi.js` the same way,
or load `fi.umd.js` from the same folder with a `<script>` tag together with CKEditor 5's own `translations/fi.umd.js`.

To add or fix a translation, edit `lang/translations/<language>.json`. `lang/contexts.json` describes where each text is used.

### Paste support

#### From plain text

Paste TeX equations with **delimiters**. For example:

```latex
\[ x=\frac{-b\pm\sqrt{b^2-4ac}}{2a} \]
```

or

```latex
\( x=\frac{-b\pm\sqrt{b^2-4ac}}{2a} \)
```

### Autoformat support

#### Inline mode

Ctrl+M can be used to add easily math formulas in inline mode.

#### Display mode

Autoformat for math can be used to add formula in display mode on a new line by adding `\[` or `$$`. This feature requires additional autoformat plugin to be added.

Add the `AutoformatMath` plugin (it requires the `Autoformat` plugin from `ckeditor5`):

```js
import { Autoformat } from 'ckeditor5';
import { Math, AutoformatMath } from '@isaul32/ckeditor5-math';

ClassicEditor.create( element, {
	plugins: [ /* ... */ Autoformat, Math, AutoformatMath ]
} );
```

## Markdown support

With the [Markdown](https://ckeditor.com/docs/ckeditor5/latest/features/markdown.html) plugin of CKEditor 5, the editor
loads and saves Markdown instead of HTML. Add the `MathMarkdown` plugin to load and save the equations too:

```js
import { ClassicEditor, Markdown } from 'ckeditor5';
import { Math, MathMarkdown } from '@isaul32/ckeditor5-math';

ClassicEditor.create( element, {
	plugins: [ Markdown, /* ... */ Math, MathMarkdown ]
} );
```

Equations are written in the syntax of Pandoc, GitHub and many other Markdown tools:

```markdown
The solutions of $ax^2+bx+c=0$ are $x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}$.

$$
\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
$$
```

-   An inline equation is `$...$` on one line. The opening `$` must not be followed by a space, and the closing `$` must
    not follow a space or be followed by a digit, so `it costs $5 or $10` is not an equation.
-   A display equation is `$$...$$`. The editor saves it on lines of its own, also in block quotes.
-   The TeX of an equation is not processed as Markdown, so `_`, `*` and `\` stay as they are.
-   Dollar signs in code spans and fenced code blocks are not equations. Other dollar signs that are not equations are
    saved as `\$`.

Known limitations:

-   Display equations can't be in list items, as in HTML. A display equation in a list item is moved out of the list.
-   Indented code blocks are not detected, so use fenced code blocks for code with dollar signs.
-   Pasting Markdown with the `PasteFromMarkdownExperimental` plugin doesn't convert the equations.

## Development

Contributions, improvements and bug fixes are welcome. To aid in this, try out
our developer environment w/ live reload support and [CKEditor 5 inspector].

![Development environment](https://isaul32.github.io/ckeditor5-math/screenshots/development-environment.png "Screenshot of development environment")

To enter a development loop with hot reload support (Node.js 22.12 or newer; CI uses the version in `.nvmrc`):

```bash
git clone https://github.com/isaul32/ckeditor5-math.git
cd ckeditor5-math
npm install
npm start
```

Other useful scripts:

-   `npm test` – runs the tests in a headless Chromium (Vitest browser mode). Run `npx playwright install chromium` once first.
-   `npm run test:update-screenshots` – regenerates the reference screenshots of the visual tests
    (`tests/visual.ts`) after an intentional visual change. Screenshots are platform specific: the Linux ones
    used by CI are regenerated with the manually run "Update screenshots" GitHub workflow, which opens a pull request with them.
-   `npm run lint` and `npm run typecheck` – static checks.
-   `npm run test:coverage` – runs the tests and writes a coverage report to `coverage/`.
-   `npm run build` – builds the `dist/` folder (ES module, type definitions, CSS and browser builds).
-   `npm run demos` – serves the demo site (`demos/`) with hot reload. `npm run build:demos` builds it to
    `dist-demos/`, and `npm run screenshots` then takes the README screenshots from the built site to
    `dist-demos/screenshots/`. The "Demos" GitHub workflow does both and publishes the site on GitHub Pages
    on every push to `master`.

[ckeditor 5 inspector]: https://ckeditor.com/docs/ckeditor5/latest/framework/guides/development-tools.html#ckeditor-5-inspector
