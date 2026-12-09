import { expect, it } from "vitest";
import * as z from "zod";

import { configSchema } from "./schema";

it("parses an empty config without requiring any option", () => {
	const config = configSchema.parse({});
	expect(config?.affectedRegexes).toEqual([]);
	expect(config?.collapseHeadings).toEqual([]);
});

it("emits a json schema where no option is required", () => {
	const jsonSchema = z.toJSONSchema(configSchema, { io: "input" }) as {
		anyOf?: { required?: string[] }[];
		required?: string[];
	};
	const objectSchema = jsonSchema.anyOf?.[0] ?? jsonSchema;
	expect(objectSchema.required ?? []).toEqual([]);
});
