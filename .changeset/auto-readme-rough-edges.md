---
"@stephansama/auto-readme": minor
---

Smooth out marker and output rough edges

- `WORKSPACE-LIST` and `PKG-LIST` render bullet lists (previously a table and an empty section), and `disableMarkdownHeadings` now drops the `### ...` heading of generated sections
- markers only match exact action names (`PKG`, `PKG-LIST`, `JS-PKG-LIST`) instead of any comment containing the word
- quoted parameters may contain spaces (`title="My schema"`), `path=` no longer matches other parameters that start with `path`, and underscores in paths are kept
- workspace links, workspaces and catalogs resolve from the readme's directory instead of the current working directory
- ACTION tables leave missing values empty instead of repeating the input name
- error messages say which marker or parameter is wrong
- `--affectedRegexes` and `--collapseHeadings` are available as flags, and `--help` no longer lists a `--undefined` option
