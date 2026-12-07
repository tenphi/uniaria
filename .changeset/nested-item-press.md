---
'@uniaria/core': minor
---

`createItemPress` from `@uniaria/core/dom` takes the item `part` it presses. Given it, each item element joins the registry of nested pressables as it attaches, so a press on an item part inside another, such as a remove button inside a tag, presses only the inner one, as a part `createPress` handles does.
