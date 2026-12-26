---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🗂️ A native `<select>` in a Form can get its options later, or others in their place. The form now holds the option that the page shows, and a default is shown once its option is there. Before, the page showed the first option while the form held an empty or an old value, and a required field refused what was on screen. Outside a form, a controlled value is shown once its option is there, too.
