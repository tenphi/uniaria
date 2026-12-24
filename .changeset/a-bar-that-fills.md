---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

📊 **Progress and Meter** are bars with a name and a text for their value: how far a task has come, and a measurement in a known range.

- **`setValue()` moves the bar without a render,** however often an upload reports.
- **The text follows the page's language,** "37%" or "37 %", and `getValueText` writes your own: "3 of 12 files".
- **An unknown amount** is `null`, Progress's default.
- **Nothing is announced:** say what ended with `announce()` or a toast.

Use `useProgress` and `useMeter` in React and Vue, or `<uni-progress>` and `<uni-meter>`. The default look is `@uniaria/styles/css/progress.css` and `meter.css`, or `progressStyles` and `meterStyles`.
