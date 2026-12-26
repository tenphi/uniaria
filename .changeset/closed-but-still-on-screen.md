---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
---

🎬 Select, Combobox, Menu, TagField and DatePicker have `isExiting` in their public state, as Popover and Dialog do: closed, but still shown until the exit animations end. Render a popover's content while `isOpen || isExiting`, and it stays until it is out of sight.
