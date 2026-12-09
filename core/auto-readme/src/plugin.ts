import type { Root, RootContent } from "mdast";
import type { Plugin } from "unified";

import { zone } from "@stephansama/mdast-zone";
import Handlebars from "handlebars";
import { markdownTable } from "markdown-table";
import { fromMarkdown } from "mdast-util-from-markdown";
import path from "node:path";

import type { ActionData } from "./data";
import type { Config } from "./schema";
import type { TemplateContext } from "./utilities";

import { getContrastText } from "./color";
import { createZoneName, parseComment } from "./comment";
import { createFindParameter } from "./data";
import { getSimpleIconColor } from "./icon";
import { INFO } from "./log";
import { defaultTableHeadings, defaultTemplates } from "./schema";
import {
	collapseBadges,
	createMcpBadge,
	createSkillBadge,
	DEFAULT_COLLAPSE_BADGES_AFTER,
	getMcpBadgeStyle,
	getSkillBadgeStyle,
	resolveVersion,
} from "./utilities";

function createHeading(
	headings: (keyof NonNullable<Config["templates"]>["emojis"])[],
	disableEmojis = false,
	emojis: typeof defaultTemplates.emojis = defaultTemplates.emojis,
) {
	return headings.map((h) => {
		const label = h?.at(0)?.toUpperCase() + h?.slice(1);
		const emoji = disableEmojis ? "" : emojis[h];
		return emoji ? `${emoji} ${label}` : label;
	});
}

/** `PKG-LIST` bullet for one dependency */
function dependencyItem(
	name: string,
	version: string,
	url: string,
	isDevelopment: boolean,
) {
	let item = `- [${name}](${url}): \`${version}\``;
	if (isDevelopment) item += " (dev)";
	return item;
}

/** A default that is missing, empty or only whitespace renders nothing */
function hasDefault(value: unknown) {
	if (value === undefined || value === null) return false;
	return typeof value !== "string" || value.trim() !== "";
}

/**
 * Wrap text in an inline code span, widening the fence if it contains a
 * backtick
 */
function inlineCode(text: string) {
	return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
}

function isRequired(required: unknown) {
	return required === true || required === "true";
}

/**
 * Markdown link to a workspace package's readme, relative to the readme being
 * generated
 */
function linkPackage(
	pkg: { dir: string; packageJson: { name: string } },
	config: Config,
	readmeDirectory: string,
) {
	const { name } = pkg.packageJson;
	const scoped = config.removeScope
		? name.replace(config.removeScope, "")
		: name;
	const link = path
		.relative(readmeDirectory, path.resolve(pkg.dir, "README.md"))
		.split(path.sep)
		.join("/");
	return `[${scoped}](${link})`;
}

/**
 * `### <emoji> <title>` section heading lines, or none when
 * `disableMarkdownHeadings` is set
 */
function sectionHeading(config: Config, emoji: string, title: string) {
	if (config.disableMarkdownHeadings) return [];
	let heading = "### ";
	if (!config.disableEmojis) heading += `${emoji} `;
	return [heading + title, ""];
}

/** Single-line GFM table cell text with `|` escaped */
function tableCell(value: string | undefined) {
	if (value === undefined) return "";
	return String(value)
		.replaceAll(/\s*\n\s*/g, " ")
		.trim()
		.replaceAll("|", String.raw`\|`);
}

function wrapRequired(required: boolean | undefined, input: string) {
	if (!required) return input;
	return `<b>*${input}</b>`;
}

