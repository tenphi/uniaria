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
time (step 4). Both are built. "Settled while building" marks
the details added on 2026-12-23, with the implementation.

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
| wrapper                       | any; usually `div`    | `role="group"`, `aria-labelledby`, `aria-describedby`, `dir` in some languages (Right to left); state attributes                                                                                                                                                             | The box around the segments, and Field's control. A press on it outside a segment focuses the nearest one. |
| **segment** (item)            | `input`               | `type="text"`, `role="spinbutton"`, `inputmode`, `aria-label`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, `aria-invalid`, `placeholder`, `autocomplete="off"`, `required`, `disabled`, `readonly`; the `value` property; `data-type`, `data-empty` | Key: its place, `"0"` first. `data-type` says which part of the date it holds now.                         |
| **separator** (item)          | any; usually `span`   | `aria-hidden="true"`; **element-owned**: what the language puts after the segment with that key: "/", ".", ":", or nothing                                                                                                                                                   | Optional.                                                                                                  |
| hiddenInput                   | `input type="hidden"` | `name`, `disabled`, `form`; the `value` property                                                                                                                                                                                                                             | Optional. What a native form submits: `2026-12-23`.                                                        |
| description, error, errorText | any                   | as Field's                                                                                                                                                                                                                                                                   |                                                                                                            |

How many segments to render: as many as any language needs. The ones the page's
language has no use for are `hidden`, and development warns about fewer.

| Value             | Segments | With seconds | With `hourCycle={24}` |
| ----------------- | -------- | ------------ | --------------------- |
| a date            | 3        | –            | –                     |
| a time            | 3        | 4            | one less              |
| a date and a time | 6        | 7            | one less              |

- **AM/PM** is a segment of its own where the language has 12 hours. Its place is
  rendered always: with 24 hours it is `hidden`. Only a field that sets
  `hourCycle={24}` can leave it out.
- **The places follow the language:** AM/PM comes before the hour in Korean, and
  the time before the date in Vietnamese.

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
  year 2026 never reports the year 2 or 202. The window losing focus finishes
  nothing.
- **A date with an empty segment is `null`,** as with `<input type="date">`.
  Clearing the day of a whole date reports `null` once. Filling it again
  reports the date.
- **A day the month doesn't have** (February 31) stays while focus is in the
  field, since the month or the year may be typed next. When focus leaves, it
  becomes the month's last day.
- **A two-digit year** becomes the nearest one when focus leaves the segment:
  `26` is 2026 and `84` is 1984.
  Two that are as far (50 years): the earlier one. `00` is 2000, and three
  digits stay as they are (0202). "Today" is the device's clock.
- **The time's part of a date** can be left alone: DatePicker fills it when a
  day is picked (its spec). DateField fills nothing: a date without its time is
  `null`, partial, and "Enter a valid date" in a form.

Settled while building a time:

- **A value of another precision.** Seconds under `'minute'` aren't shown, and
  stay in the value until an edit reports one without them. A value without
  seconds under `'second'` has `00`. A date without a time under `'minute'`, or a
  date with one under `'day'`, isn't a value: it counts as none, and development
  says so.
- **`14:30` and `14:30:00` are one time,** for the limits and for an owner that
  stores the seconds: neither is a change.
- **A limit that is only a date** covers its whole day, for a date with a time:
  the last second of `maxValue`'s day is inside. The browser's message then names
  the day.
- **A time whose `minValue` is later than its `maxValue`** goes over midnight, as
  in `<input type="time">`: from 22:00 to 06:00. Outside it, `problem` is
  `rangeUnderflow`, and the browser's message names both.
- **`unavailableDates`** looks at the day only.
- **A language that changes the hours** while a time is typed keeps what is
  typed: 2 PM becomes 14.

Settled while building:

- **February 31 over a whole date.** From January 31, stepping the month shows
  02/31 while the value stays January 31. Nothing is reported until the date
  exists, or focus leaves the field, Enter is pressed or the form submits.
- **A controlled date in a plain form.** When code submits while a date is typed,
  the form sends the value the owner holds, as NumberField's does.
- **A value the consumer controls** may come late, or never. What is typed
  stays for up to a second after the last change that was asked for, then the
  segments show the value again, once no segment has unfinished digits. Answers
  to changes that were asked for never touch the digits being typed. Any other
  value from outside replaces them. A cancelled change goes back at once.
