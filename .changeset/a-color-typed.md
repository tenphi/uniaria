---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
---

⌨️ **ColorField** is a color as text, alone or in a ColorPicker. It reads what people paste (`#7a4dbf`, `7a4dbf`, `rgb()`, `hsl()`, `oklch()`), and writes one format.

- **It takes effect on Enter or when focus leaves,** so a half-typed `#7a4` never flashes green.
- **ColorChannelField** is one channel as a number, such as how red the color is, with NumberField's keys and buttons. Its value is the whole color.
- **A text that is no color** goes back to the last one, and Escape does the same.
- **A form's reset** drops what is typed too, also in a picker's field.
