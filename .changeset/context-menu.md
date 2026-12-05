---
'@uniaria/core': minor
---

`createContextMenu` and `createItemContextMenu` in `@uniaria/core/dom`: one callback for every way a person asks for a context menu, after React Aria's `useContextMenu`. They cover a right click, Control+click, Shift+F10, the Menu key, Android's long press and VoiceOver, plus Control+Enter on a Mac and a long touch on iOS, where browsers send no `contextmenu`. The click after an iOS hold is consumed: `createPress` and `createItemPress` don't press, and `isConsumedClick(event)` lets your own click handler skip it.
