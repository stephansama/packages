---
"@stephansama/auto-readme": patch
---

Fix path handling

- `--config` loads the given file directly, so absolute paths work, and a path that does not exist fails with `config file not found` instead of silently using the defaults
- `--changes` and the usage example resolve paths from the git root and the readme, so running from a subdirectory finds the same readmes as running from the root
- a symlinked readme and its target are generated once instead of twice in parallel, and `--changes` stages the target file rather than the unchanged symlink
