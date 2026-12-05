---
'@uniaria/core': minor
---

New entry `@uniaria/core/history`: `createHistory(agent)` records every change on the page, a person's or an agent's, steps back through them with `seek()` and undoes only what one source did with `undoSource('agent')`; `stageChanges()` tries values on the page and takes them back; `describeEntry()` says a change in words; and `createUndoStack()` keeps the history of any state for components you write. Values go back through the agent bridge, so `allow` is asked and a private field's value is never put back.
