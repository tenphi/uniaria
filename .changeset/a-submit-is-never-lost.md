---
'@uniaria/core': patch
---

Form: a submit is no longer dropped when the component renders while the form checks and `defaultValues` is written inline. New defaults with the same content are no change now, at any depth: values, errors and a running submit stay. When defaults do change during a submit, development says why nothing was sent.
