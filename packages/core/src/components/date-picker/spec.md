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
clear button and presets.

Not part of DatePicker:

- **Several dates.** Use Calendar: a list of dates has no short text.
- **Weeks, months, quarters and years as values.** Later (Dates spec, Build
  steps).
- **A sheet on phones.** Popover's position is CSS, so a consumer can place it
  at the bottom of a small screen.

## Anatomy

| Part                                       | Element               | From                                                                                                | Notes                                                                             |
| ------------------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| root, label, description, error, errorText | as Field's            | Field                                                                                               |                                                                                   |
| wrapper                                    | any; usually `div`    | Field's control: `role="group"`, named by the label                                                 | The box around the segments and the buttons. The popover is placed against it.    |
| startInput, endInput                       | any; usually `span`   | DateInput: `role="group"`, `aria-label` in a range                                                  | For a range: one group per date, "Start date" and "End date". One date has none.  |
| **segment, separator** (items)             | `input`, `span`       | DateInput                                                                                           | A range's end goes on counting: its first segment is `"3"`, or `"7"` with a time. |
| hiddenInput, endHiddenInput                | `input type="hidden"` | DateField                                                                                           | A range submits both under one `name`, start first, as Slider's thumbs do.        |
| trigger                                    | `button`              | Button, Popover's trigger: `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`, `aria-label` | "Choose date, Wednesday, December 23, 2026".                                      |
| clear                                      | `button`              | Button: `aria-label`, `tabindex="-1"`, `hidden` when empty                                          | Optional, as TagField's.                                                          |
| popover                                    | any; usually `div`    | Popover: `role="dialog"`, named by the label                                                        |                                                                                   |
| Calendar's parts                           | as Calendar's         | Calendar                                                                                            | Inside the popover. Its root is the `calendar` part.                              |
| **preset** (item)                          | `button`              | Button: `aria-pressed`                                                                              | Optional: "Last 7 days". Key: the preset's.                                       |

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

## Keyboard

DateField's in the segments and Calendar's in the grid, and:

| Key              | Where                              | Behavior                                                              |
| ---------------- | ---------------------------------- | --------------------------------------------------------------------- |
| Alt + Arrow Down | a segment                          | Opens the calendar and moves focus into it.                           |
| Enter, Space     | the trigger                        | Opens or closes the calendar.                                         |
| Escape           | the calendar                       | Drops a range's first end, if there is one. Else closes the calendar. |
| Escape           | a segment, open                    | Closes the calendar. A dialog around stays open.                      |
| Tab              | the calendar                       | Goes through its controls, and round when it is modal.                |
| Arrow Right      | the last segment of the start date | Goes on to the end date.                                              |

## Focus

- **On open,** the selected day; else today; else the first day that can be
  picked.
- **On close,** back to where it was: the trigger or the segment.
- **The calendar's month** starts over each time it opens: the value's month,
  else today's.

## State attributes

DateField's and Calendar's, and `data-open` and `data-exiting` on every part, as
Select's. `data-range` on the root and the wrapper of a range.

## Announcements

- Calendar's own.
- **After a pick closes the popover,** nothing: focus lands on the trigger, whose
  name has the new date.

## Expected spoken output

To be confirmed by the conformance scenarios:

| State             | Spoken phrase                                                                       |
| ----------------- | ----------------------------------------------------------------------------------- |
| the trigger       | `button, Choose date, Wednesday, December 23, 2026, not expanded, has popup dialog` |
| the open calendar | `dialog, Due date`                                                                  |
| a range's end     | `group, End date`                                                                   |

## Agent bridge

Kind `date-picker`. State: `value`, `open`. Actions: `setValue`, `clear`, `open`,
`close`.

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
