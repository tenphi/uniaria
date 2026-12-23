# Calendar spec

Status: approved by @tenphi on 2026-12-23

Read the [Dates spec](../dates.md) first: how a date is written, fixed places,
and what the owner decided.

## Summary

A calendar shows a month as a grid of days and lets a person pick one date,
several dates, or a range. It stays open on the page. For a calendar in a
popup, see [DatePicker](../date-picker/spec.md). There is no native element for
it.

- **WAI-ARIA pattern:** [Grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/),
  as the [date picker dialog example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/)
  uses it.
- **Builds on:** `createRovingFocus` for focus, moved by date math (Keyboard),
  since keys go on into other months; `createItemPress` and `createItemHover` for the days; Button twice (`ctx.use`), with
  `createRepeatPress`, for Previous and Next; Field (`ctx.use`), its parts
  optional, as in Listbox; the live announcer.
- **Owner:** none.
- **Custom element:** yes, `<uni-calendar>`, hosting consumer markup.
- **Level:** a control.

Built in two steps: dates (step 1), then ranges, several months and the month
and year selects (step 2). Parts and props of step 2 are marked.

Not part of Calendar:

- **Native form submission.** Inside UniAria's Form it binds by `name`, as
  every field. DateField and DatePicker submit natively.
- **Week numbers** and picking a whole week. They come with periods (Dates
  spec, Build steps).
- **Events on days**, as in a scheduling app. A day can hold any content, but
  the grid moves by day, not by event.
- **Looks.** Cell size, the range's band, the slide between months.

## Anatomy

```html
<uni-calendar>
  <div data-uni="calendar">
    <button data-element="Previous">‹</button>
    <h2 data-element="Heading"></h2>
    <button data-element="Next">›</button>
    <table data-element="Grid" data-key="0">
      <thead>
        <tr>
          <th data-element="Weekday" data-key="0"></th>
          <!-- … to 6 -->
        </tr>
      </thead>
      <tbody>
        <tr data-element="Week" data-key="0">
          <td data-element="Day" data-key="0">
            <span data-element="DayNumber" data-key="0"></span>
          </td>
          <!-- … to 6 -->
        </tr>
        <!-- … 6 rows, days 0 to 41 -->
      </tbody>
    </table>
  </div>
</uni-calendar>
```

