import * as cp from "node:child_process";
import * as fsp from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { getMarkdownPaths } from "./git";

vi.mock("../log", () => ({ ERROR: vi.fn(), INFO: vi.fn() }));

let root: string;

function relative(files: string[]) {
	return files.map((file) => path.relative(root, file)).toSorted();
}

async function write(relative: string, contents = "# x\n") {
	const file = path.join(root, relative);
	await fsp.mkdir(path.dirname(file), { recursive: true });
	await fsp.writeFile(file, contents);
}

beforeEach(async () => {
	root = await fsp.realpath(
		await fsp.mkdtemp(path.join(os.tmpdir(), "auto-readme-ls-")),
	);
	cp.execFileSync("git", ["init", "-q"], { cwd: root });
	await write("README.md");
	await write("core/a/README.md");
	await write("core/a/CHANGELOG.md");
	await write("node_modules/dep/README.md");
});

afterEach(async () => {
	await fsp.rm(root, { force: true, recursive: true });
});

it("lists tracked and untracked readmes", () => {
	cp.execFileSync("git", ["add", "README.md"], { cwd: root });

	expect(relative(getMarkdownPaths(root, { onlyReadmes: true }))).toEqual([
		"README.md",
		"core/a/README.md",
	]);
});

it("skips readmes ignored by root and nested .gitignore files", async () => {
	await write(".gitignore", "dist\n");
	await write("dist/README.md");
	await write("core/a/.gitignore", "build/\n");
	await write("core/a/build/README.md");

	expect(relative(getMarkdownPaths(root, { onlyReadmes: true }))).toEqual([
		"README.md",
		"core/a/README.md",
	]);
});

it("keeps ignored files that are force added", async () => {
	await write(".gitignore", "dist\n");
	await write("dist/README.md");
	cp.execFileSync("git", ["add", "-f", "dist/README.md"], { cwd: root });

	expect(relative(getMarkdownPaths(root, { onlyReadmes: true }))).toContain(
		"dist/README.md",
	);
});

it("lists every markdown file when onlyReadmes is disabled", () => {
	expect(relative(getMarkdownPaths(root, { onlyReadmes: false }))).toEqual([
		"README.md",
		"core/a/CHANGELOG.md",
		"core/a/README.md",
	]);
});

it("applies ignoreGlobs and skips tracked files deleted from disk", async () => {
	cp.execFileSync("git", ["add", "-A"], { cwd: root });
	await fsp.rm(path.join(root, "README.md"));

	expect(
		relative(
			getMarkdownPaths(root, {
				ignoreGlobs: ["core/**"],
				onlyReadmes: true,
			}),
		),
	).toEqual([]);
});
