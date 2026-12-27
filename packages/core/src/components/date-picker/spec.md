# DatePicker spec

Status: approved by @tenphi on 2026-12-23

Read the [Dates spec](../dates.md) first: how a date is written, fixed places,
and what the owner decided. DatePicker puts
[DateField](../date-field/spec.md)'s segments and a
[Calendar](../calendar/spec.md) together, so this spec has only what is new.

## Summary

A date picker is a date field with a button that opens a calendar. A person
types the date, or picks it. It holds one date, a range, or a date with a time.

- **WAI-ARIA pattern:** the APG's
  [date picker dialog example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/).
- **Builds on:** Field, DateInput (twice for a range), Calendar, Popover and
  Button, each with `ctx.use()`, as Select composes Listbox and Popover.
- **Owner:** none.
- **Custom element:** yes, `<uni-date-picker>`, hosting consumer markup.
- **Level:** a field.

Built last (Dates spec, step 5), in this order: one date, then ranges, then the
clear button and presets. All are built. "Settled while building" marks the
details added on 2026-12-23, with the implementation.

Not part of DatePicker:

- **Several dates.** Use Calendar: a list of dates has no short text.
- **Weeks, months, quarters and years as values.** Later (Dates spec, Build
  steps).
- **A sheet on phones.** Popover's position is CSS, so a consumer can place it
  at the bottom of a small screen.

## Anatomy

| Part                                       | Element               | From                                                                                                | Notes                                                                                                                                                                                                               |
| ------------------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root, label, description, error, errorText | as Field's            | Field                                                                                               |                                                                                                                                                                                                                     |
| wrapper                                    | any; usually `div`    | Field's control: `role="group"`, named by the label                                                 | The box around the segments and the buttons. The popover is placed against it.                                                                                                                                      |
| startInput, endInput                       | any; usually `span`   | DateInput: `role="group"`, `aria-label` in a range                                                  | One per date, around its segments alone. In a range they are named "Start date" and "End date". For one date, `startInput` has no role and no name, since the wrapper is the group (settled while building, below). |
| **segment, separator** (items)             | `input`, `span`       | DateInput                                                                                           | A range's end goes on counting: its first segment is `"3"`, or `"7"` with a time.                                                                                                                                   |
| hiddenInput, endHiddenInput                | `input type="hidden"` | DateField                                                                                           | A range submits both under one `name`, start first, as Slider's thumbs do.                                                                                                                                          |
| trigger                                    | `button`              | Button, Popover's trigger: `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`, `aria-label` | "Choose date, Wednesday, December 23, 2026".                                                                                                                                                                        |
| clear                                      | `button`              | Button: `aria-label`, `tabindex="-1"`, `hidden` when empty                                          | Optional, as TagField's.                                                                                                                                                                                            |
| popover                                    | any; usually `div`    | Popover: `role="dialog"`, named by the label                                                        |                                                                                                                                                                                                                     |
| arrow, close                               | any; `button`         | Popover                                                                                             | Optional, as Select's (settled while building).                                                                                                                                                                     |
| Calendar's parts                           | as Calendar's         | Calendar                                                                                            | Inside the popover. Its root is the `calendar` part, without a role: the dialog has the name. Its own label, description and error are left out.                                                                    |
| **preset** (item)                          | `button`              | Button: `aria-pressed`                                                                              | Optional: "Last 7 days". Key: the preset's.                                                                                                                                                                         |

Settled while building:

- **`startInput` is always rendered.** DateInput follows focus and presses in a box
  of its own, and turns that box left to right in Hebrew. On the wrapper, that
  would turn the button around too.
- **`close` matters on a phone.** The page behind is hidden from screen readers,
  and there is no Escape key. The docs' first example has it, visually hidden.
- **The button's name** has the date of a whole value, an invalid one too. Without
  a value, or with half a date, it is `buttonLabel` alone. The field's label isn't
  in it, since both readers say the group. iOS reads no groups, so the label is
  added there, as in the segments.

## Props

DateField's and Calendar's, except where they name the same thing: `value`,
`minValue`, `maxValue`, `unavailableDates`, `locale` and `isDisabled` go to both. New, or
different:

