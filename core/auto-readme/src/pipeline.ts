import remarkUsage from "@stephansama/remark-usage";
import path from "node:path";
import { remark } from "remark";
import remarkCodeImport from "remark-code-import";
import remarkCollapse from "remark-collapse";
import remarkToc from "remark-toc";
import { VFile } from "vfile";

import type { ActionData } from "./data";
import type { Config } from "./schema";

import { remarkGithubAlert } from "./alert";
import { createFindParameter } from "./data";
import { INFO, WARN } from "./log";
import { autoReadmeRemarkPlugin } from "./plugin";
import { fileExists } from "./utilities";

export async function parse(
	file: string,
	filepath: string,
	config: Config,
	data: ActionData,
) {
	const pipeline = remark()
		.use(autoReadmeRemarkPlugin, config, data)
		.use(remarkCodeImport, {})
		.use(remarkGithubAlert);

	const usage = data.find((d) => d.action === "USAGE");

	if (usage?.action === "USAGE" || config.enableUsage) {
		const find = createFindParameter(usage?.parameters || []);
		const examplePath = find("path") || config.usageFile;
		const example =
			examplePath && path.resolve(path.dirname(filepath), examplePath);

		if (example && (await fileExists(example))) {
			INFO("generating usage section");
			// remark-usage resolves the example against the cwd of the file
			pipeline.use(remarkUsage, {
				example: path.relative(process.cwd(), example),
				heading: config.usageHeading,
			});
		} else {
			WARN("not able to find example file for readme", filepath, example);
		}
	}

	if (config.enableToc) {
		INFO("generating table of contents section");
		pipeline.use(remarkToc, { heading: config.tocHeading });
	}

	if (config.enableToc || config.collapseHeadings?.length) {
		const additional = config.collapseHeadings?.length
			? config.collapseHeadings
			: [];
		const headings = [...additional, config.tocHeading];
		pipeline.use(remarkCollapse, {
			test: {
				ignoreFinalDefinitions: true,
				test: (value, _) => {
					return headings.some(
						(item) => value.trim() === item?.trim(),
					);
				},
			},
		});
	}

	const vfile = new VFile({ path: path.resolve(filepath), value: file });
	const markdown = await pipeline.process(vfile);
	return markdown.toString();
}
