---
'@uniaria/core': patch
---

Auto scroll in `@uniaria/core/dom` no longer scrolls on past the end of a list when the dragged item follows the pointer without a preview (`translate: var(--drag-x) var(--drag-y)`): a scroller now goes no further than the end it had when the drag began scrolling it. This fixes `createReorder`, `createTreeReorder`, `createMove` and every other drag that scrolls.

`createTreeReorder` no longer moves a row into a collapsed item with the keyboard, where the row disappeared, focus fell to the page and Escape or Enter could no longer reach it. Right next to a collapsed item now does nothing, and Up and Down go past it.

`bindDragPreview`, and the drag previews of `createReorder`, `createTransfer` and `createTreeReorder`, keep other libraries' custom elements in the copy, such as an icon that draws itself in a shadow root, which used to show blank. Only UniAria's own elements become plain ones.

Stopping an instance in the middle of a pointer drag no longer tells screen readers that the item moved back, in `createReorder`, `createTransfer` and `createTreeReorder`.
