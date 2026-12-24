---
'@uniaria/core': patch
---

What a person does on a server-rendered page before React or Vue hydrates it is no longer lost. Text typed into a TextField, NumberField, Autocomplete, Combobox or TagField, a ticked Checkbox or Switch, a picked Radio and a moved Slider stay as they are, and are reported once, as if done after hydration. If focus has already left a NumberField, Combobox or TagField, its text is settled at once, as on blur.
