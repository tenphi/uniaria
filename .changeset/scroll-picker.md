---
'@uniaria/core': minor
---

New `bindScrollPicker` in `@uniaria/core/dom`: a wheel picker, like the hour and minute drums of a time picker. Bound to a listbox that scrolls and snaps, it makes the option at the center the value: scrolling, a flick, a mouse drag, the page keys and the keys that move focus in a Listbox select it, and a selection the list makes glides to the center. Each option gets `--picker-offset`, its distance from the center, for CSS to draw the wheel.
