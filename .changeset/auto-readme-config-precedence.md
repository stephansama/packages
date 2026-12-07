---
"@stephansama/auto-readme": patch
---

Config file values are no longer overridden by cli defaults (`enablePrettier`, `onlyReadmes`, `tocHeading`, `usageHeading` and `defaultLanguage` were always reset), flags passed as `false` such as `--no-enablePrettier` are respected, and an invalid config now prints a readable error naming the file instead of a ZodError stack trace
