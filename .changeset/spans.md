---
'@uniaria/core': minor
---

`createSpans` in `@uniaria/core/dom` draws, moves and resizes spans on tracks, like events in a week calendar's days or bars in a Gantt chart's rows: a drag changes a draft the definition renders and the drop asks for the spans once, the arrows on a focused span move it along its track or to the next one, Delete removes it, and every span carries `--span-*` custom properties that place it and its lane beside the spans it overlaps. `@uniaria/core/collections` adds the span math on its own: `spanValueOnGrid`, `fitSpan`, `isSpanFree` and `stackSpans`.
