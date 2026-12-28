import type { Logger, Rollup } from "vite";

import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { build, createLogger, createServer } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import iconifySvgmap, { writeSprites } from "./index";
import { generateSprite } from "./sprite";
import { drainWorkerIcons, getState, loadCollection } from "./state";

const packageRoot = path.resolve(import.meta.dirname, "..");

const LOGOS_ASSET_REGEX = /^assets\/logos-[\w-]+\.svg$/;
const OCTICON_ASSET_REGEX = /^assets\/octicon-[\w-]+\.svg$/;
const SSR_HREF_REGEX = /"\/assets\/logos-[\w-]+\.svg#astro"/;
const RUNTIME_HREF_REGEX = /^\/_iconify\/logos\.svg\?v=\w+#astro$/;

let directory: string;

beforeEach(() => {
	directory = fs.mkdtempSync(path.join(os.tmpdir(), "iconify-svgmap-"));
	getState().runtime.clear();
	getState().root = packageRoot;
});

afterEach(() => {
	vi.restoreAllMocks();
	fs.rmSync(directory, { force: true, recursive: true });
});

async function buildEntry(
	source: string,
	ssr = false,
	{
		base = "/",
		customLogger = undefined as Logger | undefined,
		sourcemap = false,
	} = {},
) {
	const result = await build({
		base,
		build: {
			rollupOptions: { input: writeEntry(source) },
			sourcemap,
			ssr,
			ssrEmitAssets: true,
			write: false,
		},
		configFile: false,
		customLogger,
		logLevel: customLogger ? "warn" : "silent",
		plugins: [iconifySvgmap({ root: packageRoot })],
		root: directory,
	});
	const [output] = (Array.isArray(result) ? result : [result]) as [
		Rollup.RollupOutput,
	];
	return output.output;
}

/** Ssr build of the `getIcon` runtime module */
async function buildRuntime() {
	const outDirectory = path.join(directory, "server");
	await build({
		build: {
			outDir: outDirectory,
			rollupOptions: {
				input: writeEntry(
					`export { getIcon } from "virtual:iconify-svgmap";`,
				),
				output: { entryFileNames: "[name].mjs" },
			},
			ssr: true,
		},
		configFile: false,
		logLevel: "silent",
		plugins: [iconifySvgmap({ root: packageRoot })],
		root: directory,
	});
	return path.join(outDirectory, "entry.mjs");
}

async function logosSpriteName(source: string) {
	const output = await buildEntry(source);
	return output.find((item) => item.fileName.includes("logos"))?.fileName;
}

function writeEntry(source: string) {
	const entry = path.join(directory, "entry.js");
	fs.writeFileSync(entry, source);
	return entry;
}

