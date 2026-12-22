---
'@uniaria/core': minor
---

`prepareAnnouncer(document?)` in `@uniaria/core/dom` creates the live regions ahead of the first message. On a page that has just opened, VoiceOver and NVDA could miss a message that arrived together with its live regions, such as the first toast.
