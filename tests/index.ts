import { describe, it, expect } from 'vitest';
import * as entry from '../src/index.js';
import Math from '../src/math.js';
import AutoformatMath from '../src/autoformatmath.js';
import AutoMath from '../src/automath.js';
import MathEditing from '../src/mathediting.js';
import MathUI from '../src/mathui.js';
import MathCommand from '../src/mathcommand.js';

describe( 'CKEditor 5 Math entry point', () => {
	it( 'exports Math', () => {
		expect( entry.Math ).to.equal( Math );
	} );

	it( 'exports AutoformatMath', () => {
		expect( entry.AutoformatMath ).to.equal( AutoformatMath );
	} );

	it( 'exports the sub-plugins and the command', () => {
		expect( entry.AutoMath ).to.equal( AutoMath );
		expect( entry.MathEditing ).to.equal( MathEditing );
		expect( entry.MathUI ).to.equal( MathUI );
		expect( entry.MathCommand ).to.equal( MathCommand );
	} );
} );
