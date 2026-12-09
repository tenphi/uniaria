---
'@uniaria/testing': patch
---

`screenReaderCommands` now fail with a plain error whose message lists its causes. When VoiceOver's start request timed out, Guidepup's error held one of Node's that refers to itself, and Vitest, sending it to the page, ran out of memory and stopped the whole run instead of failing the file that started the screen reader.
