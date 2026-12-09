---
"@stephansama/auto-readme": minor
---

Remove the unimplemented `RS` language. Markers such as `<!-- RS-PKG-LIST start -->` now fail with an `Invalid language "RS"` error instead of silently rendering JavaScript output, and staged `Cargo.toml` files no longer trigger a readme update with `--changes`
