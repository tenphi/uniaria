---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

What a person does in a page from the server before React or Vue has started is kept in more fields, and your callback runs once for it.

- **RadioGroup** keeps a radio picked after the default one. It went back to the default.
- **CheckboxGroup** reports all ticks in one change. A controlled group ended with the last one only.
- **Field** around a native control reports what a person picked or typed there. It said nothing. If the control and its label both have an `id` of your own, pass `controlId`.
- **Controlled fields that share one state object** all keep their values. They ask one after another while the page hydrates, each once your component has rendered the answer to the one before. If you set the state later than in the callback, give it a function: `setForm((form) => ({ ...form, name }))`.
- **NumberField** no longer announces a number that was typed and left before.
- **Not yet:** a Select and a TagField on such a page start from their default, since their hidden `<select>` has no options in the HTML.
