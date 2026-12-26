---
'@uniaria/core': patch
'@uniaria/elements': patch
---

⭐ A star, a slider value, a tick in a group or a radio that a person chose before the page's scripts ran stays when its element is defined before `<uni-form>`, as with `checkbox-group`, which sorts before `form`. Before, the form wrote its default over it.
