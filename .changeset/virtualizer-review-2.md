---
'@uniaria/core': patch
---

`createVirtualizer` and the `@uniaria/core/virtual` engine fixes:

- `scrollTo` works in a right-to-left horizontal list; the browser clamped the unsigned offset to the start.
- The scroll offset stays when the engine starts again: an instance stopped and started (React's Activity and Suspense), or a virtualizer set while the list is scrolled.
- A row growing above the view at the end of the list no longer moves the view: the engine's correction lands once the list's new length is written.
- Rows rendered before measuring turned on (a virtualizer set later) are measured; switching to an exact `itemSize` drops the measured sizes.
- Rows stay where they are while the engine holds a correction during an overscroll bounce or an iOS fling.
- No "ResizeObserver loop" error with a `list` part: only what comes before the list is observed for the scroll margin.
- `onEnd` counts from the last row in view, without the overscan, as its docs say.
- The `Virtualizer` interface's `VirtualRows` takes two optional methods, `committed()` and `inView()`.
