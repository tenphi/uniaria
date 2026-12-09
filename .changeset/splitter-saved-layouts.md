---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/react': patch
'@uniaria/styles': patch
---

Splitter saves its layout with `storageKey` (attribute `storage-key`): each time a change is done it saves the layout under that key, in `localStorage` or the `storage` you pass from `@uniaria/core/preferences` (a cookie storage renders it from the server), and starts from it, before `defaultLayout`. One entry per set of panels, so a panel that comes back gets its size back, for the last eight sets saved, so a cookie stays small; a key with a comma or a backslash in it gets an entry of its own, and a storage that refuses a save (a cookie past the browser's 4 KB) gets it again with fewer entries, first those it never took, then the oldest. Text that isn't JSON, an entry that misses a panel and a storage that throws read as nothing saved, and what a blocked storage refuses is kept for the visit. A `storageKey` or `storage` that changes while nothing has changed the layout is read, so `<uni-splitter>` starts from a storage set after it connects; a storage from `@uniaria/core/preferences` made again on a render isn't read again unless its kind changed.

Splitter takes `disabledHandleKeys` (attribute `disabled-handle-keys`): the handles people can't move, by the key of the panel before each. A disabled handle leaves the tab order, gets `aria-disabled="true"` and `data-disabled`, keeps its values and takes no press, drag, key, double-click or hover; moves from the other handles stop at it. `collapse()`, `expand()` and a `layout` you pass still move panels across it, and an agent's `setLayout`, `collapse` and `expand` don't. Disabling the handle being dragged ends the drag, as finished. A focused handle that is disabled loses `data-focused`, and gets it back once enabled if it still holds focus, as Firefox and WebKit leave it. `@uniaria/styles` gives a disabled handle no pointer area beyond its line.

React: an item part whose element blurs while React commits a render (as a focused handle does when the render removes its `tabindex`) no longer keeps the state attributes of that render, and a focused splitter handle that a render disables, alone or with its splitter, no longer keeps `data-focused`.
