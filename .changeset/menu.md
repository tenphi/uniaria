---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New MenuList and Menu components (`@uniaria/core/menu-list` and `@uniaria/core/menu`, `useMenuList` and `useMenu` in `@uniaria/react` and `@uniaria/vue`, `<uni-menu-list>` and `<uni-menu>` in `@uniaria/elements`, and their default styles in `@uniaria/styles`), after the WAI-ARIA menu and menu button. MenuList is a `role="menu"` list with no popup: action items, checkbox and radio items in groups that each have their own selection mode with one `value`, links (Enter stays the browser's, Space opens one through a click), shortcuts shown on items with `aria-keyshortcuts` and their spoken form, focusable disabled items, typeahead and wrapping arrows, and hover that moves focus. Menu puts it in a modal popover opened from a button: Enter, Space and the arrows open it on the first or last item, a mouse opens it on press and runs the item a drag is released over, `triggerMode: 'longPress'` keeps the button's own press, it closes after an item runs by React Aria's rules unless `shouldCloseOnSelect` says otherwise, and focus goes back to the trigger unless an action moved it. Its `open()` and `close()` actions open and close it. The agent bridge lists both as `menu`, with their items and `activate`, and leaves out a state reader that returns `undefined`. `@uniaria/core/dom` adds `createTextDescriptions()`, `setTabStop()` on roving focus and `activeKey()` on an item press.