| Prop                 | Type                                                          | Default                      | Bindable | Change event  | Notes                                                                                              |
| -------------------- | ------------------------------------------------------------- | ---------------------------- | -------- | ------------- | -------------------------------------------------------------------------------------------------- |
| selectionMode        | `'single' \| 'range'`                                         | `'single'`                   | no       | —             |                                                                                                    |
| value                | `string \| readonly [string \| null, string \| null] \| null` | `null`                       | yes      | `valueChange` | A range typed halfway has one `null`. Both empty is `null`.                                        |
| isOpen               | `boolean`                                                     | `false`                      | yes      | `openChange`  |                                                                                                    |
| shouldOpenOnPress    | `boolean`                                                     | `false`                      | no       | —             | A press on the segments opens the calendar too (Opening).                                          |
| shouldCloseOnSelect  | `boolean`                                                     | `true`, `false` with a time  | no       | —             | A range closes once it has both ends.                                                              |
| defaultTime          | `string \| readonly [string, string]`                         | `'00:00'`                    | no       | —             | The time a picked day gets while none is typed. A pair for a range, such as `['00:00', '23:59']`.  |
| presets              | `readonly { key: string; value: … }[]`                        | `[]`                         | no       | —             | `value` is a date, a pair, or a function of today: `(today) => […]`. Property only on the element. |
| buttonLabel          | `string`                                                      | `'Choose date'`              | no       | —             | The trigger's name. The current value follows it.                                                  |
| startLabel, endLabel | `string`                                                      | `'Start date'`, `'End date'` | no       | —             |                                                                                                    |
| clearLabel           | `string`                                                      | `'Clear'`                    | no       | —             |                                                                                                    |
| Popover's            |                                                               |                              |          |               | `positionArea`, `positionTryFallbacks`, `shouldCloseOnInteractOutside`, …                          |

Popover's four are `positionArea` (`block-end span-inline-end`, as Select's),
`positionTryFallbacks`, `shouldCloseOnInteractOutside` and
`shouldBlockOutsidePress`. The picker decides the others itself. The popover is
placed against the wrapper.

## Actions

`open()`, `close()` and `clear()`, as TagField's; Calendar's `previous()`,
`next()` and `showDate(date)`.

A new entry, `@uniaria/core/dates`, exports the date math the calendar uses, for
presets and for your own code:

```ts
import { addDays, startOfMonth } from '@uniaria/core/dates';

const presets = [
  { key: 'week', value: (today) => [addDays(today, -6), today] },
  { key: 'month', value: (today) => [startOfMonth(today), today] },
];
```

It has `addDays`, `addMonths`, `startOfWeek`, `startOfMonth`, `endOfMonth` and
`isISODate` (settled while building). `startOfWeek` takes the first day of the week,
since it can't know the page's language.

## Opening

There are two ways, and the first is the default:

- **From the button,** as in the APG and React Aria. Focus moves into the
  calendar, and the popover is modal: Tab stays inside and the page behind is
  hidden from screen readers.
- **From the field too,** with `shouldOpenOnPress`, as in UI Kit. A press on the
  segments, or typing in them, opens the calendar under the field. Focus stays
  in the segment, so typing goes on, and the calendar follows what is typed. The
  popover isn't modal. Tab into the field opens nothing.

In both, Alt + Arrow Down in a segment opens the calendar and moves focus into
it. A picker without a `trigger` part needs `shouldOpenOnPress`, else only the
keyboard opens it; development warns.

Settled while building:

- **A press opens on release,** by mouse or touch, on a segment or beside them. The
  label, Tab and the arrow keys open nothing. A press on an open field leaves it
  open. Digits, Backspace, Delete, paste and cut count as typing.
- **From one way to the other.** Alt + Arrow Down while it is open under the field
  moves focus in, and it turns modal. The button closes it either way, since it
  says "expanded".
- **`open()`, `defaultOpen` and an `isOpen` nobody asked for** open as the button
  does. An `isOpen` that answers the picker's own `openChange` keeps the way it was
  asked for, for up to a second.
- **Read-only** opens and pages, and picks nothing, as Select. **Disabled** opens
  nothing, and closes an open one.

## Picking and typing

- **Picking a day** sets the value, closes the popover and returns focus to
  where it was. With a time, the popover stays open, and the time that was typed
  is kept.
- **Typing a whole date** shows its month in the open calendar.
- **A range picked** in the calendar replaces both dates. Typing changes one. A
  start typed after the end is kept and shown as invalid: swapping them under
  the person's hands would be worse.
- **A preset** sets the value and closes the popover. The one that matches the
  value has `aria-pressed="true"`.
- **Clear** empties every segment, moves focus to the first one and doesn't open
  the calendar.

Settled while building:

- **A range's row of segments** is one: a full start goes on to the end, and Backspace
  and the arrows go back. A press beside the segments goes to the nearer date.
