---
'@uniaria/core': patch
---

A component that reads all of a behavior's state (`useBehaviorState(ui, (state) => state)`) no longer renders when only internal state changed: `getState()` returns the same object until a value in it changes. Opening a Select renders such a component once instead of four times, and expanding a Disclosure twice instead of five.
