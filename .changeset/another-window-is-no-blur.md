---
'@uniaria/core': patch
---

Fields in a Form: switching to another window or tab no longer counts as leaving a field, so no "Please fill out this field." waits as the person comes back, and a half typed number or date isn't committed. When a script moved focus meanwhile, the field commits and checks as the person comes back. Nor does a dialog that opens on a required field show its error at once.

Combobox and Autocomplete inside a shadow root: switching windows no longer closes the list or settles the typed text.
