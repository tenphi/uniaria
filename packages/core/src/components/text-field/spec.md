# TextField spec

Status: approved by @tenphi on 2026-10-15

## Summary

A text field is a native `<input>` or `<textarea>` with a label, a
description and an error message. TextField composes Field for the labelling
(`ctx.use(field, props, { parts: { control: 'input' } })`) and TextInput for
the value, hover and focus
(`ctx.use(textInput, props, { parts: { root: 'input' } })`), and adds
read-only mode, the form reset and the interaction state on every part. The
browser keeps doing the editing: typing, selection, IME, autofill, undo,
Enter submitting the form from an `<input>` and adding a line in a
`<textarea>`.

Changed on 2026-10-24 (owner), the composition spec (`../composition.md`):
TextField is Field and TextInput, which now holds the value handling (Value).
Its API and behavior are the same.

The name follows React Aria (TextField, NumberField, SearchField): Field plus a
text control is `<Name>Field`, and the control part keeps the element's name,
`input`.

- **WAI-ARIA pattern:** none; a native text control needs none. Labelling
  follows Field and the APG practice on names and descriptions.
- **Builds on:** Field and TextInput (`ctx.use`; TextInput changed on
  2026-10-24 (owner), the composition spec), TextInput bringing `hover` and
  `focus` from `dom/`, and a new part-prop channel for live DOM properties
  (Resolved questions 1).
- **Owner:** none.
- **Tooltip:** takes a Tooltip through its `tooltip` link (Tooltip spec, Resolved
  questions 2): the tooltip instance in React (`tooltip: hint.instance`),
  and on elements the `<uni-tooltip>` it sits in directly or a `tooltip`
  attribute naming one's id. Hover, focus and keys all count on the
  input, so typing closes the tooltip, and the input carries its id
  after its own references.
- **Custom element:** yes, `<uni-text-field>`, hosting consumer markup.

Added on 2026-12-08 (owner, #362), catching up with UI SDK's Input and
Textarea:

- a `clear` part, which Escape also clears (Clearing);
- `data-filled` on every part while the input has text, so the `wrapper`
  is a complete input group (Anatomy);
- filtering keystrokes with `details.cancel()` in the value's change
  callback (Filtering keystrokes);
- a `<textarea>` that grows with its text, `shouldAutoResize` (Growing a
  textarea);
- a submit shortcut for a `<textarea>`, `submitShortcut`, and the
  `valueSubmit` event (Submit shortcut).

The last three belong to the input itself, so they are TextInput's (the
composition spec, `../composition.md`), and TextField passes them on.

Not part of TextField:

- **Validation.** As in Field: TextField shows `isInvalid`, the form decides
  it. No native `required`, `setCustomValidity` or `invalid` handling. Native
  attributes the consumer writes (`pattern`, `maxlength`) keep their native
  effects. Inside a Form, the form checks it and decides it (Form spec, Changes to
  approved specs).
- **Formatting and masking.** A field that rewrites what the user typed
  (thousands separators, a phone mask) moves the caret, which is
  NumberField's work. Changed on 2026-12-08 (owner, #362): filtering
  keystrokes is now part of TextField, by cancelling the change (Filtering
  keystrokes); a `beforeinput` veto still works too.
