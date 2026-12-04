/**
 * Playground storage bundles isomorphic-git's indexPack and readObject even
 * though it declares the library as a dependency. Point both entry points at
 * the patched installed copy. Remove once storage ships fixed Git internals.
 */
'use strict';
const { createHash } = require( 'node:crypto' );
const { readFileSync, writeFileSync } = require( 'node:fs' );
const { createRequire } = require( 'node:module' );
const { dirname, join } = require( 'node:path' );

let envPackage;
try {
	envPackage = require.resolve( '@wordpress/env/package.json' );
} catch ( error ) {
	if ( error.code === 'MODULE_NOT_FOUND' ) process.exit( 0 ); // npm ci --omit=dev
	throw error;
}
const cliPackages = [
	require.resolve( '@wp-playground/cli/package.json' ),
	createRequire( envPackage ).resolve( '@wp-playground/cli/package.json' ),
];
const storageDirs = new Set( cliPackages.map( ( cli ) =>
	dirname( createRequire( cli ).resolve( '@wp-playground/storage/package.json' ) )
) );
const chunks = [
	{
		file: 'isomorphic-git-internals-D065eizP.js',
		original: 'c11624a3e2a01ac26416dce0efbb1574f642da29eb88082a27381896bb627cb8',
		patched: '9413eeeddce72986842ceb21a24b106b7f81b7dba9b9062f9c4b4416a7d4cf77',
		header: 'import personaGit from "isomorphic-git";\n',
		indexPack: 'await Fa(',
	},
	{
		file: 'isomorphic-git-internals-DCsseYpV.cjs',
		original: '3fcd524d6e3c55514459b5b5e5ae5f6e306d4d7467cb940ea2165f9e9d41424f',
		patched: 'e41199d53befb89fdf8407545d06fe87bc74f09b4834141a83b605dc8f4a2cdd',
		header: '"use strict";const personaGit = require("isomorphic-git");\n',
		indexPack: 'await Pa(',
	},
];

const hash = ( contents ) => createHash( 'sha256' ).update( contents ).digest( 'hex' );
for ( const dir of storageDirs ) {
	for ( const chunk of chunks ) {
		const path = join( dir, chunk.file );
		const original = readFileSync( path, 'utf8' );
		const digest = hash( original );
		if ( digest === chunk.patched ) continue;
		if ( digest !== chunk.original ) {
			throw new Error( `Unrecognized Playground storage bundle: ${ path }; review the upstream Git implementation before updating this shim.` );
		}
		const updated = chunk.header + original
			.replace( chunk.indexPack, 'await personaGit.indexPack(' )
			.replace( 'await $a(', 'await personaGit.readObject(' );
		if ( hash( updated ) !== chunk.patched ) {
			throw new Error( `Failed to redirect Playground Git in ${ path }` );
		}
		writeFileSync( path, updated );
	}
}
