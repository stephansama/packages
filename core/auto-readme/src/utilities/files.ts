import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import path from "node:path";
import picomatch from "picomatch";
import { glob } from "tinyglobby";

import type { Config } from "../schema";

import { IGNORED_GLOBS, TRAILING_SLASH } from "./constants";

/**
 * Drop paths that point at the same file (a symlink and its target) so a file
 * is never generated twice in parallel. Keeps the target when both are listed
 */
export async function dedupeByRealpath(paths: string[]) {
	const byRealpath = new Map<string, string>();

	for (const file of paths.toSorted()) {
		const realpath = await fsp.realpath(file).catch(() => file);
		if (!byRealpath.has(realpath) || file === realpath) {
			byRealpath.set(realpath, file);
		}
	}

	return [...byRealpath.values()];
}

export async function fileExists(file: string) {
	return await fsp
		.access(file)
		.then(() => true)
		.catch(() => false);
}

/** Walk up from a file until a `README.md` is found or the git root is hit */
export function findNearestReadme(
	gitRoot: string,
	inputFile: string,
	maxRotations = 15,
) {
	let dirname = path.dirname(inputFile);
	let rotations = 0;

	while (true) {
		const option = path.join(dirname, "README.md");

		if (fs.existsSync(option)) return option;

		const parent = path.dirname(dirname);

		if (
			parent === dirname ||
			dirname === gitRoot ||
			++rotations > maxRotations
		) {
			break;
		}

		dirname = parent;
	}
}

export async function getMarkdownPaths(cwd: string, config: Config) {
	const pattern = `**/${config?.onlyReadmes ? "README" : "*"}.md`;
	const ignore = [...IGNORED_GLOBS, ...(config?.ignoreGlobs ?? [])];
	const readmes = await glob(pattern, { cwd, ignore });
	return readmes.map((readme) => path.resolve(cwd, readme));
}

/**
 * Whether a file matches one of the configured `ignoreGlobs`, normalized the
 * same way tinyglobby treats `ignore` so bare paths also match their contents
 */
export function isIgnored(root: string, file: string, config: Config) {
	if (!config.ignoreGlobs?.length) return false;
	const globs = config.ignoreGlobs.map((glob) => {
		const trimmed = glob.replace(TRAILING_SLASH, "");
		return trimmed.endsWith("*") ? trimmed : `${trimmed}/**`;
	});
	// git and tinyglobby use posix separators, path.relative does not on windows
	const relative = path.relative(root, file).split(path.sep).join("/");
	return picomatch(globs)(relative);
}