- **An answer with another date** (#717; decided by the coordinating session, delegated
  by @tenphi on 2026-12-24). A consumer may keep a limit, so for a second after a change
  another value counts as the answer to the oldest one that waits. It takes the place of
  what that change asked for, and of nothing typed or asked for since, in any segment. In a
  range, the same goes for the date that nobody changed.
  - **An answer at once,** in the task of the change, is to the last change: a limit met in
    silence before leaves nothing that waits.
  - **In a range,** the oldest change counts over both dates. An answer that leaves the date
    of that change as it was is the other date's.
  - **A limit that is met in silence:** a consumer that already holds the date it limits to
    gives no answer. The segments then show its date after that second.
  - **An empty date refused in silence** looks like a late answer too. What is typed in that
    second builds on the empty date, and is gone when the old one is back. A consumer that
    takes no empty date refuses it with `cancel()`: what is typed next then builds on the
    date it kept.
- **Invalid.** `problem` always says what is wrong. Outside a form, a date
  outside the limits or an unavailable one is invalid at once, and half a date
  isn't. In a form, the form says when errors show.
- **Why a change happened:** `input` for digits, separators, Backspace, Delete,
  paste and cut; `step` for the arrow and page keys, Home and End; `commit` for
  what was half typed when focus leaves, on Enter or on a submit; `reset`,
  `action`, and `clear` for an agent's.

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
| `A`, `P`              | AM or PM, from any segment of a time with 12 hours. The language's own words work too, letter by letter, and come first.              |
| Arrow Up, Down        | One more or less. Goes round at the ends. An empty segment starts at today's date; an empty hour or minute, at its lowest or highest. |
| Page Up, Page Down    | A bigger step: 5 years, 3 months, 7 days, 3 hours, 15 minutes, 15 seconds.                                                            |
| Home, End             | The segment's lowest or highest value. The year has none: they do nothing there.                                                      |
| Arrow Left, Right     | The segment beside it, as seen on screen.                                                                                             |
| Tab                   | The next segment: each is a tab stop, as in `<input type="date">`.                                                                    |
| Backspace             | Removes the last digit, then empties the segment, then moves back.                                                                    |
| Delete                | Empties the segment.                                                                                                                  |
| Enter                 | Submits the form, as in any input.                                                                                                    |

- **Paste** fills the whole field from an ISO date or from one in the page's
  format. Text that is neither changes nothing. A time after an ISO date is
  dropped. The page's format is three numbers in the language's order with any
  separators, or year first when it has four digits. A date that doesn't exist
  changes nothing. A drop does the same as a paste.
- **Copy** with a whole value copies it all, as shown: "12/23/2026". Cut copies
  the same and empties the segment. Half a date, or a part of a segment's text,
  is left to the browser.
- Digits of other scripts (Arabic, Persian, Devanagari) are read, and shown
  where the language uses them.

Settled while building a time:

- **An hour that goes round changes AM/PM,** as in Chromium's
  `<input type="time">`: Up from 11 AM is 12 PM, and from 11 PM is 12 AM. The
  page keys do the same. While AM/PM is empty, the hour goes round from 1 to 12.
  A minute or a second never changes the segment before it, and an hour never
  changes the day.
- **Hours of 24 typed with 12 hours** become the ones they are, as in Chromium:
  `13` to `19` are 1 to 7 PM, and `00` is 12 AM. `2` to `9` are finished at once,
  so "230p" is 2:30 PM. That is why `20` to `23` can't be typed there.
- **The lowest and highest hour with 12 hours** are the numbers shown: 1 and 12,
  for an empty hour, Home, End and `aria-valuemin` and `max`.
- **AM/PM is never guessed.** 2:30 without it isn't a time yet. Every arrow and
  page key changes one into the other. An empty one starts at AM going up and at
  PM going down. Home is AM and End is PM.
- **`A` and `P` from another segment** finish what is typed there, and focus
  stays. In the AM/PM segment, focus moves on if another segment follows.
- **The language's own words** can be typed letter by letter, from any segment. A
  letter that goes on with the word typed so far is read with it: in Greek "πμ"
  is AM, though "μ" alone is PM. One that doesn't starts over. A digit, a step,
  Backspace and focus moving on forget the letters, and a dot in "p.m." is the
  word's. A word that comes at once, as an input method writes it, is one change.
- **The language's words come before `A` and `P`.** In Albanian AM is "p.d.", so
  `P` is AM there. In Lithuanian both words start with "p", so `P` is PM until the
  next letter says otherwise: "pr" is AM.
- **A letter from inside a word** counts alone when only one of the two has it
  there: 전 and 후 for 오전 and 오후.
- **Page keys add** 3 hours or 15 minutes and don't round: 22:50 goes to 22:05.
- **A pasted time** is `14:30`, `2:30 PM`, or as the language writes it. Without
  AM/PM, an hour of two digits is one of 24 (`02:30` is 2:30 AM), and `2:30`
  leaves AM/PM as it is. An ISO date with a time gives its time. An offset or `Z`
  is dropped, since a value has no time zone.
