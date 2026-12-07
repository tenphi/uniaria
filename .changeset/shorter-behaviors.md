---
'@uniaria/core': minor
---

Shorter behaviors of your own. `createListCollection` and `createTreeCollection` take every accessor as optional: the defaults read `DefaultItem` (`key`, `textValue`, `isDisabled`, and `items` for a section's or a branch's children), the shape Listbox reads, exported with `defaultAccessors` from `@uniaria/core/collections`. A tree's items with `isDisabled: true` are disabled now when you pass no `isDisabled` accessor. `createRovingFocus` takes `part`, the item part, in place of `element`, with the `root` part as its root, and `items()`, read with the default accessors, in place of `collection`. `mergePartProps()` in `@uniaria/core/dom` merges part props, handlers through `mergeHandlers`, so `rootProps()` and the root's own role go together. `expose` is optional in `defineBehavior`: without it a definition has no public state.
