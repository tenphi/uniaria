---
'@uniaria/core': patch
---

NumberField in a form: the markup's `value` is the form's default as a number, read for the field's locale. It used to reach the form as text, which left the input empty. Digits typed before the page's script ran, or before the form was found, are the user's change, as in TextField.
