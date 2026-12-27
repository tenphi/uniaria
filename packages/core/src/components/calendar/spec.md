# Calendar spec

Status: approved by @tenphi on 2026-12-23
Changed on 2026-12-23 (owner): `selectedLabel`, on Apple's platforms, then on
Windows.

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
  `createRepeatPress`, for Previous and Next; `createDrag` for a range; Field (`ctx.use`), its parts
  optional, as in Listbox; the live announcer.
- **Owner:** none.
- **Custom element:** yes, `<uni-calendar>`, hosting consumer markup.
- **Level:** a control.

Built in two steps, both done: dates (step 1), then ranges, several months and
the month and year selects (step 2). Parts and props of step 2 are marked.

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
| **grid** (item: month)        | `table`             | `role="grid"`, `aria-labelledby`, `aria-multiselectable`, `aria-readonly`, `aria-disabled`                         | Key: the month's place, `"0"`. Named by its `gridHeading`, else by the heading while one month shows, else by `aria-label`, its month.  |
| **gridHeading** (item: month) | any                 | `id`; **element-owned**: that month, "January 2027"                                                                | Step 2. Optional, for several months.                                                                                                   |
| **weekday** (item)            | `th`                | `aria-hidden="true"`; **element-owned**: "Mon"                                                                     | Hidden, since each day's name has its weekday. Keys `"0"` to `"6"`.                                                                     |
| **week** (item)               | `tr`                | `role="row"`, `aria-label` (its days: "13 – 19"); `hidden` when the month has no such week, unless `hasFixedWeeks` | Keys `"0"` to `"5"`. The short name is for VoiceOver (What screen readers say). It covers the days shown: "1 – 5", or "31" for one day. |
| **day** (item)                | `td`                | `role="gridcell"`, `tabindex`, `aria-label`, `aria-selected`, `aria-current`, `aria-disabled`; state attributes    | Keys `"0"` to `"41"`. Takes focus and presses.                                                                                          |
| **dayNumber** (item)          | any; usually `span` | **element-owned**: "23"                                                                                            | Inside the day. Two elements, since a range's band fills the cell and a circle marks its ends.                                          |

With several months, keys go on: the second month's grid is `"1"`, its weekdays
start at `"7"`, its weeks at `"6"` and its days at `"42"`. A date is in one place:
the days of the months around show only before the first month and after the
last, and the places between stay empty.

The heading uses `Intl`'s range, so months of one year share it: "November –
December 2026".

## Props

