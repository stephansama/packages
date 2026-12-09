import * as cp from "node:child_process";
import * as fs from "node:fs";
import path from "node:path";
import picomatch from "picomatch";

import type { Config } from "../schema";

import { ERROR, INFO } from "../log";
import { AFFECTED_FILE_MATCHES, IGNORED_GLOBS } from "./constants";
import { findNearestReadme, isIgnored } from "./files";

const sh = String.raw;

const options: { encoding: BufferEncoding } = { encoding: "utf8" };

/** Readmes affected by the currently staged files plus the root readme */
export function findAffectedMarkdowns(root: string, config: Config) {
	const affected = cp
		/* cspell:disable-next-line because of the filter */
		.execSync(sh`git diff --cached --name-only --diff-filter=MACT`, options)
		.trim()
		.split("\n")
		.filter((item): item is string => !!item);

	if (affected.length === 0) ERROR("no staged files found");

	if (config.affectedRegexes?.length) {
		INFO("adding the following expressions: ", config.affectedRegexes);
	}

	const allMatches = [
		...AFFECTED_FILE_MATCHES,
		...(config.affectedRegexes?.map((r) => new RegExp(r)) || []),
	];

	INFO("Checking affected files against regexes", affected, allMatches);

	const eligible = affected.filter((a) => allMatches.some((m) => a.match(m)));

	INFO("Found the following eligible affected files", eligible);

	const md = eligible.map((current) => {
		// git prints staged paths relative to the repository root, not the cwd
		return findNearestReadme(root, path.resolve(root, current));
	});

	const rootMd = path.join(root, "README.md");

	const dedupe = [...new Set([...md, rootMd])].filter(
		(item): item is string =>
			!!item && fs.existsSync(item) && !isIgnored(root, item, config),
	);

	INFO("Found the following readmes", dedupe);

	return dedupe;
}

export function getGitRoot() {
	let root = "";

	try {
		root = cp
			.execSync(sh`git rev-parse --show-toplevel`, {
				...options,
				stdio: ["ignore", "pipe", "ignore"],
			})
			.trim();
	} catch {
		// handled below
	}

	if (!root) {
		throw new Error("auto-readme must be run inside a git repository");
	}

	INFO("found git root at location: ", root);

	return root;
}

/**
 * Markdown files in the repository that git does not ignore: tracked files plus
 * untracked files not excluded by `.gitignore` (nested files and the global
 * excludes included). Build output such as `dist/README.md` is skipped
 */
export function getMarkdownPaths(root: string, config: Config) {
	const pattern = `**/${config?.onlyReadmes ? "README" : "*"}.md`;
	const isMarkdown = picomatch(pattern);
	const isExcluded = picomatch(IGNORED_GLOBS);

	const files = cp
		.execFileSync(
			"git",
			["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
			{ cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
		)
		.split("\0")
		.filter((file) => file && isMarkdown(file) && !isExcluded(file));

	return Array.from(new Set(files), (file) =>
		path.resolve(root, file),
	).filter(
		// tracked files deleted from the working tree are still listed
		(file) => fs.existsSync(file) && !isIgnored(root, file, config),
	);
}
