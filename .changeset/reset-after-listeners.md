---
'@uniaria/core': minor
---

Fields and groups handle a form reset once every listener has seen it: a `preventDefault()` above the form, or in React's `onReset`, keeps their values again (#293), and a listener that stops the event at the form still can't keep them from resetting (#288). `onFormReset` in `@uniaria/core/dom` does it for your own definitions.
