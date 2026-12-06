---
'@uniaria/core': minor
---

New `createSwipeActions` in `@uniaria/core/dom` (#123): buttons behind a list's rows that a swipe shows, or a long swipe runs, as mail apps have, after UI SDK's. The row's content follows the pointer through `--swipe-x` without renders; a release past half the actions or a flick opens them; Left and Right open them from the keyboard and Escape closes them; a closed side is `inert`.
