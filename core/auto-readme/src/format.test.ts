import * as fsp from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadFormatter } from "./format";

const mocks = vi.hoisted(() => ({
	format: vi.fn(),
	importModule: vi.fn(),
	resolveConfig: vi.fn(),
	resolveModule: vi.fn(),
}));

vi.mock("local-pkg", () => ({
	importModule: mocks.importModule,
	resolveModule: mocks.resolveModule,
}));
vi.mock("./log", () => ({ INFO: vi.fn() }));

let directory: string;

beforeEach(async () => {
	directory = await fsp.mkdtemp(
		path.join(os.tmpdir(), "auto-readme-format-"),
	);
	mocks.format.mockResolvedValue("formatted");
	mocks.resolveConfig.mockResolvedValue({ tabWidth: 2 });
});

afterEach(async () => {
	vi.clearAllMocks();
	await fsp.rm(directory, { force: true, recursive: true });
});

it("returns undefined when prettier is not installed", async () => {
	// eslint-disable-next-line unicorn/no-useless-undefined
	mocks.resolveModule.mockReturnValue(undefined);

	expect(await loadFormatter([directory])).toBeUndefined();
	expect(mocks.resolveModule).toHaveBeenCalledWith("prettier", {
		paths: [directory],
	});
	expect(mocks.importModule).not.toHaveBeenCalled();
});

it("formats with the project prettier config of the real file", async () => {
	const real = path.join(directory, "real.md");
	const link = path.join(directory, "README.md");
	await fsp.writeFile(real, "# x\n");
	await fsp.symlink(real, link);
	mocks.resolveModule.mockReturnValue("/project/node_modules/prettier");
	mocks.importModule.mockResolvedValue({
		default: { format: mocks.format, resolveConfig: mocks.resolveConfig },
	});

	const format = await loadFormatter([directory]);
	const output = await format?.("# x", link);

	const realpath = await fsp.realpath(real);
	expect(output).toBe("formatted");
	expect(mocks.resolveConfig).toHaveBeenCalledWith(realpath);
	expect(mocks.format).toHaveBeenCalledWith("# x", {
		filepath: realpath,
		tabWidth: 2,
	});
});

it("supports prettier modules without a default export", async () => {
	mocks.resolveModule.mockReturnValue("/project/node_modules/prettier");
	mocks.importModule.mockResolvedValue({
		format: mocks.format,
		resolveConfig: mocks.resolveConfig,
	});
	const missing = path.join(directory, "missing.md");

	const format = await loadFormatter([directory]);
	await format?.("# x", missing);

	// a file that does not exist yet keeps its own path
	expect(mocks.resolveConfig).toHaveBeenCalledWith(missing);
});
