---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🔢 A number that a person typed before the page's scripts ran is read in the language of the page, so "0,5" on a German page is 0.5 and no longer 5. Pass `locale` if your server renders numbers for a page that isn't in English.
