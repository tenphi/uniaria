---
'@uniaria/core': minor
---

Add `bindDragPreview` to `@uniaria/core/dom`: a copy of a dragged element that follows the pointer above the page, in the top layer, with `data-drag-preview`. `createReorder` takes `hasPreview()` to drag that copy while the item itself shows where it would drop, so a list that scrolls neither clips it nor grows under it; a group's copy gets `data-drag-count` and `--drag-count`. UniAria elements inside the copy become plain elements, so a copy never joins a group or a form.
