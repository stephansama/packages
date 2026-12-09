import type { Html, Root } from "mdast";
import type * as z from "zod";

import { commentMarker } from "mdast-comment-marker";

import { INFO } from "./log";
import { actionsSchema, formatsSchema, languageSchema } from "./schema";

const SEPARATOR = "-" as const;

/** Whitespace separated words, where quoted sections may contain spaces */
const parameterRegex = /(?:[^\s"']|"[^"]*"|'[^']*')+/g;

export type AstComments = ReturnType<typeof loadAstComments>;

export type ParsedComment = Exclude<ReturnType<typeof parseComment>, false>;

export function loadAstComments(root: Root) {
	return root.children
		.map((child) => child.type === "html" && getComment(child))
		.filter((f): f is ParsedComment => !!f);
}

/**
 * Parse an action comment, returning `false` for any other html comment. Throws
 * when the action is known but its language or format is not
 */
export function parseComment(comment: string) {
	const input = trimComment(comment);
	// keep quoted values with spaces together: title="My schema"
	const [type = "", ...parameters] = input.match(parameterRegex) ?? [];
	const [first, second, third] = type.split(SEPARATOR);

	INFO("parsing inputs", { first, second, third });

	const languageInput = third ? first : undefined;
	const actionInput = third ? second : first;
	const formatInput = third || second;
	const language = languageSchema.safeParse(languageInput);
	const action = actionsSchema.safeParse(actionInput);
	const format = formatsSchema.safeParse(formatInput);

	if (!action.success) {
		INFO(`Skipping non action comment ${comment}`);
		return false;
	}

	// a known action with a bad language or format is a typo, not a stray comment
	if (!language.success) {
		throw new Error(
			`Invalid language "${languageInput}" in ${comment}: ${language.error.issues[0]?.message}`,
		);
	}

	if (!format.success) {
		throw new Error(
			`Invalid format "${formatInput}" in ${comment}: ${format.error.issues[0]?.message}`,
		);
	}

	const isStart = getMarkerKind(comment) === "start";
	const parsed = {
		action: action.data,
		format: format.data,
		isStart,
		language: language.data,
		parameters,
	};

	INFO(`Parsed comment ${comment}`, parsed);

	return parsed;
}

const startComment = "<!--";
const endComment = "-->";

/** Trailing `start` / `end` keyword of a marker comment */
const markerKindRegex = /(?:^|\s)(start|end)$/;

/** First word of a comment written like an action marker (`PKG`, `JS-PKG-LIST`) */
const actionLikeRegex = /^[A-Z][A-Z\d]*(?:-[A-Z\d]+)*$/;

const whitespaceRegex = /\s+/;

/**
 * Exact marker names of an action, as accepted by {@link parseComment}: `PKG`,
 * `PKG-LIST` or `JS-PKG-LIST`
 */
export function createZoneName(action: z.infer<typeof actionsSchema>) {
	const languages = languageSchema.unwrap().options.join("|");
	const formats = formatsSchema.unwrap().options.join("|");
	return new RegExp(
		`^(?:(?:${languages})-${action}-(?:${formats})|${action}(?:-(?:${formats}))?)$`,
	);
}

/**
 * Find marker comments that would otherwise be silently ignored: unknown
 * actions (typos such as `PGK`), malformed actions, a `start` without an `end`
 * (or the reverse) and nested markers of the same action
 */
export function findMarkerProblems(root: Root) {
	const problems = new Array<string>();
	const open = new Map<string, number | undefined>();

	for (const child of root.children) {
		if (child.type !== "html" || !isComment(child.value)) continue;

		const kind = getMarkerKind(child.value);
		if (!kind) continue;

		const [type = ""] = trimComment(child.value).split(whitespaceRegex);
		if (!actionLikeRegex.test(type)) continue;

		const line = child.position?.start.line;
		const at = line ? `line ${line}` : "unknown line";

		let parsed: false | ParsedComment;
		try {
			parsed = parseComment(child.value);
		} catch (error) {
			problems.push(`${at}: ${(error as Error).message}`);
			continue;
		}

		if (!parsed) {
			const known = actionsSchema.options.join(", ");
			problems.push(
				`${at}: unknown action "${type}" in ${child.value} (expected one of ${known})`,
			);
			continue;
		}

		if (kind === "start") {
			if (open.has(parsed.action)) {
				problems.push(
					`${at}: ${parsed.action} start found before the ${parsed.action} start on line ${open.get(parsed.action)} was closed`,
				);
			}
			open.set(parsed.action, line);
			continue;
		}

		if (!open.has(parsed.action)) {
			problems.push(
				`${at}: ${parsed.action} end has no matching ${parsed.action} start`,
			);
			continue;
		}

		open.delete(parsed.action);
	}

	for (const [action, line] of open) {
		problems.push(
			`line ${line}: ${action} start has no matching <!-- ${action} end -->`,
		);
	}

	return problems;
}

/** Whether a comment ends with the `start` or `end` keyword */
export function getMarkerKind(comment: string) {
	const match = markerKindRegex.exec(stripDelimiters(comment));
	return match?.[1] as "end" | "start" | undefined;
}

export function trimComment(comment: string) {
	return stripDelimiters(comment).replace(markerKindRegex, "").trim();
}

function getComment(comment: Html) {
	if (!isComment(comment.value)) return false;

	const marker = commentMarker(comment);
	if (!marker) return false;

	// TODO: update parseComment to use comment marker
	return parseComment(comment.value);
}

function isComment(comment: string) {
	return comment.startsWith(startComment) && comment.endsWith(endComment);
}

function stripDelimiters(comment: string) {
	return comment.replace(startComment, "").replace(endComment, "").trim();
}
