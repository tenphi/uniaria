---
'@uniaria/vue': patch
---

An item part a render changes no longer keeps stale state attributes when the change itself moves focus: a focused item that a render disables (a Splitter handle in `disabledHandleKeys`, or a disabled splitter) now drops its `data-focused` in Chromium, which blurs it as Vue removes its `tabindex`.