- **Into a date with a time,** a date alone can be pasted, and leaves the time as
  it is. A time alone changes nothing.
- **A paste that leaves a segment empty** moves focus to the first one that is.

Settled while building:

- **Digits.** `0` then `4` is April, and `0` alone is nothing once focus leaves.
  The day takes up to 31 while it is typed, whatever the month, so `3` waits. A
  digit that doesn't fit starts the segment over: `1`, `5` is May.
- **A separator** typed right after focus moved on by itself is skipped, so
  "12/25/2026" can be typed as it is written.
- **The day's highest value** for the arrows and `aria-valuemax` is its month's
  last day: 29 in February without a year, 31 without a month.
- **An empty segment** stepped with an arrow or a page key starts at today's
  date, moved into the limits when it is outside them.
- **Enter without a submit button.** A browser then submits only a form with one
  text field. The segments count as one field, as `<input type="date">` does, so
  UniAria submits the form itself. A second text field, or a second DateField,
  stops it as the browser would. So does a submit button that is disabled.
- **What reaches a segment without a key press** counts the same: a phone's
  keyboard (`beforeinput`, `input`), an input method's text once its composition
  ends, autofill, and digits typed before the page's script ran. Undo does
  nothing, since the browser wrote none of the text.

## Right to left

Hebrew, Persian and Urdu write a date's numbers left to right: 05.04.2026. A page
in them lays inputs out right to left, so the date would read 2026.04.05.

- **The group that holds the segments gets `dir="ltr"`** there. It is found by
  what `Intl` gives, not by a list: Arabic's separators have direction marks,
  which turn the order around on purpose, and these languages' have none.
- **It is DateInput's part,** so in DatePicker the buttons stay on the page's
  side.
- **A `dir` the consumer set wins.**
- **The segments still sit at the page's start.** The look does that
  (`@uniaria/styles`).
- **Arrow Left and Right** go by what is on screen.

Settled while building a time:

- **A time goes left to right in each of these languages,** and in Arabic too:
  a page would show 14:05 as 05:14. So a field with a time always gets
  `dir="ltr"` in a language written right to left, with AM/PM after the minutes.
- **An Arabic date beside a time is left to right as well,** though alone it goes
  right to left. One `dir` can't do both, and the segments are inputs in a box
  that may be a flex box, where direction marks, which React Aria uses, do
  nothing. What is seen, the order of Tab and the arrow keys agree this way. The
  month stays in the middle and the year has four digits, so it can't be misread.

## ARIA and state attributes per state

| State             | Part      | Attributes                                                                                                                                |
| ----------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| filled            | segment   | `aria-label="month"`, `aria-valuenow="12"`, `aria-valuetext="12 – December"`, `data-type="month"`                                         |
| empty             | segment   | `aria-valuetext="Empty"`, no `aria-valuenow`, `data-empty`                                                                                |
| an hour of 12     | segment   | With AM/PM filled, `aria-valuetext` is the hour as the language says it: "2 PM", "午後2時"                                                |
| AM/PM             | segment   | `aria-label="AM/PM"`, `aria-valuenow` 0 or 1, `aria-valuetext="PM"`, `inputmode="text"`                                                   |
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

## On the server

With `locale`, the server writes the whole date. Without it, `en-US` until the
page runs, as Calendar. The separators, the wrapper's `dir` and what differs on
iOS come once the page runs.

## Announcements

- **A segment that changes** while it has focus is announced assertively, as
  React Aria does: "11 – November". Without it VoiceOver reads only the digit
  that changed, and NVDA the number without the month's name.
- NVDA reads a segment's new text by itself, AM and PM too, so outside Apple
  devices only the month is announced, with its name.
- **Half a number is announced as it stands**, on Apple's devices only (settled
  while building): "1", then "20", "202". VoiceOver reads the digit that went
  away instead: "2" for a 1 typed over 12. It is never announced as a month,
  since "January" for the 1 of 12 would be wrong. NVDA reads each digit itself,
  so it gets nothing more. Each announcement replaces the one before it.
- **What changes beside the segment is announced on every device,** since no
  reader looks there (settled while building a time): an hour that changes AM/PM,
  by a step or by typing `13`, as "12 PM" or "1 PM", and `A` or `P` from another
  segment as "PM".
- **Not tried on iOS:** VoiceOver there may read the typed key itself, and so
  say it twice.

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

