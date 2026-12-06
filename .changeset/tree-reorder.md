---
'@uniaria/core': minor
---

`createTreeReorder` in `@uniaria/core/dom` reorders and nests a tree's rows with the keyboard or by dragging: Up and Down between the rows on screen, Left and Right out and in a level, a level per `indent()` sideways for a pointer. An item moves with the rows under it, never adopts the rows below, and goes only where `maxLevel()` and `accepts(key, parent)` allow. `@uniaria/core/collections` adds the math under it: `moveTreeRows`, `placeTreeRows`, `treeLevelRange`, `treeRowPlace` and `subtreeEnd`.
