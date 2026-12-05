---
'@uniaria/core': minor
---

Add `createMove` to `@uniaria/core/dom`: items the user moves in two dimensions, like cards on a board or nodes on a canvas, by dragging them or with Alt and the arrows. A drag moves a draft offset written straight to the elements as `--move-x` and `--move-y`, and the drop asks for every new position once, on a grid and inside bounds, with snapping, groups and a zoom scale.
