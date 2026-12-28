import type { IconifyJSON } from "@iconify/types";

import { getIconData } from "@iconify/utils/lib/icon-set/get-icon";
import { iconToSVG } from "@iconify/utils/lib/svg/build";
import { replaceIDs } from "@iconify/utils/lib/svg/id";

const html = String.raw;

/**
 * What an external `<use>` can't draw everywhere: gradients, clip paths and
 * masks (`url(#id)`), and animations. Shapes reused through `<use>` do draw
 */
const NEEDS_DOCUMENT_REGEX = /url\(\s*["']?#|<(?:animate|set)/;

export interface Sprite {
	/** Requested icons that do not exist in the collection */
	missing: string[];
	svg: string;
}

/** Build an svg sprite with one `<symbol id="<icon>">` per icon */
export function generateSprite(
	collection: IconifyJSON,
	icons: Iterable<string>,
): Sprite {
	const missing: string[] = [];
	let symbols = "";

	for (const icon of [...new Set(icons)].toSorted()) {
		const data = getIconData(collection, icon);
		if (!data) {
			missing.push(icon);
			continue;
		}

		const { attributes, body } = iconToSVG(data);
		// an image can't inherit `currentColor`, so those icons stay as is
		const content =
			NEEDS_DOCUMENT_REGEX.test(body) && !body.includes("currentColor")
				? embedAsImage(body, attributes.viewBox)
				: replaceIDs(body, (id) => `${icon}-${id}`);
		symbols += html`<symbol id="${icon}" viewBox="${attributes.viewBox}">
			${content}
		</symbol>`;
	}

	return {
		missing,
		// some icons use `xlink:href`, undeclared it makes the sprite invalid
		svg: html`<svg
			xmlns="http://www.w3.org/2000/svg"
			xmlns:xlink="http://www.w3.org/1999/xlink"
			style="display:none"
		>
			${symbols}
		</svg>`,
	};
}

/**
 * Safari looks up `url(#id)` in the page instead of the external sprite, and
 * firefox doesn't resolve it inside the sprite's `display:none` root, so
 * gradients come out blank. Neither runs animations in an external sprite. An
 * image is a document of its own, where both work
 */
function embedAsImage(body: string, viewBox: string) {
	const [x, y, width, height] = viewBox.split(" ");
	// untagged so prettier doesn't format them, whitespace would be encoded too
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${viewBox}">${body}</svg>`;
	return `<image x="${x}" y="${y}" width="${width}" height="${height}" href="data:image/svg+xml,${encodeURIComponent(svg)}"/>`;
}
