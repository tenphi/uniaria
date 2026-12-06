---
'@uniaria/core': patch
---

Fix four bugs in the direct-manipulation interactions:

- `createSpans` and `createConnect` follow only the press a drag started from: a second finger, or another pointer, no longer takes over a drag or draws a span.
- `fitSpan` keeps a slid span inside its size limits and the range, and moves the kept edge back when the shortest span from it would leave the range. `createSpans`' `update()` puts a span on the grid too.
- `createViewport` lets a smooth `scrollIntoView()` finish before it turns the scroll into a pan, and with `revealsFocus()` false a focus scroll no longer pans.
- `createViewport`'s zoom keys announce the zoom asked for, which a controlled view shows a render later.
