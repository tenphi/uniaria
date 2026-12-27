---
'@uniaria/core': patch
---

⌨️ **Combobox: Enter chooses what is typed, also when your app sets `inputValue` a moment later.**

- **Before,** typing quickly and pressing Enter chose nothing, since your app still held the old text. The typed letters flickered too.
- **Autocomplete and CommandList:** Escape empties the text for good while your answer to a typed text is still on its way. The text came back with that answer.
- **TextField:** what is typed after leaving the field and coming back stays, and Clear empties it at once while an answer is on its way.
- **TagField:** the same goes for its text, where you hold `inputValue`.
- An app that answers at once sees no change.
