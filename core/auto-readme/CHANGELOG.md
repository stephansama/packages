# @stephansama/auto-readme

## 0.8.1

### Patch Changes

- 1bde6db: Leave the `ACTION` default cell empty when an input's `default` is an empty or whitespace-only string, instead of rendering empty backticks. The `LIST` format no longer prints `(default: ``)` for these inputs either.

## 0.8.0

### Minor Changes

- 769915c: Fix the `ACTION` zone output and add an outputs table:
  - `required` renders as `yes`/`no`, and missing `default`/`description` values leave the cell empty instead of repeating the input name
  - `|` is escaped in every cell and defaults are wrapped in inline code, so values like `${{ a || b }}` no longer add extra columns
  - action `outputs` render as a Name/Description table after the inputs
  - section headings are now `Inputs` / `Outputs`, with no stray spaces when emojis are disabled or a heading has no emoji
  - the LIST format no longer prints `(default: undefined)` and also lists outputs

## 0.7.0

### Minor Changes

- e10809a: Make failures visible and add a working `--check`
  - `--check` no longer writes files; it lists out of date readmes and exits with code `1`
  - errors and warnings are always printed to stderr (not only with `--verbose`) and failures exit with code `1`, including unknown actions such as `<!-- PGK start -->`, `start` markers without an `end`, and errors from plugins (with their cause)
  - `enableToc` or `enableUsage` alone now applies to readmes without action comments
  - prettier is resolved from the project instead of `PATH` and formats in memory; when it is missing formatting is skipped with a warning (prettier is now an optional peer dependency)
  - `--changes` only stages readmes that changed, and skips a missing root readme
  - `Config` is exported from the package entry, so the documented `import type { Config } from "@stephansama/auto-readme"` works
  - the spinner is hidden when stderr is not a terminal

- e10809a: Remove the unimplemented `RS` language. Markers such as `<!-- RS-PKG-LIST start -->` now fail with an `Invalid language "RS"` error instead of silently rendering JavaScript output, and staged `Cargo.toml` files no longer trigger a readme update with `--changes`
- e10809a: Respect `.gitignore` when finding markdown files. Files are listed with `git ls-files`, so readmes ignored by git (any `.gitignore`, `.git/info/exclude` or global excludes), such as build output in `dist/`, are no longer rewritten. Untracked files that are not ignored and force added files are still processed. `tinyglobby` is no longer a dependency
- e10809a: Smooth out marker and output rough edges
  - `WORKSPACE-LIST` and `PKG-LIST` render bullet lists (previously a table and an empty section), and `disableMarkdownHeadings` now drops the `### ...` heading of generated sections
  - markers only match exact action names (`PKG`, `PKG-LIST`, `JS-PKG-LIST`) instead of any comment containing the word
  - quoted parameters may contain spaces (`title="My schema"`), `path=` no longer matches other parameters that start with `path`, and underscores in paths are kept
  - workspace links, workspaces and catalogs resolve from the readme's directory instead of the current working directory
  - ACTION tables leave missing values empty instead of repeating the input name
  - error messages say which marker or parameter is wrong
  - `--affectedRegexes` and `--collapseHeadings` are available as flags, and `--help` no longer lists a `--undefined` option

### Patch Changes

- e10809a: Config file values are no longer overridden by cli defaults (`enablePrettier`, `onlyReadmes`, `tocHeading`, `usageHeading` and `defaultLanguage` were always reset), flags passed as `false` such as `--no-enablePrettier` are respected, and an invalid config now prints a readable error naming the file instead of a ZodError stack trace
- e10809a: Fix path handling
  - `--config` loads the given file directly, so absolute paths work, and a path that does not exist fails with `config file not found` instead of silently using the defaults
  - `--changes` and the usage example resolve paths from the git root and the readme, so running from a subdirectory finds the same readmes as running from the root
  - a symlinked readme and its target are generated once instead of twice in parallel, and `--changes` stages the target file rather than the unchanged symlink

