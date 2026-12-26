---
'@uniaria/core': minor
---

📋 **A field follows its form, whichever one it has.** A form that renders after its field, or that a `form` attribute names later, didn't reach most fields as it was reset: the browser put the inputs back, and the field kept its value.

- **A reset** reaches the fields the form has at that moment. A form that a field has left doesn't reset it any more.
- **A submit** of such a form takes a number or a date that is still being typed, and leaves out a disabled checkbox or radio that can take focus.
- **A form that moves** to a shadow root or another document with a RadioGroup, a Rating or a CheckboxGroup still resets it, and gets no made-up name from it. In Vue, a `Teleport` that changes its target moves one so.
- **`followForm(control, { reset, submit, formdata })`** in `@uniaria/core/dom` does the same for a component of your own.
