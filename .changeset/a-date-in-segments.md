---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📅 **DateField** is a date typed in segments: the month, the day and the year, in the order of the page's language. It stands in for `<input type="date">`, with your own look.

- **The same markup in every language:** you render three inputs once, and UniAria writes which part of the date each one holds, and what stands between them.
- **Typing:** focus moves on as a segment fills, separators work, and a paste of `2026-12-23` or `12/23/2026` fills it all. The value is reported once a segment is finished, and typing renders nothing.
- **Limits:** `minValue`, `maxValue` and `unavailableDates` never block typing. They make the field invalid.
- **Forms:** it submits an ISO date, and works in a Form with messages of its own. `validationMessages` has a new key, `unavailable`.
- **Accessibility:** each segment is a spin button named in the language, and a step is read with the month's name.

Use `useDateField` in React and Vue, or `<uni-date-field>`. The default look is `@uniaria/styles/css/date-field.css` or `dateFieldStyles`. DateInput, the same without a label, is `@uniaria/core/date-input`.
