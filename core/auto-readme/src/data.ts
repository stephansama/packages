import { getPackages } from "@manypkg/get-packages";
import * as fs from "node:fs";
import path from "node:path";
import { readPackageJSON } from "pkg-types";
import { zod2md } from "zod2md";

import type { AstComments } from "./comment";

import {
	loadActionYaml,
	loadCatalogs,
	loadMcpServers,
	loadSkillsLock,
} from "./utilities";

const quoteRegex = /^["']|["']$/g;

export type ActionData = Awaited<ReturnType<typeof loadActionData>>;

/**
 * Look up `name=value` parameters of an action comment. Only exact names match
 * (`path` does not match `pathname=`) and surrounding quotes are removed
 */
export function createFindParameter(parameterList: string[]) {
	return function (parameterName: string) {
		const prefix = `${parameterName}=`;
		const parameter = parameterList?.find((p) => p.startsWith(prefix));
		return parameter?.slice(prefix.length).replaceAll(quoteRegex, "");
	};
}

export async function loadActionData(
	actions: AstComments,
	file: string,
	root: string,
) {
	const startActions = actions.filter((action) => action.isStart);
	return await Promise.all(
		startActions.map(async (action) => {
			const find = createFindParameter(action.parameters);
			switch (action.action) {
				case "ACTION": {
					const baseDirectory = path.dirname(file);
					const actionYaml = await loadActionYaml(baseDirectory);
					return {
						action: action.action,
						actionYaml,
						parameters: action.parameters,
					};
				}

				case "BADGE": {
					const inputPath = find("path");
					const filename = inputPath
						? path.resolve(path.dirname(file), inputPath)
						: path.dirname(file);
					const pkgJson = await readPackageJSON(filename);
					const catalogs = await loadCatalogs(path.dirname(file));
					const mcp = action.parameters.includes("--skip-mcp")
						? undefined
						: await loadMcpServers(file);
					const skills = action.parameters.includes("--skip-skills")
						? undefined
						: await loadSkillsLock(file);
					return {
						action: action.action,
						catalogs: catalogs,
						mcp,
						parameters: action.parameters,
						pkgJson,
						skills,
					};
				}

				case "PKG": {
					const inputPath = find("path");
					const filename = inputPath
						? path.resolve(path.dirname(file), inputPath)
						: path.dirname(file);
					const pkgJson = await readPackageJSON(filename);
					const catalogs = await loadCatalogs(path.dirname(file));
					return {
						action: action.action,
						catalogs: catalogs,
						parameters: action.parameters,
						pkgJson,
					};
				}

				case "USAGE": {
					return {
						action: action.action,
						parameters: action.parameters,
					};
				}

				case "WORKSPACE": {
					const workspaces = await getPackages(path.dirname(file));
					const pnpmPath = path.resolve(root, "pnpm-workspace.yaml");
					const isPnpm = fs.existsSync(pnpmPath);
					return {
						action: action.action,
						isPnpm,
						parameters: action.parameters,
						root,
						workspaces,
					};
				}

				case "ZOD": {
					if (action.format === "LIST") {
						throw new Error(
							'ZOD-LIST is not supported, use <!-- ZOD path="./schema.ts" start --> to render a table',
						);
					}

					const inputPath = find("path");
					if (!inputPath) {
						const error = `ZOD marker is missing a path, for example <!-- ZOD path="./schema.ts" start -->`;
						throw new Error(error);
					}

					const body = await zod2md({
						entry: path.resolve(path.dirname(file), inputPath),
						// underscores stand in for spaces in unquoted titles
						title:
							find("title")?.replaceAll("_", " ") || "Zod Schema",
					});

					return {
						action: action.action,
						body,
						parameters: action.parameters,
					};
				}

				default: {
					throw new Error(
						`action ${(action as { action: string }).action} is not implemented`,
					);
				}
			}
		}),
	);
}
