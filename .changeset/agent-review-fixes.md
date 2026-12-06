---
'@uniaria/core': patch
---

Agent bridge and history fixes: `observe()` and `agent.subscribe()` report keys derived from a change (the tab Tabs shows, a Splitter's `collapsed`), an autocomplete's `query`, the real value before a change (a Slider without a default, an empty NumberField's `null`), and a component that mounts and changes before the code waits. History and `stageChanges` put a value back exactly (letter case and spaces) and can empty a NumberField again (`setValue(null)`), and history's `within` finds a component by its ref, not its id. A component moved off the page and back keeps its ref without sharing it, and a `data-agent-secret` list's item labels and secret text inside labels and dialogs stay out of `query`, errors and the snapshot.
