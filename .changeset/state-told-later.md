---
'@uniaria/core': minor
---

`ctx.state(initial, { shouldTellLater: true })`: internal state that is current at once and tells whoever follows it once, in a microtask or with the next other change. For state that many changes in a row build up.

CheckboxGroup uses it: a group with 300 checkboxes that are all checked in their markup mounts in about 0.1 seconds instead of more than 1.
