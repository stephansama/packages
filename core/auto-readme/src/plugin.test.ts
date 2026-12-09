/* eslint-disable e18e/prefer-static-regex */
import { remark } from "remark";
import { afterEach, expect, it, vi } from "vitest";

import type { ActionData } from "./data";
import type { Config } from "./schema";

import { autoReadmeRemarkPlugin } from "./plugin";
import { defaultTableHeadings, defaultTemplates } from "./schema";

const mocks = vi.hoisted(() => ({
	getContrastText: vi.fn().mockReturnValue("ffffff"),
	getSimpleIconColor: vi.fn().mockReturnValue(["61DAFB", "react"]),
	resolveVersion: vi
		.fn()
		.mockImplementation(({ version }: { version: string }) => version),
}));

vi.mock("./color", () => ({ getContrastText: mocks.getContrastText }));
vi.mock("./icon", () => ({ getSimpleIconColor: mocks.getSimpleIconColor }));
vi.mock("./log", () => ({ INFO: vi.fn() }));
vi.mock("./utilities", async (importOriginal) => ({
	...(await importOriginal<typeof import("./utilities")>()),
	resolveVersion: mocks.resolveVersion,
}));

afterEach(vi.clearAllMocks);

const defaultConfig: Config = {
	badgeOptions: {
		dependencyTypes: ["dependencies", "devDependencies"],
		templates: [],
	},
	disableEmojis: false,
	headings: defaultTableHeadings,
	onlyShowPublicPackages: false,
	removeScope: "",
	templates: defaultTemplates,
};

async function processMarkdown(
	md: string,
	config: Config = defaultConfig,
	data: ActionData = [],
) {
	const result = await remark()
		.use(autoReadmeRemarkPlugin, config, data)
		.process(md);
	return result.toString();
}

function withZone(name: string) {
	return `<!-- ${name} start -->\n\n<!-- ${name} end -->`;
}

// BADGE zone

