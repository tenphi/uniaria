---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

🏷️ **TagField has a clear button and a create option.** Neither renders anything as you type.

- **The `clear` part** takes out the text and every value that isn't locked, in one change, and a screen reader hears "Removed Ana, Bo". It hides while there is nothing to clear. `clearLabel` names it.
- **The `create` part,** last in the list, offers the typed text as a new value with `allowsCustomValue`: `Add "Cara"`. The arrows reach it, the option count includes it, and Enter or a press adds the text. `createLabel` words it.
