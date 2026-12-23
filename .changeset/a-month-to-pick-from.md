---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📅 **Calendar** shows a month as a grid of days, to pick one date or several from. Dates are ISO strings (`'2026-12-23'`), as in `<input type="date">`.

- **No render for another month:** you render 42 day cells once, and UniAria writes the dates into them. Plain HTML works the same with `<uni-calendar>`.
- **Limits:** `minValue` and `maxValue`, and `unavailableDates`, as data (`{ weekdays: [0, 6] }`) or a function.
- **Keyboard:** arrows, Home and End, Page keys for months and Shift with them for years, on into the months around.
- **Accessibility:** each day is read by its full date, and Previous and Next announce the month they show.
- **Language:** the names, the numerals and the first day of the week follow the page's language, with no date library.

Use `useCalendar` in React and Vue, or `<uni-calendar>`. The default look is `@uniaria/styles/css/calendar.css` or `calendarStyles`. Ranges, several months and a date picker come next.
