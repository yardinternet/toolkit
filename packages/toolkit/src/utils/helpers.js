/**
 * External dependencies
 */
import fs from 'fs';
import os from 'os';
import util from 'util';
import { exec, spawn } from 'child_process';
import { globby } from 'globby';

/**
 * Internal dependences
 */
import { filetypes } from '../config/filetypes.js';
import { modes } from '../config/modes.js';
import log from './logger.js';

export const runCommand = ( tool, files, globs, args = [] ) => {
	log.info(
		`Running: ${ tool } ${ globs.join( ' ' ) } ${ args.join( ' ' ) }`
	);

	const child = spawn(
		[ tool, ...files.map( addQuotesToStrings ), ...args ].join( ' ' ),
		{
			stdio: 'inherit',
			shell: true,
		}
	);

	child.on( 'exit', ( code ) => {
		process.exitCode = code ?? 1;
		if ( code === 0 ) {
			log.success( `Completed ${ tool } successfully.` );
		} else {
			log.error( `Exited ${ tool } with code ${ code }` );
		}
	} );
};

export const resolveFiles = async ( globs ) => {
	const files = await globby( globs.filter( Boolean ) );
	return files;
};

export const addQuotesToStrings = ( item ) => {
	if ( item?.startsWith( "'" ) || item?.startsWith( '"' ) ) {
		return item;
	}
	return "'" + item + "'";
};

const fromString = (
	configObject,
	nameString,
	errorWhenNotFound,
	errorSearchName
) => {
	if ( ! nameString ) {
		log.error( `${ errorSearchName } was not set!` );
	}

	const result = filterObjectByName( nameString, configObject );

	if ( errorWhenNotFound && result === null ) {
		log.error( `${ errorSearchName } ${ nameString } was not found!` );
	}

	return result;
};

export const filetypeFromString = (
	filetypeString,
	errorWhenNotFound = false
) => {
	return fromString(
		filetypes,
		filetypeString,
		errorWhenNotFound,
		'Filetype'
	);
};

export const modesFromString = ( modesString, errorWhenNotFound = false ) => {
	return fromString( modes, modesString, errorWhenNotFound, 'Mode' );
};

export const filterObjectByName = ( name, object ) => {
	for ( const [ key, value ] of Object.entries( object ) ) {
		if ( name === value.name ) {
			return object[ key ];
		}
	}

	return null;
};

export const getPathByFormatModeAndFiletype = (
	formatMode,
	filetype,
	defaultPath = ''
) => {
	const pathObj =
		formatMode.paths?.find( ( path ) => path.filetype === filetype ) ?? {};

	const paths = pathObj?.path ?? null;

	if ( ! paths ) {
		return [].concat( defaultPath );
	}

	// check if single value
	if ( ! Array.isArray( paths ) ) {
		return [ paths ];
	}

	return paths;
};

export const ensureFileExists = ( filePath, errorMsg = null ) => {
	if ( ! fs.existsSync( filePath ) ) {
		log.error( errorMsg || `${ filePath } not found.`, true, 1 );
	}
};

/**
 * Each vite build is a separate node process; running one per block at once
 * OOMs small CI containers (the kernel SIGKILLs them, leaving an empty stderr).
 */
export const mapWithConcurrency = async ( items, task ) => {
	const limit = Math.max(
		1,
		Math.min(
			Number( process.env.YARD_BUILD_CONCURRENCY ) ||
				Math.min( os.availableParallelism?.() ?? 2, 4 ),
			items.length
		)
	);

	const results = new Array( items.length );
	let next = 0;

	const worker = async () => {
		while ( next < items.length ) {
			const index = next++;
			results[ index ] = await task( items[ index ] ).then(
				( value ) => ( { status: 'fulfilled', value } ),
				( reason ) => ( { status: 'rejected', reason } )
			);
		}
	};

	await Promise.all( Array.from( { length: limit }, worker ) );

	return results;
};

export const handleParallelResults = ( results, itemType = 'item' ) => {
	const failed = results.filter( ( r ) => r.status === 'rejected' );
	if ( failed.length > 0 ) {
		log.error( `❌ ${ failed.length } ${ itemType }(s) failed.`, true, 1 );
	} else {
		log.success( `✅ All ${ itemType }s processed successfully!` );
	}
};

/**
 * Since 8.4.0 Vite writes a process lock in node_modules/.vite/lock/*.json that refuses parallel processes. This is the opt out.
 */
export const getViteBypassLockFlag = async () => {
	const { stdout } = await execWithEnv( 'vite --help' ); // TODO: Remove when everything is > 8.4.0
	return stdout.includes( '--bypass-lock' ) ? '--bypass-lock' : '';
};

export const execWithEnv = async ( command, env = {}, options = {} ) => {
	const execAsync = util.promisify( exec );
	return execAsync( command, {
		env: { ...process.env, ...env },
		...options,
	} );
};

export const setupGracefulShutdown = ( children ) => {
	process.on( 'SIGINT', () => {
		children.forEach( ( child ) => {
			if ( child && ! child.killed ) {
				child.kill( 'SIGINT' );
			}
		} );
		process.exit( 0 );
	} );
};
