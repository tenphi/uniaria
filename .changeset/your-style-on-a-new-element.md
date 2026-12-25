---
'@uniaria/core': patch
---

A Splitter panel that gets a new element together with an inline style of yours keeps it. With a `key` that changes, `v-if` and `v-else`, or index keys and another order, UniAria wrote its own `flex` over yours before it looked at the new element.
