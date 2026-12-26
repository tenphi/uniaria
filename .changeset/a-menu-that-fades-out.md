---
'@uniaria/core': patch
---

🌫️ Two fixes for a Menu that fades out with a CSS animation:

- **Focus isn't lost.** An item's action opens a dialog, and the dialog closes before the menu has faded out: focus goes back to the menu's trigger. Before, it went to an item of the menu and was gone with it.
- **An item pressed in a submenu that is closing** closes the whole menu, as any other item does. Before, only the submenu went.
