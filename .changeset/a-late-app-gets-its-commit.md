---
'@uniaria/core': patch
---

🐢 **Slider, Splitter and `createArea`: an app that answers late gets its commit.** One that waits for a store or a server before it sets the value got no `valueCommit`, or one with an older value, and so saved nothing or the wrong number.

- **At its end** a gesture commits what it has reached.
- **Once you set the last value it asked for,** that one is committed as well. So a late app can get two commits, and the last is the right one.
- **Splitter: an app with a limit of its own,** such as `Math.min(size, 60)`, gets the commit of what the drag reached. Before, it got none.
- **A change that ends at once** (a screen reader's, Enter, an action) commits what an app with a limit sets instead. Before, a screen reader's change past the limit was never committed, where a drag was.
