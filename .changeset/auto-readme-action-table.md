---
"@stephansama/auto-readme": minor
---

Fix the `ACTION` zone output and add an outputs table:

- `required` renders as `yes`/`no`, and missing `default`/`description` values leave the cell empty instead of repeating the input name
- `|` is escaped in every cell and defaults are wrapped in inline code, so values like `${{ a || b }}` no longer add extra columns
- action `outputs` render as a Name/Description table after the inputs
- section headings are now `Inputs` / `Outputs`, with no stray spaces when emojis are disabled or a heading has no emoji
- the LIST format no longer prints `(default: undefined)` and also lists outputs
