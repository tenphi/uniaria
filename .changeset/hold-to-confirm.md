---
'@uniaria/core': minor
---

`createPress` holds from keys on request, for a hold-to-confirm button: add `keyboard` to `longPressPointerTypes` and holding Space or Enter long presses (never on a link or a submit button). After the long press, the key's repeats and keyup do nothing, and focus leaving gives the hold up. New `isHolding()` and `isHeld()` readers give a hold its state attributes (`data-holding`, `data-held`).
