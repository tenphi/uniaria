---
'@uniaria/core': patch
'@uniaria/elements': patch
---

- **Field around a plain `<input type="file">`** shows no error of the browser's own after a choice, such as "Failed to set the 'value' property".
- **Form:** a native post has the files of a field whose input isn't in the form, as in a shadow root.
- **Custom elements:** development no longer warns about a `hidden` in your markup. It is right on a part that shows only later, such as a clear button.