- e10809a: Update `@stephansama/remark-usage` to 11.0.2, which resolves `@babel/preset-typescript` from the plugin instead of the project root. Usage examples no longer fail with "Cannot parse example as JS with Babel" in pnpm workspaces that don't hoist the preset
- e10809a: Run without a config file: `affectedRegexes` and `collapseHeadings` now default to empty arrays, and the published JSON schema no longer marks every option as required

## 0.6.2

### Patch Changes

- a4e5072: keep github alert markers (`> [!NOTE]`, `> [!WARNING]`, …) unescaped. remark escaped the leading `[`, so github rendered alerts as plain blockquotes. already escaped markers are repaired on the next run

## 0.6.1

### Patch Changes

- ff2a367: skip non-action html comments such as `<!-- markdownlint-disable -->` instead of throwing a ZodError

## 0.6.0

### Minor Changes

- 58e7eb8: add `ignoreGlobs` option to skip markdown files when traversing or checking staged changes

## 0.5.0

### Minor Changes

- 2631315: the `BADGE` action now automatically renders badges for every MCP server found in json configuration files next to the readme (`.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.gemini/settings.json`, `opencode.json` and more) and for every skill in a `skills-lock.json`

## 0.4.0

### Minor Changes

- 4defdad: updated dependencies to not use github link instead using homebrew packages

## 0.3.0

### Minor Changes

- fdf1800: updated auto-readme badge implementation

## 0.2.12

### Patch Changes

- ce47508: added cross agent skill to packages

## 0.2.11

### Patch Changes

- 7083cc6: added tsnapi snapshots to preserve api state

## 0.2.10

### Patch Changes

- 26e068d: updated eslint type aware implementation

## 0.2.9

### Patch Changes

- d53e888: updated auto readme default heading implementation

## 0.2.8

### Patch Changes

- 4f78352: created eslint-config package

## 0.2.7

### Patch Changes

- 8bf5ceb: added socket and jsr badge to relevant packages

## 0.2.6

### Patch Changes

- 5d6ed23: switch from npmjs to npmx

## 0.2.5

### Patch Changes

- a307d76: updated dependencies

## 0.2.4

### Patch Changes

- 0b3df19: created ai-commit-msg package and integrated it with husky to generate commit messages using AI. This includes:
  - New `ai-commit-msg` package for generating commit messages using AI.
  - Integration with AI models (Google, OpenAI, Ollama) to generate commit messages based on staged diffs.
  - Configuration through `dotenvx`, `cosmiconfig`, `obug` for debugging, and `yargs` for CLI argument parsing.
  - New configuration file `.config/.aicommitmsgrc.json`.
  - Updated `.config/.cspell.json` with new words.
  - Updated `.gitignore` to include `core/ai-commit-msg/config`.
  - Updated `.husky/commit-msg` and `.husky/pre-commit` scripts with shebang.
  - New `.husky/prepare-commit-msg` hook for AI-generated commit messages.
  - `README.md` updated with `ai-commit-msg` package.
  - Minor updates to `astro-iconify-svgmap` (Vite plugin type error fix, hot update function).
  - Minor documentation updates in `auto-readme/README.md`.
  - `auto-readme/build.mjs` removed yaml schema generation.
  - `auto-readme/package.json` updated to use `catalog:` for `cosmiconfig`, `deepmerge`, `yargs`.
  - `catppuccin-xsl/package.json` updated dev scripts to use `tsx watch`.
  - Root `package.json` and `pnpm-lock.yaml` updated for new package and dependencies.
  - `pnpm-workspace.yaml` updated with new `cli` catalog and `zod`, `deepmerge`, `es-toolkit` in catalogs.

## 0.2.3

### Patch Changes

- 17e55fe: Updated developer experience and readmes

## 0.2.2

### Patch Changes

- 59750e2: migrated to tsdown

## 0.2.1

### Patch Changes

- 291f5a6: added option to enable/disable prettier in auto-readme

## 0.2.0

### Minor Changes

- 74e34e3: Added more plugins to auto readme. Removed patch dependencies.
  - updated package.jsons with new packages directory structure

## 0.1.1

### Patch Changes

- efc83fe: added support for toml. added prettier format before git stage

## 0.1.0

### Minor Changes

- 70b013d: Created auto readme cli
