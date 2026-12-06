---
'@uniaria/core': patch
---

`createAsyncOptions` no longer mixes two texts' pages (#213). `hasMore` turns false as soon as the text changes and stays false until that text's first page loads, so `loadMore()` after a `cancel()` before the debounce fired no longer asks for the new text's next page and appends it to the old text's items.
