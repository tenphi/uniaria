---
'@uniaria/core': minor
---

Add `createPreview` to `@uniaria/core/dom`, for options people try before they choose one: a hover, a press that slides across the options or the arrow keys show an option, Enter or letting go keeps it, and Escape or moving away puts the page back. Add `createStagedPreview` to `@uniaria/core/history`, which shows such options on the page's controls through the agent bridge, one at a time, and keeps the chosen one.
