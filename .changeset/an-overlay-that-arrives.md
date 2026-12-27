---
'@uniaria/core': patch
---

📦 **An overlay that opens before its element is in the page is shown once it is there.** You may render into an element first and add that to the page later.

- **Dialog, Drawer and CommandPalette** threw an error in `showModal()`.
- **Popover, Menu, Select, DatePicker and Tooltip** stayed hidden, though `isOpen` was true. A modal popover, a Menu and a Select also hid the whole page from screen readers meanwhile.
- **Focus** goes into it as it arrives. A non-modal popover takes it only if focus hasn't moved since it opened.
