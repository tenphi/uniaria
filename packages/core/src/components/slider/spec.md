# Slider spec

Status: approved by @tenphi on 2026-12-06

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
- **Level:** a field (composition spec, Two levels): Field around the track
  and thumbs, with a form value. A field-less slider for composites (a color
  picker's channels) waits for a consumer, as NumberInput did.

Not part of Slider:

- **More than two thumbs.** UI Kit's RangeSlider throws above two; React
  Aria and UI SDK allow any number. Two named thumbs keep the parts typed and
  the markup free of keys (Resolved questions 1).
- **Number boxes beside the thumbs.** Compose a NumberInput per thumb in
  your own layout, with `labelledBy` naming the slider's label and its value
  bound to the slider's, as React Aria Components binds a NumberField to a
  thumb's slot. Cube UI Kit has none in use.
- **Marks and their labels** (UI Kit's `gradation`). The consumer places
  them with the same arithmetic as the thumbs: `(value - min) / (max - min)`.
- **A fill from a value other than the minimum** (React Aria Components'
  `SliderFill` `offset`), **thumbs aligned to the track's edges** (UI SDK's
  `thumbAlignment: 'edge'`) and **disabling one thumb.** Later additions.
- **Color sliders** (UI Kit's HueSlider). A Slider with `maxValue: 359`, a
  degree format and the consumer's gradient.
- **Looks.** Track, fill and thumb drawing, sizes, the value label's
  placement.

## Anatomy

| Part        | Element                                                   | Attributes UniAria owns                                                                                                                                                                                                                                                                                                                                                                            | Notes                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root        | any; usually `div`                                        | `role="group"`; as Field's control: `id` (unless it has one), `aria-labelledby`, `aria-describedby`; `--slider-start` and `--slider-end` (Styling tokens); state attributes                                                                                                                                                                                                                        | The outermost element: holds the label, the output, the track, the description and the error. The group is what a screen reader names when focus enters a range slider.                                              |
| label       | `span` by default; any element through `labelElementType` | as Field's label: `id` (unless it has one), state attributes                                                                                                                                                                                                                                                                                                                                       | No `for`, even on a `label`: VoiceOver on iOS lets `for` override the thumbs' names (React Aria, WebKit bug 172464). A press on it focuses the first thumb, since Safari doesn't focus a range input from its label. |
| output      | `output` by default                                       | `for` (the inputs' ids), `aria-live="off"`; **element-owned content**: the value text                                                                                                                                                                                                                                                                                                              | Optional. The formatted value, or the range as "$20 – $80" (`formatRange`). The consumer leaves it empty; UniAria writes it in every adapter, as Select's value.                                                     |
| track       | any; usually `div`                                        | `touch-action: none` inline (unless it has an inline value); state attributes                                                                                                                                                                                                                                                                                                                      | The surface a press lands on. Its box sets the scale: the thumbs' positions are fractions of its length. The consumer gives it `position: relative`.                                                                 |
| fill        | any; usually `div`                                        | state attributes                                                                                                                                                                                                                                                                                                                                                                                   | Optional, inside the track: the filled part, placed by the consumer from `--slider-start` and `--slider-end`.                                                                                                        |
| thumb       | any; usually `div`                                        | `--slider-position`; `touch-action: none` inline; state attributes                                                                                                                                                                                                                                                                                                                                 | Inside the track. The consumer positions it from `--slider-position` (`left` or `bottom`) and centers it.                                                                                                            |
| input       | `input type="range"`                                      | `type="range"`, `id` (unless it has one), `min` and `max` (its own bounds: a neighbour thumb bounds it), `step`, `name`, `disabled`, `aria-orientation`, `aria-valuetext`, `aria-label` (range only), `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`, `aria-readonly`, the `value` property; the inline styles that lay it invisibly over the thumb (Resolved questions 3) | Inside the thumb. It takes focus and the keys, submits the value, and lets a phone's screen reader adjust the value with its own gestures. The consumer owns `form`.                                                 |
| endThumb    | any; usually `div`                                        | as `thumb`                                                                                                                                                                                                                                                                                                                                                                                         | Only with a range value.                                                                                                                                                                                             |
| endInput    | `input type="range"`                                      | as `input`                                                                                                                                                                                                                                                                                                                                                                                         | Only with a range value.                                                                                                                                                                                             |
| description | any                                                       | as Field's                                                                                                                                                                                                                                                                                                                                                                                         | Optional. Linked to the group and to each input.                                                                                                                                                                     |
| error       | any                                                       | as Field's                                                                                                                                                                                                                                                                                                                                                                                         | Optional. Hidden until `isInvalid`, linked as the description.                                                                                                                                                       |
| errorText   | any, inside `error`                                       | as Field's: **element-owned** in a Form                                                                                                                                                                                                                                                                                                                                                            | Optional.                                                                                                                                                                                                            |

State attributes on every part: `data-disabled`, `data-readonly`,
`data-invalid`, `data-required`, `data-orientation`, `data-dragging` (a thumb
is being dragged), `data-focus-within` and `data-focus-visible`. On a thumb
and its input, those of the thumb: `data-dragging`, `data-hovered`,
`data-focused` and `data-focus-visible`.

A part keeps an `id` the consumer gives its element, and every reference to it
follows (root AGENTS.md → DOM, lifecycle and SSR).

## Props

| Prop                                                       | Type                                  | Default                                                | Bindable | Change event  | Notes                                                                                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------ | -------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value                                                      | `number \| readonly [number, number]` | `minValue`                                             | yes      | `valueChange` | A number for one thumb, a pair for a range. Reported in the shape it came in. Kept on the step and between the bounds, a pair sorted; a value from props that isn't is shown as it would be kept, and not reported. |
| minValue                                                   | `number`                              | `0`                                                    | no       | —             |                                                                                                                                                                                                                     |
| maxValue                                                   | `number`                              | `100`                                                  | no       | —             |                                                                                                                                                                                                                     |
| step                                                       | `number`                              | `1`                                                    | no       | —             | Values sit on `minValue + n × step`.                                                                                                                                                                                |
| pageStep                                                   | `number`                              | a tenth of the range, on the step, and at least `step` | no       | —             | Page Up, Page Down and Shift with an arrow. NumberField's name; React Aria's `pageSize` default, UI SDK's `largeStep`.                                                                                              |
| minStepsBetweenThumbs                                      | `number`                              | `0`                                                    | no       | —             | The gap a range keeps between its thumbs, in steps (UI SDK). With 0 the thumbs may meet but not cross.                                                                                                              |
| orientation                                                | `'horizontal' \| 'vertical'`          | `'horizontal'`                                         | no       | —             | Vertical runs from the bottom (minimum) to the top. Horizontal runs from the start: right to left in a right-to-left page.                                                                                          |
| formatOptions                                              | `Intl.NumberFormatOptions`            | `{}`                                                   | no       | —             | The value text: `aria-valuetext` and the output. A step with decimals shows at least as many (UI SDK).                                                                                                              |
| locale                                                     | `string \| undefined`                 | the page's                                             | no       | —             | As NumberField's.                                                                                                                                                                                                   |
| startThumbLabel                                            | `string \| undefined`                 | "Minimum"                                              | no       | —             | A range's first thumb is named this, then the label: "Minimum Price". English default, as UI Kit's.                                                                                                                 |
| endThumbLabel                                              | `string \| undefined`                 | "Maximum"                                              | no       | —             | The second thumb's.                                                                                                                                                                                                 |
| isDisabled                                                 | `boolean`                             | `false`                                                | no       | —             | Field's: a disabled form disables it too. Ends a drag.                                                                                                                                                              |
| isReadOnly                                                 | `boolean`                             | `false`                                                | no       | —             | Focusable and submitted, but nothing moves it (UI SDK). Ends a drag.                                                                                                                                                |
| isRequired, isInvalid, validate, name, labelElementType, … |                                       |                                                        |          |               | Field's, as on every field. `name` goes on each input, so a range submits two values under it.                                                                                                                      |

## Events

| Event       | Detail                            | When                                                                                                                                                                           |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| valueChange | the value, and its change details | Every change: each step of a drag, each key, a track press, a screen reader's adjustment, a form reset, an action.                                                             |
| valueCommit | the value, and its change details | Once the change is done: a drag ends, a key is released (a held key commits once), a track press is released, a screen reader adjusts it, an action. Not for a reset (UI SDK). |

The change details' reasons (change details spec): `drag` for a thumb drag,
`press` for a track press and the drag that follows it, `step` for a key,
`input` for a phone screen reader's adjustment, `reset` and `action`. A
canceled drag (Escape) reports the value it started from, with `drag`.

`valueCommit` is React Aria's `onChangeEnd` and UI SDK's `onValueCommit`. It
is what a consumer that saves or fetches listens to (Resolved questions 4).
It carries the change's details too, as `valueChange` does, through
`event({ hasDetails: true })`: the reason of the change that ended
(`drag`, `press`, `step`, `input` or `action`).

## Public state

| Field        | Type                                  | Meaning                                                 |
| ------------ | ------------------------------------- | ------------------------------------------------------- |
| value        | `number \| readonly [number, number]` | The kept value, in its shape.                           |
| isDragging   | `boolean`                             | A thumb is being dragged, by the pointer or a held key. |
| focusedThumb | `0 \| 1 \| null`                      | The thumb whose input has focus.                        |
| isDisabled   | `boolean`                             | Field's.                                                |
| isReadOnly   | `boolean`                             |                                                         |
| isRequired   | `boolean`                             |                                                         |
| isInvalid    | `boolean`                             | Field's.                                                |
| isErrorShown | `boolean`                             | Field's.                                                |

## Keyboard

On a thumb's input:

| Key                    | Behavior                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Right Arrow, Up Arrow  | One `step` up. In a right-to-left page, Right goes down and Left up on a horizontal slider. |
| Left Arrow, Down Arrow | One `step` down. Every arrow works in either orientation (React Aria, UI SDK).              |
| Shift with an arrow    | `pageStep` (React Aria, UI SDK).                                                            |
| Page Up, Page Down     | `pageStep` up or down.                                                                      |
| Home, End              | The thumb's own bounds: in a range, the other thumb (less the gap) bounds it.               |
| Escape                 | During a pointer drag: puts the value back where the drag started (UI SDK).                 |

A key is prevented, so the native range doesn't step too. A held key repeats
and commits once, on release, when focus leaves, when a press of the
pointer takes over or when the slider stops (settled in #266). Read-only: the key is prevented and nothing moves.
Thumbs never cross or push: each stops at the other. The tab order stays
thumb, then end thumb, whatever the values (APG).

## ARIA and state attributes per state

| State            | Part             | Attributes                                                                                                         |
| ---------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| one thumb        | input            | `aria-labelledby` the label; `min`, `max` the slider's                                                             |
| range            | input, endInput  | `aria-label` the thumb's label, `aria-labelledby` itself and the label; `min` and `max` bounded by the other thumb |
| any value        | input            | `aria-valuetext` the formatted value; the `value` property                                                         |
| vertical         | input            | `aria-orientation="vertical"`; `data-orientation="vertical"` on every part                                         |
| disabled         | input            | `disabled`; `data-disabled` on every part                                                                          |
| read-only        | input            | `aria-readonly="true"` (a native range ignores `readonly`); `data-readonly`                                        |
| required         | input            | `aria-required="true"`; `data-required`                                                                            |
| invalid          | input            | `aria-invalid="true"`, `aria-describedby` with the error; `data-invalid`                                           |
| dragging a thumb | thumb, its input | `data-dragging`; on every other part too, so the track can show it                                                 |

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
  once, and keeps dragging it (React Aria). In a range, the nearest is by the
  unsnapped distance (UI SDK).
- **A press on two stacked thumbs** (equal values) waits for the first move:
  its direction picks the thumb, so a range at its bounds can always be
  pulled apart (UI SDK). A press on the track beside them picks by side:
  below the value the first thumb, above it the second (React Aria).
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
  `formData.getAll(name)` is `['20', '80']` for a range (React Aria). Without
  a `name`, nothing is submitted.
- In a Form, Field binds the value by `name`: a number, or a pair.
- A form reset puts back `defaultValue`, or without one the value it mounted
  with, as every field (root AGENTS.md → Controlled and uncontrolled values).
  It reports `valueChange` with `reset`, and no `valueCommit`.

## Styling tokens

| Token                                                                                  | On                    | Meaning                                                                                                                                                                             |
| -------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--slider-position`                                                                    | each thumb            | Where the thumb sits, as a percentage of the track: `0%` at the minimum, `100%` at the maximum. Position the thumb with `left` (horizontal; `right` in RTL) or `bottom` (vertical). |
| `--slider-start`                                                                       | root                  | Where the fill starts: `0%` with one thumb, the first thumb's position in a range.                                                                                                  |
| `--slider-end`                                                                         | root                  | Where the fill ends: the thumb's position, or the second thumb's.                                                                                                                   |
| `data-orientation`                                                                     | every part            | `horizontal` or `vertical`.                                                                                                                                                         |
| `data-dragging`                                                                        | every part; a thumb   | A drag is on; on a thumb, that thumb is dragged. Raise a dragged thumb above the other with `z-index`.                                                                              |
| `data-hovered`, `data-focused`, `data-focus-visible`                                   | a thumb and its input | The thumb's.                                                                                                                                                                        |
| `data-disabled`, `data-readonly`, `data-invalid`, `data-required`, `data-focus-within` | every part            | As on every field.                                                                                                                                                                  |
| `value`, `isDragging`, `focusedThumb`                                                  | public state          | For content that changes with the value (a label inside the thumb).                                                                                                                 |

The binder writes the variables straight to the elements, so a drag renders
nothing in React or Vue. UniAria writes three inline styles a behavior
needs: `touch-action: none` on the track and the thumbs, and the input's
invisible overlay (Resolved questions 3).

## Expected spoken output

As the virtual screen reader reads it in Chromium, browsing:

| What is read                        | Phrase                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| one thumb, "Volume", 50 of 0–100    | `slider, Volume, orientated horizontally, max value 100, min value 0, current value 50`          |
| a range's first thumb, "Price", $20 | `slider, Minimum Price, orientated horizontally, max value 80, min value 0, current value $20`   |
| a range's second thumb, $80         | `slider, Maximum Price, orientated horizontally, max value 100, min value 20, current value $80` |
| the group of a range                | `group, Price`                                                                                   |
| the output                          | `status`, then `$20 – $80`                                                                       |
| read-only                           | `…, min value 0, read only, current value 50`                                                    |
| disabled, vertical                  | `slider, Volume, …, orientated vertically, …, disabled`                                          |

A range thumb's maximum is the other thumb's value: the input's own bound, as
React Aria has it.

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

A range's attribute is JSON: `default-value="[20, 80]"`. The element reads no
value from its markup.

## Agent bridge

Kind `slider`, as UI SDK's. State: `value` (a number or a pair), `min`,
`max`, `step`. Action `setValue`: a number, or a pair for a range (UI SDK's
"a list of 2 numbers, one for each thumb"). A value out of range is refused,
not clamped; one between steps lands on the step, and the result says so
(UI SDK: "took 3, not 2.5: it moves in steps of 1"). It commits once, with
`action`.

## Mapping from Cube UI Kit

| UI Kit                                                     | UniAria                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `Slider` (`value: number`)                                 | Slider with a number                                                             |
| `RangeSlider` (`value: [number, number]`)                  | Slider with a pair                                                               |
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

| Where                 | React Aria                                           | UI SDK                                 | APG                              | UniAria                    | Why                                                                                                                |
| --------------------- | ---------------------------------------------------- | -------------------------------------- | -------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| The thumb's element   | A hidden native range                                | A native range with `role="slider"`    | `role="slider"` on the thumb     | A native range             | Phones' screen readers adjust it; it submits; the APG warns touch AT may not operate a role (Resolved questions 2) |
| Commit                | `onChangeEnd`; none for a screen reader's adjustment | `onValueCommit`, also on an adjustment | —                                | `valueCommit`, as UI SDK's | A consumer that saves needs it every time                                                                          |
| A held key            | Commits on every repeat                              | Commits once                           | —                                | Once                       | One save per gesture                                                                                               |
| Escape during a drag  | —                                                    | Puts the value back                    | —                                | Puts it back               | A drag can be undone before it lands                                                                               |
| Read-only             | —                                                    | Yes                                    | —                                | Yes                        | As every UniAria field                                                                                             |
| Gap between thumbs    | —                                                    | `minStepsBetweenThumbs`                | —                                | Yes                        | A range that can't be empty                                                                                        |
| Stacked thumbs        | Nearest; a tie goes to the later                     | The first move's direction picks       | —                                | UI SDK's                   | Thumbs at a bound can always be separated                                                                          |
| More than two thumbs  | Yes                                                  | Yes                                    | Two in the example               | No                         | Typed parts without keys; UI Kit has two (Resolved questions 1)                                                    |
| `aria-valuetext`      | Always                                               | Always                                 | Only when the number isn't clear | Always                     | Units and currency need it; a plain number reads the same                                                          |
| A track press focuses | The thumb                                            | The thumb                              | Not in the multi-thumb example   | The thumb                  | Keys work right after                                                                                              |

## Deviations from the WAI-ARIA pattern

- **A native range input instead of `role="slider"` on the thumb.** Its
  implicit role is `slider`, with `aria-valuenow`, `aria-valuemin` and
  `aria-valuemax` from `value`, `min` and `max`, so it exposes what the
  pattern asks. The APG notes that touch assistive technology may not
  operate a `role="slider"` element.
- **Shift with an arrow takes a page step**, as React Aria and UI SDK do.
- **A range thumb's name is the thumb's label and the slider's** ("Minimum
  Price"), in a labelled group, where the APG's example gives each thumb a
  whole `aria-label` and has no group.

## Changes outside this spec

- **Change details:** `press` and `input` gain the slider's meanings in the
  reasons table.
- **Agent bridge spec:** a `slider` row in the Components table.
- **`dom/`:** none expected. `createDrag` already captures the pointer, ends
  on Escape and a disabled part, and prevents the click after a drag.

## Resolved questions

Decided by @tenphi on 2026-12-06, each as recommended.

1. **One component, two named thumbs.** (a) One `slider` taking a number or a
   pair, with `thumb`, `input`, `endThumb` and `endInput` parts: typed parts,
   no keys in the markup, at most two thumbs. (b) Thumbs as item parts keyed
   by index (`getItemProps('thumb', '0')`, `data-key="0"`), any number, as
   React Aria and UI SDK. (c) Two definitions, `slider` and `rangeSlider`,
   as UI Kit. Decided: (a).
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
   where a behavior can't work without it".
4. **`valueCommit`.** (a) A second event, as UI SDK's `onValueCommit` and
   React Aria's `onChangeEnd`. (b) Only `valueChange`, with the details
   telling a drag's last report apart. Decided: (a): UI Kit's
   consumers use `onChangeEnd`.
