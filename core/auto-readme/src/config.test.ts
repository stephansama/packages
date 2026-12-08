/* eslint-disable e18e/prefer-static-regex */
import { afterEach, expect, it, vi } from "vitest";

import * as module from "./config";
import * as logger from "./log";
import { configSchema } from "./schema";

const searchMock = vi.hoisted(() => ({ mock: vi.fn() }));

const mocks = vi.hoisted(() => ({
	cosmiconfig: vi.fn().mockReturnValue({ search: searchMock.mock }),
	deepmerge: vi.fn(),
	getDefaultSearchPlaces: vi.fn().mockReturnValue([]),
}));

vi.mock("cosmiconfig", () => ({
	cosmiconfig: mocks.cosmiconfig,
	getDefaultSearchPlaces: mocks.getDefaultSearchPlaces,
}));

vi.mock("deepmerge", () => ({ default: mocks.deepmerge }));

const toml = String.raw;
const mockToml = toml`
key = "value"

[nested]
key = "value"
`;

afterEach(vi.clearAllMocks);

it("loadsToml properly", () => {
	const object = module.loadToml("", mockToml);
	expect(object).toBeTruthy();
});

it("throws an error when invalid toml is provided to loadsToml", () => {
	const trim = mockToml.trim();
	const size = trim.length;
	const trimmed = trim.slice(0, size - 1); // remove the last character to invalidate the toml

	expect(() => module.loadToml("", trimmed)).toThrowError();
});

it("loads the default config", async () => {
	const infoSpy = vi.spyOn(logger, "INFO");
	const warnSpy = vi.spyOn(logger, "WARN");

	searchMock.mock.mockResolvedValue("truthy");

	const loaded = await module.loadConfig({});
	// eslint-disable-next-line unicorn/no-useless-undefined
	const defaultConfig = configSchema.parse(undefined);

	expect(infoSpy).toHaveBeenCalled();
	expect(warnSpy).not.toHaveBeenCalled();
	expect(loaded?.verbose).toBe(defaultConfig?.verbose);
	expect(loaded?.defaultLanguage).toBe(defaultConfig?.defaultLanguage);
});

it("only lets cli values that were passed override the config file", async () => {
	searchMock.mock.mockResolvedValue({
		config: { enablePrettier: false, ignoreGlobs: ["examples/**"] },
		filepath: "",
	});

	await module.loadConfig({
		enablePrettier: undefined,
		enableToc: false,
		ignoreGlobs: undefined,
		verbose: true,
	});

	expect(mocks.deepmerge).toHaveBeenCalledWith(
		{ enablePrettier: false, ignoreGlobs: ["examples/**"] },
		{ enableToc: false, verbose: true },
		expect.anything(),
	);
});

it("warns the user when the supplied config cannot be found", async () => {
	const infoSpy = vi.spyOn(logger, "INFO");
	const warnSpy = vi.spyOn(logger, "WARN");

	searchMock.mock.mockResolvedValue("");

	const loaded = await module.loadConfig({ config: "./schema.js" });
	// eslint-disable-next-line unicorn/no-useless-undefined
	const defaultConfig = configSchema.parse(undefined);

	expect(infoSpy).toHaveBeenCalled();
	expect(warnSpy).toHaveBeenCalled();
	expect(loaded?.verbose).toBe(defaultConfig?.verbose);
	expect(loaded?.defaultLanguage).toBe(defaultConfig?.defaultLanguage);
});

it("names the config file when the merged config is invalid", async () => {
	searchMock.mock.mockResolvedValue({
		config: { disableEmojis: "yes" },
		filepath: "/repo/.autoreadmerc.json",
	});
	mocks.deepmerge.mockReturnValueOnce({ disableEmojis: "yes" });

	await expect(module.loadConfig({})).rejects.toThrow(
		/invalid configuration in \/repo\/\.autoreadmerc\.json\n.*disableEmojis/s,
	);
});

it("blames the cli arguments when there is no config file", async () => {
	searchMock.mock.mockResolvedValue("");
	mocks.deepmerge.mockReturnValueOnce({ enableToc: "yes" });

	await expect(module.loadConfig({})).rejects.toThrow(
		"invalid configuration in cli arguments",
	);
});
