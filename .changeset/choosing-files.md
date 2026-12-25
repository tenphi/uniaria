---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📎 **FileField** is for files that a person chooses. The control is the browser's own file input, laid over a label that looks like your button, so the dialog opens and the form submits before any script runs.

- **Several files add up:** a second choice adds to the first, and each file can be removed.
- **Checks:** type, size, number and one of your own. A refused file never joins the value, and the error says why.
- **The camera:** `open({ capture: 'environment', accept: 'image/*' })` from a second button.
- **Screen readers** hear the chosen file as the input's value, "Required", and each file that is added or removed.
- **Choosing renders nothing** unless your component reads the files.

Use `useFileField` in React and Vue, or `<uni-file-field>`. The default look is `@uniaria/styles/css/file-field.css` or `fileFieldStyles`. Dropping and pasting files come next.