Tried again on 2026-12-23 with the real component
([run 3](https://github.com/tenphi/uniaria/actions/runs/51369434287),
[run 4](https://github.com/tenphi/uniaria/actions/runs/51378095622)):

| What happens                          | VoiceOver                                              | NVDA                                          |
| ------------------------------------- | ------------------------------------------------------ | --------------------------------------------- |
| `1` typed over 12, without a message  | "**2**"                                                | "1. unselected"                               |
| the same, with the announcement       | "2. 1"                                                 | the same: nothing is announced                |
| the second digit, next segment filled | "23 day stepper", or only "11"                         | "1. day, spin button, editable, selected 23"  |
| the second digit, next segment empty  | "2. 12". The next segment's name in about one of three | "2. day, spin button, editable, ––, blank"    |
| Delete                                | "Empty"                                                | "blank. Empty. selection removed" (the month) |

A time, on 2026-12-23
([run 5](https://github.com/tenphi/uniaria/actions/runs/51450368114),
[run 6](https://github.com/tenphi/uniaria/actions/runs/51457966931)):

| What happens                     | VoiceOver                                    | NVDA                                                            |
| -------------------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| Tab into the hour                | "2 PM hour stepper Starts at group"          | "Starts at, grouping. hour, spin button, editable, selected 02" |
| Tab into AM/PM                   | "PM AM/PM stepper"                           | "AM slash PM, spin button, editable, selected PM"               |
| Arrow Up in the hour, from 9 AM  | "10 AM"                                      | "10"                                                            |
| Arrow Up in the hour, from 11 AM | "12 PM"                                      | "12. 12 PM"                                                     |
| Arrow Up in AM/PM                | "PM", sometimes after "selection replaced P" | "PM": nothing is announced                                      |
| `13` typed in the hour           | "1 PM"                                       | "3. 1 PM. minute, spin button, editable, selected 30"           |
| `P` typed in the hour            | "9 PM. PM"                                   | "p. PM"                                                         |

**Heard twice, and left so:** NVDA reads the hour's new number itself before the
announcement ("12. 12 PM"), as it does with a month. VoiceOver reads the hour's
new text before the "PM" that `P` announces. Saying it twice costs less than a
change of AM/PM nobody hears.

**A gap:** VoiceOver names the next empty segment only in about a third of the
moves. In run 4 it did in 5 of 16 with typed digits announced, and in 5 of 16
with nothing announced while typing, so UniAria's message isn't the cause.
Moving focus before the full segment's text is written didn't help either (4 of
16).

Both read the field's label once, on the way in, so the segments don't repeat
it (except on iOS, which reads no groups).

## Expected spoken output

From the virtual screen reader:

| State            | Spoken phrase                                                               |
| ---------------- | --------------------------------------------------------------------------- |
| the wrapper      | `group, Due date`                                                           |
| a filled segment | `spinbutton, month, max value 12, min value 1, current value 12 – December` |
| an empty one     | `spinbutton, day, max value 31, min value 1, current value Empty`           |
| Arrow Down       | `assertive: 11 – November`                                                  |
| an hour of 12    | `spinbutton, hour, max value 12, min value 1, current value 2 PM`           |
| AM/PM            | `spinbutton, AM/PM, max value 1, min value 0, current value PM`             |
| Arrow Up at 11   | `assertive: 12 PM`                                                          |

## Agent bridge

Kinds `date-input` and `time-input`, as UI SDK's. State: `value`. Actions:
`setValue`, `clear`.

## Deviations from the WAI-ARIA pattern

- **The APG's example** has one button above and below each value. The arrow
  keys do the same here; a phone has the number pad.
- **No spinbutton role on iOS** (ARIA and state attributes per state).

## Compared

| Topic                         | UniAria                         | UI SDK                      | React Aria               | Cube UI Kit          |
| ----------------------------- | ------------------------------- | --------------------------- | ------------------------ | -------------------- |
| Segment                       | `<input role="spinbutton">`     | `<input role="spinbutton">` | `contenteditable`        | React Aria's         |
| Order of segments             | the same markup in any language | rendered from state         | rendered from state      | rendered from state  |
| Reported while typing a year  | the finished year               | the finished year           | every digit              | React Aria's         |
| Partial date                  | `null`, invalid in a form       | `null`, `badInput`          | the last whole value     | React Aria's         |
| February 31                   | the last day, on leaving        | the last day                | the last day, on leaving | React Aria's         |
| Outside the limits            | invalid                         | invalid                     | invalid                  | React Aria's         |
| Hours                         | the language's                  | the language's              | the language's           | 24 unless set        |
| An hour that goes round       | changes AM/PM, as in Chromium   | AM/PM stays                 | AM/PM stays              | React Aria's         |
| A date as the limit of a time | covers its whole day            | covers its whole day        | midnight                 | React Aria's         |
| Names                         | DateField, TimeField            | DateInput, TimeInput        | DateField, TimeField     | DateInput, TimeInput |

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
