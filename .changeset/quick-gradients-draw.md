---
"@stephansama/vite-iconify-svgmap": patch
---

fix icons with gradients, clip paths or masks rendering blank in safari and firefox by embedding them in the sprite as `data:` images. sites with a content security policy need `data:` in `img-src`. sprites also declare the `xlink` namespace, so icons using `xlink:href` no longer make them invalid
