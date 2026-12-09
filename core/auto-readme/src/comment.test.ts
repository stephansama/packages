/* eslint-disable e18e/prefer-static-regex */
import { fromMarkdown } from "mdast-util-from-markdown";
import { expect, it } from "vitest";

import * as module from "./comment";
import { formatsSchema, languageSchema } from "./schema";

const md = String.raw;
const mockMd = md`
<!-- ZOD start -->
<!-- ZOD end -->
`;

it("loads ast comments", () => {
	const comments = module.loadAstComments(fromMarkdown(mockMd));
	for (const [index, comment] of comments.entries()) {
		expect(comment.action).toBe("ZOD");
		expect(comment.isStart).toBe(index === 0);
	}
});

it.each([
	["<!-- start -->", ""],
	["<!-- ZOD start -->", "ZOD"],
	['<!-- ZOD path="./schema.js" start -->', 'ZOD path="./schema.js"'],
])("trimComment", (input, expected) => {
	const output = module.trimComment(input);
	expect(output).toBe(expected);
});

it.each([
	["<!-- ZOD start -->", { action: "ZOD", isStart: true }],
	["<!-- ZOD end -->", { action: "ZOD", isStart: false }],
	[
		'<!-- ZOD path="./schema.js" start -->',
		{ action: "ZOD", isStart: true, parameters: [`path="./schema.js"`] },
	],
	[
		"<!-- JS-PKG-LIST start -->",
		{ action: "PKG", format: "LIST", isStart: true, language: "JS" },
	],
	[
		"<!-- JS-PKG-TABLE start -->",
		{ action: "PKG", format: "TABLE", isStart: true, language: "JS" },
	],
] as [string, module.ParsedComment][])("parseComment", (input, expected) => {
	const output = module.parseComment(input);
	if (!output) throw new Error(`failed to parse ${input}`);
	expect(output.action).toBe(expected.action);
	expect(output.format).toBe(
		// eslint-disable-next-line unicorn/no-useless-undefined
		expected.format || formatsSchema.parse(undefined),
	);
	expect(output.language).toBe(
		// eslint-disable-next-line unicorn/no-useless-undefined
		expected.language || languageSchema.parse(undefined),
	);
	expect(output.isStart).toBe(expected.isStart);
});

it.each([
	"<!-- markdownlint-disable MD013 -->",
	"<!-- markdownlint-disable MD013 MD033 MD041 -->",
	"<!-- arbitrary blog change to trigger build -->",
	"<!-- markdown-list:start -->",
])("skips non action comment %s without throwing", (input) => {
	expect(module.parseComment(input)).toBe(false);
});

it("keeps action comments in a readme mixed with other comments", () => {
	const comments = module.loadAstComments(
		fromMarkdown(md`
# x

<!-- markdownlint-disable MD013 -->

<!-- arbitrary text here -->

<!-- PKG start -->
<!-- PKG end -->

<!-- ZOD-TABLE start -->
<!-- ZOD-TABLE end -->
		`),
	);

	expect(comments.map((c) => [c.action, c.isStart])).toEqual([
		["PKG", true],
		["PKG", false],
		["ZOD", true],
		["ZOD", false],
	]);
});

it.each([
	["<!-- PKG-TABEL start -->", /Invalid format "TABEL"/],
	["<!-- JS-PKG-TABEL start -->", /Invalid format "TABEL"/],
	["<!-- PY-PKG-LIST start -->", /Invalid language "PY"/],
	["<!-- RS-PKG-LIST start -->", /Invalid language "RS"/],
])("throws a clear error for a malformed action comment %s", (input, error) => {
	expect(() => module.parseComment(input)).toThrowError(error);
});

it("detects start and end from the trailing keyword only", () => {
	const start = module.parseComment('<!-- ZOD path="./end.ts" start -->');
	const end = module.parseComment("<!-- ZOD end -->");
	expect(start && start.isStart).toBe(true);
	expect(start && start.parameters).toEqual(['path="./end.ts"']);
	expect(end && end.isStart).toBe(false);
});

it.each([
	["<!-- PKG start -->\n<!-- PKG end -->", []],
	[
		"<!-- PKG start -->\n<!-- ZOD-TABLE start -->\n<!-- ZOD end -->\n<!-- PKG end -->",
		[],
	],
	["<!-- markdownlint-disable MD013 -->\n<!-- prettier-ignore-start -->", []],
	["<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove -->", []],
	["<!-- PKG start -->", [/line 1: PKG start has no matching/]],
	["# x\n\n<!-- PKG end -->", [/line 3: PKG end has no matching PKG start/]],
	[
		"<!-- PGK start -->\n<!-- PGK end -->",
		[/line 1: unknown action "PGK"/, /line 2: unknown action "PGK"/],
	],
	["<!-- PKG-TABEL start -->", [/line 1: Invalid format "TABEL"/]],
	[
		"<!-- PKG start -->\n<!-- PKG start -->\n<!-- PKG end -->",
		[/line 2: PKG start found before the PKG start on line 1 was closed/],
	],
] as [string, RegExp[]][])("findMarkerProblems %#", (input, expected) => {
	const problems = module.findMarkerProblems(fromMarkdown(input));
	expect(problems).toHaveLength(expected.length);
	for (const [index, pattern] of expected.entries()) {
		expect(problems[index]).toMatch(pattern);
	}
});

it("keeps quoted parameters with spaces together", () => {
	const parsed = module.parseComment(
		'<!-- ZOD path="./my schema.ts" title="My schema" start -->',
	);
	expect(parsed && parsed.parameters).toEqual([
		'path="./my schema.ts"',
		'title="My schema"',
	]);
});

it.each([
	["PKG", true],
	["PKG-LIST", true],
	["JS-PKG-TABLE", true],
	["RS-PKG-LIST", false],
	["JS-PKG", false],
	["pkg", false],
	["MYPKG", false],
	["PKG-NOTES", false],
	["WORKSPACE-PKG", false],
])("createZoneName PKG matches %s: %s", (name, expected) => {
	expect(module.createZoneName("PKG").test(name)).toBe(expected);
});

it.each(["<!-- -->", "<!-- my notes start -->"])(
	"ignores comments that are not action markers: %s",
	(input) => {
		expect(module.parseComment(input)).toBe(false);
		expect(module.findMarkerProblems(fromMarkdown(input))).toEqual([]);
	},
);

it("reports an unknown line for markers without a position", () => {
	const root = fromMarkdown("<!-- PKG start -->");
	delete root.children[0].position;

	expect(module.findMarkerProblems(root)).toEqual([
		expect.stringMatching(/^line undefined: PKG start has no matching/),
	]);

	const typo = fromMarkdown("<!-- PGK start -->");
	delete typo.children[0].position;
	expect(module.findMarkerProblems(typo)[0]).toMatch(/^unknown line:/);
});
