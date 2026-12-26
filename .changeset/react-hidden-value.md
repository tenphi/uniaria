---
'@uniaria/react': patch
---

**React:** a form sends the value a number, date or time field shows, also after its component has rendered again. It sent the field's first value then. The same goes for a date picker, a combobox and the hidden inputs of your own definitions. The `defaultValue` in a hidden input's part props is an object now, which React turns into the current value.
