---
'@uniaria/core': patch
---

A Menu open from the start (`defaultOpen`, or `isOpen` on mount) is placed as `open()` places it: a submenu beside its item, and a context menu at its target's center. Before, only a menu with a trigger was, since Popover falls back to the trigger; a submenu or a context menu open on mount was never placed and showed at the viewport's top-left.
