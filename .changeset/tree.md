---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New Tree component (`@uniaria/core/tree`, `useTree` in `@uniaria/react` and `@uniaria/vue`, `<uni-tree>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`), after the WAI-ARIA tree view. It is a `role="tree"` list of flat `treeitem` rows that carry their level, position and set size, with the rows under a closed branch `hidden`, so opening and closing renders nothing. Branches open and close with Right, Left, `*`, a press on the row (`shouldExpandOnPress`) or on its `itemToggle`, and the `expand()`, `collapse()`, `expandAll()` and `collapseAll()` actions, through the `expandedKeys` bindable. Rows can be selected (`selectionMode`, `none` by default, with ranges in `multiple`), or be checkboxes (`isCheckable`, with `mixed` branches and the `leaf`, `trunk`, `branch` and `independent` strategies), or links that open by Menu's rules, with `currentKey` for the current page. Disabled rows keep focus and open and close; `loadingKeys` marks a branch whose children you load; typeahead and the page keys work on the rows on screen. A row reports `action` when pressed. `<uni-tree>` reads its rows from flat markup nested by `data-level`, and the agent bridge lists a tree as `tree` with UI SDK's actions. `@uniaria/elements`' items from markup can nest by a level attribute (`ItemsAdoption`'s `level`), and `createRovingFocus` in `@uniaria/core/dom` asks its `fallback` for the tab stop when the item focused last leaves while focus is elsewhere, so a tree that closes a branch from a button outside it keeps its tab stop on that branch.
