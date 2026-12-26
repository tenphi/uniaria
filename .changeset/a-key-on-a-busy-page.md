---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

⌨️ A change made with Enter or Space says `source: 'keyboard'` also when the page is slow to handle the key. Before, after 50 ms it said `virtual`, as for a screen reader's click.
