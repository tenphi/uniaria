---
'@uniaria/core': minor
'@uniaria/elements': patch
---

Menu opens submenus: a menu inside an item of another, with no trigger or target of its own, is that item's submenu, named by `triggerKey` or the item it sits in, and linked to the menu around it through the inherited `menu` link. Enter, Space, ArrowRight (ArrowLeft right to left) and a press open it with focus inside, a mouse or pen resting 200 ms on the item opens it with focus staying there, and ArrowLeft or Escape closes one level. Hover or focus on another item closes it, except while a pointer crosses other items toward it (`createSafeArea`, new in `@uniaria/core/dom`). An item that runs closes every level, and Tab closes them all. The submenu goes beside its item and flips to its other side. On elements, an item's text read from the markup leaves out a UniAria element inside it, such as its submenu.
