---
'@uniaria/core': patch
---

Dialog, Drawer and Popover: Tab visits what comes through a `<slot>` and the controls inside a nested shadow root, and focus there stays. Tab from an open Menu or Select, or out of a non-modal Popover, also goes on into and out of a shadow root.

In a Dialog, Drawer or modal Popover, Tab also stops where the browser's own Tab does:

- It no longer stands still in a disabled `<fieldset>`, at a slotted `<summary>`, or at a component that delegates focus.
- It passes over a component with `tabindex="-1"`, and goes on past a form whose fields are named `host` or `parentNode`.
- Radios of one name in two forms, or in two shadow roots, are two groups. A group whose checked radio is disabled is still reached.
- Tab from an open Menu or Select goes past the component that is its trigger, not to a button inside it.

A non-modal Popover in a shadow root stays open while focus goes to content it slots.

A Dialog, Drawer or Popover opened from a link that is then removed closes without an error, and returns focus to the next place it can.

A `<summary>` that is not the label of its own `<details>`, such as one in a slot, no longer counts as focusable anywhere, as in the browser.
