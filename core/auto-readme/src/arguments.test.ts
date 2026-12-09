import { afterEach, expect, it, vi } from "vitest";

import * as module from "./arguments";

const yargs = vi.hoisted(() => ({
	alias: vi.fn(() => yargs),
	default: vi.fn(() => yargs),
	epilogue: vi.fn(() => yargs),
	help: vi.fn(() => yargs),
	options: vi.fn(() => yargs),
	parse: vi.fn(),
	terminalWidth: vi.fn(() => yargs),
	wrap: vi.fn(() => yargs),
}));

const debug = vi.hoisted(() => ({ default: { enable: vi.fn() } }));

vi.mock("obug", () => ({ enable: debug.default.enable }));

vi.mock("yargs", () => ({ default: yargs.default }));

afterEach(vi.clearAllMocks);

it("loads sets verbose when added", async () => {
	yargs.parse.mockResolvedValue({ verbose: true });
	await module.parseArguments();

	expect(debug.default.enable).toHaveBeenCalled();
});

it("does not set verbosity when not added", async () => {
	yargs.parse.mockResolvedValue({ verbose: false });
	await module.parseArguments();

	expect(debug.default.enable).not.toHaveBeenCalled();
});

it("does not give config options a yargs default so the config file wins", async () => {
	yargs.parse.mockResolvedValue({});
	await module.parseArguments();

	const options = (
		yargs.options.mock.calls as unknown as [
			Record<string, { default?: unknown; defaultDescription?: string }>,
		][]
	)[0][0];

	for (const key of [
		"enablePrettier",
		"onlyReadmes",
		"tocHeading",
		"defaultLanguage",
	]) {
		expect(options[key]).toBeDefined();
		expect(options[key]).not.toHaveProperty("default");
	}
	expect(options.enablePrettier?.defaultDescription).toBe("true");
});

it("only exposes named options", async () => {
	yargs.parse.mockResolvedValue({});
	await module.parseArguments();

	const options = (
		yargs.options.mock.calls as unknown as [Record<string, unknown>][]
	)[0][0];

	expect(options).not.toHaveProperty("undefined");
	expect(options).toHaveProperty("affectedRegexes");
	expect(options).not.toHaveProperty("templates");
});
