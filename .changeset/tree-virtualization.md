---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Tree virtualizes: pass `virtualizer` from `@uniaria/core/virtual`, wrap the root in the new `scroller` part (`data-uni-part="tree-scroller"`), and render the `renderedKeys` state, reported with `renderedKeysChange` (`renderedkeyschange` on `<uni-tree>`), instead of every row. It takes Listbox's `itemSize`, `shouldMeasureItems`, `overscan` and `initialItemCount`, keeps the focused row, the tab stop and the branches around them rendered, and Home, End, the page keys and typeahead reach rows that aren't rendered, scroll them in and focus them. `isVirtualized` joins its state, and `data-virtualized` marks the root and the scroller. `createRovingFocus` in `@uniaria/core/dom` takes a `layout()` for a virtualized list: the page keys measure by it, and focus scrolls to an item by its position, before it renders.