it("BADGE: generates shield badge for dependency with known icon color", async () => {
	mocks.getSimpleIconColor.mockReturnValue(["61DAFB", "react"]);
	mocks.getContrastText.mockReturnValue("000000");

	const data = [
		{
			action: "BADGE",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: { react: "^18.0.0" },
				devDependencies: {},
				name: "my-package",
				version: "1.0.0",
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).toContain("img.shields.io/badge");
	expect(result).toContain("61DAFB");
	expect(result).toContain("react");
});

it("BADGE: skips badge when getSimpleIconColor returns no color", async () => {
	mocks.getSimpleIconColor.mockReturnValue([undefined, "unknownslug"]);

	const data = [
		{
			action: "BADGE",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: { "unknown-lib": "^1.0.0" },
				devDependencies: {},
				name: "my-package",
				version: "1.0.0",
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).not.toContain("img.shields.io/badge");
});

it("BADGE: includes template badges when configured", async () => {
	const config: Config = {
		...defaultConfig,
		badgeOptions: {
			dependencyTypes: ["dependencies"],
			templates: [
				{
					image: "https://img.shields.io/npm/v/{{name}}",
					label: "npm",
					url: "https://npmjs.com/package/{{name}}",
				},
			],
		},
	};

	const data = [
		{
			action: "BADGE",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: {},
				devDependencies: {},
				name: "my-package",
				version: "1.0.0",
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("BADGE"), config, data);

	expect(result).toContain("npmjs.com/package/my-package");
	expect(result).toContain("npm");
});

it("BADGE: skips template badges when --skip-templates is present", async () => {
	const config: Config = {
		...defaultConfig,
		badgeOptions: {
			dependencyTypes: ["dependencies"],
			templates: [
				{
					image: "https://img.shields.io/npm/v/{{name}}",
					label: "npm",
					url: "https://npmjs.com/package/{{name}}",
				},
			],
		},
	};

	const data = [
		{
			action: "BADGE",
			catalogs: undefined,
			parameters: ["--skip-templates"],
			pkgJson: {
				dependencies: {},
				devDependencies: {},
				name: "my-package",
				version: "1.0.0",
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("BADGE"), config, data);

	expect(result).not.toContain("npmjs.com/package");
});

// ACTION zone

it("ACTION: generates markdown table for TABLE format", async () => {
	const data = [
		{
			action: "ACTION",
			actionYaml: {
				inputs: {
					"dry-run": {
						default: "false",
						description: "Skip changes",
						required: false,
					},
					"token": {
						default: "github_token",
						description: "GitHub token",
						required: true,
					},
				},
			},
			parameters: [],
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		data,
	);

	expect(result).toContain("token");
	expect(result).toContain("dry-run");
	expect(result).toMatch(/\|.*\|/);
});

it("ACTION: leaves missing values empty instead of repeating the input name", async () => {
	const data = [
		{
			action: "ACTION",
			actionYaml: {
				inputs: {
					"dry-run": { description: "Skip changes", required: false },
				},
			},
			parameters: [],
		},
	] as unknown as ActionData;

	const config: Config = { ...defaultConfig, disableEmojis: true };
	const result = await processMarkdown(withZone("ACTION"), config, data);
	const row = result.split("\n").find((line) => line.startsWith("| dry-run"));

	expect(row?.split("|").map((cell) => cell.trim())).toEqual([
		"",
		"dry-run",
		"no",
		"",
		"Skip changes",
		"",
	]);
});

it("ACTION: generates list for LIST format", async () => {
	const data = [
		{
			action: "ACTION",
			actionYaml: {
				inputs: {
					token: {
						default: "github_token",
						description: "GitHub token",
						required: true,
					},
				},
			},
			parameters: [],
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		"<!-- ACTION-LIST start -->\n\n<!-- ACTION-LIST end -->",
		defaultConfig,
		data,
	);

	expect(result).toContain("- ");
	expect(result).toContain("token");
	expect(result).not.toMatch(/\|.*\|/);
});

function actionData(actionYaml: Record<string, unknown>) {
	return [
		{ action: "ACTION", actionYaml, parameters: [] },
	] as unknown as ActionData;
}

const tableRows = (result: string) =>
	result.split("\n").filter((line) => line.startsWith("|"));

const cellCount = (row: string) => row.split(/(?<!\\)\|/).length - 2;

it("ACTION: renders required as yes/no", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({
			inputs: {
				explicit: { description: "Explicit", required: false },
				missing: { description: "Missing" },
				token: { description: "Token", required: true },
			},
		}),
	);

	expect(result).toMatch(/\| explicit +\| no +\|/);
	expect(result).toMatch(/\| missing +\| no +\|/);
	expect(result).toMatch(/\| token +\| yes +\|/);
});

it("ACTION: leaves missing default and description empty instead of the input name", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({ inputs: { additional: {} } }),
	);

	const [row] = tableRows(result).slice(2);
	expect(row).toMatch(/^\| additional +\| no +\| +\| +\|$/);
	expect(row?.match(/additional/g)).toHaveLength(1);
});

it("ACTION: leaves empty string defaults empty instead of empty backticks", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({
			inputs: {
				blank: { default: "   ", description: "Blank" },
				empty: { default: "", description: "Empty" },
				off: { default: false, description: "Off" },
			},
		}),
	);

	expect(result).not.toContain("``");
	expect(tableRows(result)).toEqual(
		expect.arrayContaining([
			expect.stringMatching(/^\| empty +\| no +\| +\| Empty +\|$/),
			expect.stringMatching(/^\| blank +\| no +\| +\| Blank +\|$/),
			expect.stringMatching(/^\| off +\| no +\| `false` +\| Off +\|$/),
		]),
	);
});

it("ACTION: LIST format omits empty string defaults", async () => {
	const result = await processMarkdown(
		"<!-- ACTION-LIST start -->\n\n<!-- ACTION-LIST end -->",
		defaultConfig,
		actionData({
			inputs: { empty: { default: "", description: "Empty" } },
		}),
	);

	expect(result).not.toContain("default:");
	expect(result).not.toContain("``");
});

it("ACTION: escapes pipes and keeps four columns", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({
			inputs: {
				sha: {
					default:
						"${{ github.event.pull_request.head.sha || github.sha }}",
					description: "Commit a | b",
				},
			},
		}),
	);

	expect(result).toContain(
		"`${{ github.event.pull_request.head.sha \\|\\| github.sha }}`",
	);
	expect(result).toContain(String.raw`Commit a \| b`);
	for (const row of tableRows(result)) expect(cellCount(row)).toBe(4);
});

