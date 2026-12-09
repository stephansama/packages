import { importModule, resolveModule } from "local-pkg";
import * as fsp from "node:fs/promises";

import { INFO } from "./log";

/** Formats markdown in memory, or returns it untouched */
export type Formatter = (content: string, filepath: string) => Promise<string>;

type Prettier = Pick<typeof import("prettier"), "format" | "resolveConfig">;

/**
 * Resolve prettier from the project being processed (not from `PATH`) so a
 * project local install works under `pnpx` / `npx`. Returns `undefined` when
 * prettier is not installed
 */
export async function loadFormatter(
	paths: string[],
): Promise<Formatter | undefined> {
	const resolved = resolveModule("prettier", { paths });
	if (!resolved) return;

	INFO("formatting with prettier from", resolved);

	const prettier = await importModule<Prettier & { default?: Prettier }>(
		resolved,
	);
	const { format, resolveConfig } = prettier.default ?? prettier;

	return async (content, filepath) => {
		// resolve symbolic links so the config of the real file is used
		const realpath = await fsp.realpath(filepath).catch(() => filepath);
		const options = await resolveConfig(realpath);
		return await format(content, { ...options, filepath: realpath });
	};
}