| Part                          | Element             | Attributes UniAria owns                                                                                            | Notes                                                                                                                                   |
| ----------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`  | `role="group"`, `aria-labelledby`, `aria-describedby`; state attributes                                            | No `aria-invalid` or `aria-required`, which a group doesn't take; the error describes it.                                               |
| label, description, error     | any                 | as Field's                                                                                                         | Optional. Without a label, name the root with `aria-label`.                                                                             |
| heading                       | any; usually `h2`   | `id` (unless it has one); **element-owned**: the shown month, "December 2026"                                      | With several months, the first and the last: "December 2026 – January 2027".                                                            |
| previous, next                | `button`            | Button's; `aria-label`; `aria-disabled` at a limit                                                                 | They keep focus at a limit, as NumberField's buttons do. Held down, they repeat.                                                        |
| monthSelect, yearSelect       | `select`, empty     | `aria-label`; `value`; **element-owned**: the options                                                              | Step 2. Optional native selects. Years run from `minValue` to `maxValue`, else 10 around the shown one.                                 |
| **grid** (item: month)        | `table`             | `role="grid"`, `aria-labelledby`, `aria-multiselectable`, `aria-readonly`, `aria-disabled`                         | Key: the month's place, `"0"`. Without a heading part, `aria-label` holds the month.                                                    |
| **gridHeading** (item: month) | any                 | `id`; **element-owned**: that month, "January 2027"                                                                | Step 2. Optional, for several months.                                                                                                   |
| **weekday** (item)            | `th`                | `aria-hidden="true"`; **element-owned**: "Mon"                                                                     | Hidden, since each day's name has its weekday. Keys `"0"` to `"6"`.                                                                     |
| **week** (item)               | `tr`                | `role="row"`, `aria-label` (its days: "13 – 19"); `hidden` when the month has no such week, unless `hasFixedWeeks` | Keys `"0"` to `"5"`. The short name is for VoiceOver (What screen readers say). It covers the days shown: "1 – 5", or "31" for one day. |
| **day** (item)                | `td`                | `role="gridcell"`, `tabindex`, `aria-label`, `aria-selected`, `aria-current`, `aria-disabled`; state attributes    | Keys `"0"` to `"41"`. Takes focus and presses.                                                                                          |
| **dayNumber** (item)          | any; usually `span` | **element-owned**: "23"                                                                                            | Inside the day. Two elements, since a range's band fills the cell and a circle marks its ends.                                          |

With several months, keys go on: the second month's grid is `"1"`, its weekdays
start at `"7"`, its weeks at `"6"` and its days at `"42"`.

## Props

| Prop                     | Type                                    | Default                   | Bindable | Change event  | Notes                                                                                                |
| ------------------------ | --------------------------------------- | ------------------------- | -------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| selectionMode            | `'single' \| 'multiple' \| 'range'`     | `'single'`                | no       | —             | `'range'` in step 2.                                                                                 |
| value                    | `string \| readonly string[] \| null`   | `null`                    | yes      | `valueChange` | One date; a sorted list (`[]` for none); or a pair.                                                  |
| month                    | `string`                                | the value's, else today's | yes      | `monthChange` | The first month shown, `YYYY-MM`.                                                                    |
| visibleMonths            | `number`                                | `1`                       | no       | —             | Step 2. How many months the markup has.                                                              |
| shouldPageByMonth        | `boolean`                               | `false`                   | no       | —             | Step 2. Previous and Next move one month, not all the shown ones.                                    |
| minValue, maxValue       | `string \| undefined`                   | —                         | no       | —             | The first and the last date that can be picked.                                                      |
| unavailableDates         | matchers or `(date: string) => boolean` | —                         | no       | —             | Dates spec, Dates that can't be picked.                                                              |
| minDays, maxDays         | `number \| undefined`                   | —                         | no       | —             | Step 2. A range's length, both ends counted.                                                         |
| allowsUnavailableInRange | `boolean`                               | `false`                   | no       | —             | Step 2. A range may run over unavailable days. Its ends never are.                                   |
| allowsEmpty              | `boolean`                               | `false`                   | no       | —             | Picking the selected date again clears it. `'multiple'` always can.                                  |
| weekStartsOn             | `0`–`6`                                 | the language's            | no       | —             | 0 is Sunday.                                                                                         |
| weekdayFormat            | `'narrow' \| 'short' \| 'long'`         | `'short'`                 | no       | —             | What `weekday` shows.                                                                                |
| hasAdjacentDays          | `boolean`                               | `false`                   | no       | —             | Fills the first and last weeks with the days of the months around. Without it those cells are empty. |
| hasFixedWeeks            | `boolean`                               | `false`                   | no       | —             | Always shows 6 weeks, so the height never changes.                                                   |
| today                    | `string \| undefined`                   | the current date          | no       | —             | Set it for a server render, or for a test.                                                           |
| timeZone                 | `string \| undefined`                   | the browser's             | no       | —             | Decides which day is today.                                                                          |
| locale                   | `string \| undefined`                   | the page's                | no       | —             | A BCP 47 tag (Dates spec, Language).                                                                 |
| previousLabel, nextLabel | `string`                                | `'Previous'`, `'Next'`    | no       | —             | The buttons' names.                                                                                  |
| monthLabel, yearLabel    | `string`                                | `'Month'`, `'Year'`       | no       | —             | Step 2. The selects' names.                                                                          |
| rangeEndPrompt           | `string`                                | `'Choose the end date'`   | no       | —             | Step 2. Announced once a range has its first end.                                                    |
| isDisabled, isReadOnly   | `boolean`                               | `false`                   | no       | —             | Read-only days keep focus and paging.                                                                |
| Field's                  |                                         |                           |          |               | `name`, `isRequired`, `isInvalid`, `labelledBy`, `describedBy`, …                                    |

**The month shown while `month` is unset** is the value's, else today's, kept
within the limits. It follows the value until the first page or pick, so a
value that loads late still shows its month. After that, a value set from
outside doesn't move it, and clearing the last date doesn't either. A preset
button calls `showDate()`.

**Reasons** (change details spec): `value` changes by `option`, `reset`,
`action`, or `clear` when an agent clears it; `month` by `step` (Previous and
Next), `navigation` (keys), `option` (a day of another month) and `action`.

**A form's native reset** does nothing, since Calendar submits nothing
natively. UniAria's Form resets it.

## Actions

| Action           | Effect                                                              |
| ---------------- | ------------------------------------------------------------------- |
| `previous()`     | What the Previous button does.                                      |
| `next()`         | What the Next button does.                                          |
| `showDate(date)` | Shows the date's month and makes it the day Tab lands on ("Today"). |

## Public state

| Field                             | Type                          | Meaning                                                                                                    |
| --------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| value                             | as the prop                   | The current value.                                                                                         |
| month                             | `string`                      | The first month shown.                                                                                     |
| heading                           | `string`                      | The heading's text.                                                                                        |
| dates                             | `readonly (string \| null)[]` | The date in each place; `null` for an empty one.                                                           |
| preview                           | pair or `null`                | Step 2. The range as it would be if the hovered or focused day were picked.                                |
| canGoPrevious                     | `boolean`                     | The month before isn't wholly outside the limits. One whose days are all unavailable can still be reached. |
| canGoNext                         | `boolean`                     | The same after.                                                                                            |
| isDisabled, isReadOnly, isInvalid | `boolean`                     |                                                                                                            |

## Picking a range

Step 2.

1. The first press picks one end. Nothing is reported yet: `value` changes only
   when the range is whole.
2. Moving the pointer or focus shows the range as it would be (`preview`).
3. The second press picks the other end, before or after the first. The pair is
   sorted.

- **Escape,** or focus leaving the calendar, drops the first end. The value
  stays as it was.
- **Days that would make a range too short, too long or run over an unavailable
  day** can't be picked while one end is picked.
- **A mouse drag** from one day to another picks both at once. Dragging an end
  of the current range moves that end. Touch only taps, so a finger scrolls.

## Keyboard

| Key                | Where | Behavior                                                                         |
| ------------------ | ----- | -------------------------------------------------------------------------------- |
| Arrow Left, Right  | a day | The day before or after, swapped right to left. Goes on to the next month.       |
| Arrow Up, Down     | a day | The same weekday, a week before or after.                                        |
| Home, End          | a day | The first or the last day of the week.                                           |
| Page Up, Page Down | a day | The same day a month before or after, or that month's last day.                  |
| Shift + Page keys  | a day | A year before or after.                                                          |
| Enter, Space       | a day | Picks it.                                                                        |
| Escape             | a day | Drops a range's first end. With none, the key is left alone, so a dialog closes. |
| Tab                | a day | Leaves the grid: it is one tab stop.                                             |

Home and End go on into the month before or after, as the arrows do. A key that
would go past `minValue` or `maxValue` stops at the limit.
Unavailable days take focus and can't be picked.

## ARIA and state attributes per state

| State                      | Part           | Attributes                                                                                                                                            |
| -------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| any day                    | day            | `aria-label="Wednesday, December 23, 2026"`, `tabindex="-1"`                                                                                          |
| the day Tab lands on       | day            | `tabindex="0"`                                                                                                                                        |
| selected                   | day            | `aria-selected="true"`, `data-selected`. The others have no `aria-selected`, as in the APG's example, so NVDA doesn't say "not selected" on every day |
| today                      | day            | `aria-current="date"`, `data-today`                                                                                                                   |
| unavailable                | day            | `aria-disabled="true"`, `data-unavailable`                                                                                                            |
| outside the limits         | day            | `aria-disabled="true"`, `data-disabled`; no `tabindex`                                                                                                |
| of the month before, after | day            | `data-adjacent`; no `tabindex`. A press picks it and shows its month.                                                                                 |
| empty                      | day            | `data-empty`; no label, no `tabindex`                                                                                                                 |
| in a range, or its preview | day            | `data-in-range`; its ends `data-range-start`, `data-range-end`                                                                                        |
| a range not finished       | root           | `data-selecting`                                                                                                                                      |
| several dates, or a range  | grid           | `aria-multiselectable="true"`                                                                                                                         |
| at a limit                 | previous, next | `aria-disabled="true"`, `data-disabled`                                                                                                               |

## Focus

- **Tab lands on** the day focused last, or the one `showDate()` named, while
  its month is shown and it can take focus, as in Listbox. Else on the selected
  date, if its month is shown; else today; else the first day of the month that
  can take focus. A value set from outside makes it the selected date again.
- **Previous and Next** keep focus, at a limit too.
- **When the month changes under a day with focus,** other than by a key
  (`next()`, `showDate()`, an agent, a controlled `month`), focus goes to the
  day Tab lands on, so never to an empty cell. Focus elsewhere stays there, also
  when it left while a controlled `month` was on its way.
- **Paging with keys** moves focus to a day of the new month, often in another
  place. When it is in the same one, the cell that has focus only gets a new
  name, and both screen readers read it.

## Announcements

- **Previous, Next and the selects:** the new month, politely: "January 2027".
  A held button announces once, on release, and nothing if the month didn't
  change.
- **Keys:** nothing of UniAria's own. The reader reads the day that has focus,
  and its name has the month.
- **A pick:** nothing where the reader reads `aria-selected` as it changes.
- **A range's first end:** `rangeEndPrompt`, politely.

## Pointer and touch

- A press picks the day, on release. A press that moves off it picks nothing.
- Hover is for a mouse and a pen only. It sets `data-hovered` and a range's
  preview.
- A swipe between months isn't built in. The consumer can call `next()` and
  `previous()`.

## Styling tokens

| Token                                                                                 | On                        | Meaning               |
| ------------------------------------------------------------------------------------- | ------------------------- | --------------------- |
| `data-selected`, `data-today`, `data-unavailable`, `data-adjacent`, `data-empty`      | day, dayNumber            | What the day is.      |
| `data-in-range`, `data-range-start`, `data-range-end`                                 | day, dayNumber            | Its place in a range. |
| `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible`, `data-disabled` | day, dayNumber            | As elsewhere.         |
| `data-selecting`                                                                      | root                      | A range has one end.  |
| `data-disabled`, `data-readonly`, `data-invalid`, `data-required`                     | root, grid, Field's parts | As elsewhere.         |

## What screen readers say

Tried on 2026-12-23 with plain HTML in Chromium, while drafting this spec
([run 1](https://github.com/tenphi/uniaria/actions/runs/51309655263),
[run 2](https://github.com/tenphi/uniaria/actions/runs/51311479848)):

| What happens                                    | VoiceOver                                                        | NVDA                                                |
| ----------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| the focused cell gets a new name, focus stays   | "Saturday, January 16, 2027"                                     | the same                                            |
| Arrow Down, focus on the cell                   | the day, then **every date of its week**                         | "Wednesday, December 23, 2026, not selected, row 2" |
| the same, with a short name on the row          | "Wednesday, December 23, 2026 23 column 2, row December 20 – 26" | no change                                           |
| a button inside the cell, without `application` | "Wednesday, December 23, 2026 button"                            | **keeps the arrows for reading**                    |

So the cell takes focus and each week has a short name. The other way, React
Aria's, is a button in each cell inside `role="application"`, which takes
NVDA's reading keys away in the whole calendar. Leaving out
`aria-selected="false"` also drops NVDA's "not selected".

Confirmed with the built component on 2026-12-23, in React and the elements
([run 3](https://github.com/tenphi/uniaria/actions/runs/51332984755)):

| What happens                         | VoiceOver                                                                                                  | NVDA                                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Tab into the grid                    | "Wednesday, December 23, 2026 23 current date column 4, row 20 – 26 December 2026 table 7 columns, 6 rows" | "Departure, grouping. December 2026, table. Wednesday, December 23, 2026, row 5, column 4, current date" |
| Arrow Right                          | "Thursday, December 24, 2026 24 column 5, row 20 – 26"                                                     | "Thursday, December 24, 2026, column 5"                                                                  |
| a page key, the day in the same cell | "Saturday, March 14, 2026"                                                                                 | the same                                                                                                 |
| Next                                 | "January 2027"                                                                                             | the same                                                                                                 |

## Expected spoken output

From the virtual screen reader:

| State            | Spoken phrase                                      |
| ---------------- | -------------------------------------------------- |
| the grid         | `grid, December 2026`                              |
| a week           | `row, 20 – 26`                                     |
| a day            | `gridcell, Wednesday, December 23, 2026`           |
| the selected day | `gridcell, Wednesday, December 23, 2026, selected` |
| Next is pressed  | `polite: January 2027`                             |

## Agent bridge

Kind `calendar`. State under UI SDK's names: `value`, `month`, `mode`. Actions:
`setValue`, `setMonth`, `previous`, `next`.

## Deviations from the WAI-ARIA pattern

- **The weekday row is hidden** from screen readers, as React Aria's is. The
  APG's example reads "Wednesday" from the column and "23" from the cell, and
  the month only from a heading. A full date as the day's name says it all in
  one stop, wherever focus lands.

## Compared

| Topic                  | UniAria                   | UI SDK                   | React Aria                                               | Cube UI Kit              |
| ---------------------- | ------------------------- | ------------------------ | -------------------------------------------------------- | ------------------------ |
| Going to another month | no render                 | renders the grid         | renders the grid                                         | renders the grid         |
| Root's role            | `group`                   | none                     | `application`                                            | React Aria's             |
| Focus in the grid      | the cell, each week named | the cell                 | a button in the cell, `application`                      | React Aria's             |
| Focus at a limit       | stays on the button       | stays on the button      | moves into the grid                                      | React Aria's             |
| Shift + Page keys      | a year                    | a year                   | a year                                                   | a year                   |
| A range left half done | dropped                   | dropped on Escape        | `commitBehavior`: finished (default), dropped or cleared | React Aria's             |
| A drag picks a range   | mouse                     | no                       | mouse and touch                                          | React Aria's             |
| Month and year selects | native selects, optional  | native selects, optional | CalendarMonthPicker, CalendarYearPicker                  | `hasMonthYearNavigation` |
| Picking a week         | later                     | no                       | no                                                       | `pickerMode: 'week'`     |

## Resolved questions

The shared ones are in the [Dates spec](../dates.md#resolved-questions). One is
Calendar's own, decided by @tenphi on 2026-12-23 as recommended (✅):

1. **A range left half done.** Focus leaves the calendar after the first end is
   picked.
   - ✅ (a) Drop it: the value stays as it was.
   - (b) Finish it with the day that had focus, React Aria's default.
   - Why: nobody asked for the second end.
