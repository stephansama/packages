import { styleText } from "node:util";
import { createDebug } from "obug";

const debug = createDebug("autoreadme", {
	useColors: true,
});

export const ERROR = debug.extend("error");
export const INFO = debug.extend("info");
export const WARN = debug.extend("warn");

const prefix = "auto-readme";

/** User facing error, always printed to stderr regardless of `--verbose` */
export function reportError(message: string) {
	console.error(`${styleText("red", `${prefix} error`)} ${message}`);
}

/** User facing warning, always printed to stderr regardless of `--verbose` */
export function reportWarning(message: string) {
	console.error(`${styleText("yellow", `${prefix} warn`)} ${message}`);
}
