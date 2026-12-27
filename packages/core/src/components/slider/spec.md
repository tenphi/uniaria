# Slider spec

Status: approved by @tenphi on 2026-12-06. Changed on 2026-12-08 (owner,
#362): any number of thumbs, through the indexed parts (Thumbs by index).

## Summary

A slider picks a number, or a range between two numbers, by moving a thumb
along a track: drag a thumb, press the track, or use the arrow keys. Each
thumb is a native `<input type="range">` that takes focus, inside an element
the consumer positions from a CSS variable. A range slider has two thumbs that
never cross. Cube UI Kit's Slider and RangeSlider are the model; they are
React Aria's `useSlider`, `useSliderThumb` and `useSliderState` with UI Kit's
field around them, so React Aria is the reference for most of the behavior.
UI SDK's slider adds what React Aria lacks: a commit event, read-only, a gap
between thumbs, Escape during a drag, and a press on two stacked thumbs.

Added on 2026-12-08 (owner, #362), catching up with UI SDK: **any number of
thumbs**. An array of three or more values renders one thumb per value
(Thumbs by index), as React Aria and UI SDK do. One thumb and a pair keep
their named parts, so nothing a consumer renders today changes; the indexed
parts render a pair too, for a slider whose count changes.

- **WAI-ARIA pattern:** [Slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/)
  and [Slider (Multi-Thumb)](https://www.w3.org/WAI/ARIA/apg/patterns/slider-multithumb/)
  (`references/aria-practices/content/patterns/slider/`,
  `slider-multithumb/`). Each thumb is a native range input rather than an
  element with `role="slider"` (Resolved questions 2).
- **Builds on:** Field (`ctx.use`) for the label, description, error and the
  form binding, as the other fields; `createDrag` for the thumbs and the track
  (React Aria's `useMove`), hover, focus-visible and the live announcer from
  `dom/`; `@internationalized/number` for the value text, as NumberField.
- **Owner:** none.
- **Custom element:** yes, `<uni-slider>`, hosting consumer markup.
- **For UniAria's own composites:** `api.follow()` tells a composer of every
  request and of where a gesture starts and ends, also while the number stays
  the same. ColorSlider needs it: a press on red with no color yet changes
  the color, not the number. It is internal.
- **Level:** a field (composition spec, Two levels): Field around the track
  and thumbs, with a form value. A field-less slider for composites (a color
  picker's channels) waits for a consumer, as NumberInput did.

Not part of Slider:

- **More than two thumbs.** UI Kit's RangeSlider throws above two; React
  Aria and UI SDK allow any number. Two named thumbs keep the parts typed and
  the markup free of keys (Resolved questions 1). Changed on 2026-12-08
  (owner, #362): any number, through the indexed parts (Thumbs by index;
  Resolved questions 1 and 5).
- **Which thumb moved, in the change details** (UI SDK's `details.thumb`).
  The details have one shape in every component (change details spec), and
  the value says it: a drag, a key, a track press or a screen reader moves
  one thumb, so one entry differs (owner, 2026-12-08, #362; Resolved
  questions 13).
- **Number boxes beside the thumbs.** Compose a NumberInput per thumb in
  your own layout, with `labelledBy` naming the slider's label and its value
  bound to the slider's, as React Aria Components binds a NumberField to a
  thumb's slot. Cube UI Kit has none in use.
- **Marks and their labels** (UI Kit's `gradation`). The consumer places
  them with the same arithmetic as the thumbs: `(value - min) / (max - min)`.
- **A fill from a value other than the minimum** (React Aria Components'
  `SliderFill` `offset`), **thumbs aligned to the track's edges** (UI SDK's
  `thumbAlignment: 'edge'`) and **disabling one thumb** (React Aria's
  `isDisabled` on `useSliderThumb`; UI SDK has none). Later additions; on
  2026-12-08 (owner, #362) disabling one thumb stayed out with any number
  of thumbs (Resolved questions 12).
- **Color sliders** (UI Kit's HueSlider). A Slider with `maxValue: 359`, a
  degree format and the consumer's gradient.
- **Looks.** Track, fill and thumb drawing, sizes, the value label's
  placement.

## Anatomy

| Part         | Element                                                   | Attributes UniAria owns                                                                                                                                                                                                                                                                                                                                                                                                | Notes                                                                                                                                                                                                                                                                                                             |
| ------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root         | any; usually `div`                                        | `role="group"`; as Field's control: `id` (unless it has one), `aria-labelledby`, `aria-describedby`; `--slider-start`, `--slider-end` and `--slider-position-<index>` (Styling tokens); state attributes                                                                                                                                                                                                               | The outermost element: holds the label, the output, the track, the description and the error. The group is what a screen reader names when focus enters a range slider.                                                                                                                                           |
| label        | `span` by default; any element through `labelElementType` | as Field's label: `id` (unless it has one), state attributes                                                                                                                                                                                                                                                                                                                                                           | No `for`, even on a `label`: VoiceOver on iOS lets `for` override the thumbs' names (React Aria, WebKit bug 172464). A press on it focuses the first thumb, since Safari doesn't focus a range input from its label.                                                                                              |
| output       | `output` by default                                       | `for` (the inputs' ids), `aria-live="off"`; **element-owned content**: the value text                                                                                                                                                                                                                                                                                                                                  | Optional. The formatted value, the range as "$20 – $80" (`formatRange`), or three and more values joined by " – " ("20 – 50 – 80", UI SDK; owner, 2026-12-08, #362; Resolved questions 14). The consumer leaves it empty; UniAria writes it in every adapter, as Select's value.                                  |
| track        | any; usually `div`                                        | `touch-action: none` inline (unless it has an inline value); state attributes                                                                                                                                                                                                                                                                                                                                          | The surface a press lands on. Its box sets the scale: the thumbs' positions are fractions of its length. The consumer gives it `position: relative`.                                                                                                                                                              |
| fill         | any; usually `div`                                        | state attributes                                                                                                                                                                                                                                                                                                                                                                                                       | Optional, inside the track: the filled part, placed by the consumer from `--slider-start` and `--slider-end`.                                                                                                                                                                                                     |
| thumb        | any; usually `div`                                        | `--slider-position`; `touch-action: none` inline; state attributes                                                                                                                                                                                                                                                                                                                                                     | The first thumb (index 0). Inside the track. The consumer positions it from `--slider-position` (`left` or `bottom`) and centers it.                                                                                                                                                                              |
| input        | `input type="range"`                                      | `type="range"`, `id` (unless it has one), `min` and `max` (its own bounds: a neighbour thumb bounds it), `step`, `name`, `disabled`, `aria-orientation`, `aria-valuetext`, `aria-label` (a thumb with a name of its own), `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`, `aria-readonly`, the `value` property; the inline styles that lay it invisibly over the thumb (Resolved questions 3) | Inside the thumb. It takes focus and the keys, submits the value, and lets a phone's screen reader adjust the value with its own gestures. The consumer owns `form`.                                                                                                                                              |
| endThumb     | any; usually `div`                                        | as `thumb`                                                                                                                                                                                                                                                                                                                                                                                                             | The second thumb (index 1): a range's end. Only with an array value.                                                                                                                                                                                                                                              |
| endInput     | `input type="range"`                                      | as `input`                                                                                                                                                                                                                                                                                                                                                                                                             | Inside `endThumb`.                                                                                                                                                                                                                                                                                                |
| indexedThumb | any; usually `div`                                        | as `thumb`                                                                                                                                                                                                                                                                                                                                                                                                             | An item part keyed by the thumb's index, `"0"` to one less than the count: `getItemProps('indexedThumb', '2')`, `data-key="2"`. Renders any number of thumbs, a pair or one included, in place of `thumb` and `endThumb` (Thumbs by index). A key with no value is left alone. Added on 2026-12-08 (owner, #362). |
| indexedInput | `input type="range"`                                      | as `input`; its `id` is `input`'s for key `"0"`, `endInput`'s for `"1"`, and one made from the slider's id and the key above that                                                                                                                                                                                                                                                                                      | Inside its `indexedThumb`, with the same key. Never keeps an id of the consumer's, as every item part (root AGENTS.md → DOM, lifecycle and SSR). Added on 2026-12-08 (owner, #362).                                                                                                                               |
| description  | any                                                       | as Field's                                                                                                                                                                                                                                                                                                                                                                                                             | Optional. Linked to the group and to each input.                                                                                                                                                                                                                                                                  |
| error        | any                                                       | as Field's                                                                                                                                                                                                                                                                                                                                                                                                             | Optional. Hidden until `isInvalid`, linked as the description.                                                                                                                                                                                                                                                    |
| errorText    | any, inside `error`                                       | as Field's: **element-owned** in a Form                                                                                                                                                                                                                                                                                                                                                                                | Optional.                                                                                                                                                                                                                                                                                                         |

State attributes on every part: `data-disabled`, `data-readonly`,
`data-invalid`, `data-required`, `data-orientation`, `data-dragging` (a thumb
is being dragged), `data-focus-within` and `data-focus-visible`. On a thumb
and its input, those of the thumb: `data-dragging`, `data-hovered`,
`data-focused` and `data-focus-visible`.

A part keeps an `id` the consumer gives its element, and every reference to it
follows (root AGENTS.md → DOM, lifecycle and SSR).

### Thumbs by index

Added on 2026-12-08 (owner, #362; Resolved questions 5 and 6). Thumb `i`
shows `value[i]`, and two sets of parts render it:

- **Named parts**, for one thumb and a pair, as before: `thumb` and `input`
  are thumb 0, `endThumb` and `endInput` thumb 1. Typed, with no keys in the
  markup.
- **Indexed parts**, for any number: `indexedThumb` and `indexedInput`, item
  parts keyed by the thumb's index as a string (`"0"`, `"1"`, `"2"`, …), one
  pair per value. The consumer renders them from the value's length, which
  only its props change, never an interaction.

A thumb takes the named part's element when one is attached, else its
indexed part's. Render one set or the other, not both. Both give a thumb
the same props and the same input id, so the output's `for` and the names
stay right whichever is rendered, server HTML included. A value of three or
more rendered with the named parts shows only its first two thumbs.

Everything else is per thumb, whichever part renders it: its bounds (its
neighbours, less the gap), its position, its state attributes, its name,
focus, hover and the drag. An indexed part whose key has no value (a
fourth thumb rendered for three values) is left alone, as Splitter leaves a
panel with no key alone.

## Props

| Prop                                                       | Type                                      | Default                                                | Bindable | Change event  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------ | -------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value                                                      | `number \| readonly number[]`             | `minValue`                                             | yes      | `valueChange` | A number for one thumb; an array for one thumb per entry: a pair for a range, or more (owner, 2026-12-08, #362). Reported in the shape it came in. Kept on the step and between the bounds, an array sorted with neighbours at least the gap apart where there is room; a value from props that isn't is shown as it would be kept, and not reported. An array of one is one thumb, still reported as an array; an empty array is one thumb at the minimum (Resolved questions 7). |
| minValue                                                   | `number`                                  | `0`                                                    | no       | —             |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| maxValue                                                   | `number`                                  | `100`                                                  | no       | —             |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| step                                                       | `number`                                  | `1`                                                    | no       | —             | Values sit on `minValue + n × step`.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| pageStep                                                   | `number`                                  | a tenth of the range, on the step, and at least `step` | no       | —             | Page Up, Page Down and Shift with an arrow. NumberField's name; React Aria's `pageSize` default, UI SDK's `largeStep`.                                                                                                                                                                                                                                                                                                                                                             |
| minStepsBetweenThumbs                                      | `number`                                  | `0`                                                    | no       | —             | The gap neighbouring thumbs keep, in steps (UI SDK). With 0 the thumbs may meet but not cross.                                                                                                                                                                                                                                                                                                                                                                                     |
| orientation                                                | `'horizontal' \| 'vertical'`              | `'horizontal'`                                         | no       | —             | Vertical runs from the bottom (minimum) to the top. Horizontal runs from the start: right to left in a right-to-left page.                                                                                                                                                                                                                                                                                                                                                         |
| formatOptions                                              | `Intl.NumberFormatOptions`                | `{}`                                                   | no       | —             | The value text: `aria-valuetext` and the output. A step with decimals shows at least as many (UI SDK).                                                                                                                                                                                                                                                                                                                                                                             |
| getValueText                                               | `(value, { formatted, index }) => string` | the formatted value                                    | no       | —             | A text of the consumer's for each thumb and for the output, as Progress's and Rating's (coordinating session, delegated by @tenphi on 2026-12-25; ColorPicker spec, step 0).                                                                                                                                                                                                                                                                                                       |
| locale                                                     | `string \| undefined`                     | the page's                                             | no       | —             | As NumberField's.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| startThumbLabel                                            | `string \| undefined`                     | "Minimum"                                              | no       | —             | A pair's first thumb is named this, then the label: "Minimum Price". English default, as UI Kit's. `thumbLabels` wins.                                                                                                                                                                                                                                                                                                                                                             |
| endThumbLabel                                              | `string \| undefined`                     | "Maximum"                                              | no       | —             | A pair's second thumb's.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| thumbLabels                                                | `readonly string[] \| undefined`          | —                                                      | no       | —             | Each thumb's name, by index, then the label: "Low Levels". Wins over `startThumbLabel` and `endThumbLabel`; a thumb without an entry (or with an empty one) is named by them in a pair, else by the label alone. JSON in the attribute: `thumb-labels='["Low", "Medium", "High"]'`. Added on 2026-12-08 (owner, #362; Resolved questions 8).                                                                                                                                       |
| isDisabled                                                 | `boolean`                                 | `false`                                                | no       | —             | Field's: a disabled form disables it too. Ends a drag.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| isReadOnly                                                 | `boolean`                                 | `false`                                                | no       | —             | Focusable and submitted, but nothing moves it (UI SDK). Ends a drag.                                                                                                                                                                                                                                                                                                                                                                                                               |
| isRequired, isInvalid, validate, name, labelElementType, … |                                           |                                                        |          |               | Field's, as on every field. `name` goes on each input, so the form gets one value per thumb.                                                                                                                                                                                                                                                                                                                                                                                       |

## Events

| Event       | Detail                            | When                                                                                                                                                                                                                                                |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| valueChange | the value, and its change details | Every change: each step of a drag, each key, a track press, a screen reader's adjustment, a form reset, an action.                                                                                                                                  |
| valueCommit | the value, and its change details | Once the change is done: a drag ends, a key is released (a held key commits once), a track press is released, a screen reader adjusts it, an action. Not for a reset (UI SDK). An owner that answers late can get two (An owner that answers late). |

The change details' reasons (change details spec): `drag` for a thumb drag,
`press` for a track press and the drag that follows it, `step` for a key,
`input` for a phone screen reader's adjustment, `reset` and `action`. A
canceled drag (Escape) reports the value it started from, with `drag`, as it was
given: also one off its step (#640).

**While an answer is missing** (#699; decided by the coordinating session,
delegated by @tenphi on 2026-12-24), what was asked for counts for one second:

- **Escape** goes back to the last value asked for before the drag's first change: the
  person took back the drag, and not the key before it. Later it goes back to what shows.
- **A thumb leaves the others** where they were asked to go. The second counts from the
  last change of each. It ends earlier once the owner answers that change, with the number
  or with any other, when focus leaves the slider and on a reset. In a drag, an answer to
  one step leaves the later ones waiting.
- **Only a second,** since an owner that refuses in silence looks like one that is late:
  asked again for the value it refused, it would refuse the drag's end or the other
  thumb's change with it. For that second it still can.

An owner that answers late still hears of a change back to the value it holds,
since the change before it is on its way (#646). It hears of it once, so an owner
that refuses isn't asked again and again. A value that it holds and that nothing waits
for isn't reported at all.

A key counts from the value the slider shows. So with a late owner, Arrow Right and then
Arrow Left can end one step off: an owner that refuses would else hear numbers that
nobody sees (coordinating session, delegated by @tenphi on 2026-12-25).

**An owner that answers late** (#671; decided by the coordinating session,
delegated by @tenphi on 2026-12-24). At the end of a gesture, an owner that is
late looks like one that keeps a limit of its own. So:

1. **At its end** a gesture commits the value it has reached, if that isn't the one
   committed last.
2. **Once the owner sets the last value asked for,** that one is committed,
   unless it was already, with the details of the gesture's end.
3. **Nothing more** when the owner sets another value first, or never answers.
4. **A change that ends at once** (a screen reader's, an action) ends before its owner
   can answer. So what the owner sets in the next 100 ms is what it has reached: that is
   committed, also where the owner keeps a limit. A drag to the same place does too. A
   value that the owner sets for another reason in that time counts as the answer too:
   it is what shows.
5. **After a form's reset** the next change is committed, also one back to the value
   committed last: the owner may have stored the reset's value. The reset itself commits
   nothing, nor does a drag that ends at its value (#716).

A late owner can get two commits, and the last is the right one. The next change
drops a commit that waits; a press that asks for nothing doesn't. Escape commits
nothing of its own drag. The value it goes back to may still wait for its answer, and
is committed then. An owner that
is late and also limits the value may end past the last commit: nothing tells
the slider that no more will come.

`valueCommit` is React Aria's `onChangeEnd` and UI SDK's `onValueCommit`. It
is what a consumer that saves or fetches listens to (Resolved questions 4).
It carries the change's details too, as `valueChange` does, through
`event({ hasDetails: true })`: the reason of the change that ended
(`drag`, `press`, `step`, `input` or `action`).

With more thumbs, both events report the whole array, as with a pair. The
details don't say which thumb moved (Not part of Slider).

## Public state

| Field        | Type                          | Meaning                                                                                         |
| ------------ | ----------------------------- | ----------------------------------------------------------------------------------------------- |
| value        | `number \| readonly number[]` | The kept value, in its shape.                                                                   |
| isDragging   | `boolean`                     | A thumb is being dragged, by the pointer or a held key.                                         |
| focusedThumb | `number \| null`              | The index of the thumb whose input has focus (`0 \| 1 \| null` before 2026-12-08, owner, #362). |
| isDisabled   | `boolean`                     | Field's.                                                                                        |
| isReadOnly   | `boolean`                     |                                                                                                 |
| isRequired   | `boolean`                     |                                                                                                 |
| isInvalid    | `boolean`                     | Field's.                                                                                        |
| isErrorShown | `boolean`                     | Field's.                                                                                        |

## Keyboard

On a thumb's input:

| Key                    | Behavior                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Right Arrow, Up Arrow  | One `step` up. In a right-to-left page, Right goes down and Left up on a horizontal slider. |
| Left Arrow, Down Arrow | One `step` down. Every arrow works in either orientation (React Aria, UI SDK).              |
| Shift with an arrow    | `pageStep` (React Aria, UI SDK).                                                            |
| Page Up, Page Down     | `pageStep` up or down.                                                                      |
| Home, End              | The thumb's own bounds: its neighbours, less the gap, bound it.                             |
| Escape                 | During a pointer drag: puts the value back where the drag started (UI SDK).                 |

A key is prevented, so the native range doesn't step too. A held key repeats
and commits once, on release, when focus leaves, when a press of the
pointer takes over or when the slider stops (settled in #266). Read-only:
the key is prevented and nothing moves. Thumbs never cross or push: each
stops at its neighbour (Resolved questions 15). The tab order follows the
markup, whatever the values (APG): thumb, then end thumb, or the indexed
thumbs as rendered.

## ARIA and state attributes per state

| State                                                            | Part             | Attributes                                                                                             |
| ---------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------ |
| one thumb                                                        | input            | `aria-labelledby` the label; `min`, `max` the slider's. With a `thumbLabels` entry, named as below.    |
| a thumb with a name: a pair's, or one with a `thumbLabels` entry | its input        | `aria-label` the thumb's name, `aria-labelledby` itself and the label                                  |
| two or more thumbs                                               | each input       | `min` and `max` its own bounds: its neighbours, less the gap                                           |
| three or more thumbs, one without a `thumbLabels` entry          | its input        | `aria-labelledby` the label alone, as one thumb's; UniAria warns in development (Resolved questions 8) |
| any value                                                        | input            | `aria-valuetext` the formatted value; the `value` property                                             |
| vertical                                                         | input            | `aria-orientation="vertical"`; `data-orientation="vertical"` on every part                             |
| disabled                                                         | input            | `disabled`; `data-disabled` on every part                                                              |
| read-only                                                        | input            | `aria-readonly="true"` (a native range ignores `readonly`); `data-readonly`                            |
| required                                                         | input            | `aria-required="true"`; `data-required`                                                                |
| invalid                                                          | input            | `aria-invalid="true"`, `aria-describedby` with the error; `data-invalid`                               |
| dragging a thumb                                                 | thumb, its input | `data-dragging`; on every other part too, so the track can show it                                     |

The binder writes an input's `min` and `max` before its `value`: a native
range clamps a value to the bounds it had (UI SDK).

## Focus

- A press on a thumb focuses its input, without a focus ring and without
  scrolling.
- A press on the track focuses the thumb it moves (React Aria; the APG's
  multi-thumb example doesn't, its single-thumb ones do).
- A press on the label focuses the first thumb, with a focus ring, as a
  keyboard user expects from a label.
- `focus()` on the custom element is the browser's own: the element factory
  never overrides `HTMLElement`'s methods, so focus the first thumb itself
  (`el.querySelector('[data-element="Thumb"]').focus()`), as UI Kit's ref
  does (found while building, 2026-12-06).

## Pointer and touch

Through `createDrag`, which captures the pointer, so a drag goes on outside
the slider and the window:

- **A press on a thumb** drags it. The thumb keeps its offset from the
  pointer, so it doesn't jump to it (React Aria, UI SDK).
- **A press on the track** moves the nearest thumb to the pressed value at
  once, and keeps dragging it (React Aria). With two or more thumbs, the
  nearest is by the unsnapped distance (UI SDK).
- **A press on stacked thumbs** (equal values, two or more) waits for the
  first move: toward the maximum it takes the last of the stack, toward the
  minimum the first, so stacked thumbs can always be pulled apart (UI SDK).
  A press on the track beside them picks by side: below the value the first
  of the stack, above it the last (React Aria; Resolved questions 9).
- Only the main button of a mouse, or one touch or pen, starts a drag. A
  second finger is ignored.
- The track and the thumbs get `touch-action: none` inline, so a touch drags
  instead of scrolling.
- Disabling it or making it read-only during a drag ends the drag, as
  finished.
- The track has an empty `click` listener: WebKit sends a tap on an element
  that ignores clicks to a nearby clickable one (UI SDK).
- **A phone's screen reader** adjusts an input with its own gestures (swipe
  up or down on VoiceOver and TalkBack). The input's `input` event sets the
  value with the reason `input` and commits at once (UI SDK; React Aria never
  sends its `onChangeEnd` here).

## Forms

- Each input carries `name`, so the form gets one value per thumb:
  `formData.getAll(name)` is `['20', '80']` for a range and
  `['20', '50', '80']` for three thumbs (React Aria; Resolved questions 10).
  Without a `name`, nothing is submitted.
- In a Form, Field binds the value by `name`: a number, or an array.
  Without a default, the form holds the minimum, which is what the slider
  shows, so a required slider nobody moved isn't empty. A value it was given
  stays as given, though the slider shows it on the step and between the
  bounds: submitting a record changes nothing in it that nobody touched.
- A form reset puts back `defaultValue`, or without one the value it mounted
  with, as every field (root AGENTS.md → Controlled and uncontrolled values).
  It reports `valueChange` with `reset`, and no `valueCommit`. While an owner
  hasn't answered it, the next change counts from the reset's value (#716).
- An input moved before hydration or upgrade, in the server's HTML, keeps its
  value: it is one adjustment, reported once with the reason `input` and
  committed at once (#518). One that the browser puts back after Back, once the
  slider has started, is the same (#583).

## Styling tokens

| Token                                                                                  | On                    | Meaning                                                                                                                                                                             |
| -------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--slider-position`                                                                    | each thumb            | Where the thumb sits, as a percentage of the track: `0%` at the minimum, `100%` at the maximum. Position the thumb with `left` (horizontal; `right` in RTL) or `bottom` (vertical). |
| `--slider-start`                                                                       | root                  | Where the fill starts: `0%` with one thumb, else the first thumb's position.                                                                                                        |
| `--slider-end`                                                                         | root                  | Where the fill ends: the last thumb's position.                                                                                                                                     |
| `--slider-position-<index>`                                                            | root                  | Each thumb's position by its index (`--slider-position-0`, `--slider-position-1`, …), at any count, so a style can place a segment between two thumbs (Resolved questions 11).      |
| `data-orientation`                                                                     | every part            | `horizontal` or `vertical`.                                                                                                                                                         |
| `data-dragging`                                                                        | every part; a thumb   | A drag is on; on a thumb, that thumb is dragged. Raise a dragged thumb above the others with `z-index`.                                                                             |
| `data-hovered`, `data-focused`, `data-focus-visible`                                   | a thumb and its input | The thumb's.                                                                                                                                                                        |
| `data-disabled`, `data-readonly`, `data-invalid`, `data-required`, `data-focus-within` | every part            | As on every field.                                                                                                                                                                  |
| `value`, `isDragging`, `focusedThumb`                                                  | public state          | For content that changes with the value (a label inside the thumb).                                                                                                                 |

The binder writes the variables straight to the elements, so a drag renders
nothing in React or Vue. UniAria writes three inline styles a behavior
needs: `touch-action: none` on the track and the thumbs, and the input's
invisible overlay (Resolved questions 3).

## Expected spoken output

As the virtual screen reader reads it in Chromium, browsing:

| What is read                                                                                | Phrase                                                                                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| one thumb, "Volume", 50 of 0–100                                                            | `slider, Volume, orientated horizontally, max value 100, min value 0, current value 50`          |
| a range's first thumb, "Price", $20                                                         | `slider, Minimum Price, orientated horizontally, max value 80, min value 0, current value $20`   |
| a range's second thumb, $80                                                                 | `slider, Maximum Price, orientated horizontally, max value 100, min value 20, current value $80` |
| the group of a range                                                                        | `group, Price`                                                                                   |
| the output                                                                                  | `status`, then `$20 – $80`                                                                       |
| three thumbs, "Levels" with `thumbLabels` `Low`, `Medium`, `High`, at 20, 50, 80: the first | `slider, Low Levels, orientated horizontally, max value 50, min value 0, current value 20`       |
| …the second                                                                                 | `slider, Medium Levels, orientated horizontally, max value 80, min value 20, current value 50`   |
| three thumbs without `thumbLabels`: the second                                              | `slider, Levels, orientated horizontally, max value 80, min value 20, current value 50`          |
| the output of three thumbs                                                                  | `status`, then `20 – 50 – 80`                                                                    |
| read-only                                                                                   | `…, min value 0, read only, current value 50`                                                    |
| disabled, vertical                                                                          | `slider, Volume, …, orientated vertically, …, disabled`                                          |

A thumb's bounds are its neighbours' values: the input's own bounds, as
React Aria has them.

## Adapter surface

```tsx
// React: a price range
const price = useSlider({
  defaultValue: [20, 80],
  formatOptions: { style: 'currency', currency: 'USD' },
  name: 'price',
  onValueCommit: (value) => search({ price: value }),
});
return (
  <div {...price.parts.root}>
    <span {...price.parts.label}>Price</span>
    <output {...price.parts.output} />
    <div {...price.parts.track}>
      <div {...price.parts.fill} />
      <div {...price.parts.thumb}>
        <input {...price.parts.input} />
      </div>
      <div {...price.parts.endThumb}>
        <input {...price.parts.endInput} />
      </div>
    </div>
  </div>
);
```

```html
<!-- Custom elements -->
<uni-slider default-value="50" name="volume">
  <span data-element="Label">Volume</span>
  <output data-element="Output"></output>
  <div data-element="Track">
    <div data-element="Fill"></div>
    <div data-element="Thumb"><input data-element="Input" type="range" /></div>
  </div>
</uni-slider>
```

```css
[data-uni='slider'] [data-element='Track'] {
  position: relative;
  height: 4px;
}
[data-uni='slider'] [data-element='Fill'] {
  position: absolute;
  inset-block: 0;
  inset-inline-start: var(--slider-start);
  inset-inline-end: calc(100% - var(--slider-end));
}
[data-uni='slider'] [data-element='Thumb'] {
  position: absolute;
  inset-inline-start: var(--slider-position);
  translate: -50% -50%;
  top: 50%;
}
```

```tsx
// React: any number of thumbs, by index
const levels = useSlider({
  defaultValue: [20, 50, 80],
  thumbLabels: ['Low', 'Medium', 'High'],
  name: 'levels',
});
return (
  <div {...levels.parts.root}>
    <span {...levels.parts.label}>Levels</span>
    <div {...levels.parts.track}>
      {['0', '1', '2'].map((key) => (
        <div key={key} {...levels.getItemProps('indexedThumb', key)}>
          <input {...levels.getItemProps('indexedInput', key)} />
        </div>
      ))}
    </div>
  </div>
);
```

```html
<!-- Custom elements: three thumbs -->
<uni-slider default-value="[20, 50, 80]" name="levels">
  <span data-element="Label">Levels</span>
  <div data-element="Track">
    <div data-element="IndexedThumb" data-key="0">
      <input data-element="IndexedInput" data-key="0" type="range" />
    </div>
    <div data-element="IndexedThumb" data-key="1">
      <input data-element="IndexedInput" data-key="1" type="range" />
    </div>
    <div data-element="IndexedThumb" data-key="2">
      <input data-element="IndexedInput" data-key="2" type="range" />
    </div>
  </div>
</uni-slider>
```

```css
/* The segment between the first two thumbs */
[data-uni='slider'] .segment {
  position: absolute;
  inset-inline-start: var(--slider-position-0);
  inset-inline-end: calc(100% - var(--slider-position-1));
}
```

An array's attribute is JSON: `default-value="[20, 80]"`. The element reads
no value from its markup.

## Agent bridge

Kind `slider`, as UI SDK's. State: `value` (a number or an array), `min`,
`max`, `step`. Action `setValue`: a number, or a list of one number per
thumb (UI SDK's "a list of 3 numbers, one for each thumb"); a list of
another length is refused. A value out of range is refused,
not clamped; one between steps lands on the step, and the result says so
(UI SDK: "took 3, not 2.5: it moves in steps of 1"). It commits once, with
`action`.

## Mapping from Cube UI Kit

| UI Kit                                                     | UniAria                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `Slider` (`value: number`)                                 | Slider with a number                                                             |
| `RangeSlider` (`value: [number, number]`)                  | Slider with a pair                                                               |
| RangeSlider's error above two thumbs                       | Any number, through the indexed parts                                            |
| `onChange`, `onChangeEnd`                                  | `valueChange`, `valueCommit`                                                     |
| `formatOptions`, `getValueLabel`                           | `formatOptions`; a custom label is the consumer's content beside an empty output |
| `showValueLabel` (on by default)                           | The `output` part, rendered or not                                               |
| The value label's reserved width                           | The consumer's CSS (`min-width` in `ch`)                                         |
| A sign on every value when the range crosses zero          | `formatOptions: { signDisplay: 'exceptZero' }`                                   |
| `gradation`                                                | The consumer's marks                                                             |
| "Minimum" and "Maximum" thumb names, hard-coded            | `startThumbLabel`, `endThumbLabel`, with those defaults                          |
| The thumb that can still move sits on top when stacked     | Not needed: a press on stacked thumbs waits for the first move                   |
| Cube's Field (label, description, message, label position) | Field's parts; the label's position is the consumer's layout                     |
| `HueSlider`                                                | A Slider with `maxValue: 359` and a degree format                                |

## Differences from React Aria, UI SDK and the APG

| Where                     | React Aria                                               | UI SDK                                    | APG                              | UniAria                                                                  | Why                                                                                                                                     |
| ------------------------- | -------------------------------------------------------- | ----------------------------------------- | -------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| The thumb's element       | A hidden native range                                    | A native range with `role="slider"`       | `role="slider"` on the thumb     | A native range                                                           | Phones' screen readers adjust it; it submits; the APG warns touch AT may not operate a role (Resolved questions 2)                      |
| Commit                    | `onChangeEnd`; none for a screen reader's adjustment     | `onValueCommit`, also on an adjustment    | —                                | `valueCommit`, as UI SDK's                                               | A consumer that saves needs it every time                                                                                               |
| A held key                | Commits on every repeat                                  | Commits once                              | —                                | Once                                                                     | One save per gesture                                                                                                                    |
| Escape during a drag      | —                                                        | Puts the value back                       | —                                | Puts it back                                                             | A drag can be undone before it lands                                                                                                    |
| Read-only                 | —                                                        | Yes                                       | —                                | Yes                                                                      | As every UniAria field                                                                                                                  |
| Gap between thumbs        | —                                                        | `minStepsBetweenThumbs`                   | —                                | Yes                                                                      | A range that can't be empty                                                                                                             |
| Stacked thumbs            | Nearest; a tie goes to the later                         | The first move's direction picks          | —                                | UI SDK's                                                                 | Thumbs at a bound can always be separated                                                                                               |
| More than two thumbs      | Yes                                                      | Yes                                       | Two in the example               | Yes, through the indexed parts; one and two keep the named parts         | Typed parts for the common case, any number when needed (Resolved questions 1, 5)                                                       |
| Form value of many thumbs | One input per thumb, one name                            | One hidden input, values joined by "/"    | —                                | One input per thumb, one name                                            | `getAll()` reads numbers; nothing to split (Resolved questions 10)                                                                      |
| A thumb's name            | The consumer's `aria-label` on each thumb                | The consumer's `aria-label` on each thumb | `aria-label` on each thumb       | `thumbLabels` by index; `startThumbLabel` and `endThumbLabel` for a pair | UniAria writes the input's naming, joining the thumb's name to the label as a pair's; an array fits an attribute (Resolved questions 8) |
| Output of three or more   | The locale's unit list (`Intl.ListFormat`: "20, 50, 80") | Joined by " – "                           | —                                | Joined by " – "                                                          | Reads as a pair's `formatRange` does (Resolved questions 14)                                                                            |
| Which thumb moved         | Per thumb hooks                                          | `details.thumb`                           | —                                | Not reported                                                             | Details keep one shape (Resolved questions 13)                                                                                          |
| Disabling one thumb       | `isDisabled` per thumb                                   | —                                         | —                                | No                                                                       | Waits for a consumer (Resolved questions 12)                                                                                            |
| `aria-valuetext`          | Always                                                   | Always                                    | Only when the number isn't clear | Always                                                                   | Units and currency need it; a plain number reads the same                                                                               |
| A track press focuses     | The thumb                                                | The thumb                                 | Not in the multi-thumb example   | The thumb                                                                | Keys work right after                                                                                                                   |

## Deviations from the WAI-ARIA pattern

- **A native range input instead of `role="slider"` on the thumb.** Its
  implicit role is `slider`, with `aria-valuenow`, `aria-valuemin` and
  `aria-valuemax` from `value`, `min` and `max`, so it exposes what the
  pattern asks. The APG notes that touch assistive technology may not
  operate a `role="slider"` element.
- **Shift with an arrow takes a page step**, as React Aria and UI SDK do.
- **A named thumb's name is the thumb's label and the slider's** ("Minimum
  Price", "Low Levels"), in a labelled group, where the APG's example gives
  each thumb a whole `aria-label` and has no group.

## Changes outside this spec

- **Change details:** `press` and `input` gain the slider's meanings in the
  reasons table.
- **Agent bridge spec:** a `slider` row in the Components table; its value
  is an array of any length since 2026-12-08 (owner, #362).
- **Form spec:** a Slider row in Fields in a form (owner, 2026-12-08, #362):
  a number or an array, submitted through each input.
- **`dom/`:** none expected. `createDrag` already captures the pointer, ends
  on Escape and a disabled part, and prevents the click after a drag.

## Resolved questions

Decided by @tenphi on 2026-12-06, each as recommended.

1. **One component, two named thumbs.** (a) One `slider` taking a number or a
   pair, with `thumb`, `input`, `endThumb` and `endInput` parts: typed parts,
   no keys in the markup, at most two thumbs. (b) Thumbs as item parts keyed
   by index (`getItemProps('thumb', '0')`, `data-key="0"`), any number, as
   React Aria and UI SDK. (c) Two definitions, `slider` and `rangeSlider`,
   as UI Kit. Decided: (a). Changed on 2026-12-08 (owner, #362): the named
   parts stay for one thumb and a pair, and indexed item parts render any
   number (Resolved questions 5).
2. **The thumb's element.** (a) A native `<input type="range">` inside the
   thumb, as React Aria and UI SDK (without UI SDK's redundant
   `role="slider"`). (b) `role="slider"` on the thumb itself, as the APG,
   with a hidden input for the form. Decided: (a), for phones'
   screen readers and native submission.
3. **The input's inline styles.** The input must take focus and the keys but
   not the pointer, and be invisible over the thumb, or it breaks the
   slider. (a) UniAria writes them inline, yielding to the consumer's inline
   values: `position: absolute; inset: 0; width: 100%; height: 100%;
margin: 0; opacity: 0; pointer-events: none` (UI SDK sizes it to the
   thumb, so a screen reader's focus ring matches the thumb). (b) The
   consumer hides it, as Radio's input. Decided: (a), as "CSS only
   where a behavior can't work without it". They are the input's
   `baseStyle`, so the consumer's win under any name (`left`,
   `inset-inline-start`) and side by side (#616).
4. **`valueCommit`.** (a) A second event, as UI SDK's `onValueCommit` and
   React Aria's `onChangeEnd`. (b) Only `valueChange`, with the details
   telling a drag's last report apart. Decided: (a): UI Kit's
   consumers use `onChangeEnd`.

Decided on 2026-12-08 (owner, #362), catching Slider up with UI SDK's
any number of thumbs. Each keeps what a consumer renders today working.

5. **More than two thumbs.** (a) Keep the named parts for one thumb and a
   pair, and add item parts keyed by index for any number. (b) Replace the
   named parts with indexed ones, Resolved questions 1's option (b): one
   model, but every range's markup changes and gains keys. (c) A third and
   fourth named part: a limit again, only higher. Decided: (a). Nothing a
   consumer renders today changes, a pair stays typed, and a slider whose
   count changes renders the indexed parts. The cost is two parts per
   thumb, which the binder settles by taking the named part's element
   first (Thumbs by index).
6. **The indexed parts.** `indexedThumb` and `indexedInput`, since one name
   can't be both a part and an item part, keyed by the thumb's index as a
   string (`"0"`), as React Aria Components and UI SDK tell their thumbs
   apart. Keys of the consumer's own, as Splitter's panels, were the other
   option; but the value is an array without keys, and thumbs never cross,
   so an index always names the same thumb. Inputs `"0"` and `"1"` share the
   named inputs' ids, so the output's `for`, the server HTML and a test
   that finds an input by id don't depend on the set rendered.
7. **The value's shape.** `number | readonly number[]`, the array's length
   being the number of thumbs. An array of one, a pair before (`[x, x]`),
   is now one thumb, still reported as an array, as in React Aria and UI
   SDK: a consumer that builds the array from data gets back what it gave.
   An empty array is one thumb at the minimum, reported as an array of
   one: React Aria and UI SDK render no thumb, which leaves a field nothing
   to operate.
8. **A thumb's name.** (a) `thumbLabels`, an array by index, JSON in the
   `thumb-labels` attribute. (b) A `getThumbLabel(index)` function, which an
   element could only take as a property. (c) The consumer's `aria-label`
   on each input, as React Aria and UI SDK; but UniAria writes the input's
   naming, and the `aria-labelledby` that names it after the slider's
   label would hide an `aria-label` it doesn't point at. Decided: (a). It
   wins over `startThumbLabel` and `endThumbLabel`, which still name a
   pair, "Minimum" and "Maximum" by default. Three or more thumbs without
   names read the slider's label alone, all alike, so UniAria warns in
   development.
9. **Stacked thumbs among more than two.** UI SDK's rule, which already
   covers any number: a press on the stack waits for the first move, which
   takes the last of the stack toward the maximum and the first toward the
   minimum, the only ones that can move that way; a press beside the stack
   takes the one on its side. Stacked thumbs can always be pulled apart,
   at a bound or between two others.
10. **The form value.** (a) One input per thumb, all under the slider's
    `name`, as a pair submits today and as React Aria does. (b) One hidden
    input with the values joined by "/", as UI SDK. Decided: (a):
    `formData.getAll(name)` reads one number per thumb with nothing to
    split, and a native post needs no hidden input. In a Form, the field
    hands a number or an array (the Form spec's Fields in a form).
11. **Positions by index.** `--slider-position-<index>` on the root for
    every thumb, at any count. It inherits to every part, so a segment
    between two thumbs, or a fill between any of them, is placed from it
    without a part of its own. `--slider-start` and `--slider-end` stay,
    as the first and last thumbs' positions, and each thumb keeps
    `--slider-position`. A `segment` item part was the other option: a
    part with no behavior.
12. **Disabling one thumb** stays out. UI SDK has none; React Aria's
    `isDisabled` per thumb needs a disabled state per index in the props,
    a press on the track that skips disabled thumbs, and Tab order that
    skips their inputs. It waits for a consumer.
13. **The thumb in the change details** stays out. The details have one
    shape in every component (change details spec), so a `thumb` field is
    a change to that contract. One gesture moves one thumb, so the array's
    one changed entry names it.
14. **The output of three or more** joins the formatted values with " – ",
    as UI SDK, rather than React Aria's unit list ("20, 50, 80"), so it
    reads as a pair's `formatRange` ("20 – 80"), which stays for two.
15. **Thumbs never cross**, at any count: each stops at its neighbour, less
    the gap, and never pushes it, as React Aria and UI SDK. A thumb keeps
    its meaning ("Low") and its focus.
