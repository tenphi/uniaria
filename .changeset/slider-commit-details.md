---
'@uniaria/core': patch
---

Slider's `valueCommit` now carries its change details, as `valueChange` does: `onValueCommit(value, details)` gets the reason of the change that ended (`drag`, `press`, `step`, `input` or `action`), and the element's `valuecommit` event has `reason` and `source` as properties.
