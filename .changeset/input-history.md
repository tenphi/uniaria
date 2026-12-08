---
'@uniaria/core': minor
---

`createInputHistory()` in `@uniaria/core/dom` brings back earlier values with the arrow keys, as a terminal or a chat box does. ArrowUp brings back the previous value, ArrowDown the next one, and ArrowDown past the newest brings back what was being typed.

- In a text input, both arrows reach the earlier values. In a textarea, they move between lines first: a value comes back only from the first row going up and the last going down, counting the rows a long line wraps onto.
- Edits to a value brought back stay while the arrows move on, until the entries change, as after a message is sent.
- `write(value, change)` gets the change's details, for your bindable's `set()`. Cancelling them refuses the value.
- Keys with a modifier, an input method's keys, read-only fields, open popups, and number, email and password inputs are left alone.
