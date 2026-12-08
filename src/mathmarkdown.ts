import {
	Plugin,
	logWarning,
	uid,
	ViewUpcastWriter,
	type DataProcessor,
	type MatcherPattern,
	type ViewDocument,
	type ViewDocumentFragment,
	type ViewElement,
	type ViewNode,
	type ViewText
} from 'ckeditor5';
import MathEditing from './mathediting.js';
import { extractDelimiters } from './utils.js';

/**
 * Adds equations to the Markdown data of the {@link module:markdown-gfm/markdown~Markdown `Markdown`} plugin:
 * inline equations as `$...$` and display equations as `$$...$$`.
 *
 * ```ts
 * ClassicEditor.create( element, {
 * 	plugins: [ Markdown, Math, MathMarkdown, ... ]
 * } );
 * ```
 */
export default class MathMarkdown extends Plugin {
	public static get requires() {
		return [ MathEditing ] as const;
	}

	public static get pluginName() {
		return 'MathMarkdown' as const;
	}

	public init(): void {
		const editor = this.editor;

		// The `Markdown` plugin sets its data processor in its constructor, so it is already set here.
		if ( !editor.plugins.has( 'Markdown' ) ) {
			/**
			 * The `MathMarkdown` plugin needs the `Markdown` plugin, which sets the Markdown data processor of the editor.
			 *
			 * @error math-markdown-missing-markdown-plugin
			 */
			logWarning( 'math-markdown-missing-markdown-plugin' );

			return;
		}

		editor.data.processor = new MathMarkdownDataProcessor(
			editor.data.processor,
			editor.data.viewDocument,
			editor.config.get( 'math.className' )!
		);
	}
}

interface Equation {
	equation: string;
	display: boolean;
}

interface LoadedEquation extends Equation {

	/**
	 * The Markdown of the equation, with its delimiters.
	 */
	source: string;
}

/**
 * Wraps the Markdown data processor. TeX is not valid Markdown (e.g. `\(`, `_` and `*` have meanings in Markdown),
 * so the equations do not go through the Markdown processor: they are replaced with placeholders before it and
 * the placeholders with the equations after it.
 */
export class MathMarkdownDataProcessor implements DataProcessor {
	private readonly _processor: DataProcessor;
	private readonly _viewDocument: ViewDocument;
	private readonly _className: string;

	// The placeholders contain only letters and digits, so that Markdown keeps them as they are. The unique part
	// keeps them apart from any text in the document.
	private readonly _placeholderPrefix = `ckmath${ uid() }`;
	private readonly _placeholderPattern = new RegExp( `${ this._placeholderPrefix }(n\\d+|d)x`, 'g' );

	constructor( processor: DataProcessor, viewDocument: ViewDocument, className: string ) {
		this._processor = processor;
		this._viewDocument = viewDocument;
		this._className = className;
	}

	/**
	 * Converts Markdown with equations to a view fragment.
	 */
	public toView( data: string ): ViewDocumentFragment {
		const equations: Array<LoadedEquation> = [];
		const markdown = replaceMarkdownEquations( data, ( equation, display, source ) => {
			equations.push( { equation, display, source } );

			return this._placeholder( `n${ equations.length - 1 }` );
		} );

		const viewFragment = this._processor.toView( markdown );
		this._insertEquations( viewFragment, equations );

		return viewFragment;
	}

	/**
	 * Converts a view fragment with equations to Markdown.
	 */
	public toData( viewFragment: ViewDocumentFragment ): string {
		const equations = this._replaceEquations( viewFragment );
		const markdown = this._processor.toData( viewFragment );

		return insertMarkdownEquations( markdown, this._placeholderPattern, key => {
			if ( key == 'd' ) {
				// A dollar sign in the text, escaped so that it does not start an equation.
				return { text: '\\$' };
			}

			return equations[ Number( key.slice( 1 ) ) ]!;
		} );
	}

	public registerRawContentMatcher( pattern: MatcherPattern ): void {
		this._processor.registerRawContentMatcher( pattern );
	}

