---
'@uniaria/core': minor
---

Tooltip waits 500ms, up from 250ms, before hover opens it while no tooltip is warm ([#259](https://github.com/tenphi/uniaria/issues/259)). Set `delay` (`delay="250"` on `<uni-tooltip>`) to keep the old wait. The close delay and warm-up are unchanged.