| Prop                     | Type                                    | Default                   | Bindable | Change event  | Notes                                                                                                                                |
| ------------------------ | --------------------------------------- | ------------------------- | -------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| selectionMode            | `'single' \| 'multiple' \| 'range'`     | `'single'`                | no       | —             | `'range'` in step 2.                                                                                                                 |
| value                    | `string \| readonly string[] \| null`   | `null`                    | yes      | `valueChange` | One date; a sorted list (`[]` for none); or a pair.                                                                                  |
| month                    | `string`                                | the value's, else today's | yes      | `monthChange` | The first month shown, `YYYY-MM`.                                                                                                    |
| visibleMonths            | `number`                                | `1`                       | no       | —             | Step 2. How many months the markup has.                                                                                              |
| shouldPageByMonth        | `boolean`                               | `false`                   | no       | —             | Step 2. Previous and Next move one month, not all the shown ones.                                                                    |
| minValue, maxValue       | `string \| undefined`                   | —                         | no       | —             | The first and the last date that can be picked.                                                                                      |
| unavailableDates         | matchers or `(date: string) => boolean` | —                         | no       | —             | Dates spec, Dates that can't be picked.                                                                                              |
| minDays, maxDays         | `number \| undefined`                   | —                         | no       | —             | Step 2. A range's length, both ends counted.                                                                                         |
| allowsUnavailableInRange | `boolean`                               | `false`                   | no       | —             | Step 2. A range may run over unavailable days. Its ends never are.                                                                   |
| allowsEmpty              | `boolean`                               | `false`                   | no       | —             | Picking the selected date again clears it. `'multiple'` always can.                                                                  |
| weekStartsOn             | `0`–`6`                                 | the language's            | no       | —             | 0 is Sunday.                                                                                                                         |
| weekdayFormat            | `'narrow' \| 'short' \| 'long'`         | `'short'`                 | no       | —             | What `weekday` shows.                                                                                                                |
| hasAdjacentDays          | `boolean`                               | `false`                   | no       | —             | Fills the first and last weeks with the days of the months around. Without it those cells are empty.                                 |
| hasFixedWeeks            | `boolean`                               | `false`                   | no       | —             | Always shows 6 weeks, so the height never changes.                                                                                   |
| today                    | `string \| undefined`                   | the current date          | no       | —             | Set it for a server render, or for a test.                                                                                           |
| timeZone                 | `string \| undefined`                   | the browser's             | no       | —             | Decides which day is today.                                                                                                          |
| locale                   | `string \| undefined`                   | the page's                | no       | —             | A BCP 47 tag (Dates spec, Language).                                                                                                 |
| previousLabel, nextLabel | `string`                                | `'Previous'`, `'Next'`    | no       | —             | The buttons' names.                                                                                                                  |
| monthLabel, yearLabel    | `string`                                | `'Month'`, `'Year'`       | no       | —             | Step 2. The selects' names.                                                                                                          |
| rangeEndPrompt           | `string`                                | `'Choose the end date'`   | no       | —             | Step 2. Announced once a range has its first end.                                                                                    |
| selectedLabel            | `string`                                | `'selected'`              | no       | —             | Ends a selected day's name on Apple's platforms and on Windows, where its reader wouldn't say it (Announcements). `''` adds nothing. |
| isDisabled, isReadOnly   | `boolean`                               | `false`                   | no       | —             | Read-only days keep focus and paging.                                                                                                |
| Field's                  |                                         |                           |          |               | `name`, `isRequired`, `isInvalid`, `labelledBy`, `describedBy`, …                                                                    |

**The month shown while `month` is unset** is the value's, else today's, kept
within the limits. It follows the value until the first page or pick, so a
value that loads late still shows its month. After that, a value set from
outside doesn't move it, and clearing the last date doesn't either. A preset
button calls `showDate()`.

**Reasons** (change details spec): `value` changes by `option`, `reset`,
`action`, or `clear` when an agent clears it, and a range by `option` (its second
end) or `drag`. `month` changes by `step` (Previous and Next), `navigation`
(keys), `option` (a day of another month, a select), `drag` (one released on such
a day) and `action`.

**A form's native reset** does nothing, since Calendar submits nothing
natively. UniAria's Form resets it.

## Actions

| Action           | Effect                                                              |
| ---------------- | ------------------------------------------------------------------- |
| `previous()`     | What the Previous button does.                                      |
| `next()`         | What the Next button does.                                          |
| `showDate(date)` | Shows the date's month and makes it the day Tab lands on ("Today"). |

## Public state

| Field                             | Type                          | Meaning                                                                                                              |
| --------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| value                             | as the prop                   | The current value.                                                                                                   |
| month                             | `string`                      | The first month shown.                                                                                               |
| heading                           | `string`                      | The heading's text.                                                                                                  |
| dates                             | `readonly (string \| null)[]` | The date in each place; `null` for an empty one.                                                                     |
| preview                           | pair or `null`                | Step 2. The range as it would be if the hovered or focused day were picked.                                          |
| canGoPrevious                     | `boolean`                     | The month before the first isn't wholly outside the limits. One whose days are all unavailable can still be reached. |
| canGoNext                         | `boolean`                     | The same after the last.                                                                                             |
| isDisabled, isReadOnly, isInvalid | `boolean`                     |                                                                                                                      |

## Picking a range

Step 2.

1. The first press picks one end. Nothing is reported yet: `value` changes only
   when the range is whole.
