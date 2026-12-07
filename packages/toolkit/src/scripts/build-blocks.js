/**
 * External dependencies
 */
import path from 'path';

/**
 * Internal dependencies
 */
import { getBlockPaths } from '../utils/get-block-paths.js';
import { getBlockThemeName } from '../utils/get-block-theme-name.js';
import {
	ensureFileExists,
	execWithEnv,
	getViteBypassLockFlag,
	handleParallelResults,
	mapWithConcurrency,
} from '../utils/helpers.js';
import log from '../utils/logger.js';

export const buildBlocks = async ( configFile = 'vite-blocks.config.js' ) => {
	ensureFileExists(
		configFile,
		`❌ ${ configFile } not found in the project root.`
	);

	const blocks = await getBlockPaths();

	if ( blocks.length === 0 ) {
		log.error( 'No blocks found to build.', true, 0 );
	}

	const bypassLockFlag = await getViteBypassLockFlag();

	const results = await mapWithConcurrency( blocks, async ( blockPath ) => {
		const blockName = path.basename( blockPath );
		const themeName = getBlockThemeName( blockPath );

		log.info( `Building block: ${ blockName } (${ themeName })` );

		try {
			const { stdout } = await execWithEnv(
				`vite build --emptyOutDir ${ bypassLockFlag } --config ${ configFile }`,
				{
					BLOCK_PATH: blockPath,
					FORCE_COLOR: true,
				}
			);
			log.info( stdout );
			log.info( `Block ${ blockName } built successfully.` );
		} catch ( err ) {
			const stderr = err.stderr || err.message || 'Unknown error';
			log.error( `Error building block ${ blockName }:\n${ stderr }` );
			throw err;
		}
	} );

	handleParallelResults( results, 'block' );
};
