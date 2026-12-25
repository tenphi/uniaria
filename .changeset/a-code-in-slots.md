---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

🔢 **OneTimeCodeField** is a short code from a message or an app, shown as a slot for each character over one native input. Typing, pasting and autofill work as in any text field, and render nothing.

- **"482-915" pastes as `482915`,** and "Your code is 482-915" gives the code.
- **`onValueComplete`** runs once the code is full, and `shouldSubmitOnComplete` submits the form then, once per code.
- **A press on a slot** selects its character, to replace it.
- **A screen reader reads one field** and each digit, not six fields.
- **`type="password"`** hides the characters in the slots too.

Use `useOneTimeCodeField` in React and Vue, or `<uni-one-time-code-field>`. The default look is `@uniaria/styles/css/one-time-code-field.css` or `oneTimeCodeFieldStyles`.