2. Moving the pointer or focus shows the range as it would be (`preview`).
3. The second press picks the other end, before or after the first. The pair is
   sorted.

- **While one end is picked,** that day alone is selected. The old range isn't
  shown, though `value` still holds it.
- **The preview** goes to the hovered or the focused day, whichever moved last.
  A mouse at rest doesn't move it, though another day turns up under it.
  When the pointer leaves the calendar, the focused day counts again. It is `null`,
  and only the first end shows, when that day can't end the range, or when neither
  is there.
- **Escape** drops the first end, from anywhere in the calendar but a select,
  which needs the key. The value stays as it was.
- **Focus leaving the calendar** drops it too. A press anywhere inside isn't
  leaving, whether or not its target takes focus. The window losing focus isn't
  either.
- **It is also dropped** when the calendar turns disabled or read-only, takes
  another `selectionMode`, or can't have that day as an end any more; by a form's
  reset; and by a value set from outside. A range the calendar asked for that only
  arrives now is no such value, so a new first end stays. Nor is the answer to a
  change that a composer asked for, such as DatePicker's typed dates (#737).
- **Days that would make a range too short, too long or run over an unavailable
  day** can't be picked while one end is picked. They keep focus, so the arrows go
  on past them.
- **The same day twice** is a range of one day. A press on the range starts a new
  one, so `allowsEmpty` does nothing.

**The drag,** with a mouse only. Touch taps, so a finger scrolls.

- It starts on the second day it reaches: a press that moves within one day stays a
  press. It picks both ends at once, on release.
- The release picks what the preview shows. Off the days, the last day reached
  counts. Back on the first day, it is a range of one day. On a day that can't end
  the range, nothing changes.
- On an end of the current range it moves that end, past the other one too. With one
  end picked already, it ends the range on the day it is released on.
- A day of the month before or after counts, and the release shows its month. The
  grid doesn't turn its page during a drag.
- Escape, or the window losing focus, cancels it. The key is taken, so a dialog
  around stays open.

**The value** is a pair. One in the wrong order is sorted. Anything but two dates is
`null`, and development says so once. A pair outside the limits or the rules is
shown as it is, as a single date is, and a Form doesn't report it.

## Several months

Step 2.

- **Previous and Next** move `visibleMonths` months, or one with
  `shouldPageByMonth`. They stop where the last shown month is the limit's, so no
  month wholly outside the limits comes up.
- **A date in any month shown** never turns the page: a key, a press or
  `showDate()` goes to its grid. For another date, the months move by whole pages,
  or just far enough with `shouldPageByMonth`.
