---
'@uniaria/core': minor
---

`prepareAnnouncer(document?)` in `@uniaria/core/dom` creates the live regions ahead of the first message. A screen reader can miss a message that arrives together with its live region: VoiceOver and NVDA both missed the first toast on a page.
