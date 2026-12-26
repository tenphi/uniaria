---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

📣 A field in a Form tells your app what a person did before the page's scripts ran, as a field outside a form does. Your app may see calls it didn't get before:

- A text field, a one-time code, a checkbox, a switch and a native control call their change callback once. A custom element does if it has a default of its own.
- A field that focus has left already is checked, if it checks on blur. Its error shows, and nothing announces it.
- An early number counts as touched. While it still has focus, the form gets it on blur or submit, as one typed later. (A `<uni-number-field>` without a default of its own is the exception: what it holds is its start, so its form has it at once.)

Native radios of one name, each in its own controlled Field, keep the one that was picked, if they hydrate together: not when `<Suspense>` boundaries split them.
