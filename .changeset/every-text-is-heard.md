---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

⌨️ A controlled text field whose owner answers late no longer misses a character that is taken away and typed again. Before, the owner never heard of it, and the character was gone once the person left the field. The same goes for every component with a text input: Autocomplete, Combobox, CommandList, TagField and OneTimeCodeField.
