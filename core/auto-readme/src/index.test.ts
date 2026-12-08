/* eslint-disable e18e/prefer-static-regex */
import * as fsp from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Config } from "./schema";

import { run } from "./index";

const mocks = vi.hoisted(() => ({
	execFileSync: vi.fn(),
	findAffectedMarkdowns: vi.fn(),
	getGitRoot: vi.fn(),
	getMarkdownPaths: vi.fn(),
	loadActionData: vi.fn(),
	loadConfig: vi.fn(),
	loadFormatter: vi.fn(),
	parse: vi.fn(),
	parseArguments: vi.fn(),
	reportError: vi.fn(),
	reportWarning: vi.fn(),
	spinner: { start: vi.fn(), stop: vi.fn() },
}));

vi.mock("picospinner", () => ({
	Spinner: vi.fn(function () {
		return mocks.spinner;
	}),
}));
vi.mock("node:child_process", () => ({ execFileSync: mocks.execFileSync }));
vi.mock("./arguments", () => ({ parseArguments: mocks.parseArguments }));
vi.mock("./config", () => ({ loadConfig: mocks.loadConfig }));
vi.mock("./data", () => ({ loadActionData: mocks.loadActionData }));
vi.mock("./format", () => ({ loadFormatter: mocks.loadFormatter }));
vi.mock("./pipeline", () => ({ parse: mocks.parse }));
vi.mock("./log", () => ({
	INFO: vi.fn(),
	reportError: mocks.reportError,
	reportWarning: mocks.reportWarning,
}));
vi.mock("./utilities", async (importOriginal) => {
	const { dedupeByRealpath } =
		await importOriginal<typeof import("./utilities")>();
	return {
		dedupeByRealpath,
		findAffectedMarkdowns: mocks.findAffectedMarkdowns,
		getGitRoot: mocks.getGitRoot,
		getMarkdownPaths: mocks.getMarkdownPaths,
	};
});

const stale = "# demo\n\n<!-- PKG start -->\n<!-- PKG end -->\n";
const generated = "# demo\n\n<!-- PKG start -->\n\ntable\n\n<!-- PKG end -->\n";

let root: string;
let readme: string;

function errors() {
	return mocks.reportError.mock.calls.map(([message]) => String(message));
}

function setup(
	arguments_: Partial<Record<"changes" | "check" | "verbose", boolean>>,
	config?: Config,
) {
	mocks.parseArguments.mockResolvedValue({
		changes: false,
		check: false,
		verbose: false,
		...arguments_,
	});
	mocks.loadConfig.mockResolvedValue(config ?? { enablePrettier: false });
}

beforeEach(async () => {
	root = await fsp.realpath(
		await fsp.mkdtemp(path.join(os.tmpdir(), "auto-readme-run-")),
	);
	readme = path.join(root, "README.md");
	await fsp.writeFile(readme, stale);

	mocks.getGitRoot.mockReturnValue(root);
	mocks.getMarkdownPaths.mockResolvedValue([readme]);
	mocks.findAffectedMarkdowns.mockReturnValue([readme]);
	mocks.loadActionData.mockResolvedValue([]);
	mocks.parse.mockResolvedValue(generated);
	// eslint-disable-next-line unicorn/no-useless-undefined
	mocks.loadFormatter.mockResolvedValue(undefined);
});

afterEach(async () => {
	vi.clearAllMocks();
	await fsp.rm(root, { force: true, recursive: true });
});

it("writes updated readmes and exits with 0", async () => {
	setup({});

	expect(await run()).toBe(0);
	expect(await fsp.readFile(readme, "utf8")).toBe(generated);
	expect(mocks.execFileSync).not.toHaveBeenCalled();
});

it("warns and exits with 0 when no markdown files are found", async () => {
	setup({});
	mocks.getMarkdownPaths.mockResolvedValue([]);

	expect(await run()).toBe(0);
	expect(mocks.reportWarning).toHaveBeenCalledWith(
		expect.stringContaining("no markdown files found"),
	);
});

it("names affected files in the warning when --changes finds none", async () => {
	setup({ changes: true });
	mocks.findAffectedMarkdowns.mockReturnValue([]);

	expect(await run()).toBe(0);
	expect(mocks.reportWarning).toHaveBeenCalledWith(
		expect.stringContaining("no affected markdown files found"),
	);
});

it("--check does not write and exits with 1 when a readme is out of date", async () => {
	setup({ check: true });

	expect(await run()).toBe(1);
	expect(await fsp.readFile(readme, "utf8")).toBe(stale);
	expect(
		errors().some((message) =>
			message.includes("README.md is out of date"),
		),
	).toBe(true);
	expect(
		errors().some((message) => message.includes("1 file(s) out of date")),
	).toBe(true);
});

it("--check exits with 0 when every readme is up to date", async () => {
	setup({ check: true });
	mocks.parse.mockResolvedValue(stale);

	expect(await run()).toBe(0);
	expect(mocks.reportError).not.toHaveBeenCalled();
});

