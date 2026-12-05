---
'@uniaria/core': minor
---

`createRovingFocus` gains `rootProps()` and an opt-in `allowsTypeahead()`. `rootProps()` gives the root `tabindex="-1"`, or `"0"` while no item can take focus, and sends focus on the root itself on to the tab stop; focus recovery falls back to the root when no item is left. With `allowsTypeahead()`, typing moves focus to the next item whose text starts with what was typed, and `isSearching(timeStamp)` says whether a query is in progress, so Space types a space.
