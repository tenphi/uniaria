---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

🧳 **DatePicker takes a range, a time, a clear button and presets.**

- **A range:** `selectionMode: 'range'` and an `endInput` part. The two dates are one row to type in and one pair in the calendar. In TypeScript, `DatePickerValueOf<'range'>` is the state it needs.
- **A date with a time:** `granularity: 'minute'`. A picked day keeps the time that was typed, and gets `defaultTime` when there is none.
- **A `clear` part** empties the field, and **`preset` parts** set a date or a range with one press. A preset can be a function of today.
- **`@uniaria/core/dates`** is a new entry with the date math: `addDays`, `addMonths`, `startOfWeek`, `startOfMonth`, `endOfMonth` and `isISODate`.
- **A form** has a new message, `rangeReversed`, for an end before its start.
