---
"@stephansama/auto-readme": patch
---

Update `@stephansama/remark-usage` to 11.0.2, which resolves `@babel/preset-typescript` from the plugin instead of the project root. Usage examples no longer fail with "Cannot parse example as JS with Babel" in pnpm workspaces that don't hoist the preset
