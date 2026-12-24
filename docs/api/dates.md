---
title: Dates
description: '@uniaria/core/dates: add days and months, find where a week or a month starts and ends, and check a date, on ISO strings.'
---

`@uniaria/core/dates` is the date math [Calendar](../components/calendar.mdx),
[DateField](../components/date-field.mdx) and
[DatePicker](../components/date-picker.mdx) use. Use it for a picker's presets,
a limit such as "at most 30 days from today", or your own code.

```ts
import {
  addDays,
  addMonths,
  endOfMonth,
  isISODate,
  startOfMonth,
  startOfWeek,
} from '@uniaria/core/dates';
```

A date is a string, `YYYY-MM-DD`, as in every date component's value. So dates
compare with `<` and `===`, and there is no time zone to get wrong.

## Functions

| Function                      | Returns                                              | Example                                         |
| ----------------------------- | ---------------------------------------------------- | ----------------------------------------------- |
| `addDays(date, days)`         | The date `days` days later, or earlier when negative | `addDays('2026-12-23', -6)` → `'2026-12-17'`    |
| `addMonths(date, months)`     | The same day `months` months later, or earlier       | `addMonths('2026-01-31', 1)` → `'2026-02-28'`   |
| `startOfWeek(date, firstDay)` | The first day of the week the date is in             | `startOfWeek('2026-12-23', 1)` → `'2026-12-21'` |
| `startOfMonth(date)`          | The first day of the month the date is in            | `startOfMonth('2026-12-23')` → `'2026-12-01'`   |
| `endOfMonth(date)`            | The last day of the month the date is in             | `endOfMonth('2026-12-23')` → `'2026-12-31'`     |
| `isISODate(value)`            | Whether a value is a `YYYY-MM-DD` date that exists   | `isISODate('2026-02-31')` → `false`             |

- **`addMonths`** takes the month's last day when it has no such day.
- **`startOfWeek`** needs the first day of the week, `0` for Sunday to `6` for
  Saturday, since it differs by region. Pass the same number to the calendar's
  `weekStartsOn`.
- **Years go from 0001 to 9999.** A move past either end stops there.
- **Only `isISODate` checks its input.** The others expect a date that exists,
  without a time. Cut a time off with `value.slice(0, 10)`.

The type `ISODate` is a `string`. It says in your code what the string holds.

## Presets

A DatePicker preset's value can be a function of today, in the picker's time
zone:

```ts
const presets = [
  { key: 'week', value: (today) => [addDays(today, -6), today] },
  { key: 'month', value: (today) => [startOfMonth(today), today] },
  {
    key: 'last-month',
    value: (today) => {
      const day = addMonths(today, -1);
      return [startOfMonth(day), endOfMonth(day)];
    },
  },
];
```
