---
'@uniaria/testing': patch
---

`keyboard` from `@uniaria/testing/browser` no longer loses a key in WebKit now and then. WebKit sends a key to the frame it last knew had focus, and learns of a new one only at the page's next rendering update, so a key right after focus first moved into the test's frame (the first test of a file) could reach the page's top document. The first key after focus moves to another frame now waits for that update.
