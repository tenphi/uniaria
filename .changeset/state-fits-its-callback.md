---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
---

Types: `useCalendar`'s and `useSlider`'s callbacks get the value in the shape you use, so plain state fits: `useState<string | null>(null)` for one date, `useState(5)` for one number. Calendar's `selectionMode` decides the shape, Slider's value its own. `CalendarValueOf<'range'>` and `SliderValueOf` name them.
