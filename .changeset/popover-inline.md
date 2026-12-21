---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Add `isInline` to Popover (`inline` on `<uni-popover>`), for a responsive drawer: a sidebar on wide screens and a modal popover on narrow ones, from one root. While inline, the root is plain content: UniAria writes no `popover`, `role` or ARIA on it, nothing opens it, and every part carries `data-inline`. Turning it on while open closes the popover at once and keeps focus inside; turning it off with focus inside moves focus to the trigger. The public state has `isInline` too.
