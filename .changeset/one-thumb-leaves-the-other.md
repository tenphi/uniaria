---
'@uniaria/core': patch
---

↔️ **Slider, Splitter and `createArea`: an app that answers late loses no change to the next one.**

- **Moving one thumb, or one axis of an area,** leaves the other where it was asked to go. Before, a second change made before the answer took the first one back.
- **Escape** during a drag goes back to the change before it, and no longer to the value from before both.
- **This holds for a second** after each change. An app that refuses a value in silence can be asked for it again in that time: call `cancel()` on a change to refuse it at once.
