---
'@uniaria/testing': patch
---

`screenReaderCommands` start the screen reader up to three times, 10 seconds apart, since Guidepup's request to start VoiceOver sometimes times out, and they now fail with a plain error whose message lists its causes. When that request timed out, Guidepup's error held one of Node's that refers to itself, and Vitest, sending it to the page, ran out of memory and stopped the whole run instead of failing the file that started the screen reader.