- **The calendar shows only a range a person could pick there:** whole and in order.
  Half of one shows as no selection.
- **Which date is invalid:** the one that breaks a rule of its own. For a range in
  reverse, too long, too short, or over an unavailable day, both. A missing date is
  invalid once a form asks.
- **`minDays` and `maxDays` count days,** with a time too: two times on one day are one
  day.
- **A picked day and a time typed halfway.** The minutes are filled in from
  `defaultTime`. The hour goes with AM or PM: with one of them typed, the other stays
  empty, and there is no value yet, since AM and PM are never guessed.
- **A preset without a time** gets `defaultTime`, and is checked with it. One a person
  couldn't pick is disabled. A preset closes the picker with a time too, since nothing
  is left to type. `shouldCloseOnSelect: false` keeps it open.
- **A preset for no date** is `null`, or a pair of two `null`s. It empties the picker as
  Clear does, with the reason `option`, and is pressed while there is no value. A
  function that returns `undefined`, and a pair with one date, are disabled and never
  pressed.
- **A consumer that answers late** loses nothing. While one date is asked for and not
  stored yet, a change of the other builds on it, whether it was typed, picked, cleared
  or a preset's. After about a second without an answer, or when the change is
  prevented, it builds on the value again. Digits typed after a pick that is still on
  its way build on the picked date, and an arrow key steps from the number that shows
  (#717).
- **The first end of a range is dropped** by Escape, clear, a preset, and as the picker
  closes. The value stays. An answer to a change made before it, typed, cleared or a
  preset's, leaves it alone, and a value of the consumer's own drops it (#737; decided by
  the coordinating session, delegated by @tenphi on 2026-12-24).
- **The date that is there already** closes it too, and reports no value.
- **A pick closes it whatever the consumer answers,** as in Select: the segments and
  the button show the value there is. A controlled `isOpen` stays open until the
  consumer closes it.
- **A pick replaces what was typed halfway.**
- **A date typed outside the limits** shows the nearest month inside them. No month
  is announced while a person types.
- **Enter in a segment** takes the date, closes the calendar and submits the form.
  With half a date the form shows its error, as DateField's.

## Keyboard

DateField's in the segments and Calendar's in the grid, and:

| Key              | Where                              | Behavior                                                                                                                                                        |
| ---------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alt + Arrow Down | a segment                          | Opens the calendar and moves focus into it.                                                                                                                     |
| Enter, Space     | the trigger                        | Opens or closes the calendar.                                                                                                                                   |
| Escape           | the calendar                       | Drops a range's first end, if there is one. Else closes the calendar.                                                                                           |
| Escape           | a segment, open                    | Closes the calendar. A dialog around stays open.                                                                                                                |
| Tab              | the calendar                       | Goes through its controls, and round when it is modal. Else on to what follows the picker, which closes. Shift + Tab from the first control goes to the button. |
| Enter            | a segment                          | Takes the date, closes the calendar and submits the form.                                                                                                       |
| Arrow Right      | the last segment of the start date | Goes on to the end date.                                                                                                                                        |

## Focus

- **On open,** the selected day, else today, each moved into the limits (settled while
  building). An unavailable day takes focus, as in Calendar. It was "the first day
  that can be picked": for a birthday with a `maxValue` in the past, that is a day
  in 1900, far from the month Calendar shows. With no day at all, the dialog itself.
- **On close,** back to where it was: the trigger or the segment, also in a dialog
  and with a calendar that goes before the popover has faded out. If that is gone,
  the first empty segment. Focus that has moved on stays where it is.
- **The calendar's month** starts over each time it opens: the value's month,
  else `defaultMonth`, else today's. A month that changes this way is reported.
- **The picker is one field.** Focus in the calendar hasn't left it, so a form hears
  a blur only when focus leaves both.

## Closed

Settled while building. The days are written only while the popover shows, and just
before it does for the first time. All items of an instance are written together, so
each digit typed would else work out 42 days nobody sees. So the server's HTML has
no days, unless the picker starts open.

## State attributes

DateField's and Calendar's, and `data-open` and `data-exiting` on every part but the
days and segments, as Select's. `data-range` on the root and the wrapper of a range.

## Announcements

- Calendar's own.
- **After a pick closes the popover,** nothing: focus lands on the trigger, whose
  name has the new date.

## Public state

DateField's, with `isFocusWithin` for the calendar too, Popover's `isOpen` and `isExiting`, and Calendar's
`month`, `heading`, `dates`, `canGoPrevious` and `canGoNext`.

## What screen readers say

Tried on 2026-12-23 with the built component in Chromium, the same in React and the
element ([run](https://github.com/tenphi/uniaria/actions/runs/51445670267)):

| What happens              | VoiceOver                                                                                                             | NVDA                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Shift + Tab to the button | "Choose date, Tuesday, December 15, 2026 dialog pop up collapsed button Due date group"                               | "Due date, grouping. Choose date, Tuesday, December 15, 2026, button, collapsed, opens dialog"   |
| Enter opens the calendar  | "Due date dialog Tuesday, December 15, 2026, selected 15 column 3, row 13 – 19 December 2026 table 7 columns, 6 rows" | "Due date, dialog. December 2026, table. Tuesday, December 15, 2026, selected, …"                |
| Arrow Right               | "Wednesday, December 16, 2026 16 column 4, row 13 – 19"                                                               | "Wednesday, December 16, 2026, column 4"                                                         |
| Enter picks the day       | "Choose date, Wednesday, December 16, 2026 dialog pop up collapsed button Due date group"                             | "Due date, grouping. Choose date, Wednesday, December 16, 2026, button, collapsed, opens dialog" |

A range, the same day ([run](https://github.com/tenphi/uniaria/actions/runs/51456501347)):

| What happens               | VoiceOver                                                                                                    | NVDA                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Tab into the start         | "12 – December month stepper Start date group"                                                               | "Trip, grouping. Start date, grouping. month, spin button, editable, selected 12"                                   |
| Tab on to the end          | "12 – December month stepper End date group"                                                                 | "End date, grouping. month, spin button, editable, selected 12"                                                     |
| Enter picks the first date | "Choose the end date"                                                                                        | "Choose the end date. Tuesday, December 15, 2026, selected"                                                         |
| Enter picks the second     | "Choose date, Tuesday, December 15 – Wednesday, December 16, 2026 dialog pop up collapsed button Trip group" | "Trip, grouping, Choose date, Tuesday, December 15 – Wednesday, December 16, 2026, button, collapsed, opens dialog" |

Both say the group with the button, so the button's own name doesn't need the label.
iOS wasn't tried.

## Expected spoken output

To be confirmed by the conformance scenarios:

| State             | Spoken phrase                                                                       |
| ----------------- | ----------------------------------------------------------------------------------- |
| the trigger       | `button, Choose date, Wednesday, December 23, 2026, not expanded, has popup dialog` |
| the open calendar | `dialog, Due date`                                                                  |
| a range's end     | `group, End date`                                                                   |

## Agent bridge

Kind `date-picker`. State: `value`, `open`. Actions: `setValue`, `clear` and
`setOpen`, as every component with a popup has (settled while building). `setValue`
refuses what a person can't pick, as Calendar's.

## Deviations from the WAI-ARIA pattern

- **`shouldOpenOnPress`** opens a dialog without moving focus into it. It is off
  by default. Alt + Arrow Down moves focus in.

## Compared

| Topic        | UniAria                           | UI SDK                    | React Aria                | Cube UI Kit                                        |
| ------------ | --------------------------------- | ------------------------- | ------------------------- | -------------------------------------------------- |
| Typing       | segments                          | free text                 | segments                  | segments                                           |
| Opens from   | the button; the field as a choice | the button and Alt + Down | the button and Alt + Down | the field, or the button (`hideTrigger`)           |
| Range        | `selectionMode: 'range'`          | a range mode              | DateRangePicker           | DateRangePicker, DateRangeSeparatedPicker          |
| Presets      | yes                               | yes                       | no                        | no                                                 |
| Clear button | yes                               | yes                       | the consumer's            | no                                                 |
| Read-only    | opens, as Select                  | —                         | the button is disabled    | React Aria's                                       |
| Periods      | later                             | no                        | no                        | WeekPicker, MonthPicker, QuarterPicker, YearPicker |

UI Kit's DateRangeSeparatedPicker, two boxes with a calendar each, is two
DatePickers whose `minValue` and `maxValue` are each other's value.

## Resolved questions

The shared ones are in the [Dates spec](../dates.md#resolved-questions). One is
DatePicker's own, decided by @tenphi on 2026-12-23 as recommended (✅):

1. **What opens the calendar?**
   - ✅ (a) The button by default, and the field with `shouldOpenOnPress`.
   - (b) The field by default, as UI Kit does without a trigger.
   - Why: it is the APG's way, and a calendar that opens on every
     press covers what is below the field.
