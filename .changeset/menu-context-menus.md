---
'@uniaria/core': minor
---

Menu opens as a context menu: render a `target` part in place of the trigger, and a right click, Control+click on a Mac, Shift+F10, the Menu key or a long press on it opens the menu where it was asked, from a key at the center of the element focused in the target. Focus goes back to where it was when the menu closes. In CSS positioning mode, the `anchor` part is moved to the point while the menu is open. `createContextMenu`'s event now carries the DOM `event` that asked, and from a key the center of the element focused in the part, and `createPosition` places a part against a point (`AnchorPoint`) as well as an element.
