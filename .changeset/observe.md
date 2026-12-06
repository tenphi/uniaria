---
'@uniaria/core': minor
---

The agent bridge reports a drag once, as UI SDK does, and `@uniaria/core/agent` gains `observe` and `elementOf`.

- **`agent.subscribe()`:** a person's steps on a key a component commits, like a Slider's drag or a Splitter's resize, now come once, when the drag commits, with the value from before it. A drag put back with Escape reports nothing. Changes from code or an agent still come at once. `createHistory` and `stageChanges` hear changes through it, so one undo now takes back a whole drag.
- **`observe(listener, { within, isLive })`:** the same change stream without creating an agent, for activity logs and analytics. `within` limits it to one part of the page, and `isLive` hears every step of a drag instead.
- **`elementOf(ref)`:** the element of a component by the ref a change or a snapshot gives it.
- A definition's `<key>Commit` event with details (Slider's `valueCommit`, Splitter's `layoutCommit`) now reports the commit of `key` to the bridge.
