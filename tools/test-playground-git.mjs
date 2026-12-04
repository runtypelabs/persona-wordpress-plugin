// Exercise both published Playground entry points with normal Git packs.
// No external repository, network listener, or WordPress installation is needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const require = createRequire( import.meta.url );
const storageRequire = createRequire( require.resolve( '@wp-playground/storage/package.json' ) );
const git = storageRequire( 'isomorphic-git' );

for ( const format of [ 'esm', 'cjs' ] ) {
	test( `Playground ${ format } sparse checkout uses patched isomorphic-git`, async ( t ) => {
		const storage = format === 'esm' ? await import( '@wp-playground/storage' ) : require( '@wp-playground/storage' );
		const dir = mkdtempSync( join( tmpdir(), 'persona-playground-git-' ) );
		t.after( () => rmSync( dir, { recursive: true, force: true } ) );
		const run = ( ...args ) => execFileSync( 'git', args, { cwd: dir } );
		run( 'init', '-q' );
		run( 'config', 'uploadpack.allowFilter', 'true' );
		writeFileSync( join( dir, 'hello.txt' ), 'Hello from Playground.\n' );
		run( 'add', 'hello.txt' );
		run( '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.org', '-c', 'commit.gpgSign=false', 'commit', '-qm', 'Fixture' );
		const oid = run( 'rev-parse', 'HEAD' ).toString().trim();
		t.mock.method( globalThis, 'fetch', async ( url, options ) => {
			assert.equal( url, 'https://fixture.invalid/git-upload-pack' );
			const response = execFileSync( 'git', [ 'upload-pack', '--stateless-rpc', dir ], {
				input: options.body, env: { ...process.env, GIT_PROTOCOL: options.headers[ 'Git-Protocol' ] || '' },
			} );
			return new Response( response );
		} );
		const indexPack = t.mock.method( git, 'indexPack' );
		const readObject = t.mock.method( git, 'readObject' );
		const result = await storage.sparseCheckout( 'https://fixture.invalid', oid, [ 'hello.txt' ] );
		assert.equal( Buffer.from( result.files[ 'hello.txt' ] ).toString(), 'Hello from Playground.\n' );
		assert.ok( indexPack.mock.callCount() > 0, 'must index packs with the installed Git library' );
		assert.ok( readObject.mock.callCount() > 0, 'must read objects with the installed Git library' );
	} );
}
