---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

👋 A button or a field that your handler of its own event moves or removes reports that focus left it: `focuschange` with `false`. This is for Button, ToggleButton, Checkbox, Switch, Radio, TextField, NumberField, OneTimeCodeField and FileField. So does a Combobox or an Autocomplete in a list's row, whoever moves or removes it, and a Combobox keeps the typed text then, without a new value. `createFocus()` has an `onChange` for it, as `createFocusWithin()` does.

🎯 A focused item of a Listbox or a TagGroup that gets a new element, and is then removed, no longer reports that focus left and came back.
