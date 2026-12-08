---
'@uniaria/core': minor
---

The controls now follow a disabled `<fieldset>` around them, as the fields do, whether Fieldset renders it or not, except inside the set's first `<legend>`: Button and ToggleButton (and so the triggers of Popover, Dialog and Menu), Listbox, Tabs, Tree, TagGroup, Splitter, Disclosure, DisclosureGroup, MenuList, Menu, and TextInput and NumberInput used on their own. Each one reports `isDisabled`, shows `data-disabled` and refuses presses, keys, hover and an agent's steps, as with its own `isDisabled`; a custom widget, such as an option, a tab, a row or a splitter handle, gets `aria-disabled` and leaves the tab order. The browser disables their native controls, so UniAria writes no `disabled` on them for the set. Menu follows a set around its trigger, or a context menu's target, wherever its popup is rendered. A Toolbar's buttons each follow the set, and a Tooltip still opens on a control it disables.
