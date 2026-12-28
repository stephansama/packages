# @stephansama/vite-iconify-svgmap

## 0.2.2

### Patch Changes

- cac324c: fix icons with gradients, clip paths or masks rendering blank in safari and firefox, and animated icons not animating, by embedding them in the sprite as `data:` images. sites with a content security policy need `data:` in `img-src`. sprites are no longer `display:none`, which broke gradients, clip paths and masks in firefox, and declare the `xlink` namespace, so icons using `xlink:href` no longer make them invalid

## 0.2.1

### Patch Changes

- 894c059: support rolldown (vite 8) production builds by emitting sprites with their source once every icon is known. `@iconify/utils` and `magic-string` are now regular dependencies instead of being bundled

## 0.2.0

### Minor Changes

- 9940deb: astro `Icon` component now accepts optional `width` and `height` props on top of `size`; when either is set it overrides the `size` fallback for that dimension, matching every other svg attribute

## 0.1.0

### Minor Changes

- 393d8bb: created vite iconify svgmap plugin that builds sprite maps in memory, with astro and sveltekit integrations and `Icon` components for astro and svelte
