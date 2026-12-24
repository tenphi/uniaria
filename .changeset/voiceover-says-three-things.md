---
'@uniaria/testing': patch
---

Real screen readers: `screenReader.spoken()` returns every phrase VoiceOver says after a key. Phrases that followed each other within a second were lost before, except for the first and the last.
