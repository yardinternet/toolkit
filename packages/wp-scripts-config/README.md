# @yardinternet/wp-scripts-config

The `@wordpress/scripts` webpack config, with our fixes applied.

## Usage

```diff
-const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
+const defaultConfig = require( '@yardinternet/wp-scripts-config' );
```

## Fusion themes

`@yardinternet/wp-scripts-config/fusion` builds the config for the `frontend`, `editor` and `admin` bundles of a Fusion theme:

```js
const includePackages = require( '@yardinternet/webpack-include-packages' );
const { frontend } = require( '@yardinternet/wp-scripts-config/fusion' );

module.exports = frontend( {
	exclude: includePackages( [ '@yardinternet/gutenberg-editor-components' ] ),
	tsLoader: true,
} );
```

| Option            |                                                                   |
| ----------------- | ----------------------------------------------------------------- |
| `exclude`         | What Babel skips, instead of all of `node_modules`.               |
| `themesWithOwnJs` | Themes built from their own JS instead of `theme-fusion`'s.       |
| `tsLoader`        | `frontend` only: run TypeScript through `ts-loader` before Babel. |

The theme comes from `--env theme=`, and is `theme-fusion` without it. Output goes to `<theme>/assets/dist/build`, or `local` outside production. The package may sit in the themes directory, at the repository root or inside the site's only theme. The build log shows errors, warnings and the build time.

## Fixes

### `disable-sass-charset`

Sets `sassOptions.charset = false` so Sass stops emitting a BOM that breaks the concatenated CSS. See [WordPress/gutenberg#81382](https://github.com/WordPress/gutenberg/issues/81382).

## Adding a fix

Drop a module in `src/transforms/` that takes a config and returns it, then add it to the `transforms` array in `src/index.js`.
