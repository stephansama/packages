import { fromMarkdown } from "mdast-util-from-markdown";
import * as cp from "node:child_process";
import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import path from "node:path";
import { Spinner } from "picospinner";

import type { Formatter } from "./format";
import type { Config } from "./schema";

import { parseArguments } from "./arguments";
import { findMarkerProblems, loadAstComments } from "./comment";
import { loadConfig } from "./config";
import { loadActionData } from "./data";
import { loadFormatter } from "./format";
import { INFO, reportError, reportWarning } from "./log";
import { parse } from "./pipeline";
import {
	dedupeByRealpath,
	findAffectedMarkdowns,
	getGitRoot,
	getMarkdownPaths,
} from "./utilities";

export type { Config } from "./schema";

type FileResult =
	| { message: string; path: string; status: "failed" }
	| { path: string; status: "changed" | "skipped" | "unchanged" };

/**
 * Run auto-readme with the cli arguments of the current process. Resolves to
 * the exit code: `0` on success, `1` when a readme failed to update or, with
 * `--check`, when a readme is out of date
 */
export async function run(): Promise<number> {
	const arguments_ = await parseArguments();
	const config: Config = (await loadConfig(arguments_)) || {};

	INFO("Loaded the following configuration:", config);

	const root = getGitRoot();
	const isAffected = arguments_.changes;
	const isCheck = arguments_.check;

	INFO(`Loading ${isAffected ? "affected " : "all "}files`);

	const paths = await dedupeByRealpath(
		isAffected
			? findAffectedMarkdowns(root, config)
			: await getMarkdownPaths(root, config),
	);

	INFO("Loaded the following files:", paths.join("\n"));

	if (paths.length === 0) {
		let message = "no ";
		if (isAffected) message += "affected ";
		reportWarning(`${message}markdown files found under ${root}`);
		return 0;
	}

	const format = await getFormatter(config, root);

	const spinner =
		!arguments_.verbose && process.stderr.isTTY && makeSpinner();
	if (spinner) spinner.start();

	const results = await Promise.all(
		paths.map((file) =>
			processFile(file, root, config, format, isCheck).catch(
				(error: unknown): FileResult => ({
					message: describeError(error),
					path: file,
					status: "failed",
				}),
			),
		),
	);

	if (spinner) spinner.stop();

	return report(results, root, isCheck, isAffected);
}

/** Error message including its causes (plugins often wrap the real error) */
function describeError(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	if (error.cause === undefined) return error.message;
	return `${error.message}\ncaused by: ${describeError(error.cause)}`;
}

async function getFormatter(config: Config, root: string) {
	if (!config.enablePrettier) return;

	const format = await loadFormatter([process.cwd(), root]);

	if (!format) {
		reportWarning(
			"prettier is not installed in this project, skipping formatting (install prettier or set enablePrettier to false)",
		);
	}

	return format;
}

function makeSpinner() {
	return new Spinner("Updating readme...", { colors: { spinner: "red" } });
}

async function processFile(
	file: string,
	root: string,
	config: Config,
	format: Formatter | undefined,
	isCheck: boolean,
): Promise<FileResult> {
	const current = await fsp.readFile(file, { encoding: "utf8" });

	// get rid of ast via garbage collector faster
	const { actions, problems } = (() => {
		const ast = fromMarkdown(current);
		const problems = findMarkerProblems(ast);
		return {
			actions: problems.length > 0 ? [] : loadAstComments(ast),
			problems,
		};
	})();

	if (problems.length > 0) {
		return { message: problems.join("\n"), path: file, status: "failed" };
	}

	if (actions.length === 0 && !config.enableUsage && !config.enableToc) {
		INFO("no action comments or plugins found, skipping", file);
		return { path: file, status: "skipped" };
	}

	const data = await loadActionData(actions, file, root);

	INFO("Loaded comment action data", data);

	const generated = await parse(current, file, config, data);
	const content = format ? await format(generated, file) : generated;

	if (content === current) return { path: file, status: "unchanged" };

	if (!isCheck) await fsp.writeFile(file, content);

	return { path: file, status: "changed" };
}

function relative(file: string) {
	return path.relative(process.cwd(), file);
}

function report(
	results: FileResult[],
	root: string,
	isCheck: boolean,
	isAffected: boolean,
) {
	const failed = results.filter((r) => r.status === "failed");
	const changed = results.filter((r) => r.status === "changed");

	for (const result of failed) {
		reportError(
			`${relative(result.path)}\n  ${result.message.replaceAll("\n", "\n  ")}`,
		);
	}

	if (isCheck) {
		for (const result of changed) {
			reportError(`${relative(result.path)} is out of date`);
		}

		if (changed.length > 0) {
			reportError(
				`${changed.length} file(s) out of date, run auto-readme without --check to update them`,
			);
		}

		return failed.length > 0 || changed.length > 0 ? 1 : 0;
	}

	if (isAffected && changed.length > 0) {
		INFO("adding updated files to git stage");

		// stage the file that was written, not a symlink pointing at it
		const files = changed.map((r) => fs.realpathSync(r.path));
		cp.execFileSync("git", ["add", "--", ...files], {
			cwd: root,
			stdio: "inherit",
		});
	}

	return failed.length > 0 ? 1 : 0;
}