	public useFillerType( type: 'default' | 'marked' ): void {
		this._processor.useFillerType( type );
	}

	/**
	 * See `MarkdownGfmDataProcessor#keepHtml()`.
	 */
	public keepHtml( element: keyof HTMLElementTagNameMap ): void {
		( this._processor as DataProcessor & { keepHtml?: ( element: string ) => void } ).keepHtml?.( element );
	}

	private _placeholder( key: string ) {
		return `${ this._placeholderPrefix }${ key }x`;
	}

	/**
	 * Replaces the placeholders in the view fragment with the elements that the math plugin converts to equations.
	 */
	private _insertEquations( viewFragment: ViewDocumentFragment, equations: Array<LoadedEquation> ) {
		if ( !equations.length ) {
			return;
		}

		const writer = new ViewUpcastWriter( this._viewDocument );

		// Dollar signs in e.g. link URLs, image descriptions and HTML code are not equations, so the placeholders
		// there are changed back to the original Markdown.
		const restoreSource = ( text: string, unescape = false ) => text.replace(
			this._placeholderPattern,
			( _placeholder, key: string ) => {
				const source = equations[ Number( key.slice( 1 ) ) ]!.source;

				// Like Markdown does in link URLs, link titles and image descriptions, remove the backslashes of
				// escaped punctuation, e.g. `\&`.
				return unescape ? source.replace( /\\([!-/:-@[-`{-~])/g, '$1' ) : source;
			}
		);

		for ( const { item } of writer.createRangeIn( viewFragment ) ) {
			if ( !item.is( 'element' ) ) {
				continue;
			}

			for ( const [ key, value ] of [ ...item.getAttributes() ] ) {
				if ( typeof value == 'string' && value.includes( this._placeholderPrefix ) ) {
					writer.setAttribute( key, restoreSource( value, true ), item );
				}
			}
		}

		for ( const textNode of findTextNodes( writer, viewFragment, this._placeholderPrefix ) ) {
			if ( isInCode( textNode ) ) {
				replaceNode( writer, textNode, writer.createText( restoreSource( textNode.data ) ) );

				continue;
			}

			const parent = textNode.parent!;
			const parts = splitByPlaceholders( textNode.data, this._placeholderPattern );
			const nodes = parts.map( part => {
				if ( typeof part == 'string' ) {
					return writer.createText( part );
				}

				const { equation, display } = equations[ Number( part.key.slice( 1 ) ) ]!;

				return writer.createElement(
					'script',
					{ type: display ? 'math/tex; mode=display' : 'math/tex' },
					writer.createText( equation )
				);
			} );

			// A display equation alone in a paragraph replaces the paragraph.
			const onlyPart = parts.length == 1 ? parts[ 0 ]! : null;
			const isDisplayEquationAlone = typeof onlyPart == 'object' && onlyPart != null &&
				equations[ Number( onlyPart.key.slice( 1 ) ) ]!.display &&
				parent.is( 'element', 'p' ) && parent.childCount == 1;
			const replaced: ViewNode = isDisplayEquationAlone ? parent as ViewElement : textNode;

			const index = replaced.index!;
			const replacedParent = replaced.parent!;

			writer.remove( replaced );
			writer.insertChild( index, nodes, replacedParent );

			for ( const node of nodes ) {
				if ( node.is( 'element', 'script' ) && node.getAttribute( 'type' ) == 'math/tex; mode=display' ) {
					removeLineBreaksAround( writer, node );
				}
			}
		}
	}

	/**
	 * Replaces the equations (in both output formats of the math plugin) in the view fragment with placeholders,
	 * and the dollar signs of the text outside of code, so that they are not read as equations again.
	 */
	private _replaceEquations( viewFragment: ViewDocumentFragment ): Array<Equation> {
		const writer = new ViewUpcastWriter( this._viewDocument );
		const equations: Array<Equation> = [];
		const elements: Array<ViewElement> = [];
		const dollarTextNodes: Array<ViewText> = [];

		for ( const { item } of writer.createRangeIn( viewFragment ) ) {
			if ( item.is( 'element' ) && this._isEquation( item ) ) {
				elements.push( item );
			} else if ( item.is( '$textProxy' ) && item.data.includes( '$' ) && !isInCode( item.textNode ) ) {
				dollarTextNodes.push( item.textNode );
			}
		}

		for ( const textNode of new Set( dollarTextNodes ) ) {
			// The text of the equations is replaced with the equations below.
			if ( textNode.parent && elements.includes( textNode.parent as ViewElement ) ) {
				continue;
			}

			replaceNode( writer, textNode, writer.createText( textNode.data.replaceAll( '$', this._placeholder( 'd' ) ) ) );
		}

		for ( const element of elements ) {
			const equation = this._getEquation( element );
			equations.push( equation );

			const placeholder = writer.createText( this._placeholder( `n${ equations.length - 1 }` ) );

			// A display equation is a block, so keep it in a paragraph of its own.
			replaceNode( writer, element, equation.display ? writer.createElement( 'p', null, placeholder ) : placeholder );
		}

		return equations;
	}

	private _isEquation( element: ViewElement ) {
		const type = element.getAttribute( 'type' );

		return ( element.name == 'script' && ( type == 'math/tex' || type == 'math/tex; mode=display' ) ) ||
			( element.name == 'span' && element.hasClass( this._className ) );
	}

	private _getEquation( element: ViewElement ): Equation {
		const child = element.getChild( 0 );
		const text = child?.is( '$text' ) ? child.data : '';

		if ( element.name == 'script' ) {
			return { equation: text.trim(), display: element.getAttribute( 'type' ) == 'math/tex; mode=display' };
		}

		return extractDelimiters( text );
	}
}

/**
 * Replaces the equations in Markdown (`$...$` and `$$...$$`) using the callback, leaving fenced code blocks,
 * code spans and escaped dollar signs (`\$`) as they are.
 *
 * Like in Pandoc, an inline equation must be on one line, its opening `$` must not be followed by a space
 * and its closing `$` must not be preceded by a space nor followed by a digit, so that e.g. "$5 and $10"
 * is not an equation.
 *
 * The callback gets the TeX of the equation, whether it is a display equation and the Markdown of the equation
 * with its delimiters.
 */
export function replaceMarkdownEquations(
	markdown: string,
	replace: ( equation: string, display: boolean, source: string ) => string
): string {
	return splitFencedCodeBlocks( markdown )
		.map( ( { text, isCode } ) => isCode ? text : replaceEquationsInText( text, replace ) )
		.join( '' );
}

function replaceEquationsInText(
	text: string,
	replace: ( equation: string, display: boolean, source: string ) => string
): string {
	let result = '';
	let index = 0;

	while ( index < text.length ) {
		const character = text[ index ]!;

		// An escaped character, e.g. `\$`.
		if ( character == '\\' ) {
			result += text.slice( index, index + 2 );
			index += 2;

			continue;
		}

		// A code span: copy it up to the closing backticks of the same length.
		if ( character == '`' ) {
			const backticks = text.slice( index ).match( /^`+/ )![ 0 ];
			const end = findCodeSpanEnd( text, backticks, index + backticks.length );
			const next = end == -1 ? index + backticks.length : end + backticks.length;

			result += text.slice( index, next );
			index = next;

			continue;
		}

		if ( text.startsWith( '$$', index ) ) {
			const end = findUnescaped( text, '$$', index + 2 );
			const equation = end == -1 ? '' : removeLinePrefixes( text.slice( index + 2, end ), getLinePrefix( text, index ) ).trim();

			if ( equation ) {
				result += replace( equation, true, text.slice( index, end + 2 ) );
				index = end + 2;
			} else {
				result += '$$';
				index += 2;
			}

			continue;
		}

		if ( character == '$' ) {
			const end = findInlineEquationEnd( text, index );

			if ( end != -1 ) {
				result += replace( text.slice( index + 1, end ), false, text.slice( index, end + 1 ) );
				index = end + 1;

				continue;
			}
		}

		result += character;
		index++;
	}

	return result;
}

// Splits Markdown to fenced code blocks and the text between them.
function splitFencedCodeBlocks( markdown: string ): Array<{ text: string; isCode: boolean }> {
	const parts: Array<{ text: string; isCode: boolean }> = [];
	const lines = markdown.split( /(?<=\n)/ );
	let text = '';
	let code = '';
	let fence: string | null = null;

	for ( const line of lines ) {
		if ( fence == null ) {
			const opening = line.match( /^ {0,3}(`{3,}|~{3,})/ );

			if ( opening ) {
				fence = opening[ 1 ]!;
				code = line;
			} else {
				text += line;
			}

			continue;
		}

		code += line;

		const closing = line.match( /^ {0,3}(`{3,}|~{3,})\s*$/ );

		if ( closing && closing[ 1 ]![ 0 ] == fence[ 0 ] && closing[ 1 ]!.length >= fence.length ) {
			parts.push( { text, isCode: false }, { text: code, isCode: true } );
			text = '';
			code = '';
			fence = null;
		}
	}

	// An unclosed code block continues to the end of the document.
	parts.push( { text, isCode: false }, { text: code, isCode: true } );

	return parts.filter( part => part.text );
}

function findCodeSpanEnd( text: string, backticks: string, from: number ): number {
	let index = text.indexOf( backticks, from );

	// The closing backticks must be exactly as many as the opening ones.
	while ( index != -1 && ( text[ index + backticks.length ] == '`' || text[ index - 1 ] == '`' ) ) {
		const longerRun = text.slice( index ).match( /^`+/ )![ 0 ];
		index = text.indexOf( backticks, index + longerRun.length );
	}

	return index;
}

function findUnescaped( text: string, search: string, from: number ): number {
	let index = text.indexOf( search, from );

	while ( index != -1 && isEscaped( text, index ) ) {
		index = text.indexOf( search, index + 1 );
	}

	return index;
}

// The text before the given index on its line, e.g. `> ` in a block quote or `- ` in a list item.
function getLinePrefix( text: string, index: number ): string {
	return text.slice( text.lastIndexOf( '\n', index - 1 ) + 1, index );
}

/**
 * Removes the Markdown structure from the following lines of a display equation that spans lines:
 * the block quote markers and the indentation of the content of a list item.
 */
function removeLinePrefixes( equation: string, linePrefix: string ): string {
	const quoteMarkers = linePrefix.match( /^(?:[ \t]*>[ \t]?)*/ )![ 0 ];
	const quoteDepth = ( quoteMarkers.match( />/g ) ?? [] ).length;
	const indentation = linePrefix.length - quoteMarkers.length;
	const prefixPattern = new RegExp( `^(?:[ \\t]*>[ \\t]?){0,${ quoteDepth }} {0,${ indentation }}` );

	return equation.split( '\n' ).map( ( line, index ) => index == 0 ? line : line.replace( prefixPattern, '' ) ).join( '\n' );
}

function findInlineEquationEnd( text: string, start: number ): number {
	const first = text[ start + 1 ];

	if ( first == null || /\s/.test( first ) ) {
		return -1;
	}

	for ( let index = start + 1; index < text.length && text[ index ] != '\n'; index++ ) {
		if ( text[ index ] == '\\' ) {
			index++;
		} else if ( text[ index ] == '`' ) {
			// A code span takes precedence over an equation, like in CommonMark.
			return -1;
		} else if ( text[ index ] == '$' ) {
			const isValidEnd = index > start + 1 && !/\s/.test( text[ index - 1 ]! ) && !/\d/.test( text[ index + 1 ] ?? '' );

			return isValidEnd ? index : -1;
		}
	}

	return -1;
}

function isEscaped( text: string, index: number ): boolean {
	let backslashes = 0;

	while ( text[ index - 1 - backslashes ] == '\\' ) {
		backslashes++;
	}

	return backslashes % 2 == 1;
}

/**
 * Replaces the placeholders in Markdown with the equations. A display equation alone on its line is written
 * on lines of its own, keeping the prefix of the line (e.g. `> ` in a block quote) on the following lines.
 */
export function insertMarkdownEquations(
	markdown: string,
	placeholderPattern: RegExp,
	getReplacement: ( key: string ) => Equation | { text: string }
): string {
	return markdown.split( '\n' ).map( line => {
		const placeholders = [ ...line.matchAll( placeholderPattern ) ];

		if ( placeholders.length == 1 ) {
			const [ placeholder, key ] = placeholders[ 0 ]!;
			const replacement = getReplacement( key! );
			const prefix = line.slice( 0, placeholders[ 0 ]!.index );

			if ( 'display' in replacement && replacement.display && !line.slice( prefix.length + placeholder.length ).trim() ) {
				// The following lines are indented like the content of a list item instead of repeating its marker.
				const indentation = prefix.replace( /(?:[-*+]|\d+[.)])(?=\s)/g, marker => ' '.repeat( marker.length ) );

				return [
					`${ prefix }$$`,
					...replacement.equation.split( '\n' ).map( equationLine => `${ indentation }${ equationLine }` ),
					`${ indentation }$$`
				].join( '\n' );
			}
		}

		return line.replace( placeholderPattern, ( _placeholder, key: string ) => {
			const replacement = getReplacement( key );

			if ( 'text' in replacement ) {
				return replacement.text;
			}

			// Equations in a line of text must be on one line.
			const equation = replacement.equation.replace( /\s*\n\s*/g, ' ' );

			return replacement.display ? `$$${ equation }$$` : `$${ equation }$`;
		} );
	} ).join( '\n' );
}

function splitByPlaceholders( text: string, placeholderPattern: RegExp ): Array<string | { key: string }> {
	const parts: Array<string | { key: string }> = [];
	let lastIndex = 0;

	for ( const match of text.matchAll( placeholderPattern ) ) {
		if ( match.index > lastIndex ) {
			parts.push( text.slice( lastIndex, match.index ) );
		}

		parts.push( { key: match[ 1 ]! } );
		lastIndex = match.index + match[ 0 ].length;
	}

	if ( lastIndex < text.length ) {
		parts.push( text.slice( lastIndex ) );
	}

	return parts;
}

function findTextNodes( writer: ViewUpcastWriter, viewFragment: ViewDocumentFragment, search: string ): Array<ViewText> {
	const textNodes = new Set<ViewText>();

	for ( const { item } of writer.createRangeIn( viewFragment ) ) {
		if ( item.is( '$textProxy' ) && item.data.includes( search ) ) {
			textNodes.add( item.textNode );
		}
	}

	return [ ...textNodes ];
}

function isInCode( node: ViewNode ): boolean {
	return node.getAncestors().some( ancestor => ancestor.is( 'element', 'code' ) || ancestor.is( 'element', 'pre' ) );
}

/**
 * A display equation on its own line in a paragraph splits the paragraph, so remove the line breaks and spaces
 * around it, which would otherwise be left at the end and at the start of the parts of the paragraph.
 */
function removeLineBreaksAround( writer: ViewUpcastWriter, equation: ViewElement ) {
	for ( const direction of [ 'previousSibling', 'nextSibling' ] as const ) {
		let sibling = equation[ direction ];

		if ( sibling?.is( '$text' ) && !sibling.data.trim() ) {
			writer.remove( sibling );
			sibling = equation[ direction ];
		}

		if ( sibling?.is( 'element', 'br' ) ) {
			writer.remove( sibling );
			sibling = equation[ direction ];
		}

		if ( sibling?.is( '$text' ) ) {
			const data = direction == 'previousSibling' ? sibling.data.trimEnd() : sibling.data.trimStart();

			if ( data ) {
				replaceNode( writer, sibling, writer.createText( data ) );
			} else {
				writer.remove( sibling );
			}
		}
	}
}

function replaceNode( writer: ViewUpcastWriter, node: ViewNode, replacement: ViewNode ) {
	const index = node.index!;
	const parent = node.parent!;

	writer.remove( node );
	writer.insertChild( index, replacement, parent );
}
