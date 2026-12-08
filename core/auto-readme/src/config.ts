import { cosmiconfig, getDefaultSearchPlaces } from "cosmiconfig";
import deepmerge from "deepmerge";
import * as fs from "node:fs";
import path from "node:path";
import * as toml from "smol-toml";
import * as z from "zod";

import type { Arguments } from "./arguments";

import { INFO, WARN } from "./log";
import { configSchema } from "./schema";

const moduleName = "autoreadme";

const searchPlaces = getSearchPlaces();

const loaders = { [".toml"]: loadToml };

export async function loadConfig(arguments_: Partial<Arguments>) {
	const explorer = cosmiconfig(moduleName, { loaders, searchPlaces });

	const search = arguments_.config
		? await explorer.load(resolveConfigPath(arguments_.config))
		: await explorer.search();

	if (search) {
		INFO("found configuration file at: ", search.filepath);
		INFO("loaded cosmiconfig", search.config);
	} else {
		WARN("no config file found");
		INFO("using default configuration");
	}

	arguments_ = removeUnset(arguments_);

	INFO("merging config with args", arguments_);

	const result = configSchema.safeParse(
		deepmerge((search?.config as object) || {}, arguments_, {
			arrayMerge: (_, sourceArray) => sourceArray as unknown[],
		}),
	);

	if (!result.success) {
		const source = search?.filepath ?? "cli arguments";
		throw new Error(
			`invalid configuration in ${source}\n${z.prettifyError(result.error)}`,
		);
	}

	return result.data;
}

export function loadToml(_filepath: string, content: string) {
	return toml.parse(content);
}

function getSearchPlaces() {
	return [
		...getDefaultSearchPlaces(moduleName),
		`.${moduleName}rc.toml`,
		`.config/.${moduleName}rc`,
		`.config/${moduleName}rc.toml`,
		`.config/.${moduleName}rc.toml`,
		`.config/.${moduleName}rc.json`,
		`.config/.${moduleName}rc.yaml`,
		`.config/.${moduleName}rc.yml`,
	];
}

/**
 * Drop cli values that were not passed. Explicit values, including `false`, `0`
 * and empty strings, override the config file
 */
function removeUnset(object: object) {
	return Object.fromEntries(
		Object.entries(object).filter(([, value]) => value !== undefined),
	);
}

/**
 * Resolve an explicit `--config` path against the working directory. A path
 * that does not exist is an error instead of silently using the defaults
 */
function resolveConfigPath(file: string) {
	const resolved = path.resolve(file);
	if (!fs.existsSync(resolved)) {
		throw new Error(`config file not found: ${resolved}`);
	}
	return resolved;
}