- **Password visibility and search keys.** A password toggle and a
  SearchField can come later on top of TextField. Changed on 2026-12-08
  (owner, #362): the clear button and Escape clearing, which this entry
  left to SearchField, are TextField's `clear` part (Clearing). Enter in an
  `<input>` already submits its form natively, so a SearchField would add
  only its role and name.
- **Auto-sizing a textarea.** Changed on 2026-12-08 (owner, #362): a
  `<textarea>` grows with its text when `shouldAutoResize` is set (Growing
  a textarea; Resolved questions 2).
- **Presentation.** Prefix, suffix, icons, the validation and loading
  indicators and sizes are consumer markup inside the wrapper. The clear
  button's content (an icon, a text) is the consumer's too.

## Anatomy

| Part        | Element                | Attributes UniAria owns                                                                                                                                                                                                                                              | Notes                                                                                                                                                                                                               |
| ----------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root        | any; usually `div`     | state attributes                                                                                                                                                                                                                                                     | Optional. The outermost element, around the label, the wrapper, the description and the error. No role.                                                                                                             |
| wrapper     | any; usually `div`     | state attributes                                                                                                                                                                                                                                                     | Optional. The input group: the box a design system draws around the input, its prefix, suffix and clear button. No role. A press on it outside any control focuses the input (Resolved questions 4).                |
| label       | `label` by default     | as Field: `id` (unless it has one), `for`, state attributes                                                                                                                                                                                                          |                                                                                                                                                                                                                     |
| input       | `input` or `textarea`  | as Field's control: `id` (unless it has one), `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`; plus `disabled`, `readonly`, the `value` property, state attributes; while it grows, an inline `field-sizing` or `height` (Growing a textarea) | The consumer owns `name`, `type`, `placeholder`, `autocomplete`, `inputmode`, `maxlength`, `minlength`, `pattern`, `autofocus`, `spellcheck`, `enterkeyhint`, `form`, `rows`, `tabindex` and the `value` attribute. |
| clear       | `button type="button"` | `tabindex="-1"`, `hidden` while there is nothing to clear, state attributes                                                                                                                                                                                          | Optional; added on 2026-12-08 (owner, #362). Usually inside the wrapper. The consumer owns its content, its name (`aria-label="Clear"`) and `type="button"`. See Clearing.                                          |
| description | any                    | as Field                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                     |
| error       | any                    | as Field                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                     |

Changed on 2026-10-19 (owner): the box is now the `wrapper` part; the root is
the optional outermost element.

State attributes go on every part, as Field's do, so the box, the label and
the messages can be styled without reading state: `data-hovered`,
`data-focused`, `data-focus-visible`, `data-disabled`, `data-readonly`,
`data-invalid`, `data-required` and `data-filled`.

Added on 2026-12-08 (owner, #362): `data-filled` marks every part while
the input shows text: the value, or typed text a controlled consumer hasn't
answered yet, as UI SDK's input group reads the element's text. With it,
the `wrapper` is UI SDK's input group (`inputGroup`'s `data-filled`,
`data-disabled`, `data-readonly`) without a definition of its own: a
floating label, a clear button or a counter can follow it in CSS
(Resolved questions 7).

TextField writes nothing that differs between `<input>` and `<textarea>`, so
it needs no `elementType`: the input part is whichever the consumer renders.
Auto-resizing and the submit shortcut act on a `<textarea>` only, read from
the element.

A part keeps an `id` the consumer gives its element, in both adapters, and
every reference to the part follows it; UniAria writes an `id` only on a
part that has none (root AGENTS.md → DOM, lifecycle and SSR).

## Props

| Prop             | Type                                  | Default   | Bindable | Change event  | Notes                                                                                                                                                                                               |
| ---------------- | ------------------------------------- | --------- | -------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value            | `string`                              | `''`      | yes      | `valueChange` | Reported on every `input` event, IME composition included. See Value.                                                                                                                               |
| isDisabled       | `boolean`                             | `false`   | no       | —             | Native `disabled` on the input, plus Field's `isDisabled` (marks every part, hides the error).                                                                                                      |
| isReadOnly       | `boolean`                             | `false`   | no       | —             | Native `readonly`: focusable, selectable, not editable, read "read only". Element attribute `readonly`.                                                                                             |
| isRequired       | `boolean`                             | `false`   | no       | —             | Field's: `aria-required`, never native `required`.                                                                                                                                                  |
| isInvalid        | `boolean`                             | `false`   | no       | —             | Field's: `aria-invalid`, shows and announces the error.                                                                                                                                             |
| inputId          | `string \| undefined`                 | generated | no       | —             | Field's `controlId`: the input's `id` where the input has none of its own.                                                                                                                          |
| labelElementType | `string`                              | `'label'` | no       | —             | Field's. The element reads the label's tag.                                                                                                                                                         |
| labelledBy       | `string \| undefined`                 | —         | no       | —             | Field's.                                                                                                                                                                                            |
| describedBy      | `string \| undefined`                 | —         | no       | —             | Field's.                                                                                                                                                                                            |
| shouldAutoResize | `boolean`                             | `false`   | no       | —             | Added on 2026-12-08 (owner, #362). A `<textarea>` grows and shrinks with its text, within the CSS `min-height` and `max-height` (Growing a textarea). Element attribute `auto-resize`. TextInput's. |
| submitShortcut   | `'enter' \| 'mod+enter' \| undefined` | —         | no       | —             | Added on 2026-12-08 (owner, #362). The keys that submit a `<textarea>` (Submit shortcut). Element attribute `submit-shortcut`. TextInput's.                                                         |

## Events

| Event         | Detail    | When                                                                                                                                                                                                                                  |
| ------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `valueChange` | `string`  | The user changed the value (every `input` event), cleared it (the `clear` part or Escape), or a form reset requests the default. Never for a value the consumer sets. `details.cancel()` refuses a typed edit (Filtering keystrokes). |
| `focusChange` | `boolean` | The input gained or lost focus. Cube UI Kit's form validates on blur. In React the input's `onFocus`, `onBlur` and `onInput` belong to UniAria.                                                                                       |
| `valueSubmit` | `string`  | Added on 2026-12-08 (owner, #362). The submit shortcut, in a `<textarea>` outside a form: the value, with the change's details (reason `submit`, the `keydown`). In a form the form submits instead (Submit shortcut).                |

## Public state

| Field          | Type      | Meaning                                                                   |
| -------------- | --------- | ------------------------------------------------------------------------- |
| value          | `string`  | The current value.                                                        |
| isFocused      | `boolean` | The input has focus.                                                      |
| isFocusVisible | `boolean` | Focus arrived by keyboard or assistive technology; typing doesn't set it. |
| isHovered      | `boolean` | A mouse or pen is over the input (not the wrapper), as in Cube UI Kit.    |
| isDisabled     | `boolean` | The prop.                                                                 |
| isReadOnly     | `boolean` | The prop.                                                                 |
| isRequired     | `boolean` | The prop.                                                                 |
| isInvalid      | `boolean` | The prop.                                                                 |
| isErrorShown   | `boolean` | Field's: invalid and not disabled.                                        |

## Value

Changed on 2026-10-24 (owner), the composition spec (`../composition.md`,
TextInput's Value): these rules are TextInput's, which TextField composes
on its input; they moved there unchanged, and every text control shares
them. TextField keeps the form reset of its own value, since it holds
`defaultValue`, and the adoption before JavaScript, since an element adopts
only into the definition it registers.

The input's text lives in its `value` property, which no attribute controls
once the user has typed. TextField writes it through the new live-property
channel (Resolved questions 1): the binder sets `value` only when it differs
from the element, so the caret stays put while the two agree. React renders it
once as `defaultValue` from the first render, so server HTML shows the value
and React never controls the input.

- **Uncontrolled.** Each `input` event stores the element's value and reports
  `valueChange`. Nothing is written back.
- **Controlled.** Each `input` event reports `valueChange` and keeps the
  typed text on screen while the consumer answers. When `value` changes:
  - to a value TextField reported and is still waiting to see, it is the
    consumer's echo, and the input, already showing it, is left alone;
  - to a text made from an older one of these, what was typed since stays on
    screen (An owner that answers late);
  - to anything else (a transform such as uppercasing, or a value set from
    outside), it is written to the input at once. An answer to what was typed
    keeps the caret: in front of what follows it, else after as many letters
    and digits, so a card number may be grouped as it is typed. React puts it
    at the end. A text nobody typed (a clear, an option picked, an agent, one
    that comes once focus has left) still does. One that the owner sets while
    focus stays keeps the caret too (coordinating session,
    delegated by @tenphi on 2026-12-25, #591).
  - While reports wait for their answer, `value` is old. So a text typed
    back to it is reported too: Backspace and the same character are two
    changes, and an owner that refuses a text can hear the value it holds
    (coordinating session, delegated by @tenphi on 2026-12-24, #604).
  - A value the consumer never accepts is put back when the input loses
    focus. This is Cube UI Kit's buffered value (`isBuffered`, its default),
    which keeps keystrokes and the caret when a form store echoes late. React
    and React Aria put it back right after the keystroke instead (Resolved
    questions 3).
  - An edit the consumer cancels (`details.cancel()`) goes back at once,
    with its caret (Filtering keystrokes; added on 2026-12-08, owner,
    #362).
- **An owner that answers late.** It may change the text too, to capitals or
  a card number in groups, so its answer is no echo. While two or more
  reports wait, it answers the one it can be made from: the same whatever its
  case, else one with characters taken out, else one with a character in place of
  another (a dash for a space), else one whose letters and digits are put
  together anew. Of several it is the one with the least taken out,
  and then the oldest. Until the newest has its answer, the typed text stays.
  The same goes for a text that an input method composes: a phone's keyboard
  composes nearly every word (`text-input/answer.ts`; coordinating session,
  delegated by @tenphi on 2026-12-26, #669). It doesn't cover:
  - an answer with letters added ("1 kg" for "1"), which fits none and shows at
    once as the owner's own;
  - answers in the wrong order, which leave the owner with an old text;
  - after Backspace, an owner that takes characters out: its answer can fit two
    texts;
  - an own text of the owner's that is part of a waiting report ("ab" for
    "cab"): it shows on blur, or with the next answer. Reports wait also
    with an owner that answers at once, when it refused the last letters.
- **IME composition.** `valueChange` reports composition text, as React Aria,
  Lion and Cube UI Kit do. TextField never writes the value while composing,
  which would break the IME; a write that arrives then waits for
  `compositionend`. A clear is the exception (Clearing): it writes at once
  and ends the composition.
- **Form reset.** On the form's `reset` event (skipped when
  `defaultPrevented`, as React Aria and Zag do) the field goes back to its
  default, as a native field goes back to its `value` attribute: the
  `defaultValue` it has then, one set after mount included. An uncontrolled
  field follows `defaultValue` again until the next edit (`''` without one)
  and reports `valueChange` if its value changes. A controlled one reports
  `valueChange` with `defaultValue`, or without one the value it mounted
  with, as in React Aria, and keeps its value until the consumer accepts. The
  native reset runs after the event and puts back the `value` attribute, so
  TextField writes its value again afterwards. Cube UI Kit's Form cancels the
  native reset and resets its own fields. An owner that answers late loses
  neither the reset nor what is typed right after it (composition spec, Who
  resets a form value; #716). Nor what is typed after leaving the field and
  coming back within a second of the last change (composition spec, TextInput;
  #750): as focus leaves, the owner's text shows, as before.
- **Before JavaScript.** The element adopts the input's current `value` as
  `defaultValue` on upgrade: the markup's value, or what the user typed
  before the script loaded (Resolved questions 5). In React and Vue, what
  the user typed into the server's HTML before hydration counts as typed: it
  stays, with its caret, and is reported once as `valueChange` (#518). Every
  text control built on TextInput does the same, and settles the text at
  once, as on blur, when focus has left the input already; a text its owner
  refuses goes back then too (#623). React writes a
  `<textarea>`'s default over it as it hydrates, so there it stays only
  without one.
- **After Back.** Text that Chromium puts back once the field has started,
  without an event, counts as typed too, and is reported once (#583). A text
  the owner refuses goes back. The browser saves no text of an input with
  `autocomplete="off"` (#586).

## Filtering keystrokes

Added on 2026-12-08 (owner, #362), as UI SDK's Input does. Calling
`details.cancel()` in the `valueChange` callback refuses a typed edit: the
input shows the text from before the edit again, with the caret where it
was (UI SDK's `typed()`: the caret moves back by the length the edit
added), and nothing renders. A digits-only field is one line:

```ts
onValueChange: (value, details) => {
  if (!/^\d*$/.test(value)) details.cancel();
};
```

On the custom element, `preventDefault()` on `valuechange` cancels it, as
for every change event.

- **Controlled or not.** Uncontrolled, the value goes back before the store
  flushes (change details spec, Cancelling). Controlled, the typed text
  goes back at once instead of staying on screen until blur: a cancel is a
  refusal the consumer has already given, so there is nothing to buffer
  (Value).
- **In a form.** A field bound to a Form holds the form's value, and the
  form's value is the form's (change details spec, Cancelling): `cancel()`
  records the veto and the edit stays, with its caret where the edit left
  it. A form filters with its own writes (`setValue()`). Clarified on
  2026-12-08 (owner, #362).
- **IME composition.** A cancelled composition step stays on screen while
  the composition lasts, since the input method owns the text then; at
  `compositionend` the text from before the composition goes back, with the
  caret. Each step is still reported, so a step the consumer accepts ends
  the wait. Browsers differ on whether an `input` event follows
  `compositionend`; one that only repeats the text on screen reports
  nothing.
- **Unchanged text.** An `input` event that leaves the text as it was
  (typing a selected character over itself) reports nothing.
- **`beforeinput` still works.** A veto in `beforeinput` stops the edit
  before the browser applies it, so the input never shows it and the
  caret never moves, as the composition spec's `hexInput` and NumberField
  do. It can't stop Chromium's composition text (crbug 1022204), which
  `cancel()` handles at `compositionend`. `cancel()` sees the whole text
  after the edit, which suits rules about the result (a maximum, a format)
  rather than one character.

TextInput holds this, so every text control gets it: NumberField and
Autocomplete pass the change on, and Combobox through Autocomplete.

## Clearing

Added on 2026-12-08 (owner, #362), with UI SDK's input group and React
Aria's SearchField as the references.

- **The `clear` part** is the consumer's `<button type="button">`, usually
  inside the wrapper, named by its content or `aria-label`. UniAria writes
  `tabindex="-1"`, so it stays out of the tab order, as in React Aria and
  Cube UI Kit (Escape does the same from the keyboard, and a screen
  reader's browse mode still reaches it); `hidden` while the input shows no
  text, and while the field is disabled or read-only, as UI SDK's clear
  part is present only then; and the state attributes of every part.
- **A press** (pointer, Enter or Space, a screen reader's click) empties
  the value with the reason `clear` and leaves focus in the input. A mouse,
  pen or touch press never focuses the button: it focuses the input as it
  starts, as React Aria's does, so a phone's keyboard stays open. A key or
  a screen reader's click moves focus to the input after clearing, as UI
  SDK's does. The button then hides.
- **Escape** in the input clears a filled field that has a `clear` part,
  as a native search field does, and prevents the key's default, so a
  dialog around the field closes only once the field is empty (UI SDK).
  It skips an Escape that is already prevented, composing or held with a
  modifier, and a disabled or read-only field. Without a `clear` part, or
  with nothing to clear, Escape propagates as before (Keyboard). A clear
  the consumer cancels leaves Escape unprevented, so a dialog around the
  field still closes.
- **Cancelling.** A clear goes through `valueChange` like typing: the
  consumer can cancel it, and a controlled field clears once the consumer
  passes `''` back.
- **During IME composition** (a phone keyboard composes every word, and
  stays open while a finger presses the button), a clear the consumer
  doesn't cancel ends the composition: the empty value is written at once,
  or, controlled, as the owner's answer arrives on its next render,
  instead of waiting for `compositionend` as other writes do. Otherwise
  the composed text would stay on screen, and the next composition step
  would bring it back. An agent's `clear` and `setValue` do the same.
  Added on 2026-12-08 (owner, #362).

TextField doesn't name the button: a translated "Clear" is the consumer's,
as every UniAria component leaves visible and accessible text to it.

## Growing a textarea

Added on 2026-12-08 (owner, #362). With `shouldAutoResize`, a `<textarea>`
input grows and shrinks with its text, as UI SDK's Textarea `autoResize`
does; Resolved questions 2 left it for later.

- **Where the browser supports `field-sizing: content`** (`CSS.supports`;
  it isn't Baseline yet: Chrome 123, Firefox 152, Safari 26.2), UniAria
  sets it inline on the textarea and the browser does the rest.
- **Elsewhere** it measures an off-screen copy of the textarea (a mirror):
  a hidden `<textarea>` at the end of the document's body, outside the
  consumer's tree, with the input's typography and its content width,
  holding its text (or its placeholder while empty, as `field-sizing`
  does). The mirror's `scrollHeight` plus the input's padding and borders
  (for `border-box`) is the input's inline `height`. It measures again
  after every change of the text on screen, and when the input's width
  changes (a `ResizeObserver`); a textarea that isn't laid out (zero width)
  keeps its height until it is.
- **Limits** come from the consumer's CSS `min-height` and `max-height`,
  which bound an inline `height` and `field-sizing` alike; past
  `max-height` the textarea scrolls. `rows` gives no minimum while it
  grows, as with `field-sizing`: set `min-height`.
- **The consumer's inline value wins** (AGENTS.md: per-element rules go
  inline and yield): an inline `field-sizing` or `height` the textarea
  already has is left alone, and a `height` someone else writes later (a
  person dragging the resize handle) stops the measuring until the prop is
  turned off and on, which measures over that height; an instance that
  stops and starts again (a remount) keeps it. Turning `shouldAutoResize`
  off removes what UniAria wrote. `field-sizing: content` sizes the width
  too, so a textarea that grows needs a width from the consumer's CSS
  (`width: 100%`), as the mirror keeps the width it has. It applies only after JavaScript runs; a consumer who wants the
  first paint right where `field-sizing` exists writes it in their CSS.

**Why a mirror, not the input itself.** UI SDK and React Spectrum measure
the live textarea: `height: auto`, read `scrollHeight`, then set the
height. That collapses the textarea for one layout, and a scrolled
container sharing its column (a chat transcript above a message box) has
its scroll offset clamped while it is taller. Measured in Chromium with
scroll anchoring off, a transcript scrolled to the end moved by the two
rows the box collapsed on a keystroke that changed no row count. Cube UI
Kit hit it as CUB-4042 and moved to the mirror. Scroll anchoring hides it
in Chromium and Firefox, but Safari has scroll anchoring only from
version 27, after `field-sizing` (26.2), so every browser that runs the
fallback would show it. Cube UI Kit also clamps to `rows` and `maxRows`;
UniAria takes CSS limits instead, as UI SDK does, so `field-sizing` and the
fallback share them.

## Submit shortcut

Added on 2026-12-08 (owner, #362), from UI SDK's Textarea. `submitShortcut`
makes keys in a `<textarea>` input submit:

| `submitShortcut` | Submits                | A new line            |
| ---------------- | ---------------------- | --------------------- |
| unset            | nothing                | Enter                 |
| `'enter'`        | Enter with no modifier | Shift+Enter, natively |
| `'mod+enter'`    | Mod+Enter              | Enter, natively       |

Mod is Meta (⌘) on macOS and iOS and Control elsewhere (`dom/platform.ts`),
and the shortcut takes no other modifier: Alt or Shift with it, or the
other of Control and Meta, leaves the key alone.

- **Submitting.** The key's default is prevented, so no line is added.
  When the textarea belongs to a form (`textarea.form`: around it, or named
  by its `form` attribute, as a Form's field writes it), the form submits
  with `requestSubmit()`, so its `submit` event, its validation and a
  UniAria Form's submit run as for a submit button. Outside a form,
  TextField reports `valueSubmit` with the value and the details: reason
  `submit`, source `keyboard`, the `keydown` as `event`.
- **Skipped**: a key already prevented, a composing key (`isComposing` or
  keyCode 229: the Enter that commits an input method's text), a disabled
  field, and an `<input>`, where Enter already submits a form natively. A
  held key submits once; its repeats are prevented and do nothing more.
- **Read-only** fields submit, as Enter in a read-only `<input>` submits
  its form natively.

The form decides, not whether anything listens (Resolved questions 11): an
element can't tell whether a listener waits for its event, so UniAria
can't do as UI SDK's React adapter does, where `onSubmit` takes the form's
place. UI SDK's own custom element `<ui-textarea>` fires no event and
always submits the form, for the same reason and because its `submit`
event would reach the form's listeners. Hence the event's name,
`valueSubmit`: a `submit` event from `<uni-text-field>` would bubble to the
form, where the form's own `submit` listeners, React's `onSubmit` and a
UniAria Form would take it for the form's.

## Keyboard

Changed on 2026-12-08 (owner, #362): TextField handles Escape with a
`clear` part, and the submit shortcut in a `<textarea>`.

| Key                   | Behavior                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape                | With a `clear` part and text in the input, clears it and is prevented (Clearing). Otherwise it propagates: a dialog around the field closes.   |
| Enter                 | In an `<input>`, submits its form natively. In a `<textarea>`, adds a line; with `submitShortcut: 'enter'`, submits instead (Submit shortcut). |
| Shift+Enter           | In a `<textarea>`, adds a line.                                                                                                                |
| Mod+Enter             | With `submitShortcut: 'mod+enter'` in a `<textarea>`, submits.                                                                                 |
| Tab                   | Native. The clear button is out of the tab order.                                                                                              |
| Enter, Space on clear | Clears, as a press, then focuses the input (Clearing). Reached only through a screen reader, since the button is out of the tab order.         |

The input keeps native editing otherwise.

## ARIA and state attributes per state

| State             | Part       | Attributes                                                                     |
| ----------------- | ---------- | ------------------------------------------------------------------------------ |
| idle              | input      | Field's `id`, `aria-labelledby`, `aria-describedby`; `value` property          |
|                   | clear      | `tabindex="-1"`, `hidden`                                                      |
| filled            | every part | + `data-filled`                                                                |
|                   | clear      | − `hidden`, unless disabled or read-only                                       |
| hovered           | every part | + `data-hovered`                                                               |
| focused           | every part | + `data-focused`; + `data-focus-visible` after keyboard or virtual focus       |
| disabled          | input      | + `disabled`                                                                   |
|                   | every part | + `data-disabled`; the error hidden (Field); the clear button hidden           |
| read-only         | input      | + `readonly`                                                                   |
|                   | every part | + `data-readonly`; the clear button hidden                                     |
| invalid, required | as Field   | `aria-invalid="true"`, `aria-required="true"`, `data-invalid`, `data-required` |
| growing           | input      | inline `field-sizing: content`, or a `height` from the mirror                  |

## Focus

TextField moves focus only for a press on the wrapper outside the input and
any other control (a prefix icon, the box's padding): the press focuses the
input, since Cube UI Kit's box already shows a text cursor there (Resolved
questions 4). The controls it leaves alone are links with `href`, buttons,
inputs, selects, textareas, labels, editable content and anything with a
`tabindex`: UI SDK's `focusFromSurroundings` list plus editable content.
Checked on 2026-12-08 (owner, #362): a press on an element that is no
longer in the document when the wrapper hears it (a remove button that
took itself out) is left alone too, as UI SDK's is.

A press on the `clear` part keeps focus in the input, or moves it there
(Clearing). A click on the label focuses the input natively. Hovering and
focusing report on every part, so the box can show the focus ring.

## Pointer and touch

The wrapper press above, and the `clear` part's press (Clearing): a mouse,
pen or touch press that starts on it focuses the input at once, and clears
on release over it, through `createPress` with
`shouldPreventFocusOnPress`.

## Expected spoken output

Confirmed with `@guidepup/virtual-screen-reader` on a `label` "Email" and an
`input`; Field's spec covers description, error, invalid and required.

| State                                  | Spoken phrase                                 |
| -------------------------------------- | --------------------------------------------- |
| empty                                  | `textbox, Email`                              |
| with a value                           | `textbox, Email, jane@example.com`            |
| empty, `placeholder="you@example.com"` | `textbox, Email, placeholder you@example.com` |
| with a value and a placeholder         | `textbox, Email, jane@example.com`            |
| read-only with a value                 | `textbox, Email, jane@example.com, read only` |
| disabled                               | `textbox, Email, disabled` (not focusable)    |
| `<textarea>`                           | `textbox, Email`                              |
| `type="search"`                        | `searchbox, Email`                            |
| a `clear` part named "Clear", empty    | nothing for the button: it is `hidden`        |
| a `clear` part named "Clear", filled   | `button, Clear` after the textbox             |

The phrase reads the live `value` property. The root and the wrapper add
nothing when the input gets focus. Added on 2026-12-08 (owner, #362): the
clear button is read where it sits in browse mode, and only while it can
clear; clearing announces nothing of its own, as in React Aria and UI SDK,
since focus stays in the now empty input.

## Adapter surface

```tsx
// React
const email = useBehavior(textField, { isRequired: true, onValueChange });
return (
  <div {...email.parts.root}>
    <label {...email.parts.label}>Email</label>
    <div {...email.parts.wrapper}>
      <input {...email.parts.input} name="email" type="email" />
      <button {...email.parts.clear} type="button" aria-label="Clear">
        ×
      </button>
    </div>
    <p {...email.parts.description}>We never share it</p>
    <p {...email.parts.error}>Enter a valid email</p>
  </div>
);
```

```tsx
// React: a message box that grows and sends on Enter
const message = useBehavior(textField, {
  shouldAutoResize: true,
  submitShortcut: 'enter',
  onValueSubmit: (text) => send(text),
});
return (
  <div {...message.parts.root}>
    <label {...message.parts.label}>Message</label>
    <textarea {...message.parts.input} rows={1} />
  </div>
);
```

```html
<!-- Custom element -->
<uni-text-field required>
  <div data-uni="text-field">
    <label data-element="Label">Email</label>
    <div data-element="Wrapper">
      <input
        data-element="Input"
        name="email"
        type="email"
        value="jane@example.com"
      />
      <button data-element="Clear" type="button" aria-label="Clear">×</button>
    </div>
    <p data-element="Error" hidden>Enter a valid email</p>
  </div>
</uni-text-field>
```

Element attributes: `default-value`, `disabled`, `readonly`, `required`,
`invalid`, `labelled-by`, `described-by`, `auto-resize`, `submit-shortcut`.
Properties: `value` (controlled), `defaultValue`. Events: `valuechange`,
`focuschange`, `valuesubmit`.

## Mapping from Cube UI Kit

TextField backs TextInput, TextArea (`multiLine` or the TextArea component),
and the input inside PasswordInput and SearchInput. PasswordInput keeps its
own toggle; SearchInput's clear button and Escape move to the `clear` part.

- `value`, `defaultValue` and `onChange(value)` map to `value`,
  `defaultValue` and `onValueChange`. Casting `null` and non-strings stays in
  UI Kit.
- `isBuffered` (default `true`) is TextField's controlled behavior; see Resolved
  questions 3 for `isBuffered={false}`.
- `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` (after UI Kit
  resolves `validationState`), `label`, `description` and `errorMessage` map
  as in Field's spec. `id` maps to `inputId`.
- `onBlur` for the form maps to `focusChange(false)`. UI Kit passes its own
  `onFocus`, `onBlur` and key handlers with event objects by chaining them
  with the input part's handlers.
- `hovered` and `focused` mods map to `data-hovered` and `data-focused`;
  UI Kit puts them on the wrapper and the input, TextField on every part.
- Native attributes (`type`, `name`, `placeholder`, `autoComplete`,
  `maxLength`, `minLength`, `pattern`, `inputMode`, `autoFocus`, `rows`) are
  the consumer's attributes on the input.
- `prefix`, `suffix`, `icon`, `actions`, `isLoading`, `size`,
  `data-autofocus` and the validation indicator stay in UI Kit.
- SearchInput's `isClearable` renders the `clear` part, its `onClear` is a
  `valueChange` with the reason `clear`, and its clear button keeps
  `tabindex="-1"`. Its Escape clears only with the part rendered and text
  to clear, where UI Kit's always clears (Differences).
- TextArea's `autoSize` maps to `shouldAutoResize`; its `rows` and
  `maxRows` become CSS `min-height` and `max-height` on the textarea (two
  line heights plus padding for `rows={2}`, and so on).
- TextArea's documented recipe for sending on Enter maps to
  `submitShortcut: 'enter'` and `onValueSubmit`.
- **Fixes.** Descriptions and errors become linked (Field). A click on the
  box's padding focuses the input. Props UI Kit spreads after its merged
  input props (`maxLength`, `disabled`, `autoFocus`) can no longer clobber
  the consumer's, because the consumer owns those attributes.

## Differences from UI SDK, React Aria and Cube UI Kit

Added on 2026-12-08 (owner, #362).

| Where                             | UI SDK                                                     | React Aria                              | Cube UI Kit                   | UniAria                                           | Why                                                                                                                |
| --------------------------------- | ---------------------------------------------------------- | --------------------------------------- | ----------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Where the clear button lives      | `inputGroup`, a definition of its own around any field     | SearchField                             | SearchInput                   | TextField's `clear` part, in its wrapper          | The wrapper already is the group; one definition per field (Resolved questions 6)                                  |
| The clear button in the tab order | Yes                                                        | No                                      | No                            | No (`tabindex="-1"`)                              | Escape clears from the keyboard; one Tab stop per field                                                            |
| Escape                            | Clears a filled field with a clear part                    | Clears any filled field                 | Always clears                 | UI SDK's                                          | A field without a clear button keeps Escape for the dialog around it (Resolved questions 6)                        |
| Focus on a clear press            | The field, after clearing                                  | The field, as the press starts          | Stays in the field            | The field as the press starts, and after clearing | A phone keyboard stays open, and a screen reader's click lands in the field                                        |
| Filtering keystrokes              | `details.cancel()`                                         | None                                    | None                          | `cancel()`, and `beforeinput`                     | Catching up; `beforeinput` stays for edits that must never show                                                    |
| Auto-resize fallback              | Measures the live textarea                                 | Measures the live textarea (Spectrum 2) | Measures an off-screen mirror | Cube UI Kit's mirror                              | Measuring the live textarea moves a scrolled transcript beside it, unhidden in the browsers that need the fallback |
| Auto-resize limits                | CSS `min-height`, `max-height`                             | —                                       | `rows`, `maxRows`             | UI SDK's                                          | One rule for `field-sizing` and the fallback                                                                       |
| Submit with a callback and a form | The callback; the form doesn't submit                      | —                                       | A recipe                      | The form submits; `valueSubmit` outside one only  | An element can't tell whether anything listens (Resolved questions 11)                                             |
| Submit with neither               | The key is left alone                                      | —                                       | —                             | `valueSubmit`, the key prevented                  | The same; `submitShortcut` is set only by a consumer who handles it                                                |
| A held submit key                 | Submits on every repeat                                    | —                                       | —                             | Once                                              | One message per press                                                                                              |
| Modifiers with the shortcut       | `'enter'` ignores Ctrl on Apple; `'mod+enter'` ignores Alt | —                                       | —                             | No other modifier                                 | Ctrl+Enter, Alt+Enter and the like stay free for the page                                                          |
| The submit event's name           | `onSubmit`; the element fires none                         | SearchField's `onSubmit`                | —                             | `valueSubmit`                                     | A `submit` event from the element would reach the form's listeners                                                 |
| `data-filled`                     | The element's text                                         | —                                       | —                             | The text on screen, on every part                 | As UI SDK's; every part, as TextField's other state                                                                |

## Deviations from the WAI-ARIA pattern

None; there is no pattern. Field's deviation (errors in `aria-describedby`,
not `aria-errormessage`) applies.

## Changes outside this spec

Added on 2026-12-08 (owner, #362).

- **Composition spec, TextInput:** `shouldAutoResize`, `submitShortcut`
  and `valueSubmit`, and cancelling a typed edit puts back the text and the
  caret.
- **Change details spec:** a `submit` reason, and TextField's and
  TextInput's reasons gain `clear` and `submit`.
- **`dom/`:** `createAutoResize`, the textarea growth above, beside the
  other interactions.

## Resolved questions

Decided by @tenphi on 2026-10-15.

1. **Live DOM properties in part props.** `connect()` can return DOM
   properties for a part next to `attrs`: an input's `value`, and later a
   checkbox's `checked` and `indeterminate`, which have no attribute that
   holds them. The binder sets each when it differs from the element; React
   renders them once as defaults (`defaultValue`, `defaultChecked`). This
   changes the runtime contract (part props).

2. **TextArea folds into TextField**, as in React Aria: the input part can be
   a `<textarea>`, and the first scope's TextArea is TextField. Auto-sizing
   comes later as a TextField option, when Cube UI Kit's TextArea moves.
   NumberInput becomes NumberField. Changed on 2026-12-08 (owner, #362):
   auto-sizing came as `shouldAutoResize` (Growing a textarea).
3. **Controlled typing is buffered only**, as Cube UI Kit's default: the
   typed text stays while the consumer answers, late echoes are recognised, a
   transformed or outside value wins at once, and a refused value is put back
   on blur. There is no prop for putting it back after each keystroke;
   filtering keystrokes belongs to `beforeinput` (NumberField). Cube UI Kit's
   `isBuffered={false}` keeps the typed text until blur too. Changed on
   2026-12-08 (owner, #362): `details.cancel()` in the change callback now
   filters keystrokes too, putting the text back at once with its caret,
   controlled or not (Filtering keystrokes); a value the consumer simply
   doesn't echo is still buffered until blur, and `beforeinput` still
   works.
4. **A press on the root focuses the input**, outside the input and any other
   control. Since 2026-10-19 (owner) that is the `wrapper` part. Checked on
   2026-12-08 (owner, #362) against UI SDK's `focusFromSurroundings`: the
   same controls are left alone, and a press on a detached element too
   (Focus).
5. **Elements adopt a live value into a default.** `adopt` can read a part's
   DOM property and seed a bindable's `default<Key>`: `<uni-text-field>`
   reads the input's `value` property into `defaultValue` on upgrade, so the
   markup's value, or text typed before upgrade, isn't wiped. This changes
   the custom-element contract.

Decided on 2026-12-08 (owner, #362), catching up with UI SDK:

6. **The clear button is a TextField part**, not a SearchField or a group
   definition. Its rules are the cross-component ones every field with a
   clear button follows (Select, Combobox, TagField): out of the tab order,
   hidden while there is nothing to clear, never focused by a press, and
   Escape clears only with the part and text to clear, after anything else
   that uses Escape in the field. TextField uses Escape for nothing else.
7. **The input group is the `wrapper`**, with `data-filled` added to every
   part, rather than UI SDK's `inputGroup` definition. TextField already
   knows its input, its disabled and read-only state, and the press that
   focuses it; a second definition would find the input by a selector and
   watch it for what the field holds already.
8. **Filtering keystrokes lives in TextInput**, through the cancel path it
   already had (`setText()` put a cancelled edit's text back): it now puts
   the caret back too, and waits for `compositionend`. No second path.
9. **`data-filled` follows the text on screen**, the draft of a controlled
   field included, as UI SDK's group reads the element's text: a clear
   button shows the moment there is text to clear.
10. **Auto-resize is TextInput's, with `field-sizing` first and a mirror
    after**, for the reasons in Growing a textarea. The prop reads as a
    behavior (`shouldAutoResize`, attribute `auto-resize`), as UniAria's
    booleans do.
11. **The submit shortcut is decided by the form.** In a form the form
    submits with `requestSubmit()`; outside one, `valueSubmit` reports it.
    Exactly one of them happens on each press, in every adapter. The event
    is `valueSubmit`, not `submit` (Submit shortcut). Its details carry a
    new reason, `submit`, since no reason in the vocabulary means "the
    user asked to submit".

## Open questions

None.
