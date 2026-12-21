---
'@uniaria/testing': patch
---

`runConformance()` drops the messages the live announcer still holds between scenarios, so a scenario's `listen()` no longer hears one the previous scenario queued just before it ended.