export const autoReadmeRemarkPlugin: Plugin<[Config, ActionData], Root> =
	(config, data) => (tree, file) => {
		// links are written relative to the readme being generated
		const readmeDirectory = file.path
			? path.dirname(file.path)
			: process.cwd();

		zone(tree, createZoneName("ZOD"), function (start, _, end) {
			const zod = data.find((d) => d?.action === "ZOD");
			if (!zod?.body) {
				throw new Error(
					"ZOD marker found but no schema was generated, check its path= parameter",
				);
			}

			const ast = fromMarkdown(zod.body);
			return [start, ast, end];
		});

		zone(tree, createZoneName("BADGE"), function (start, _, end) {
			const first = data.find((d) => d?.action === "BADGE");
			const dependencyTypes = config.badgeOptions?.dependencyTypes || [
				"dependencies",
				"devDependencies",
			];

			const allDependencies = Object.assign<
				Record<string, string>,
				Record<string, string>
			>(
				{},
				// @ts-expect-error no error
				...dependencyTypes.map(
					(dependencyType) => first?.pkgJson?.[dependencyType] || {},
				),
			);

			const skipTemplates =
				first?.parameters.includes(`--skip-templates`);

			const templateBadges =
				(!skipTemplates &&
					config.badgeOptions?.templates.map((template) => {
						type TemplateType = Partial<
							Record<
								| "escaped_name"
								| "key"
								| "name"
								| "unscoped_name"
								| "value"
								| "version",
								string
							>
						>;

						const compiledImage = Handlebars.compile<TemplateType>(
							template.image,
						);

						const compiledUrl = Handlebars.compile<TemplateType>(
							template.url,
						);

						const name = first?.pkgJson?.name || "";
						const version = first?.pkgJson?.version;
						const scope =
							(first?.pkgJson?.name?.includes("@") &&
								first.pkgJson.name.split("/").at(0)) ||
							"";

						const context = {
							escaped_name: encodeURIComponent(name),
							key: name,
							name,
							scope,
							unscoped_name: name?.replace(`${scope}/`, ""),
							value: version,
							version,
						};

						const image = compiledImage(context);
						const url = compiledUrl(context);

						return `[![${template.label}](${image})](${url})`;
					})) ||
				[];

			const packageBadges = new Array<string>();
			const md = String.raw;

			INFO(JSON.stringify(allDependencies, undefined, 2));

			for (const [key, version] of Object.entries(allDependencies)) {
				const [color, slug] = getSimpleIconColor(key);
				if (!color) continue;

				const contrastText = getContrastText(color);
				const linkUrl = `https://npmx.dev/package/${key}`;
				const badgeKey = key
					.replaceAll("-", "--")
					.replaceAll("_", "__");
				const imageUrl = `https://img.shields.io/badge/${badgeKey}-${resolveVersion(
					{
						catalogs: first?.catalogs,
						name: key,
						version,
					},
				)}-${color}.svg?logo=${slug}&logoColor=${contrastText}&labelColor=${color}`;
				packageBadges.push(md`[![${key}](${imageUrl})](${linkUrl})`);
			}

			const skipMcp = first?.parameters.includes("--skip-mcp");
			const mcpBadges = skipMcp
				? []
				: Object.entries(first?.mcp?.mcpServers || {}).map(
						([name, server]) => createMcpBadge(name, server),
					);

			const skipSkills = first?.parameters.includes("--skip-skills");
			const skillBadges = skipSkills
				? []
				: Object.entries(first?.skills?.skills || {}).map(
						([name, skill]) => createSkillBadge(name, skill),
					);

			const find = createFindParameter(first?.parameters || []);
			const collapseAfter =
				Number(find("collapse")) || DEFAULT_COLLAPSE_BADGES_AFTER;

			const ast = fromMarkdown(
				[
					templateBadges.filter(Boolean).join("\n"),
					packageBadges.filter(Boolean).join("\n"),
					collapseBadges(
						mcpBadges,
						getMcpBadgeStyle(),
						collapseAfter,
					),
					collapseBadges(
						skillBadges,
						getSkillBadgeStyle(),
						collapseAfter,
					),
				]
					.filter(Boolean)
					.join("\n\n"),
			);

			return [start, ast, end];
		});

		zone(tree, createZoneName("ACTION"), function (start, _, end) {
			const value = start.type === "html" && start.value;
			const options = value && parseComment(value);
			if (!options) {
				throw new Error(
					`not able to parse ACTION marker ${value || "(empty)"}`,
				);
			}

			const first = data.find((d) => d?.action === "ACTION");
			const inputs = Object.entries(first?.actionYaml?.inputs || {});
			const outputs = Object.entries(first?.actionYaml?.outputs || {});
			const inputsHeading = sectionHeading(config, "🧰", "Inputs");
			const outputsHeading = sectionHeading(config, "📤", "Outputs");

			if (options.format === "LIST") {
				const sections: string[] = [];

				if (inputs.length > 0) {
					const items = inputs
						.toSorted(
							(a, b) =>
								Number(isRequired(b[1].required)) -
								Number(isRequired(a[1].required)),
						)
						.map(([key, input]) => {
							const name = wrapRequired(
								isRequired(input.required),
								key,
							);
							const fallback = hasDefault(input.default)
								? ` (default: ${inlineCode(String(input.default).trim())})`
								: "";
							const description = input.description
								?.trim()
								.replaceAll("\n", "\n  ");
							return `- ${name}${fallback}${description ? `\n\n  ${description}` : ""}`;
						});
					sections.push(...inputsHeading, items.join("\n"));
				}

				if (outputs.length > 0) {
					const items = outputs.map(([key, output]) => {
						const description = output.description
							?.trim()
							.replaceAll("\n", "\n  ");
						return `- ${key}${description ? `\n\n  ${description}` : ""}`;
					});
					if (sections.length > 0) sections.push("");
					sections.push(...outputsHeading, items.join("\n"));
				}

				const ast = fromMarkdown(sections.join("\n"));
				return [start, ast, end];
			}

			const headings =
				(config.headings?.ACTION?.length && config.headings.ACTION) ||
				defaultTableHeadings.ACTION!;

			const nodes: RootContent[] = [];

			if (inputs.length > 0) {
				const table = markdownTable([
					createHeading(
						headings,
						config.disableEmojis,
						config.templates?.emojis,
					),
					...inputs.map(([key, input]) =>
						headings.map((heading) => {
							switch (heading) {
								case "default": {
									return hasDefault(input.default)
										? inlineCode(tableCell(input.default))
										: "";
								}
								case "description": {
									return tableCell(input.description);
								}
								case "name": {
									return tableCell(key);
								}
								case "required": {
									return isRequired(input.required)
										? "yes"
										: "no";
								}
								default: {
									return "";
								}
							}
						}),
					),
				]);
				nodes.push(...fromMarkdown(inputsHeading.join("\n")).children, {
					type: "html",
					value: table,
				});
			}

			if (outputs.length > 0) {
				const table = markdownTable([
					createHeading(
						["name", "description"],
						config.disableEmojis,
						config.templates?.emojis,
					),
					...outputs.map(([key, output]) => [
						tableCell(key),
						tableCell(output.description),
					]),
				]);
				nodes.push(
					...fromMarkdown(outputsHeading.join("\n")).children,
					{
						type: "html",
						value: table,
					},
				);
			}

			return [start, ...nodes, end];
		});

		zone(tree, createZoneName("WORKSPACE"), function (start, _, end) {
			const value = start.type === "html" && start.value;
			const comment = value && parseComment(value);
			const workspace = data.find((d) => d?.action === "WORKSPACE");
			const templates = loadTemplates(config.templates);
			const packages = workspace?.workspaces?.packages || [];
			const headings =
				(config.headings?.WORKSPACE?.length &&
					config.headings?.WORKSPACE) ||
				defaultTableHeadings.WORKSPACE!;

			const visible = packages.filter((pkg) =>
				config.onlyShowPublicPackages ? !pkg.packageJson.private : true,
			);

			const heading = sectionHeading(config, "🏭", "workspace");

			if (comment && comment.format === "LIST") {
				const items = visible.map((pkg) => {
					const { description } = pkg.packageJson as {
						description?: string;
					};
					let item = `- ${linkPackage(pkg, config, readmeDirectory)}`;
					if (description) item += `: ${description}`;
					return item;
				});
				const ast = fromMarkdown([...heading, ...items].join("\n"));
				return [start, ast, end];
			}

			const tableHeadings = createHeading(
				headings,
				config.disableEmojis,
				config.templates?.emojis,
			);

			const table = markdownTable([
				tableHeadings || [],
				...visible.map((pkg) => {
					const { name } = pkg.packageJson;
					return headings?.map((heading) => {
						switch (heading) {
							case "description": {
								return (
									(
										pkg.packageJson as {
											description?: string;
										}
									)?.description ?? ""
								);
							}
							case "downloads": {
								return `![npm downloads](${templates.downloadImage(
									{
										name,
									},
								)})`;
							}
							case "name": {
								return linkPackage(
									pkg,
									config,
									readmeDirectory,
								);
							}
							case "version": {
								return `![npm version image](${templates.versionImage(
									{ uri_name: encodeURIComponent(name) },
								)})`;
							}
							default: {
								return "";
							}
						}
					});
				}),
			]);

			const ast = fromMarkdown([...heading, table].join("\n"));
			return [start, ast, end];
		});

		zone(tree, createZoneName("PKG"), function (start, _, end) {
			const value = start.type === "html" && start.value;
			const comment = value && parseComment(value);
			const first = data.find((d) => d?.action === "PKG");
			const templates = loadTemplates(config.templates);
			const headings =
				(config.headings?.PKG?.length && config.headings?.PKG) ||
				defaultTableHeadings.PKG!;

			const { dependencies = {}, devDependencies = {} } =
				first?.pkgJson || {};
			const heading = sectionHeading(config, "📦", "packages");

			if (comment && comment.format === "LIST") {
				const items = [
					...Object.entries(dependencies).map(([name, version]) =>
						dependencyItem(
							name,
							version,
							templates.registryUrl({ name }),
							false,
						),
					),
					...Object.entries(devDependencies).map(([name, version]) =>
						dependencyItem(
							name,
							version,
							templates.registryUrl({ name }),
							true,
						),
					),
				];
				const ast = fromMarkdown([...heading, ...items].join("\n"));
				return [start, ast, end];
			}

			function mapDependencies(isDevelopment: boolean) {
				return function ([name, version]: [string, string]) {
					const url = templates.registryUrl({ name });
					return headings.map((key) => {
						switch (key) {
							case "devDependency": {
								if (config.disableEmojis) {
									return `\`${isDevelopment}\``;
								}
								return isDevelopment ? "⌨️" : "👥";
							}
							case "name": {
								return `[${name}](${url})`;
							}
							case "version": {
								if (
									["workspace", "catalog", "*"].some((type) =>
										version.includes(type),
									)
								) {
									return `\`${version}\``;
								}

								return `![npm version](${templates.versionImage({ uri_name: encodeURIComponent(name) })})`;
							}
							default: {
								return "";
							}
						}
					});
				};
			}

			const table = markdownTable([
				createHeading(
					headings,
					config.disableEmojis,
					config.templates?.emojis,
				),
				...Object.entries(devDependencies).map(mapDependencies(true)),
				...Object.entries(dependencies).map(mapDependencies(false)),
			]);

			const tableAst = fromMarkdown([...heading, table].join("\n"));

			return [start, tableAst, end];
		});
	};

function loadTemplates(
	templates: Config["templates"],
): Record<
	keyof NonNullable<Config["templates"]>,
	(context: Partial<TemplateContext>) => string
> {
	if (!templates) throw new Error("templates are missing from the config");

	// eslint-disable-next-line @typescript-eslint/no-unsafe-return
	return Object.fromEntries(
		Object.entries(templates).map(([key, value]) => {
			if (typeof value !== "string") return [];
			return [key, Handlebars.compile(value)];
		}),
	);
}
