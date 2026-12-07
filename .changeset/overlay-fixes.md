---
'@uniaria/core': patch
---

Overlay fixes:

- Escape inside a dialog or a modal popover reaches the widget that handles it first: a Combobox closes its list or puts its text back, and the dialog stays open.
- A Select closed by scrolling the page no longer scrolls back to its trigger.
- Removing the focused option moves focus to the next one, in a Listbox and in an open Select.
- `value = null` selects nothing in a Listbox, a Select, a Combobox and an Autocomplete, instead of throwing.
- Tab from an open Select inside a dialog or a modal popover wraps there.
- A press on a Combobox's wrapper leaves its open list open.
