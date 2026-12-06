---
'@uniaria/core': patch
---

Slider and Splitter commit only a change that took. A controlled `valueCommit` or `layoutCommit` for a change that ends at once (a screen reader's adjustment, Enter, a double-click, a collapse, an action) now waits until the consumer passes the value back, and a change that is cancelled, refused or answered with another value commits nothing. Splitter's `setLayout` takes every panel's size and throws, changing nothing, when a panel is missing or the bounds would change the layout. A panel with a pixel `defaultSize` keeps its share when the space changes before anyone moved it, reported with `resize`. A drag whose release was missed ends before the next press starts.
