---
'@uniaria/core': minor
---

Tree collections in `@uniaria/core/collections`. `createTreeCollection()` reads items with children at any depth (each node's parent, level and place among its siblings), and `visible(expandedKeys)` flattens the open branches into a list collection, so roving focus, selection, typeahead and virtualization work on a tree. `treeKeyAction()` is the WAI-ARIA tree view's keys, as a `move` for `createRovingFocus`. `treeCheckStates()` and `toggleTreeChecked()` are checkboxes that cascade, with a mixed state, under the `leaf`, `trunk`, `branch` or `independent` strategy. A branch whose `getChildren()` returns an empty array is one whose children load later.
