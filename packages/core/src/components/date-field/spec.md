# DateField and TimeField spec

Status: approved by @tenphi on 2026-12-23

Read the [Dates spec](../dates.md) first: how a date is written, fixed places,
and what the owner decided.

## Summary

A date field is a date typed in segments: the month, the day and the year are a
text input each, in the order of the page's language. A time field is the same
for hours, minutes and seconds. They stand in for `<input type="date">` and
`<input type="time">`, whose look, order and popup a page can't change.

- **WAI-ARIA pattern:** [Spinbutton](https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton/),
  one per segment, as the
  [date picker spin button example](https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton/examples/datepicker-spinbuttons/).
- **Builds on:** Field (`ctx.use`) for the label, description, error and form;
  the date math in `collections/`; `createFocus`, `createHover` and
  `createFocusWithin` from `dom/`.
- **Owner:** none.
- **Custom elements:** `<uni-date-field>` and `<uni-time-field>`, hosting
  consumer markup. DateInput and TimeInput have none.

There are two levels, as with NumberField:

- **`dateInput`** and **`timeInput`** are controls: the segments, without a
  label. DatePicker composes DateInput.
- **`dateField`** and **`timeField`** are fields: Field around the control.

Everything below is about both dates and times unless it says otherwise.

Built in two steps: dates (Dates spec, step 3), then times and dates with a
time (step 4).

Not part of DateField:

- **A calendar.** That is [DatePicker](../date-picker/spec.md).
- **Words** ("tomorrow", "next Friday"). A search box or an agent can parse
  them and set `value`.
