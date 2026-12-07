---
"@stephansama/typed-templates": patch
---

Re-export `StandardSchemaV1` so consumers emitting declarations can export the result of `createHandlebarSchemaMap` / `createHandlebarSchemaSingleton` without a type annotation (fixes TS2883 under pnpm's strict layout)
