import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	reportError: vi.fn(),
	run: vi.fn(),
}));

vi.mock("./index", () => ({ run: mocks.run }));
vi.mock("./log", () => ({ reportError: mocks.reportError }));

const argv = process.argv;

beforeEach(() => {
	vi.resetModules();
	process.exitCode = undefined;
});

afterEach(() => {
	vi.clearAllMocks();
	process.argv = argv;
	process.exitCode = undefined;
});

it("sets the exit code returned by run", async () => {
	mocks.run.mockResolvedValue(1);

	await import("./cli");

	expect(process.exitCode).toBe(1);
	expect(mocks.reportError).not.toHaveBeenCalled();
});

it("prints only the message of an unexpected error", async () => {
	process.argv = ["node", "auto-readme"];
	mocks.run.mockRejectedValue(new Error("invalid configuration"));

	await import("./cli");

	expect(process.exitCode).toBe(1);
	expect(mocks.reportError).toHaveBeenCalledWith("invalid configuration");
});

it("prints the stack trace of an unexpected error with --verbose", async () => {
	process.argv = ["node", "auto-readme", "--verbose"];
	const error = new Error("invalid configuration");
	mocks.run.mockRejectedValue(error);

	await import("./cli");

	expect(process.exitCode).toBe(1);
	expect(mocks.reportError).toHaveBeenCalledWith(error.stack);
});

it("prints non error values", async () => {
	process.argv = ["node", "auto-readme", "-v"];
	mocks.run.mockRejectedValue("plain failure");

	await import("./cli");

	expect(mocks.reportError).toHaveBeenCalledWith("plain failure");
});
