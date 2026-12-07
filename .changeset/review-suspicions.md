---
'@uniaria/core': patch
'@uniaria/react': patch
---

Fix two form edge cases:

- In React, a part's `change` handler listens for the DOM's `change` event on the element instead of React's `onChange`, which fires on a checkbox's click before a cancelled click is undone, and skips a change a script made. Field around a native checkbox no longer reports a value its cancelled click never took.
- Select's hidden `<select>` holds a selected key that has no item, such as a value set before its items load, so the form submits it and `required` counts it as a value.