it("ACTION: renders an outputs table when the action declares outputs", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({
			inputs: { token: { description: "Token", required: true } },
			outputs: { url: { description: "Deployed url", value: "x" } },
		}),
	);

	expect(result).toContain("### 🧰 Inputs");
	expect(result).toContain("### 📤 Outputs");
	expect(result.indexOf("Inputs")).toBeLessThan(result.indexOf("Outputs"));
	expect(result).toMatch(/\| url +\| Deployed url +\|/);
});

it("ACTION: omits the outputs section when the action has no outputs", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		defaultConfig,
		actionData({ inputs: { token: { description: "Token" } } }),
	);

	expect(result).not.toContain("Outputs");
});

it("ACTION: heading has no stray spaces with emojis disabled", async () => {
	const result = await processMarkdown(
		withZone("ACTION"),
		{ ...defaultConfig, disableEmojis: true },
		actionData({
			inputs: { token: { description: "Token" } },
			outputs: { url: { description: "Url" } },
		}),
	);

	expect(result).toContain("### Inputs\n");
	expect(result).toContain("### Outputs\n");
	expect(result).not.toMatch(/### {2}/);
	expect(result).toContain("| Name ");
});

it("ACTION: LIST format omits missing defaults and lists outputs", async () => {
	const result = await processMarkdown(
		"<!-- ACTION-LIST start -->\n\n<!-- ACTION-LIST end -->",
		defaultConfig,
		actionData({
			inputs: {
				optional: { description: "Optional" },
				sha: { default: "a || b", description: "Sha", required: true },
			},
			outputs: { url: { description: "Url" } },
		}),
	);

	expect(result).not.toContain("undefined");
	expect(result).toContain("(default: `a || b`)");
	expect(result.indexOf("sha")).toBeLessThan(result.indexOf("optional"));
	expect(result).toContain("### 📤 Outputs");
	expect(result).toContain("Url");
});

// PKG zone

it("PKG: generates table with dependencies and devDependencies", async () => {
	const data = [
		{
			action: "PKG",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: { react: "^18.0.0" },
				devDependencies: { typescript: "^5.0.0" },
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("PKG"), defaultConfig, data);

	expect(result).toContain("react");
	expect(result).toContain("typescript");
	expect(result).toMatch(/\|.*\|/);
});

it("PKG: returns empty content for LIST format", async () => {
	const data = [
		{
			action: "PKG",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: { react: "^18.0.0" },
				devDependencies: {},
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		"<!-- PKG-LIST start -->\n\n<!-- PKG-LIST end -->",
		defaultConfig,
		data,
	);

	expect(result.trim()).not.toContain("|");
});

it("PKG: renders workspace: version as inline code", async () => {
	const data = [
		{
			action: "PKG",
			catalogs: undefined,
			parameters: [],
			pkgJson: {
				dependencies: { react: "workspace:*" },
				devDependencies: {},
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("PKG"), defaultConfig, data);

	expect(result).toContain("`workspace:*`");
});

// WORKSPACE zone

it("WORKSPACE: generates table with package names", async () => {
	const data = [
		{
			action: "WORKSPACE",
			isPnpm: false,
			parameters: [],
			root: "/root",
			workspaces: {
				packages: [
					{
						dir: "/root/packages/my-pkg",
						packageJson: {
							description: "A test package",
							name: "@scope/my-pkg",
							version: "1.0.0",
						},
					},
				],
				root: { dir: "/root", packageJson: {} },
				rootPackageJson: {},
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("WORKSPACE"),
		defaultConfig,
		data,
	);

	expect(result).toContain("my-pkg");
	expect(result).toMatch(/\|.*\|/);
});

it("WORKSPACE: links packages relative to the readme, not the cwd", async () => {
	const data = [
		{
			action: "WORKSPACE",
			isPnpm: false,
			parameters: [],
			root: "/root",
			workspaces: {
				packages: [
					{
						dir: "/root/packages/my-pkg",
						packageJson: { name: "my-pkg", version: "1.0.0" },
					},
				],
				root: { dir: "/root", packageJson: {} },
				rootPackageJson: {},
			},
		},
	] as unknown as ActionData;

	const result = await remark()
		.use(autoReadmeRemarkPlugin, defaultConfig, data)
		.process({
			path: "/root/docs/README.md",
			value: withZone("WORKSPACE"),
		});

	expect(result.toString()).toContain(
		"[my-pkg](../packages/my-pkg/README.md)",
	);
});

it("WORKSPACE: excludes private packages when onlyShowPublicPackages is true", async () => {
	const config: Config = { ...defaultConfig, onlyShowPublicPackages: true };

	const data = [
		{
			action: "WORKSPACE",
			isPnpm: false,
			parameters: [],
			root: "/root",
			workspaces: {
				packages: [
					{
						dir: "/root/packages/public-pkg",
						packageJson: { name: "public-pkg", version: "1.0.0" },
					},
					{
						dir: "/root/packages/private-pkg",
						packageJson: {
							name: "private-pkg",
							private: true,
							version: "1.0.0",
						},
					},
				],
				root: { dir: "/root", packageJson: {} },
				rootPackageJson: {},
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("WORKSPACE"), config, data);

	expect(result).toContain("public-pkg");
	expect(result).not.toContain("private-pkg");
});

// ZOD zone

it("ZOD: inserts pre-rendered markdown body into zone", async () => {
	const data = [
		{
			action: "ZOD",
			body: "| Name | Type |\n| --- | --- |\n| field | string |",
			parameters: [],
		},
	] as unknown as ActionData;

	const result = await processMarkdown(withZone("ZOD"), defaultConfig, data);

	expect(result).toContain("Name");
	expect(result).toContain("field");
});

it("ZOD: throws when body is missing", async () => {
	const data = [
		{
			action: "ZOD",
			body: undefined,
			parameters: [],
		},
	] as unknown as ActionData;

	await expect(
		processMarkdown(withZone("ZOD"), defaultConfig, data),
	).rejects.toThrow("no schema was generated");
});

// BADGE zone: auto discovered .mcp.json / skills-lock.json

const badgeWithExtras = [
	{
		action: "BADGE",
		catalogs: undefined,
		mcp: {
			mcpServers: {
				"karakeep": {
					args: ["dlx", "@karakeep/mcp@0.33.1"],
					command: "pnpm",
				},
				"n8n-mcp": {
					headers: { Authorization: "Bearer ${N8N_MCP_TOKEN}" },
					type: "http",
					url: "https://n8n.example.com/mcp-server/http",
				},
			},
		},
		parameters: [],
		pkgJson: {
			dependencies: {},
			devDependencies: {},
			name: "my-package",
			version: "1.0.0",
		},
		skills: {
			skills: {
				"ab-testing": {
					computedHash: "abc",
					skillPath: "skills/ab-testing/SKILL.md",
					source: "coreyhaines31/marketingskills",
					sourceType: "github",
				},
				"local-skill": {
					computedHash: "def",
					source: "./skills/local-skill",
					sourceType: "local",
				},
			},
		},
	},
] as unknown as ActionData;

/** Remark escapes `&` inside urls when it serializes the tree */
function unescape(markdown: string) {
	return markdown.replaceAll(String.raw`\&`, "&");
}

it("BADGE: renders a badge for each mcp server, linking http servers", async () => {
	mocks.getSimpleIconColor.mockImplementation((name: string) => [
		"000000",
		name,
	]);
	mocks.getContrastText.mockReturnValue("ffffff");

	const result = unescape(
		await processMarkdown(
			withZone("BADGE"),
			defaultConfig,
			badgeWithExtras,
		),
	);

	expect(result).toContain(
		"[![n8n-mcp](https://img.shields.io/badge/-n8n--mcp-000000.svg?logo=modelcontextprotocol&logoColor=ffffff&labelColor=000000)](https://n8n.example.com)",
	);
	expect(result).toContain(
		"![karakeep](https://img.shields.io/badge/-karakeep-000000.svg?logo=modelcontextprotocol",
	);
	expect(result).not.toContain("[![karakeep]");
	expect(result).not.toContain("N8N_MCP_TOKEN");
});

it("BADGE: renders a badge for each skill linking to its definition", async () => {
	mocks.getSimpleIconColor.mockImplementation((name: string) => [
		"000000",
		name,
	]);
	mocks.getContrastText.mockReturnValue("ffffff");

	const result = unescape(
		await processMarkdown(
			withZone("BADGE"),
			defaultConfig,
			badgeWithExtras,
		),
	);

	expect(result).toContain(
		"[![ab-testing](https://img.shields.io/badge/-ab--testing-000000.svg?logo=vercel&logoColor=ffffff&labelColor=000000)](https://github.com/coreyhaines31/marketingskills/blob/HEAD/skills/ab-testing/SKILL.md)",
	);
	expect(result).toContain("![local-skill](");
	expect(result).not.toContain("[![local-skill]");
});

it("BADGE: places mcp and skill badges after the dependency badges", async () => {
	mocks.getSimpleIconColor.mockReturnValue(["61DAFB", "react"]);

	const data = [
		{
			...(badgeWithExtras[0] as object),
			pkgJson: {
				dependencies: { react: "^18.0.0" },
				devDependencies: {},
				name: "my-package",
				version: "1.0.0",
			},
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	// mcp badges have an empty label, so their path starts with `badge/-`
	expect(result.indexOf("![react]")).toBeLessThan(
		result.indexOf("badge/-karakeep-"),
	);
	expect(result.indexOf("badge/-karakeep-")).toBeLessThan(
		result.indexOf("badge/-ab--testing-"),
	);
});

it("BADGE: collapses a badge group into <details> once it grows past the threshold", async () => {
	const skills = Object.fromEntries(
		Array.from({ length: 9 }, (_, index) => [
			`skill-${index}`,
			{ source: "owner/repo", sourceType: "github" },
		]),
	);
	const data = [
		{ ...(badgeWithExtras[0] as object), skills: { skills } },
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).toContain(
		'<details>\n<summary><img alt="skills" src="https://img.shields.io/badge/skills-9-',
	);
	expect(result).toContain("</details>");
	// two mcp servers stay inline
	expect(result).not.toContain('alt="mcp"');
});

it("BADGE: collapse=<n> on the comment overrides the threshold", async () => {
	const data = [
		{ ...(badgeWithExtras[0] as object), parameters: ["collapse=1"] },
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).toContain(
		'<summary><img alt="mcp" src="https://img.shields.io/badge/mcp-2-',
	);
	expect(result).toContain(
		'<summary><img alt="skills" src="https://img.shields.io/badge/skills-2-',
	);
});

it("BADGE: skips mcp and skill badges with --skip-mcp / --skip-skills", async () => {
	const data = [
		{
			...(badgeWithExtras[0] as object),
			parameters: ["--skip-mcp", "--skip-skills"],
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).not.toContain("logo=modelcontextprotocol");
	expect(result).not.toContain("logo=vercel");
});

it("BADGE: renders nothing extra when no mcp or skills data is loaded", async () => {
	mocks.getSimpleIconColor.mockReturnValue([undefined, "unknown"]);

	const data = [
		{
			action: "BADGE",
			catalogs: undefined,
			parameters: [],
			pkgJson: { dependencies: {}, devDependencies: {}, name: "x" },
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("BADGE"),
		defaultConfig,
		data,
	);

	expect(result).not.toContain("logo=modelcontextprotocol");
	expect(result).not.toContain("logo=vercel");
});

it("BADGE: links mcp servers to their host only", async () => {
	const data = [
		{
			...(badgeWithExtras[0] as object),
			mcp: {
				mcpServers: {
					secret: {
						type: "http",
						url: "https://user:pass@mcp.example.com/path?token=abc#frag",
					},
				},
			},
		},
	] as unknown as ActionData;

	const result = unescape(
		await processMarkdown(withZone("BADGE"), defaultConfig, data),
	);

	expect(result).toContain("](https://mcp.example.com)");
	expect(result).not.toContain("/path");
	expect(result).not.toContain("user:pass");
	expect(result).not.toContain("token=abc");
});

it("BADGE: honors ref and sourceUrl from skills-lock.json", async () => {
	const data = [
		{
			...(badgeWithExtras[0] as object),
			skills: {
				skills: {
					elsewhere: {
						skillPath: "skills/elsewhere/SKILL.md",
						source: "owner/elsewhere",
						sourceType: "gitlab",
						sourceUrl: "https://gitlab.com/owner/elsewhere",
					},
					pinned: {
						ref: "v1.2.0",
						skillPath: "skills/pinned/SKILL.md",
						source: "owner/repo",
						sourceType: "github",
					},
					remote: {
						skillPath: "skills/remote/SKILL.md",
						source: "owner/other",
						sourceType: "github",
						sourceUrl: "https://github.com/owner/other.git",
					},
				},
			},
		},
	] as unknown as ActionData;

	const result = unescape(
		await processMarkdown(withZone("BADGE"), defaultConfig, data),
	);

	expect(result).toContain(
		"](https://github.com/owner/repo/blob/v1.2.0/skills/pinned/SKILL.md)",
	);
	expect(result).toContain(
		"](https://github.com/owner/other/blob/HEAD/skills/remote/SKILL.md)",
	);
	expect(result).toContain("](https://gitlab.com/owner/elsewhere)");
});

it("BADGE: does not treat look-alike hosts as github", async () => {
	const data = [
		{
			...(badgeWithExtras[0] as object),
			skills: {
				skills: {
					spoof: {
						skillPath: "skills/spoof/SKILL.md",
						source: "https://github.com.evil.example/owner/repo",
						sourceType: "github",
					},
				},
			},
		},
	] as unknown as ActionData;

	const result = unescape(
		await processMarkdown(withZone("BADGE"), defaultConfig, data),
	);

	expect(result).toContain("](https://github.com.evil.example/owner/repo)");
	expect(result).not.toContain("/blob/");
});

// LIST formats and headings

const workspaceData = [
	{
		action: "WORKSPACE",
		isPnpm: false,
		parameters: [],
		root: "/root",
		workspaces: {
			packages: [
				{
					dir: "/root/packages/a",
					packageJson: { description: "Package a", name: "a" },
				},
				{ dir: "/root/packages/b", packageJson: { name: "b" } },
			],
			root: { dir: "/root", packageJson: {} },
			rootPackageJson: {},
		},
	},
] as unknown as ActionData;

const pkgData = [
	{
		action: "PKG",
		catalogs: undefined,
		parameters: [],
		pkgJson: {
			dependencies: { zod: "^4.0.0" },
			devDependencies: { vitest: "^3.0.0" },
		},
	},
] as unknown as ActionData;

async function processAt(md: string, config: Config, data: ActionData) {
	const result = await remark()
		.use(autoReadmeRemarkPlugin, config, data)
		.process({ path: "/root/README.md", value: md });
	return result.toString();
}

it("WORKSPACE-LIST: renders a list of linked packages", async () => {
	const result = await processAt(
		withZone("WORKSPACE-LIST"),
		defaultConfig,
		workspaceData,
	);

	expect(result).toContain("* [a](packages/a/README.md): Package a");
	expect(result).toContain("* [b](packages/b/README.md)");
	expect(result).not.toMatch(/\|.*\|/);
});

it("PKG-LIST: renders dependencies and dev dependencies", async () => {
	const result = await processAt(
		withZone("PKG-LIST"),
		defaultConfig,
		pkgData,
	);

	expect(result).toMatch(/\[zod\]\(.*\): `\^4\.0\.0`\n/);
	expect(result).toMatch(/\[vitest\]\(.*\): `\^3\.0\.0` \(dev\)/);
});

it("omits section headings when disableMarkdownHeadings is set", async () => {
	const config: Config = { ...defaultConfig, disableMarkdownHeadings: true };
	const result = await processAt(withZone("PKG"), config, pkgData);

	expect(result).not.toContain("###");
	expect(result).toMatch(/\|.*\|/);
});

it("does not leave a double space in headings without emojis", async () => {
	const config: Config = { ...defaultConfig, disableEmojis: true };
	const result = await processAt(withZone("PKG"), config, pkgData);

	expect(result).toContain("### packages");
});

it("ACTION-LIST: lists required inputs first and omits missing defaults", async () => {
	const data = [
		{
			action: "ACTION",
			actionYaml: {
				inputs: {
					"dry-run": { required: false },
					"token": {
						default: "secret",
						description: "GitHub token",
						required: true,
					},
				},
			},
			parameters: [],
		},
	] as unknown as ActionData;

	const result = await processMarkdown(
		withZone("ACTION-LIST"),
		defaultConfig,
		data,
	);

	expect(result.indexOf("token")).toBeLessThan(result.indexOf("dry-run"));
	expect(result).toContain("(default: `secret`)");
	expect(result).toMatch(/dry-run\n/);
	expect(result).not.toContain("undefined");
});

it("WORKSPACE: removes the configured scope from package names", async () => {
	const config: Config = { ...defaultConfig, removeScope: "@scope/" };
	const data = [
		{
			...workspaceData[0],
			workspaces: {
				packages: [
					{
						dir: "/root/packages/a",
						packageJson: { name: "@scope/a" },
					},
				],
			},
		},
	] as unknown as ActionData;

	const result = await processAt(withZone("WORKSPACE-LIST"), config, data);

	expect(result).toContain("* [a](packages/a/README.md)");
});

it("WORKSPACE: fails clearly when templates are missing from the config", async () => {
	const config: Config = { ...defaultConfig, templates: undefined };

	await expect(
		processAt(withZone("WORKSPACE"), config, workspaceData),
	).rejects.toThrow("templates are missing from the config");
});

it("PKG: leaves unsupported columns empty and handles a missing package.json", async () => {
	const config: Config = {
		...defaultConfig,
		disableEmojis: true,
		headings: { ...defaultTableHeadings, PKG: ["name", "description"] },
	};

	const withColumn = await processAt(withZone("PKG"), config, pkgData);
	const row = withColumn.split("\n").find((line) => line.includes("[zod]"));
	expect(row?.split("|").map((cell) => cell.trim())).toEqual([
		"",
		expect.stringContaining("[zod]"),
		"",
		"",
	]);

	const missing = [
		{ action: "PKG", catalogs: undefined, parameters: [] },
	] as unknown as ActionData;
	const empty = await processAt(withZone("PKG-LIST"), config, missing);
	expect(empty).toContain("### packages");
});
