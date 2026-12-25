---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

What a person does in a page from the server before React or Vue has started is kept in more fields, and your callback runs once for it.

- **RadioGroup** keeps a radio picked after the default one. It went back to the default.
- **CheckboxGroup** reports all ticks in one change. A controlled group ended with the last one only.
- **Field** around a native control reports what the control holds. It said nothing.
- **Controlled fields that share one state object** all keep their values. Each asks once your component has rendered the answer to the one before, for 100 ms at most.
- **Not yet:** a Select and a TagField on such a page start from their default, since their hidden `<select>` has no options in the HTML.
