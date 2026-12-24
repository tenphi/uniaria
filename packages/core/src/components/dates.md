# Dates spec

Status: approved by @tenphi on 2026-12-23

What Calendar, DateField, TimeField and DatePicker share: how a date is
written, who renders the days, the names and the build steps. Each component
has a spec of its own:

- [Calendar](./calendar/spec.md): a month to pick from.
- [DateField and TimeField](./date-field/spec.md): a date or a time typed in
  segments.
- [DatePicker](./date-picker/spec.md): both together, with a popup.

[Resolved questions](#resolved-questions) lists what the owner decided. The
rest of the text describes it.

## The components

| Name       | Level   | What it is                                                      | Element             |
| ---------- | ------- | --------------------------------------------------------------- | ------------------- |
| Calendar   | control | A month grid: one date, several, or a range                     | `<uni-calendar>`    |
| DateInput  | control | The segments of a date, without a label                         | none, only composed |
| TimeInput  | control | The segments of a time, without a label                         | none, only composed |
| DateField  | field   | Field and DateInput                                             | `<uni-date-field>`  |
| TimeField  | field   | Field and TimeInput                                             | `<uni-time-field>`  |
| DatePicker | field   | Field, DateInput (two for a range), a Button, Popover, Calendar | `<uni-date-picker>` |

The names follow UniAria's rule: `<Name>Input` is a text control without a
label, and `<Name>Field` is Field around it (composition spec). DateInput and
TimeInput have no element, as NumberInput has none.

## How a date is written

Values are ISO 8601 strings, what `<input type="date">` and
`<input type="time">` use:

| What          | Format                                      | Example                        |
| ------------- | ------------------------------------------- | ------------------------------ |
| a date        | `YYYY-MM-DD`                                | `2026-12-23`                   |
| a month       | `YYYY-MM`                                   | `2026-12`                      |
| a time        | `HH:mm` or `HH:mm:ss`                       | `14:30`                        |
| date and time | `YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss` | `2026-12-23T14:30`             |
| a range       | a pair, start first, as Slider's            | `['2026-12-01', '2026-12-23']` |
| nothing       | `null`                                      |                                |

- **Why strings:**
  - They are what a form submits, what an attribute holds and what JSON
    carries, so nothing is converted on the way.
  - They compare with `<` and `===`. A date object is new on every render, so
    React would see a change where there is none.
  - An agent reads and writes them as they are (the agent bridge).
- **No time zone.** A value is what the calendar and the clock on the wall
  say. `timeZone` decides only which day is today.
- **A value that isn't a date** (`2026-02-31`) counts as `null`, and
  development says so once.

## Date math

UniAria's own, in `packages/core/src/collections/dates.ts` beside the grid
math: DOM-free, Gregorian, on ISO strings. It adds days and months, finds a
week's start and lists a month's days. `Intl` gives every name and every order
of parts, so no translation is shipped.

- **Size, measured on 2026-12-23** (minified, gzip):

  | What                                                   |   Size |
  | ------------------------------------------------------ | -----: |
  | Date math on strings (UI SDK's module, for comparison) | 1.4 kB |
  | `@internationalized/date`, only what is needed here    | 6.1 kB |

- **What it leaves out:** calendars other than the Gregorian one (Persian,
  Buddhist, Hebrew, Islamic). They can come later as a `calendarSystem` prop
  that takes an object, as `virtualizer` does, so only a page that uses one
  loads it.
- **The first day of the week** comes from `Intl.Locale`'s week data where the
  browser has it, else from a short table of regions, as UI SDK does. Both can
  be overridden with `weekStartsOn`.

## Fixed places

A month always has the same shape on the page: 6 rows of 7 days. A date always
has the same number of segments. Only what is written in them changes. So:

- **The consumer renders places**, once: 42 day cells, or 3 date segments.
- **A place's key is its position:** `"0"` to `"41"`.
- **UniAria writes the content:** the day's number, the segment's digits, the
  separator, the month's title. These are element-owned parts.

What this gives:

- **No render.** Going to another month, or to another language, changes text
  and attributes only. With days rendered from state, each page of the calendar
  renders 42 cells again.
- **Plain HTML works.** A Cookbook page writes the table once, at build time,
  and `<uni-calendar>` fills it. Nothing has to render rows on an event.
- **The order of segments stays right.** `12/23/2026`, `23.12.2026` and
  `2026. 12. 23.` use the same markup: the first place holds the month, the day
  or the year.

What it costs:

- **The server's HTML has empty cells** until the page is hydrated, as Select's
  value has (Select spec). They keep their size. A picker's calendar is closed
  then, so this shows only for a calendar that is always open.
- **Content of your own in a day** (a price, a dot) reads the day's date from
  the public state (`dates`), and so renders when the month changes.

React Aria reuses its cells the same way: their React keys are positions. A
screen reader follows: VoiceOver and NVDA both read the new date when the cell
that has focus only gets a new name (Calendar spec, What screen readers say).

## Language

The page's language, as in every component: the nearest `lang`, else the
browser's. It decides the names of months and weekdays, the order of segments,
the separators, 12 or 24 hours and the first day of the week. A `locale` prop
sets another one, as NumberField's does. A page rendered on the server passes
it, since the server can't see `lang`.

UniAria ships no translation table (NumberField spec, Resolved questions 2):

- **Names that `Intl` knows** follow the language: months, weekdays, "year",
  "month", "day", "hour".
- **The few others** are props with English defaults: the names of the
  Previous, Next and calendar buttons, "Empty", and the range prompt.

## Dates that can't be picked

The same three props on Calendar and DatePicker:

- **`minValue`, `maxValue`.** Days outside can't be picked or focused.
- **`unavailableDates`.** Days inside that can't be picked: booked, or a
  holiday. They can be focused, so a screen reader user learns why the day is
  skipped. It takes data, or a function:

  ```ts
  unavailableDates: [
    '2026-12-25',
    { start: '2026-12-29', end: '2027-01-02' },
    { weekdays: [0, 6] }, // Sunday and Saturday
  ];
  ```

  Data can come from a server and can sit in an attribute. A function can't.

A field never blocks typing. A date outside the limits, or an unavailable one,
is kept and shown as invalid: changing what a person typed, such as a birthday,
would hide the mistake.

## Build steps

Each step works on its own and is two pull requests: scenarios, then
implementation with the docs, the styles and the three adapters.

1. **Calendar:** one date or several, one month, limits, unavailable dates.
   Built.
2. **Calendar ranges:** picking a range, several months side by side, month and
   year selects. Built.
3. **DateField.** Built.
4. **TimeField**, and a date with a time. Built.
5. **DatePicker:** one date, then a range, a date with a time, a clear button and
   presets. Built.

Later, each with a spec change of its own:

- **Periods:** a week, a month, a quarter or a year as the value. Cube UI Kit
  has a picker for each.
- **Other calendar systems** (Date math).
- **A wheel for the time on phones.** `createScrollPicker` exists already.

## Compared

| Question          | UniAria                 | UI SDK                       | React Aria                       | Cube UI Kit                      |
| ----------------- | ----------------------- | ---------------------------- | -------------------------------- | -------------------------------- |
| Value             | ISO string              | ISO string                   | `@internationalized/date` object | `@internationalized/date` object |
| Range             | pair, a mode            | pair, a mode                 | `{ start, end }`, own components | `{ start, end }`, own components |
| Days              | fixed places, no render | rendered from state, by date | rendered from state, by position | React Aria's, with its own cells |
| Segments          | `<input>`               | `<input>`                    | `contenteditable`                | `contenteditable`                |
| Picker's text     | segments                | free text, parsed on Enter   | segments                         | segments                         |
| Unavailable dates | data or a function      | data or a function           | a function                       | a function                       |
| Calendar systems  | Gregorian               | Gregorian                    | 13                               | React Aria's                     |
| Period pickers    | later                   | no                           | no                               | week, month, quarter, year       |

## Resolved questions

Decided by @tenphi on 2026-12-23, each as recommended: the one marked ✅.

1. **What is a value?**
   - ✅ (a) An ISO string.
   - (b) An `@internationalized/date` object, as React Aria and UI Kit have.
   - Why: [How a date is written](#how-a-date-is-written). UI Kit converts at
     its boundary with `parseDate()` and `toString()`.
2. **Which date math?** `@internationalized/date` was approved
   ([Dependencies](../../../../harness/dev.harnesspm/rules/dependencies.md)),
   but never used.
   - ✅ (a) UniAria's own: about 1.4 kB, Gregorian only.
   - (b) The library: about 6 kB, and other calendar systems from the start.
   - Why: with strings as values, little of the library is left to use. It
     left the list of approved dependencies.
3. **Who renders the days and segments?**
   - ✅ (a) The consumer renders fixed places, and UniAria writes the content.
   - (b) The consumer renders them from state, by date, on every change.
   - Why: [Fixed places](#fixed-places). It adds
     element-owned parts to the five there are: Calendar's `heading`,
     `gridHeading`, `weekday`, `dayNumber` and the options of its two selects,
     and the fields' `separator`.
4. **Is a range a mode or a component?**
   - ✅ (a) A mode: `selectionMode: 'range'`, with a pair as the value.
   - (b) Components of their own: RangeCalendar, DateRangePicker.
   - Why: Listbox and Slider already work this way.
5. **What does the picker's text box hold?**
   - ✅ (a) Segments, as DateField.
   - (b) Free text, parsed on Enter or when focus leaves.
   - Why: the format is never a guess, phones show a number pad,
     and it is what UI Kit has.
6. **Are the names and the build steps right?** ✅ Yes, as above, with periods
   later.
