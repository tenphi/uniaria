---
'@uniaria/styles': minor
---

The palette has a `success` theme, green, with every role the others have (`#uni-success-text`, `--uni-success-fill-color`), and a `success` toast uses it. Like `warning` and `note`, it is optional: `buildCss({ extraThemes: [] })` leaves all three out. If you pass `extraThemes` yourself, add `'success'` to the list to get it.
