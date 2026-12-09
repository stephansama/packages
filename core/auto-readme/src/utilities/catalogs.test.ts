import * as fsp from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

import { loadCatalogs, resolveVersion } from "./catalogs";

let directory: string;

beforeEach(async () => {
	directory = await fsp.realpath(
		await fsp.mkdtemp(path.join(os.tmpdir(), "auto-readme-catalogs-")),
	);
});

afterEach(async () => {
	await fsp.rm(directory, { force: true, recursive: true });
});

async function write(relative: string, contents: unknown) {
	const file = path.join(directory, relative);
	await fsp.mkdir(path.dirname(file), { recursive: true });
	await fsp.writeFile(
		file,
		typeof contents === "string" ? contents : JSON.stringify(contents),
	);
}

it("loads pnpm catalogs from the workspace root above the given directory", async () => {
	await write("package.json", { name: "root", private: true });
	await write(
		"pnpm-workspace.yaml",
		[
			"packages:",
			"  - packages/*",
			"catalog:",
			"  zod: 4.0.0",
			"catalogs:",
			"  test:",
			"    vitest: 3.0.0",
		].join("\n"),
	);
	await write("packages/a/package.json", { name: "a" });

	const catalogs = await loadCatalogs(path.join(directory, "packages/a"));

	expect(catalogs).toEqual({
		catalogs: { test: { vitest: "3.0.0" } },
		default: { zod: "4.0.0" },
	});
});

it("loads bun catalogs from the root package.json", async () => {
	await write("package.json", {
		name: "root",
		workspaces: {
			catalog: { zod: "4.0.0" },
			catalogs: { test: { vitest: "3.0.0" } },
			packages: ["packages/*"],
		},
	});
	await write("bun.lock", "{}");
	await write("packages/a/package.json", { name: "a" });

	const catalogs = await loadCatalogs(path.join(directory, "packages/a"));

	expect(catalogs).toEqual({
		catalogs: { test: { vitest: "3.0.0" } },
		default: { zod: "4.0.0" },
	});
});

const catalogs = {
	catalogs: { test: { vitest: "3.0.0" } },
	default: { zod: "4.0.0" },
};

it.each([
	["zod", "^4.0.0", "^4.0.0"],
	["zod", "catalog:", "4.0.0"],
	["vitest", "catalog:test", "3.0.0"],
	["zod", "catalog:test", "4.0.0"],
	["missing", "catalog:test", "catalog:test"],
	["missing", "catalog:", "catalog:"],
])("resolveVersion %s@%s -> %s", (name, version, expected) => {
	expect(resolveVersion({ catalogs, name, version })).toBe(expected);
});
