---
'@uniaria/core': minor
---

`createPress` takes `onLongPress` and `longPressDelay`: a mouse, pen or touch press held for 500 ms ends without `press`, its click is prevented, and a touch opens no context menu. `createRepeatPress` makes NumberField's press and hold public for any button that repeats while held, such as a carousel's arrows: a step at once, then every 60 ms after 400 ms (600 ms on touch).
