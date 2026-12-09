import { afterEach, expect, it, vi } from "vitest";

import { reportError, reportWarning } from "./log";

afterEach(vi.restoreAllMocks);

it.each([
	[reportError, "error"],
	[reportWarning, "warn"],
])("%o prints to stderr without --verbose", (report, level) => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});

	report("something happened");

	expect(spy).toHaveBeenCalledOnce();
	const [message] = spy.mock.calls[0] as [string];
	expect(message).toContain(`auto-readme ${level}`);
	expect(message).toContain("something happened");
});
