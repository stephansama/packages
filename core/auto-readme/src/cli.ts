#!/usr/bin/env node

import { run } from "./index";
import { reportError } from "./log";

try {
	process.exitCode = await run();
} catch (error) {
	// unexpected failures (invalid config, not a git repository) are printed
	// without a stack trace unless running with --verbose
	const verbose = process.argv.some((a) => a === "-v" || a === "--verbose");
	const message =
		error instanceof Error && !verbose ? error.message : String(error);
	reportError(
		verbose && error instanceof Error ? (error.stack ?? message) : message,
	);
	process.exitCode = 1;
}
