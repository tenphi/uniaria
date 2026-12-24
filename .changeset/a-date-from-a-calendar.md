---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

🗓️ **DatePicker** is a date typed in segments, or picked from a calendar that a button opens. Each follows the other, and typing, opening, paging and picking render nothing.

- **Opens from the button,** as a dialog, with focus on the selected day. `shouldOpenOnPress` opens it under the field too, and typing goes on.
- **`minValue`, `maxValue` and `unavailableDates`** go to both: such a day can't be picked, and one that is typed is kept and shown as invalid.
- **In a form,** it is one field: focus in the calendar hasn't left it.
- **Closed, its 42 days aren't worked out.** They are written as it opens.

Use `useDatePicker` in React and Vue, or `<uni-date-picker>`. The default look is `@uniaria/styles/css/date-picker.css` or `datePickerStyles`. Ranges, times, a clear button and presets come next.