- **Time zones.** The Dates spec says why.
- **Looks.** An `<input>` doesn't shrink to its text in every browser yet
  (`field-sizing` isn't Baseline widely available), so the consumer's CSS sets
  its width: `2ch`, `4ch` for a year. `@uniaria/styles` does it.

## Anatomy

```html
<uni-date-field name="due">
  <label data-element="Label">Due date</label>
  <div data-element="Wrapper">
    <input data-element="Segment" data-key="0" />
    <span data-element="Separator" data-key="0"></span>
    <input data-element="Segment" data-key="1" />
    <span data-element="Separator" data-key="1"></span>
    <input data-element="Segment" data-key="2" />
    <span data-element="Separator" data-key="2"></span>
  </div>
  <input type="hidden" data-element="HiddenInput" />
</uni-date-field>
```

| Part                          | Element               | Attributes UniAria owns                                                                                                                                                                                                                                                      | Notes                                                                                                      |
| ----------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`    | state attributes                                                                                                                                                                                                                                                             | The outermost element.                                                                                     |
| label                         | `span` by default     | as Field's                                                                                                                                                                                                                                                                   | A press focuses the first empty segment, else the first.                                                   |
| wrapper                       | any; usually `div`    | `role="group"`, `aria-labelledby`, `aria-describedby`; state attributes                                                                                                                                                                                                      | The box around the segments, and Field's control. A press on it outside a segment focuses the nearest one. |
| **segment** (item)            | `input`               | `type="text"`, `role="spinbutton"`, `inputmode`, `aria-label`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, `aria-invalid`, `placeholder`, `autocomplete="off"`, `required`, `disabled`, `readonly`; the `value` property; `data-type`, `data-empty` | Key: its place, `"0"` first. `data-type` says which part of the date it holds now.                         |
| **separator** (item)          | any; usually `span`   | `aria-hidden="true"`; **element-owned**: what the language puts after the segment with that key: "/", ".", ":", or nothing                                                                                                                                                   | Optional.                                                                                                  |
| hiddenInput                   | `input type="hidden"` | `name`, `disabled`, `form`; the `value` property                                                                                                                                                                                                                             | Optional. What a native form submits: `2026-12-23`.                                                        |
| description, error, errorText | any                   | as Field's                                                                                                                                                                                                                                                                   |                                                                                                            |

How many segments to render:

| Value             | Segments                                  |
| ----------------- | ----------------------------------------- |
| a date            | 3                                         |
| a time            | 2, 3 with seconds, and one more for AM/PM |
| a date and a time | 5 or 6, and one more for AM/PM            |

- **AM/PM** is a segment of its own where the language has 12 hours. Render its
  place always: with 24 hours it is `hidden`.
- **A place too many** is `hidden`. One too few is a development warning.

## Props

| Prop                   | Type                                   | Default        | Bindable | Change event  | Notes                                                                               |
| ---------------------- | -------------------------------------- | -------------- | -------- | ------------- | ----------------------------------------------------------------------------------- |
| value                  | `string \| null`                       | `null`         | yes      | `valueChange` | A whole date or time (Value).                                                       |
| granularity            | `'day' \| 'minute' \| 'second'`        | `'day'`        | no       | —             | The smallest part. TimeField has `'minute'` (its default) and `'second'`.           |
| minValue, maxValue     | `string \| undefined`                  | —              | no       | —             | Outside them the field is invalid. Typing is never blocked.                         |
| unavailableDates       | as Calendar's                          | —              | no       | —             | DateField. The same.                                                                |
| locale                 | `string \| undefined`                  | the page's     | no       | —             | A BCP 47 tag (Dates spec, Language).                                                |
| hourCycle              | `12 \| 24 \| undefined`                | the language's | no       | —             |                                                                                     |
| segmentLabels          | `Partial<Record<SegmentType, string>>` | the language's | no       | —             | The segments' names. Property only on the element.                                  |
| segmentPlaceholders    | `Partial<Record<SegmentType, string>>` | `––`, `––––`   | no       | —             | What an empty segment shows, such as `{ day: 'dd' }`. Property only on the element. |
| emptyLabel             | `string`                               | `'Empty'`      | no       | —             | What an empty segment is read as.                                                   |
| isDisabled, isReadOnly | `boolean`                              | `false`        | no       | —             |                                                                                     |
| Field's                |                                        |                |          |               | `name`, `isRequired`, `isInvalid`, `error`, …                                       |

`SegmentType` is `'year' | 'month' | 'day' | 'hour' | 'minute' | 'second' | 'dayPeriod'`.

## Public state

| Field                                                        | Type                                                                         | Meaning                                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| value                                                        | `string \| null`                                                             | The current value.                                                      |
| segments                                                     | `readonly { type: SegmentType; text: string; isEmpty: boolean }[]`           | What each place holds, in order.                                        |
| isPartial                                                    | `boolean`                                                                    | Some segments are filled and some aren't.                               |
| problem                                                      | `'badInput' \| 'rangeUnderflow' \| 'rangeOverflow' \| 'unavailable' \| null` | Why the date can't be accepted, under the names a form's messages have. |
| isDisabled, isReadOnly, isInvalid, isRequired, isFocusWithin | `boolean`                                                                    |                                                                         |

## Value

- **It changes when a segment is finished,** not on every digit: when no more
  digits fit, when an arrow key steps it, or when focus leaves it. So typing the
  year 2026 never reports the year 2 or 202.
- **A date with an empty segment is `null`,** as with `<input type="date">`.
  Clearing the day of a whole date reports `null` once. Filling it again
  reports the date.
- **A day the month doesn't have** (February 31) stays while focus is in the
  field, since the month or the year may be typed next. When focus leaves, it
  becomes the month's last day.
- **A two-digit year** becomes the nearest one when focus leaves the segment:
  `26` is 2026 and `84` is 1984.
- **The time's part of a date** can be left alone: DatePicker fills it when a
  day is picked (its spec).

In a Form (Form spec) the field reports its own problems under the names the
form's `validationMessages` already has, as NumberField does:

| Problem                             | Message key                       | Default message                                                                 |
| ----------------------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| required, all segments empty        | `valueMissing`                    | the browser's, from a detached `<input>`                                        |
| some segments empty                 | `badInput`                        | "Enter a valid date" or "Enter a valid time": a script can't read the browser's |
| before `minValue`, after `maxValue` | `rangeUnderflow`, `rangeOverflow` | the browser's, with the limit in its language                                   |
| unavailable                         | `unavailable`, new                | "This date isn't available"                                                     |

## Keyboard

| Key                   | Behavior                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| a digit               | Fills the segment. Focus moves on once no more digits fit: `4` is a whole month, `1` waits for more.                                  |
| `/` `.` `-` `:` Space | Finishes a segment with something in it, and moves on.                                                                                |
| `A`, `P`              | AM or PM, from any segment of a time with 12 hours. The language's own letters work too.                                              |
| Arrow Up, Down        | One more or less. Goes round at the ends. An empty segment starts at today's date; an empty hour or minute, at its lowest or highest. |
| Page Up, Page Down    | A bigger step: 5 years, 3 months, 7 days, 3 hours, 15 minutes, 15 seconds.                                                            |
| Home, End             | The segment's lowest or highest value. The year has none: they do nothing there.                                                      |
| Arrow Left, Right     | The segment beside it, as seen on screen.                                                                                             |
| Tab                   | The next segment: each is a tab stop, as in `<input type="date">`.                                                                    |
| Backspace             | Removes the last digit, then empties the segment, then moves back.                                                                    |
| Delete                | Empties the segment.                                                                                                                  |
| Enter                 | Submits the form, as in any input.                                                                                                    |

- **Paste** fills the whole field from an ISO date or from one in the page's
  format. Text that is neither changes nothing.
- **Copy** with a whole value copies it all, as shown: "12/23/2026".
- Digits of other scripts (Arabic, Persian, Devanagari) are read, and shown
  where the language uses them.

## ARIA and state attributes per state

| State             | Part      | Attributes                                                                                                                                |
| ----------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| filled            | segment   | `aria-label="month"`, `aria-valuenow="12"`, `aria-valuetext="12 – December"`, `data-type="month"`                                         |
| empty             | segment   | `aria-valuetext="Empty"`, no `aria-valuenow`, `data-empty`                                                                                |
| the first segment | segment   | `aria-describedby`: the description and the error                                                                                         |
| invalid           | segment   | `aria-invalid="true"`, and `aria-describedby` on each of them                                                                             |
| on iOS            | segment   | no `role`: VoiceOver there can't focus a spinbutton (React Aria). `aria-labelledby` adds the field's label, since it doesn't read groups. |
| any               | all parts | `data-focused`, `data-hovered`, `data-disabled`, `data-readonly`, `data-invalid`, `data-required`                                         |

## Focus

- Each segment is a tab stop. Its text is selected when it gets focus, so a
  digit replaces it.
- Moving on by typing scrolls nothing.
- A form that finds the field invalid focuses the first empty segment, else the
  first.

## Announcements

- **A segment that changes** while it has focus is announced assertively, as
  React Aria does: "11 – November". Without it VoiceOver reads only the digit
  that changed, and NVDA the number without the month's name.
- NVDA reads a new number by itself, so outside Apple devices only a segment
  that has a name (the month, AM/PM) is announced.

## Pointer and touch

- A press on a segment focuses it. A press between segments focuses the nearest
  one.
- Phones show a number pad (`inputmode="numeric"`), except for AM/PM.

## Styling tokens

| Token                    | On                 | Meaning                                                         |
| ------------------------ | ------------------ | --------------------------------------------------------------- |
| `data-type`              | segment            | `year`, `month`, `day`, `hour`, `minute`, `second`, `dayPeriod` |
| `data-empty`             | segment, separator | Nothing typed. On a separator: the segment before it is empty.  |
| `data-partial`           | every part         | Some segments are filled and some aren't.                       |
| Field's state attributes | every part         | As elsewhere.                                                   |

## What screen readers say

Tried on 2026-12-23 with plain HTML in Chromium, while drafting this spec
([run 1](https://github.com/tenphi/uniaria/actions/runs/51309655263),
[run 2](https://github.com/tenphi/uniaria/actions/runs/51311479848)):

| What happens                      | VoiceOver                                               | NVDA                                                            |
| --------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| Tab into an `<input>` segment     | "12 – December month stepper Due date group"            | "Due date, grouping. month, spin button, editable, selected 12" |
| Tab into a `contenteditable` one  | the same                                                | "… spin button, **multi line**, editable, 12"                   |
| Arrow Down                        | "**selection replaced 1**"                              | "11"                                                            |
| Arrow Down, with the announcement | "11 – November", sometimes after "selection replaced 1" | "11. 11 – November"                                             |

Both read the field's label once, on the way in, so the segments don't repeat
it (except on iOS, which reads no groups).

## Expected spoken output

From the virtual screen reader, to be confirmed by the conformance scenarios:

| State            | Spoken phrase                                                               |
| ---------------- | --------------------------------------------------------------------------- |
| the wrapper      | `group, Due date`                                                           |
| a filled segment | `spinbutton, month, current value 12 – December, max value 12, min value 1` |
| an empty one     | `spinbutton, day, current value Empty, max value 31, min value 1`           |
| Arrow Down       | `assertive: 11 – November`                                                  |

## Agent bridge

Kinds `date-input` and `time-input`, as UI SDK's. State: `value`. Actions:
`setValue`, `clear`.

## Deviations from the WAI-ARIA pattern

- **The APG's example** has one button above and below each value. The arrow
  keys do the same here; a phone has the number pad.
- **No spinbutton role on iOS** (ARIA and state attributes per state).

## Compared

| Topic                        | UniAria                         | UI SDK                      | React Aria               | Cube UI Kit          |
| ---------------------------- | ------------------------------- | --------------------------- | ------------------------ | -------------------- |
| Segment                      | `<input role="spinbutton">`     | `<input role="spinbutton">` | `contenteditable`        | React Aria's         |
| Order of segments            | the same markup in any language | rendered from state         | rendered from state      | rendered from state  |
| Reported while typing a year | the finished year               | the finished year           | every digit              | React Aria's         |
| Partial date                 | `null`, invalid in a form       | `null`, `badInput`          | the last whole value     | React Aria's         |
| February 31                  | the last day, on leaving        | the last day                | the last day, on leaving | React Aria's         |
| Outside the limits           | invalid                         | invalid                     | invalid                  | React Aria's         |
| Hours                        | the language's                  | the language's              | the language's           | 24 unless set        |
| Names                        | DateField, TimeField            | DateInput, TimeInput        | DateField, TimeField     | DateInput, TimeInput |

## Resolved questions

The shared ones are in the [Dates spec](../dates.md#resolved-questions). One is
DateField's own, decided by @tenphi on 2026-12-23 as recommended (✅):

1. **What does a half-cleared date report?** The value was a whole date, and the
   person empties its day.
   - ✅ (a) `null`, as `<input type="date">` and UI SDK.
   - (b) Nothing until it is whole again, or all empty: React Aria.
   - Why: a form must never submit a date that isn't on screen.
     A digit typed over a selected segment replaces it without an empty moment,
     so `null` shows up only after Backspace or Delete.
