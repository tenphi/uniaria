---
'@uniaria/core': patch
---

NumberField: code that submits the form (`requestSubmit()`) sends the number still being typed, not the one before.

Form: `submit()` sends a number or a date still being typed too. With `shouldFocus: false`, as for an autosave, it leaves what is being typed alone.
