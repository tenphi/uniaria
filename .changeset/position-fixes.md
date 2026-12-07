---
'@uniaria/core': patch
---

Positioning fixes for popovers, tooltips and the lists of Select and Combobox:

- Under a CSS `zoom` on the part or around it (`body { zoom: 0.8 }`), script mode places the part next to its anchor. It used to place it at the zoomed distance from the viewport's corner, and both modes wrote `--anchor-width` and `--available-*` in screen pixels, which the zoom scaled again.
- A part whose content grows while it is open next to the viewport's edge widens and moves over, as CSS anchor positioning does. It used to wrap its content in the room left of where it was.
- Logical areas (`block-end span-inline-end`, Select's and Combobox's default) follow the page's direction when only `<body>` sets `dir`, as CSS does.
- `flip-start` swaps sides in the page's direction, as CSS does, not in the part's own.
- In CSS mode, the anchor keeps the `anchor-name` values its style sheets give it while the part is open. The inline name UniAria adds used to replace them.
