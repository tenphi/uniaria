---
'@uniaria/core': minor
---

`createResize` in `@uniaria/core/dom` resizes boxes by handles on their edges and corners and moves them by dragging, like a crop on an image or a widget on a dashboard: a drag changes a draft box written straight to the element as `--resize-*` custom properties, the drop asks for the boxes once, the arrows on a focused handle move its edges, handles are sliders for screen readers, and `draw()` pulls a new box out of a press on empty space. `resizeBox` is its math on its own.
