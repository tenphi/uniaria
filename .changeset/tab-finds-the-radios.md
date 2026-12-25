---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

⌨️ Tab reaches a RadioGroup whose selected radio is disabled, at its first enabled radio. Before, it skipped the whole group. Safari still does, as with any HTML radios.
