# Progress and Meter spec

Status: approved by @tenphi on 2026-12-24

The spec of two components on shared code:

- **Progress** (`progress`, `<uni-progress>`) shows how far a task has come. The
  amount can be unknown.
- **Meter** (`meter`, `<uni-meter>`) shows a measurement in a known range, such as
  the storage in use.

## Summary

A bar with a name, a value and a text for the value, such as "37%" or "3 of 12
files". The text follows the page's language. The bar fills from a CSS variable, and
an upload that reports its progress hundreds of times renders nothing.

- **WAI-ARIA pattern:** [meter](https://www.w3.org/WAI/ARIA/apg/patterns/meter/).
  The APG has none for a progress bar, so Progress follows ARIA's
  [`progressbar`](https://www.w3.org/TR/wai-aria-1.2/#progressbar) role.
- **Builds on:** Field's labelling, and the value text code of Slider.
- **Owner:** none.
- **Custom elements:** yes, both, hosting consumer markup.
- **Level:** controls. Neither has a form value.

### What goes wrong by hand

- Without a value text, NVDA reads "37", not "37 percent"
  ([run 1](https://github.com/tenphi/uniaria/actions/runs/51630235096)).
- "37%" is written in English on every page. German writes "37 %".
- Every progress event renders the component.
- A percentage in a live region is read at every step: 37, 38, 39, 40.

### Why two components

ARIA says that a meter must not show progress. A meter always has a value, so it has
no unknown amount and is never complete.

### Why not `<progress>` and `<meter>`

Both screen readers read them like a `div` with the role (run 1). But they can't
hold a label, a track or a text, and each browser needs its own pseudo-elements to
style the bar.

### Not part of it

- **Announcing.** See [What is announced](#what-is-announced).
- **Low, high and best values.** ARIA has no attributes for them. Say it in the
  value text ("92%, almost full"), and style it with an attribute of your own.
- **Several bars in one** (used, cached, free). Later, if somebody needs it.

## Anatomy

The same for both:

| Part      | Element            | Attributes UniAria owns                                                                                          | Notes                                                  |
| --------- | ------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| root      | any; usually `div` | `role`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-labelledby`, the CSS variable | Around the others.                                     |
| label     | `span` by default  | `id` (unless it has one), `aria-hidden="true"`                                                                   | Optional. Without it, give the root an `aria-label`.   |
| valueText | any                | `aria-hidden="true"`; **element-owned content**: the value text                                                  | Optional. The root already says it to a screen reader. |
| track     | any                | state attributes                                                                                                 | Optional.                                              |
| fill      | any                | state attributes                                                                                                 | Optional, inside the track.                            |

**No controls inside the root.** ARIA makes the children of a `progressbar` and a `meter`
presentational, so a button there would take focus and have no role.

**The label is hidden from the reader's own cursor,** and still names the root. Decided by
the coordinating session, delegated by @tenphi on 2026-12-24, on what both readers say of
plain HTML ([VoiceOver](https://github.com/tenphi/uniaria/actions/runs/51665369990),
[NVDA](https://github.com/tenphi/uniaria/actions/runs/51666583725)):

| Markup                              | VoiceOver                                              | NVDA                                      |
| ----------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| A visible label inside the root     | 37% Report.pdf 37% progress indicator                  | progress bar, 37 percent: **no name**     |
| **The label with `aria-hidden`**    | 37% Report.pdf 37% progress indicator                  | Report.pdf, progress bar, 37 percent      |
| The role on the track, not the root | Report.pdf. Then 37% Report.pdf 37% progress indicator | Report.pdf. Then progress bar, 37 percent |

- **Why NVDA leaves the name out:** it expects to read a visible label by itself, which it
  never does inside these roles (`alwaysReportName` in
  [its source](https://github.com/nvaccess/nvda/blob/master/nvdaHelper/vbufBackends/gecko_ia2/gecko_ia2.cpp)).
- **Why not the role on the track:** it takes two stops, and VoiceOver says the name twice.
  Its gain is a button inside the root, and beside the root works too.

## Props

| Prop          | Type                                        | Default                | Bindable | Change event  | Notes                                                                           |
| ------------- | ------------------------------------------- | ---------------------- | -------- | ------------- | ------------------------------------------------------------------------------- |
| value         | Progress: `number \| null`. Meter: `number` | `null`; `minValue`     | yes      | `valueChange` | `null` is an unknown amount. Shown between the bounds, never reported for that. |
| minValue      | `number`                                    | `0`                    | no       | —             |                                                                                 |
| maxValue      | `number`                                    | `100`                  | no       | —             |                                                                                 |
| formatOptions | `Intl.NumberFormatOptions`                  | `{ style: 'percent' }` | no       | —             | A percent is the share of the range. Any other style formats the value itself.  |
| locale        | `string`                                    | the page's             | no       | —             | As Slider's.                                                                    |
| getValueText  | `(value, details) => string`                | the formatted value    | no       | —             | Property only. `details`: `formatted`, `percent`, `minValue`, `maxValue`.       |
| labelledBy    | `string`                                    | —                      | no       | —             | Field's.                                                                        |

- **Progress says "100%" only once it is complete.** 99.6 of 100 is "99%", since that is
  the moment people look at an upload. A Meter at 99.6 rounds to "100%".
- A value that isn't a number counts as `null`, and as `minValue` in Meter.
- `getValueText` gets `null` for an unknown amount too, so it can say "Waiting".
  Without it, an unknown amount has no text.

## Setting the value without a render

`setValue(value)` is the one action of both components:

```tsx
const upload = useProgress({});
request.upload.onprogress = (event) =>
  upload.actions.setValue((event.loaded / event.total) * 100);
```

- **It writes the DOM only.** The component doesn't render, unless it reads the
  state.
- **It reports `valueChange`** with the reason `action`, as every public action does.
  Nothing else reports it, since a person can't change the value.
- **While the owner controls `value`,** it only asks: `valueChange` is reported, and
  the bar shows what the owner answers.
- **It needs no change to the runtime:** `value` is a bindable, as in every other
  component.

On the element, it is `element.setValue(40)`, or the `value` property.

## From unknown to known, and back

- **Unknown:** no `aria-valuenow`, no CSS variable, `data-indeterminate` on every
  part.
- **Known:** all of it changes in one step. The variable appears, so a CSS
  transition of the width has nothing to start from: the bar shows the value at
  once.
- **Back to unknown** works the same way.

## Public state

`value`, `percent` (0 to 100, or `null`) and `valueText`. Progress has
`isIndeterminate` and `isComplete` too.

## Styling tokens

| Token                | On               | Meaning                                    |
| -------------------- | ---------------- | ------------------------------------------ |
| `--progress-value`   | Progress's root  | `37%`. Absent while the amount is unknown. |
| `--meter-value`      | Meter's root     | The same, always there.                    |
| `data-indeterminate` | Progress's parts | The amount is unknown.                     |
| `data-complete`      | Progress's parts | The value has reached `maxValue`.          |

The fill takes its width from the variable, so it grows from the start of the line in
a right-to-left page too.

## What is announced

**Nothing, by the component.**

- **While it grows, silence is better.** NVDA said each of the eight steps of a live
  percentage (run 1). For a progress bar it has a setting of its own: it beeps or
  speaks as the value changes, says
  [its user guide](https://download.nvaccess.org/documentation/userGuide.html).
- **At the end, the app speaks.** The bar doesn't know what ended or whether it
  worked: `announce('Report.pdf uploaded')`, or a toast. The docs show both.
- **A region that loads** gets `aria-busy="true"` from the app, as ARIA asks.

## Expected spoken output

Heard on plain HTML with this markup (run 1):

| Bar                               | VoiceOver                                  | NVDA                                  |
| --------------------------------- | ------------------------------------------ | ------------------------------------- |
| "Text" at 37                      | 37% Text 37% progress indicator            | Text, progress bar, 37 percent        |
| "Files", "3 of 12 files"          | 3 of 12 files Files 25% progress indicator | Files, progress bar, 3 of 12 files    |
| "Unknown", no amount              | Unknown indeterminate progress indicator   | Unknown, busy indicator               |
| A meter, "3.2 GB of 5 GB"         | 3.2 GB of 5 GB Storage level indicator     | Storage, progress bar, 3.2 GB of 5 GB |
| A bar that grows, focus elsewhere | nothing                                    | nothing                               |

- NVDA calls a meter a progress bar. It does so for `<meter>` too.
- VoiceOver adds a percentage of its own.
- Beeps can't be heard in these runs.
- **The component says the same,** in the scenarios, with React and with the elements
  alike:
  - VoiceOver ([run 3](https://github.com/tenphi/uniaria/actions/runs/51654853406)): "37%
    Storage 37% progress indicator", "Storage indeterminate progress indicator" and "3.2
    GB of 5 GB Storage level indicator".
  - NVDA ([run 5](https://github.com/tenphi/uniaria/actions/runs/51667880274)): "Storage,
    progress bar, 37 percent", "Storage, busy indicator" and "Storage, progress bar, 3.2
    GB of 5 GB".
- **While the bar grew** from 38 to 100 in six steps, with focus elsewhere and no key
  pressed, neither reader said a word (runs 3 and 5).

## The rest

- **Keyboard, focus, pointer:** none. Neither takes focus.
- **Server HTML:** the value, its text and the variable, with the text in `locale`, or
  in English until the page is interactive, as Slider's. The reference to the label comes
  then too, as Field's.
- **Idle cost:** none. It follows the page's language, as Slider does.
- **Agent bridge:** kinds `progress` and `meter`. State: `value`, `min`, `max` and
  `text`. No actions: an agent reads the value, and only the app knows it.
- **Default styles:** a track and a fill. In forced colors the fill is a system
  color, since backgrounds go away. An unknown amount is striped, so
  it doesn't look complete, and stands still: the default styles have no animations.

## Deviations from the WAI-ARIA pattern

None.

## Changes outside this spec

- **Slider, internal only:** its number formatting moves into a file that all three
  use. Nothing it does changes.

## Build steps

One step, in two pull requests: the scenarios, then both components with their docs
and styles. It depends on none of the other small components, and comes first: Toast
and FileInput can use it.

## Compared

| Topic            | UniAria        | UI SDK        | React Aria        | Zag                      |
| ---------------- | -------------- | ------------- | ----------------- | ------------------------ |
| Unknown amount   | `value: null`  | `value: null` | `isIndeterminate` | `value: null`            |
| Fills by         | a CSS variable | inline styles | the app           | inline styles            |
| Without a render | `setValue()`   | no            | no                | no                       |
| Live percentage  | no             | no            | no                | yes, polite, on its text |

Cube UI Kit has neither. Its toast for a running task takes a loading state.

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **Are Progress and Meter worth a component?**
   - ✅ (a) Both, sharing their code.
   - (b) A docs page with the markup only.
   - Why (a): a bar that fills without a render, and a value text in the page's
     language, are what people don't get by hand. (b) saves two entries in the
     library.
