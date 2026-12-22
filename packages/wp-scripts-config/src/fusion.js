'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const defaultConfig = require( './index' );

const hasLoader = ( rule, name ) =>
	Array.isArray( rule.use ) &&
	rule.use.some( ( use ) => use?.loader?.includes?.( name ) );

// Bootstrap 4 only works through @import, so that deprecation stays until Bootstrap
// is replaced, and the themes are written in the Sass of that era: global functions,
// darken(), / for division, if(). quietDeps mutes the deprecations inside Bootstrap itself.
const quietSass = ( use ) =>
	use?.loader?.includes?.( 'sass-loader' )
		? {
				...use,
				options: {
					...use.options,
					sassOptions: {
						...use.options?.sassOptions,
						quietDeps: true,
						silenceDeprecations: [
							'import',
							'global-builtin',
							'color-functions',
							'slash-div',
							'if-function',
						],
					},
				},
			}
		: use;

// Copies the rules it changes: every build in the process shares the default config.
const rules = ( exclude ) =>
	defaultConfig.module.rules.map( ( rule ) => {
		if ( exclude && hasLoader( rule, 'babel-loader' ) ) {
			return { ...rule, exclude };
		}

		if ( hasLoader( rule, 'sass-loader' ) ) {
			return { ...rule, use: rule.use.map( quietSass ) };
		}

		return rule;
	} );

// The package sits in the themes directory, at the repository root, or inside
// the site's only theme. In that last case there is no parent theme to find.
const directories = ( env, themesWithOwnJs ) => {
	const cwd = process.cwd();
	const themes = [ cwd, path.join( cwd, 'htdocs/wp-content/themes' ) ].find(
		( directory ) => fs.existsSync( path.join( directory, 'theme-fusion' ) )
	);

	if ( ! themes ) {
		return { theme: cwd, source: cwd };
	}

	const parent = path.join( themes, 'theme-fusion' );
	const theme = path.join( themes, env.theme || 'theme-fusion' );

	return {
		theme,
		parent,
		source: themesWithOwnJs.includes( env.theme ) ? theme : parent,
	};
};

const bundle = ( name, scripts, style, options, env ) => {
	const { exclude, themesWithOwnJs = [] } = options;
	const { theme, parent, source } = directories( env, themesWithOwnJs );
	const js = path.join( source, 'assets/js/src', name );
	const script =
		scripts.find( ( file ) => fs.existsSync( path.join( js, file ) ) ) ??
		scripts[ 0 ];

	const config = {
		...defaultConfig,
		entry: {
			[ name ]: [
				path.join( js, script ),
				path.join( theme, 'assets/scss', style ),
			],
		},
		// Replaced as a whole, so nothing cleans the directory the builds share.
		output: {
			path: path.join(
				theme,
				'assets/dist',
				process.env.NODE_ENV === 'production' ? 'build' : 'local'
			),
		},
		module: { ...defaultConfig.module, rules: rules( exclude ) },
		// Instead of every asset and module wp-scripts lists on each build.
		stats: { preset: 'errors-warnings', timings: true },
	};

	if ( parent ) {
		// Replaced as a whole, as the site configs this comes from did: wp-scripts'
		// lodash-es alias and extra extensions stay out of what these bundles resolve.
		config.resolve = {
			alias: {
				ParentTheme: parent,
				NodeModules: path.join( process.cwd(), 'node_modules' ),
			},
		};
	}

	return config;
};

/**
 * Webpack configs for the bundles of a Fusion theme.
 *
 * @param {Object}   options
 * @param {RegExp}   options.exclude         What Babel skips, instead of all of node_modules.
 * @param {string[]} options.themesWithOwnJs Themes built from their own JS instead of theme-fusion's.
 * @param {boolean}  options.tsLoader        Frontend only: run TypeScript through ts-loader before Babel.
 * @return {(env: Object) => Object} Config function for `wp-scripts --config`; the theme comes from `--env theme=`.
 */
const frontend =
	( options = {} ) =>
	( env ) => {
		const config = bundle(
			'frontend',
			[ 'app.ts', 'app.js' ],
			'style.scss',
			options,
			env
		);

		return {
			...config,
			devtool:
				process.env.NODE_ENV === 'production'
					? false
					: 'inline-source-map',
			resolve: {
				...defaultConfig.resolve,
				...config.resolve,
				extensions: [ '.ts', '.tsx', '.js', '.json' ],
			},
			module: {
				...config.module,
				rules: [
					...config.module.rules,
					...( options.tsLoader
						? [
								{
									test: /\.ts(x)?$/,
									use: 'ts-loader',
									exclude: /node_modules/,
								},
							]
						: [] ),
				],
			},
			// Replaced as a whole: wp-scripts' own `style` group would move style.scss
			// out of frontend.css, and its minimizer settings differ from webpack's.
			optimization: {
				splitChunks: {
					cacheGroups: {
						commons: {
							test: /[\\/]node_modules[\\/]/,
							name: 'vendor',
							chunks: 'all',
						},
					},
				},
			},
		};
	};

const editor =
	( options = {} ) =>
	( env ) =>
		bundle( 'editor', [ 'index.js' ], 'editor.scss', options, env );

const admin =
	( options = {} ) =>
	( env ) =>
		bundle( 'admin', [ 'index.js' ], 'admin.scss', options, env );

module.exports = { frontend, editor, admin };
