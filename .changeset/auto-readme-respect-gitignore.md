---
"@stephansama/auto-readme": minor
---

Respect `.gitignore` when finding markdown files. Files are listed with `git ls-files`, so readmes ignored by git (any `.gitignore`, `.git/info/exclude` or global excludes), such as build output in `dist/`, are no longer rewritten. Untracked files that are not ignored and force added files are still processed. `tinyglobby` is no longer a dependency
