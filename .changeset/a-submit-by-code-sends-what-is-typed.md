---
'@uniaria/core': patch
---

NumberField: code that submits the form (`requestSubmit()`) sends the number still being typed, not the one before. A field you control sends the value you hold: let focus leave it first, or use UniAria's Form.

Form: `submit()` sends a number or a date still being typed too. With `shouldFocus: false`, as for an autosave, it leaves what is being typed alone.