it("--changes stages only the readmes that changed", async () => {
	const unchanged = path.join(root, "docs.md");
	await fsp.writeFile(unchanged, stale);
	setup({ changes: true });
	mocks.findAffectedMarkdowns.mockReturnValue([readme, unchanged]);
	mocks.parse.mockImplementation((_content: string, file: string) =>
		file === readme ? generated : stale,
	);

	expect(await run()).toBe(0);
	expect(mocks.execFileSync).toHaveBeenCalledWith(
		"git",
		["add", "--", readme],
		expect.objectContaining({ cwd: root }),
	);
});

it("--changes does not stage anything when nothing changed", async () => {
	setup({ changes: true });
	mocks.parse.mockResolvedValue(stale);

	expect(await run()).toBe(0);
	expect(mocks.execFileSync).not.toHaveBeenCalled();
});

it("reports marker problems and leaves the file untouched", async () => {
	await fsp.writeFile(readme, "# demo\n\n<!-- PGK start -->\n");
	setup({});

	expect(await run()).toBe(1);
	expect(mocks.parse).not.toHaveBeenCalled();
	expect(errors().join("\n")).toMatch(/line 3: unknown action "PGK"/);
});

it("skips readmes without markers when no plugin is enabled", async () => {
	await fsp.writeFile(readme, "# demo\n");
	setup({});

	expect(await run()).toBe(0);
	expect(mocks.parse).not.toHaveBeenCalled();
});

it("processes readmes without markers when only enableToc is set", async () => {
	await fsp.writeFile(readme, "# demo\n");
	setup({}, { enablePrettier: false, enableToc: true });

	expect(await run()).toBe(0);
	expect(mocks.parse).toHaveBeenCalled();
});

it("reports errors thrown while processing a file with their cause", async () => {
	setup({});
	mocks.parse.mockRejectedValue(
		new Error("Cannot parse example", {
			cause: new Error("missing preset"),
		}),
	);

	expect(await run()).toBe(1);
	expect(errors().join("\n")).toContain(
		"Cannot parse example\n  caused by: missing preset",
	);
});

it("reports non error values thrown while processing a file", async () => {
	setup({});
	mocks.parse.mockRejectedValue("plain failure");

	expect(await run()).toBe(1);
	expect(errors().join("\n")).toContain("plain failure");
});

it("formats generated output with prettier before comparing", async () => {
	setup({ check: true }, { enablePrettier: true });
	const format = vi.fn().mockResolvedValue(stale);
	mocks.loadFormatter.mockResolvedValue(format);

	expect(await run()).toBe(0);
	expect(format).toHaveBeenCalledWith(generated, readme);
});

it("warns when prettier is enabled but not installed", async () => {
	setup({}, { enablePrettier: true });

	expect(await run()).toBe(0);
	expect(mocks.reportWarning).toHaveBeenCalledWith(
		expect.stringContaining("prettier is not installed"),
	);
	expect(await fsp.readFile(readme, "utf8")).toBe(generated);
});

it("does not look for prettier when enablePrettier is false", async () => {
	setup({});

	await run();

	expect(mocks.loadFormatter).not.toHaveBeenCalled();
});

it("falls back to an empty config", async () => {
	setup({});
	// eslint-disable-next-line unicorn/no-useless-undefined
	mocks.loadConfig.mockResolvedValue(undefined);

	expect(await run()).toBe(0);
});

it("shows a spinner only on an interactive terminal without --verbose", async () => {
	const isTTY = process.stderr.isTTY;
	process.stderr.isTTY = true;

	try {
		setup({});
		await run();
		expect(mocks.spinner.start).toHaveBeenCalledOnce();
		expect(mocks.spinner.stop).toHaveBeenCalledOnce();

		vi.clearAllMocks();
		setup({ verbose: true });
		await run();
		expect(mocks.spinner.start).not.toHaveBeenCalled();
	} finally {
		process.stderr.isTTY = isTTY;
	}
});

it("generates a symlinked readme once and stages its target", async () => {
	const target = path.join(root, "guide.md");
	const link = path.join(root, "docs", "README.md");
	await fsp.writeFile(target, stale);
	await fsp.mkdir(path.dirname(link));
	await fsp.symlink(target, link);
	setup({ changes: true });
	mocks.findAffectedMarkdowns.mockReturnValue([link, target]);

	expect(await run()).toBe(0);
	expect(mocks.parse).toHaveBeenCalledExactlyOnceWith(
		stale,
		target,
		expect.anything(),
		expect.anything(),
	);
	expect(mocks.execFileSync).toHaveBeenCalledWith(
		"git",
		["add", "--", target],
		expect.anything(),
	);
});

it("stages the target when only the symlink is listed", async () => {
	const target = path.join(root, "guide.md");
	const link = path.join(root, "docs", "README.md");
	await fsp.writeFile(target, stale);
	await fsp.mkdir(path.dirname(link));
	await fsp.symlink(target, link);
	setup({ changes: true });
	mocks.findAffectedMarkdowns.mockReturnValue([link]);

	expect(await run()).toBe(0);
	expect(await fsp.readFile(target, "utf8")).toBe(generated);
	expect(mocks.execFileSync).toHaveBeenCalledWith(
		"git",
		["add", "--", target],
		expect.anything(),
	);
});
