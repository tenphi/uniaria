---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

Toasts can pile up in a stack. With `isStacked` (`stacked` on `<uni-toast-region>`) the region measures its toasts and writes each one's place, height and offset, and the height of the front one and of them all, as CSS variables. The default styles pile the toasts up behind the newest and spread them out on hover or keyboard focus.
