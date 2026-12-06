---
'@uniaria/core': patch
---

Auto scroll in `@uniaria/core/dom` no longer scrolls on past the end of a list when the dragged item follows the pointer without a preview (`translate: var(--drag-x) var(--drag-y)`): a scroller now goes no further than the end it had when the drag began scrolling it. This fixes `createReorder`, `createTreeReorder`, `createMove` and every other drag that scrolls.
