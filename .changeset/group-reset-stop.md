---
'@uniaria/core': patch
---

CheckboxGroup and RadioGroup handle a form reset at the form itself, as the other fields do, so a consumer's `stopPropagation()` in a `reset` listener on the form no longer keeps the group from going back to its default. A `preventDefault()` there still keeps the value.
