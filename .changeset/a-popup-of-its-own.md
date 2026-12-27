---
'@uniaria/core': patch
---

🐞 **A menu that a React app renders only while it is open gives focus back.** After Escape or a chosen item, focus was lost with the popup: the trigger didn't get it, and a menu whose submenu closed no longer heard the arrow keys.

This is about a menu whose `isOpen` the app holds, such as `{isOpen && <div {...menu.parts.root}>…</div>}`. A dialog that an item opens gives focus back to the menu's trigger there too.