describe("generateSprite", () => {
	it("creates one symbol per icon and reports missing icons", async () => {
		const collection = await loadCollection("logos");
		if (!collection) throw new Error("logos collection missing");

		const { missing, svg } = generateSprite(collection, [
			"astro",
			"alpinejs",
			"astro",
			"not-an-icon",
		]);

		expect(missing).toEqual(["not-an-icon"]);
		// firefox drops gradients, clip paths and masks from a hidden sprite
		expect(svg).not.toContain("display:none");
		expect(svg.match(/<symbol /g)).toHaveLength(2);
		expect(svg).toContain('<symbol id="astro" viewBox=');
		expect(svg.indexOf('id="alpinejs"')).toBeLessThan(
			svg.indexOf('id="astro"'),
		);
	});

	it("embeds icons that reference their own ids as images", () => {
		const body = `<path fill="url(#a)" d="M0 0h8v4H0z"/><defs><linearGradient id="a"><stop stop-color="#f00"/></linearGradient></defs>`;
		const { svg } = generateSprite(
			{
				height: 4,
				icons: { gradient: { body, left: 1, top: 2 } },
				prefix: "test",
				width: 8,
			},
			["gradient"],
		);

		expect(svg).toContain('<symbol id="gradient" viewBox="1 2 8 4">');
		expect(svg).toContain('<image x="1" y="2" width="8" height="4"');
		// nothing is left for the page to resolve
		expect(svg).not.toContain("url(#");
		expect(decodeURIComponent(svg)).toContain(body);
	});

	it.each(["animate", "animateMotion", "animateTransform", "set"])(
		"embeds icons with <%s> as images",
		(tag) => {
			const body = `<path fill="#f00" d="M0 0h8v8H0z"><${tag} dur="1s"/></path>`;
			const { svg } = generateSprite(
				{ icons: { icon: { body } }, prefix: "test" },
				["icon"],
			);

			expect(svg).toContain("<image");
			expect(decodeURIComponent(svg)).toContain(body);
		},
	);

	it.each([
		["plain", `<path fill="currentColor" d="M0 0h8v8H0z"/>`],
		[
			"currentColor with a reference",
			`<g clip-path="url(#a)"><path fill="currentColor" d="M0 0h8v8H0z"/></g><defs><clipPath id="a"><path d="M0 0h8v8H0z"/></clipPath></defs>`,
		],
		[
			"reused shape",
			`<defs><path id="a" d="M0 0h8v8H0z"/></defs><use xlink:href="#a" fill="#f00"/>`,
		],
	])("keeps %s icons as shapes", (_, body) => {
		const { svg } = generateSprite(
			{ icons: { icon: { body } }, prefix: "test" },
			["icon"],
		);

		expect(svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
		expect(svg).not.toContain("<image");
	});
});

describe("static imports", () => {
	it("emits a hashed sprite containing only the imported icons", async () => {
		const output = await buildEntry(
			`
			import astro from "virtual:iconify-svgmap/logos/astro";
			import alpine from "virtual:iconify-svgmap/logos/alpinejs";
			import copilot from "virtual:iconify-svgmap/octicon/copilot-16";
			console.log(astro, alpine, copilot);
		`,
		);

		const assets = output.filter((item) => item.type === "asset");
		expect(assets.map((asset) => asset.fileName).toSorted()).toEqual([
			expect.stringMatching(LOGOS_ASSET_REGEX),
			expect.stringMatching(OCTICON_ASSET_REGEX),
		]);

		const logos = assets.find((asset) => asset.fileName.includes("logos"))!;
		expect(String(logos.source).match(/<symbol /g)).toHaveLength(2);

		const chunk = output.find((item) => item.type === "chunk")!;
		// rolldown inlines the href into a template literal, so skip quotes
		expect(chunk.code).toContain(`/${logos.fileName}#astro`);
		expect(chunk.code).not.toContain("@@iconify-svgmap:");
	});

	it("resolves absolute hrefs in ssr builds", async () => {
		const output = await buildEntry(
			`export { default } from "virtual:iconify-svgmap/logos/astro";`,
			true,
		);
		const chunk = output.find((item) => item.type === "chunk")!;
		expect(chunk.code).toMatch(SSR_HREF_REGEX);
		expect(chunk.code).not.toContain("import.meta.url");
	});

	it("changes the sprite hash when the imported icons change", async () => {
		const one = await logosSpriteName(
			`import a from "virtual:iconify-svgmap/logos/astro"; console.log(a);`,
		);
		const two = await logosSpriteName(`
			import a from "virtual:iconify-svgmap/logos/astro";
			import b from "virtual:iconify-svgmap/logos/alpinejs";
			console.log(a, b);
		`);
		expect(one).toMatch(LOGOS_ASSET_REGEX);
		expect(two).toMatch(LOGOS_ASSET_REGEX);
		expect(one).not.toBe(two);
	});

	it("resolves sprites relative to the chunk for relative bases", async () => {
		const output = await buildEntry(
			`import a from "virtual:iconify-svgmap/logos/astro"; console.log(a);`,
			false,
			{ base: "./" },
		);
		const sprite = output.find((item) => item.fileName.includes("logos"))!;
		const chunk = output.find((item) => item.type === "chunk")!;
		const relative = path.posix.relative(
			path.posix.dirname(chunk.fileName),
			sprite.fileName,
		);
		expect(chunk.code).toContain(`./${relative}`);
		expect(chunk.code).toContain("import.meta.url");
	});

	it("does not warn about the placeholder url for relative bases", async () => {
		const logger = createLogger("warn", { allowClearScreen: false });
		const messages: string[] = [];
		const collect = (message: string) => void messages.push(message);
		vi.spyOn(logger, "warn").mockImplementation(collect);
		vi.spyOn(logger, "warnOnce").mockImplementation(collect);
		await buildEntry(
			`import a from "virtual:iconify-svgmap/logos/astro"; console.log(a);`,
			false,
			{ base: "./", customLogger: logger },
		);
		expect(messages.join("\n")).not.toContain("@@iconify-svgmap:");
	});

	it("keeps sourcemaps when replacing sprite urls", async () => {
		const output = await buildEntry(
			`import a from "virtual:iconify-svgmap/logos/astro"; console.log(a);`,
			false,
			{ sourcemap: true },
		);
		const chunk = output.find(
			(item): item is Rollup.OutputChunk => item.type === "chunk",
		)!;
		expect(chunk.map?.sources.some((s) => s.endsWith("entry.js"))).toBe(
			true,
		);
	});

	it("starts fresh when one plugin instance builds twice", async () => {
		const plugin = iconifySvgmap({ root: packageRoot });
		const buildWith = async (source: string) => {
			const result = (await build({
				build: {
					rollupOptions: { input: writeEntry(source) },
					write: false,
				},
				configFile: false,
				logLevel: "silent",
				plugins: [plugin],
				root: directory,
			})) as Rollup.RollupOutput;
			return result.output.find((item) =>
				item.fileName.includes("logos"),
			);
		};

		await buildWith(`
			import a from "virtual:iconify-svgmap/logos/astro";
			import b from "virtual:iconify-svgmap/logos/alpinejs";
			console.log(a, b);
		`);
		const second = await buildWith(
			`import a from "virtual:iconify-svgmap/logos/astro"; console.log(a);`,
		);

		expect(second?.type).toBe("asset");
		const source = String((second as Rollup.OutputAsset).source);
		expect(source.match(/<symbol /g)).toHaveLength(1);
	});

	it("fails the build for unknown icons and packs", async () => {
		await expect(
			buildEntry(`import "virtual:iconify-svgmap/logos/not-an-icon";`),
		).rejects.toThrow('unable to find icon "not-an-icon"');
		await expect(
			buildEntry(`import "virtual:iconify-svgmap/not-a-pack/icon";`),
		).rejects.toThrow('unable to find icon pack "not-a-pack"');
	});
});

describe("getIcon", () => {
	it("registers icons while rendering and writes their sprites", async () => {
		const entry = await buildRuntime();
		const { getIcon } = (await import(pathToFileURL(entry).href)) as {
			getIcon: (pack: string, name: string) => string;
		};

		const names = ["astro", "alpinejs"];
		const hrefs = names.map((name) => getIcon("logos", name));
		expect(hrefs[0]).toMatch(RUNTIME_HREF_REGEX);
		expect(() => getIcon("../logos", "astro")).toThrow("invalid icon");

		const written = await writeSprites(pathToFileURL(directory));
		expect(written).toEqual([
			path.join(directory, "_iconify", "logos.svg"),
		]);

		const sprite = fs.readFileSync(written[0], "utf8");
		for (const name of names) expect(sprite).toContain(`id="${name}"`);
	});

	it("receives icons rendered in worker threads", async () => {
		const entry = await buildRuntime();
		const collection = await loadCollection("logos");
		const names = Object.keys(collection!.icons).slice(0, 100);

		// like sveltekit's prerenderer: the worker reports back over
		// `parentPort` right after rendering and stays alive
		const worker = new Worker(
			`const { parentPort, workerData } = require("node:worker_threads");
			import(workerData.entry).then(({ getIcon }) => {
				for (const name of workerData.names) getIcon("logos", name);
				parentPort.postMessage("done");
			});
			parentPort.on("message", () => {});`,
			{
				eval: true,
				workerData: { entry: pathToFileURL(entry).href, names },
			},
		);

		let written: string[];
		try {
			await once(worker, "message");
			// the channel listener usually has these by now; `writeSprites`
			// drains anything still queued
			written = await writeSprites(directory);
		} finally {
			await worker.terminate();
		}

		const sprite = fs.readFileSync(written[0], "utf8");
		for (const name of names) expect(sprite).toContain(`id="${name}"`);
	});

	it("drains icons queued by a worker thread synchronously", async () => {
		const entry = await buildRuntime();
		getState();
		// the worker flips this once it has posted its icons
		const posted = new Int32Array(new SharedArrayBuffer(4));
		const worker = new Worker(
			`const { workerData } = require("node:worker_threads");
			import(workerData.entry).then(({ getIcon }) => {
				getIcon("logos", "vitejs");
				getIcon("octicon", "copilot-16");
				Atomics.store(workerData.posted, 0, 1);
				Atomics.notify(workerData.posted, 0);
			});`,
			{
				eval: true,
				workerData: { entry: pathToFileURL(entry).href, posted },
			},
		);

		try {
			// block this thread without yielding to the event loop, so the
			// channel listener cannot run; only the drain can see the icons
			expect(Atomics.wait(posted, 0, 0, 10_000)).not.toBe("timed-out");
			drainWorkerIcons();
			expect(getState().runtime.get("logos")).toContain("vitejs");
			expect(getState().runtime.get("octicon")).toContain("copilot-16");
		} finally {
			await worker.terminate();
		}
	});
});

describe("dev server", () => {
	it("serves sprites from memory", async () => {
		const server = await createServer({
			configFile: false,
			logLevel: "silent",
			plugins: [iconifySvgmap({ root: packageRoot })],
			root: directory,
			server: { port: 0 },
		});

		try {
			await server.listen();
			const { getIcon } = (await server.ssrLoadModule(
				"virtual:iconify-svgmap",
			)) as { getIcon: (pack: string, name: string) => string };
			const { default: staticHref } = (await server.ssrLoadModule(
				"virtual:iconify-svgmap/logos/alpinejs",
			)) as { default: string };

			const href = getIcon("logos", "astro");
			expect(staticHref).toBe("/_iconify/logos.svg#alpinejs");

			const response = await fetch(
				new URL(href, server.resolvedUrls!.local[0]),
			);
			expect(response.headers.get("content-type")).toBe("image/svg+xml");

			const sprite = await response.text();
			expect(sprite).toContain('id="astro"');
			expect(sprite).toContain('id="alpinejs"');

			// icons rendered only in the browser are requested through the query
			const clientOnly = await fetch(
				new URL(
					"/_iconify/logos.svg?icon=vitejs",
					server.resolvedUrls!.local[0],
				),
			);
			expect(await clientOnly.text()).toContain('id="vitejs"');
		} finally {
			await server.close();
		}
	});
});
