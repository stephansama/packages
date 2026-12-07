---
"@stephansama/auto-readme": minor
---

Make failures visible and add a working `--check`

- `--check` no longer writes files; it lists out of date readmes and exits with code `1`
- errors and warnings are always printed to stderr (not only with `--verbose`) and failures exit with code `1`, including unknown actions such as `<!-- PGK start -->`, `start` markers without an `end`, and errors from plugins (with their cause)
- `enableToc` or `enableUsage` alone now applies to readmes without action comments
- prettier is resolved from the project instead of `PATH` and formats in memory; when it is missing formatting is skipped with a warning (prettier is now an optional peer dependency)
- `--changes` only stages readmes that changed, and skips a missing root readme
- `Config` is exported from the package entry, so the documented `import type { Config } from "@stephansama/auto-readme"` works
- the spinner is hidden when stderr is not a terminal
