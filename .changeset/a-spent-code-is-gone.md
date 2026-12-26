---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🔑 A one-time code no longer comes back after the browser's Back button: the field starts from its default again, since a code works once. `<uni-one-time-code-field>` now reports a code that was typed before the element was defined, with one `valuechange`.
