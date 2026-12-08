---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/styles': patch
---

DisclosureGroup takes `isCollapsible` (attribute `collapsible="false"`): `false` keeps the expanded disclosure of a group that expands one at a time from collapsing. Its trigger gets `aria-disabled="true"`, stays focusable, and ignores presses, Enter, Space, `collapse()` and an agent's `setOpen(false)`; expanding another disclosure replaces it. The group expands none by itself, so pair it with `defaultValue`. `@uniaria/styles` gives that trigger the default cursor.
