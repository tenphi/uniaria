---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🚚 A tag field or a file field in a form can be moved in the page, alone or with its form: it no longer reports the tags or files it had at the start (`tagschange`, `fileschange`), so the page shows what the form sends. The same in Vue's `<KeepAlive>` and React's `Activity` where the form is found through the page. In another form, it reports what that one holds. Rows that you add to a `<uni-tag-field>` after it has connected are its default in a `<uni-form>` too.