- **It opens** on the value's month (a range's start), else today's, in the first
  grid, moved back where the last grid would be past `maxValue`. A month asked for by
  name (`month`, `defaultMonth`, a select, an agent's `setMonth`) is first, as asked.
- **Limits with fewer months than the markup** show from the first month inside.

## The month and year selects

Step 2.

- They show and set the first month.
- **Months** wholly outside the limits are disabled options.
- **Years** run from the limits, or 10 to a side without one. The year shown is
  always there. Another year keeps the month, moved within the limits.
- **When a controlled `month` refuses,** the select goes back to the month shown at
  once, and follows when the consumer shows the other one.
- They are disabled with the calendar and work in a read-only one.
- They take part in no form. A reset of a form around leaves them on the month
  shown.

## Keyboard

| Key                | Where            | Behavior                                                                         |
| ------------------ | ---------------- | -------------------------------------------------------------------------------- |
| Arrow Left, Right  | a day            | The day before or after, swapped right to left. Goes on to the next month.       |
| Arrow Up, Down     | a day            | The same weekday, a week before or after.                                        |
| Home, End          | a day            | The first or the last day of the week.                                           |
| Page Up, Page Down | a day            | The same day a month before or after, or that month's last day.                  |
| Shift + Page keys  | a day            | A year before or after.                                                          |
| Enter, Space       | a day            | Picks it.                                                                        |
| Escape             | all but a select | Drops a range's first end. With none, the key is left alone, so a dialog closes. |
| Tab                | a day            | Leaves the grid: it is one tab stop.                                             |

Home and End go on into the month before or after, as the arrows do. A key that
would go past `minValue` or `maxValue` stops at the limit.
Unavailable days take focus and can't be picked.

## ARIA and state attributes per state

| State                      | Part           | Attributes                                                                                                                                                                                                  |
| -------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| any day                    | day            | `aria-label="Wednesday, December 23, 2026"`, `tabindex="-1"`                                                                                                                                                |
| the day Tab lands on       | day            | `tabindex="0"`                                                                                                                                                                                              |
| selected                   | day            | `aria-selected="true"`, `data-selected`: in a range, every day of it but the unavailable ones. The others have no `aria-selected`, as in the APG's example, so NVDA doesn't say "not selected" on every day |
| today                      | day            | `aria-current="date"`, `data-today`                                                                                                                                                                         |
| unavailable                | day            | `aria-disabled="true"`, `data-unavailable`                                                                                                                                                                  |
| outside the limits         | day            | `aria-disabled="true"`, `data-disabled`; no `tabindex`                                                                                                                                                      |
| of the month before, after | day            | `data-adjacent`; no `tabindex`. A press picks it and shows its month.                                                                                                                                       |
| empty                      | day            | `data-empty`; no label, no `tabindex`                                                                                                                                                                       |
| in a range, or its preview | day            | `data-in-range`; its ends `data-range-start`, `data-range-end`. The preview is never `aria-selected`: nothing is picked yet                                                                                 |
| can't end the range        | day            | `aria-disabled="true"`, `data-disabled`, while one end is picked. It keeps its `tabindex`: here `data-disabled` alone doesn't mean no focus                                                                 |
| a range not finished       | root           | `data-selecting`                                                                                                                                                                                            |
| several dates, or a range  | grid           | `aria-multiselectable="true"`                                                                                                                                                                               |
| at a limit                 | previous, next | `aria-disabled="true"`, `data-disabled`                                                                                                                                                                     |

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
- **A date still shown after paging** keeps focus, in its new grid.
- **Paging with keys** moves focus to a day of the new month, often in another
  place. When it is in the same one, the cell that has focus only gets a new
  name, and both screen readers read it.

## Announcements

- **Previous, Next and the selects:** the new month, politely: "January 2027",
  or what the heading says of several.
  A held button announces once, on release, and nothing if the month didn't
  change.
- **Keys:** nothing of UniAria's own. The reader reads the day that has focus,
  and its name has the month.
- **A pick:** nothing of UniAria's own. No reader reads every `aria-selected`,
  though, so a selected day's name ends in `selectedLabel` where its reader would
  say nothing: "Wednesday, December 23, 2026, selected".
  - **On Apple's platforms,** every selected day. VoiceOver leaves `aria-selected`
    out on a grid's cell, and reads a new name of the cell with focus, so it says a
    pick too.
  - **On Windows,** the only selected day of a grid. NVDA reads the attribute as it
    changes, and with several selected in a table. It leaves it out as focus comes to
    the only one, as redundant. Each month's table counts for itself, so a range from
    December 31 to January 1 has the word on both ends. A day picked while it has
    focus gets the word once focus leaves it: else NVDA would say both.
  - **Elsewhere,** the attribute alone. `aria-selected` is the same everywhere.
  - The server writes the plain name, and the word comes once the calendar runs.
  - JAWS and Narrator aren't tested. They may say "selected" twice there.
- **A range's first end:** `rangeEndPrompt`, politely.

## Pointer and touch

- A press picks the day, on release. A press that moves off it picks nothing.
- Hover is for a mouse and a pen only. It sets `data-hovered` and a range's
  preview.
- A swipe between months isn't built in. The consumer can call `next()` and
  `previous()`.

## Styling tokens

| Token                                                                                 | On                        | Meaning                                                          |
| ------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------- |
| `data-selected`, `data-today`, `data-unavailable`, `data-adjacent`, `data-empty`      | day, dayNumber            | What the day is.                                                 |
| `data-in-range`, `data-range-start`, `data-range-end`                                 | day, dayNumber            | Its place in a range.                                            |
| `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible`, `data-disabled` | day, dayNumber            | As elsewhere. Read-only days hover too, as Listbox's options do. |
| `data-disabled`                                                                       | monthSelect, yearSelect   | The calendar is disabled.                                        |
| `data-selecting`                                                                      | root                      | A range has one end.                                             |
| `data-disabled`, `data-readonly`, `data-invalid`, `data-required`                     | root, grid, Field's parts | As elsewhere.                                                    |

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

A range, with `selectedLabel`, the same day in React and the elements
([run 4](https://github.com/tenphi/uniaria/actions/runs/51381646246)):

| What happens                      | VoiceOver                                                                            | NVDA                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Enter on the first end            | "Wednesday, December 23, 2026, selected. Choose the end date"                        | "Choose the end date", then "selected"                           |
| Enter on the second end           | "Thursday, December 24, 2026, selected"                                              | "selected"                                                       |
| Arrow Right to a day in the range | "Wednesday, December 23, 2026, selected 23 current date column 4, row 20 – 26"       | "Wednesday, December 23, 2026, selected, column 4, current date" |
| Arrow Right to a day after it     | "Thursday, December 24, 2026 24 column 5, row 20 – 26"                               | "Thursday, December 24, 2026, column 5"                          |
| Arrow Right into the second month | "Friday, January 1, 2027 1 column 6, row 1 – 2 January 2027 table 7 columns, 7 rows" | "January 2027, table. Friday, January 1, 2027, row 2, column 6"  |

**Why the word is in the name.** VoiceOver leaves `aria-selected` out on a
`gridcell`. Three ways to say it, tried on 2026-12-23
([run 5](https://github.com/tenphi/uniaria/actions/runs/51376457306)):

| What the day has      | On the pick | On coming back to the day |
| --------------------- | ----------- | ------------------------- |
| `aria-selected` alone | not said    | not said                  |
| `aria-description`    | not said    | "selected"                |
| the word in its name  | "selected"  | "selected"                |

NVDA needs the word for the only selected day of a table alone:

| What happens                                   | The attribute alone ([run 6](https://github.com/tenphi/uniaria/actions/runs/51388544737)) | With the word on Windows ([run 7](https://github.com/tenphi/uniaria/actions/runs/51434100615)) |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Enter on a day                                 | "selected"                                                                                | "selected"                                                                                     |
| Arrow Left, back to it                         | "Wednesday, December 23, 2026, column 4, current date"                                    | "Wednesday, December 23, 2026, selected, column 4, current date"                               |
| Arrow Right to a range's only day in its month | not tried                                                                                 | "January 2027, table. Friday, January 1, 2027, selected, row 2, column 6"                      |

VoiceOver, in run 6: "Wednesday, December 23, 2026, selected" on the pick, and
"Wednesday, December 23, 2026, selected 23 current date column 4, row 20 – 26" on the
way back.

The runs use Chromium: Safari isn't known.

## Expected spoken output

From the virtual screen reader:

| State                 | Spoken phrase                                      |
| --------------------- | -------------------------------------------------- |
| the grid              | `grid, December 2026`                              |
| a week                | `row, 20 – 26`                                     |
| a day                 | `gridcell, Wednesday, December 23, 2026`           |
| the selected day      | `gridcell, Wednesday, December 23, 2026, selected` |
| Next is pressed       | `polite: January 2027`                             |
| the grid of a range   | `grid, December 2026, multi-selectable`            |
| a first end is picked | `polite: Choose the end date`                      |

## Agent bridge

Kind `calendar`. State under UI SDK's names: `value`, `month`, `mode`. Actions:
`setValue`, `setMonth`, `previous`, `next`. `mode` is `single`, `multiple` or
`range`. `setValue` takes a date, a list, or a pair in either order, and `null` clears
it. It refuses what a person can't pick, the rules of a range included.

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
