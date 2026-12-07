---
'@uniaria/core': patch
---

Runtime and selection fixes:

- `ctx.link(key, select)` compares what `select` returns afresh after the link moves to another instance and after the instance restarts. A change on the new instance, or one made after a restart, that selected what the last one did used to go unseen, so `connect()`, `expose()` and watchers kept the old state.
- In a composition of three levels, the innermost definition gives a part the id the middle one sets with its `idOf` prop. A definition composing NumberField and passing it `inputId` used to get steppers whose `aria-controls` named the generated id instead.
- A watcher callback that stops its instance (a consumer that removes a custom element when it reports a change) ends the round of watchers: the rest used to run after `stop()`.
- `createSelection()`'s `selectAll()` selects nothing in single mode, as its docs say. It used to select every enabled item.
- A store listener that throws no longer keeps the listeners after it, the DOM binder included, from that version, nor `afterFlush` callbacks from running. Every listener runs, and the first error is thrown once the store has settled.
