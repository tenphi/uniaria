---
'@uniaria/core': minor
---

The agent bridge reaches what is closed and remembers what left. A definition whose `agent` field says it `reveals` others, like a tab list or a collapsible section, is a closed place: a snapshot ends with a `closed` entry naming them, a step finds a component behind one and opens the way to it first (asking `allow` for each place), a name can carry its place (`"Billing > Auto renew"`), `query({ closed: true })` reads what every closed place holds, and a step that names nothing says what is behind them. A component that left the page, or that a person can't see now, like a field in a dialog that closed, follows in snapshots and `values` with `offPage: true` and the state it had, and takes its ref again when it comes back. `agent.subscribe(listener)` hears every change on the page, a person's or an agent's, with the component's ref, the protocol's key, the value before and after, and the reason and source.
