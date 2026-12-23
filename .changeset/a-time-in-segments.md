---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

🕑 **TimeField** is a time of day typed in segments, and **DateField takes a time too**. They stand in for `<input type="time">` and `<input type="datetime-local">`, with your own look.

- **12 or 24 hours,** as the page's language has them, or as `hourCycle` says. The same markup works for both: UniAria hides the place of AM and PM where a day has 24 hours.
- **AM and PM** are typed with `A` and `P` from any segment, and change when the hour goes past noon or midnight. `13` typed in a 12-hour field is 1 PM.
- **Seconds** come with `granularity="second"`. On DateField, `granularity="minute"` adds a time, and the value is `2026-12-23T14:30`.
- **Limits** may go over midnight, from 22:00 to 06:00. On a date with a time, a limit that is only a day covers all of it.
- **Accessibility:** the hour is read with AM or PM, and a change of them is announced.

Use `useTimeField` in React and Vue, or `<uni-time-field>`. The default look is `@uniaria/styles/css/time-field.css` or `timeFieldStyles`. TimeInput, the same without a label, is `@uniaria/core/time-input`.
