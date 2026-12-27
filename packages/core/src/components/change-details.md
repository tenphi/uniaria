# Change details spec

Status: approved by @tenphi on 2026-12-03 (blanket approval for issues #86
to #92)

## Summary

A change callback receives only the new value today:
`onSelectedChange(isSelected)`, `onOpenChange(isOpen)`. An app can't tell
why the value changed (Escape, a press outside, the trigger, a form reset),
who changed it (a keyboard, a pointer, a screen reader, code or an agent),
and it can veto a change only by making the value controlled. The pieces
exist in separate places: press events carry `pointerType`, Popover's and
Dialog's `dismiss` events carry a `reason`, and the modality tracker knows
`keyboard`, `pointer` and `virtual`.

Every bindable's change callback gets a second argument, the change's
details, as UI SDK's do (`references/ui-sdk/packages/core/src/foundation/kernel/details.ts`):

```ts
onOpenChange?: (isOpen: boolean, details: ChangeDetails) => void;
```

It is additive: a callback that takes one argument keeps working. It also
gives the agent bridge (`../agent/spec.md`, Change source) the source
`agent`. Tracked in #86.

## API

```ts
interface ChangeDetails<EventType = unknown> {
  /** What asked for the change (Reasons). */
  readonly reason: ChangeReason;
  /** The DOM event behind it, when there is one. */
  readonly event?: EventType;
  /** Who asked (Sources). */
  readonly source: ChangeSource;
  /** Vetoes the change (Cancelling). */
  cancel(): void;
  readonly isCanceled: boolean;
}

type ChangeSource =
  'keyboard' | 'mouse' | 'touch' | 'pen' | 'virtual' | 'programmatic' | 'agent';
```

`event` is the native event (React's and Vue's adapters pass native events
already). The core runtime has no DOM types, so it types `event` as
`unknown`; the React and Vue adapters' props type it `Event`
(`PropsOf<D, Event>`, their `BehaviorProps<D>`), as custom elements' change
events do. An app narrows it further: `details.event instanceof
KeyboardEvent`.

Booleans read as predicates (`isCanceled`), as everywhere in UniAria.

## Reasons

One vocabulary for every component. The overlays' reasons are the ones
their `dismiss` events already report.

| Reason       | What asked for the change                                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `press`      | The control itself: a checkbox, switch, radio or toggle button toggled; a slider's track pressed, and the drag that follows; a click on a track that makes a span; a toast's action, which closes it.                                                                                                 |
| `input`      | Text typed, pasted or deleted in an input; a phone's screen reader adjusting a slider.                                                                                                                                                                                                                |
| `option`     | An option chosen: pressed, or Enter or Space on it; a port chosen to connect to with Enter or Space (`createConnect`).                                                                                                                                                                                |
| `navigation` | The keyboard moved the selection (a radio group's arrows); the arrows brought back an earlier value (`createInputHistory`).                                                                                                                                                                           |
| `step`       | A step up or down: a stepper, an arrow key, Page Up or Down, Home or End; a canvas's zoom keys, and its arrows (`createViewport`).                                                                                                                                                                    |
| `collapse`   | A splitter's panel collapsed or put back: Enter or a double-click.                                                                                                                                                                                                                                    |
| `resize`     | A splitter's space changed: its root resized, or panels came or went.                                                                                                                                                                                                                                 |
| `drop`       | Files dropped on a file field, or on the page for it (FileField).                                                                                                                                                                                                                                     |
| `paste`      | Files pasted, such as a screenshot (FileField).                                                                                                                                                                                                                                                       |
| `commit`     | Typed text taken as the value: a number field's on blur or Enter; typed, pasted and blurred text added as tags (TagField).                                                                                                                                                                            |
| `scrub`      | A drag on a number field's scrub area stepped the value, and Escape or the window's blur put back the value it started from (NumberField's `scrubArea`; owner, 2026-12-08, #362).                                                                                                                     |
| `clear`      | Cleared: Escape in a combobox's or text field's input, or a clear button; Delete or Backspace on a span (`createSpans`), or on a tag, and a tag's remove button (TagGroup's `remove`).                                                                                                                |
| `submit`     | A submit shortcut: Enter or Mod+Enter in a textarea (TextField's `valueSubmit`; owner, 2026-12-08, #362).                                                                                                                                                                                             |
| `trigger`    | The trigger opened or closed an overlay, or expanded or collapsed a disclosure.                                                                                                                                                                                                                       |
| `hover`      | A tooltip opened or closed with the pointer.                                                                                                                                                                                                                                                          |
| `focus`      | A tooltip opened or closed with focus; a canvas panned to show the item keyboard focus reached.                                                                                                                                                                                                       |
| `escape`     | Escape closed it.                                                                                                                                                                                                                                                                                     |
| `outside`    | A press outside closed it.                                                                                                                                                                                                                                                                            |
| `blur`       | Focus left it.                                                                                                                                                                                                                                                                                        |
| `scroll`     | Its anchor scrolled out of view; a canvas panned or zoomed by the wheel, or panned by a scroll the browser gave it.                                                                                                                                                                                   |
| `close`      | A close part, or a dialog's `method="dialog"` form.                                                                                                                                                                                                                                                   |
| `timeout`    | Its time ran out: a toast closed on its own (ToastRegion's `dismiss`; owner, 2026-12-22).                                                                                                                                                                                                             |
| `parent`     | The overlay it was opened from closed.                                                                                                                                                                                                                                                                |
| `browser`    | The browser closed it (a light-dismiss UniAria didn't start), or find in page expanded a disclosure or showed a tab's panel.                                                                                                                                                                          |
| `typing`     | Typing in a combobox or autocomplete opened its list.                                                                                                                                                                                                                                                 |
| `reset`      | A form reset; a splitter's panel put back at its default size.                                                                                                                                                                                                                                        |
| `drag`       | An item dragged, or picked up and moved with the keyboard, and dropped; a range dragged over a calendar's days; a slider's thumb dragged, or the drag canceled with Escape; a splitter's handle dragged; a canvas panned or pinched; a connection dropped on a port; a toast or a drawer swiped away. |
| `action`     | A public action: `open()`, `close()`, `setValue()`.                                                                                                                                                                                                                                                   |

Each component's page lists the reasons its callbacks report.

## Sources

The runtime never takes a source from the consumer. It is, in order:

1. `agent` while the agent bridge runs a step (`withChangeSource('agent',
run)` around it): every change the step sets off, nested ones included.
2. From the event: a `KeyboardEvent` is `keyboard`; a pointer or mouse event
   is its `pointerType` (`mouse`, `touch`, `pen`); a click with no pointer
   behind it is `virtual`, the click a screen reader sends (`isVirtualClick`).
   A press reports its press event's `pointerType`.
3. Without an event, or for an `input`, `change` or `focus` event, the
   modality tracker's last input: `keyboard`, `virtual`, or for a pointer
   `mouse` (`touch` while the tracker sees the mouse events iOS emulates
   after a tap).
4. `programmatic` for an action, a reset by code and a form's write.

`virtual` is for analytics and focus decisions: components never behave
differently for it.

## Cancelling

- `cancel()` vetoes an **uncontrolled** change: the value goes back before
  the store flushes, so no state attribute changes and nothing renders.
  Where the browser changed the element first (a checkbox's `checked`, a
  radio's, an input's `value`), the element goes back after the event, as
  it already does when a controlled owner refuses a change. Typed text goes
  back with its caret, and after an input method's composition ends
  (owner, 2026-12-08, #362; TextField spec, Filtering keystrokes).
- A **controlled** value changes only when its owner passes it back, so a
  change callback is already a request. `cancel()` records it
  (`isCanceled`) and changes nothing more.
- A value **bound to a form** belongs to the form: the form has its value,
  and cancelling it is the form's (Form spec). `cancel()` records it.
- A **composed** definition's change reaches the composer's callback with
  the same reason, event and source, and cancelling the composer's change
  cancels the composed one.
- Listeners see the new value, as before: the change commits, the callback
  runs, and a cancelled change goes back inside the same batch.

## Components

| Component                                  | Value                           | Reasons                                                                                                                                                                                                                                                                         |
| ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkbox, Switch, CheckboxGroup            | selected, value                 | `press`, `reset`                                                                                                                                                                                                                                                                |
| ToggleButton                               | `isSelected`                    | `press`                                                                                                                                                                                                                                                                         |
| RadioGroup                                 | `value`                         | `press`, `navigation` (arrow keys), `reset`                                                                                                                                                                                                                                     |
| ColorArea                                  | `value`                         | `press`, `drag` (also Escape back), `step` (a key), `input` (a screen reader), `action`                                                                                                                                                                                         |
| ColorField                                 | `value`                         | `commit` (Enter, or focus leaving), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                                                     |
| ColorChannelField                          | `value`                         | `step`, `scrub` (also Escape back), `commit` (a typed number), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                          |
| ColorSwatchGroup                           | `value`                         | `press`, `navigation` (an arrow key), `reset`, `action`                                                                                                                                                                                                                         |
| ColorPicker                                | `value`                         | `press` and `drag` (an area or a slider inside), `step` (a key), `input` (a screen reader), `commit` (typed text), `scrub` (a drag on a number field), `navigation` (an arrow key on swatches), `reset`, `option` (the eye dropper), `clear` (its button, an agent's), `action` |
| ColorPicker                                | `isOpen`                        | As Popover's, and `option` (a swatch)                                                                                                                                                                                                                                           |
| ColorSlider                                | `value`                         | `press` (the track), `drag` (the thumb, and Escape back), `step` (a key), `input` (a screen reader), `action`                                                                                                                                                                   |
| Rating                                     | `value`                         | `press`, `navigation` (arrow keys), `clear` (the clear button, Backspace, Delete, an agent's), `reset`, `action`                                                                                                                                                                |
| TextInput, TextField                       | `value`                         | `input`, `clear` (the `clear` part, Escape), `reset`                                                                                                                                                                                                                            |
| OneTimeCodeField                           | `value`                         | `input`, `reset`, `action` and `clear` (an agent's)                                                                                                                                                                                                                             |
| TextInput, TextField                       | `valueSubmit`, an event         | `submit`                                                                                                                                                                                                                                                                        |
| OneTimeCodeField                           | `valueComplete`, a commit event | its `valueChange`'s                                                                                                                                                                                                                                                             |
| NumberField, NumberInput                   | `value`                         | `step`, `commit` (typed text on blur, Enter or paste), `scrub` (the scrub area), `reset`                                                                                                                                                                                        |
| Listbox                                    | `value`                         | `option`, `navigation` (Shift+arrows, Ctrl+A)                                                                                                                                                                                                                                   |
| Select                                     | `value`                         | `option`, `navigation` (arrows and typing on the closed trigger), `input` (autofill), `reset`                                                                                                                                                                                   |
| Select                                     | `isOpen`                        | `trigger`, `option`, `escape`, `outside`, `blur`, `scroll`, `parent`, `browser`, `action`                                                                                                                                                                                       |
| Combobox                                   | `value`                         | `option`, `blur`, `reset`                                                                                                                                                                                                                                                       |
| Combobox                                   | `inputValue`                    | `input`, `option`, `clear`, `blur`, `reset`, `action` (a value set in code writes its text)                                                                                                                                                                                     |
| Combobox                                   | `isOpen`                        | `trigger`, `typing`, `focus`, `option`, `escape`, `outside`, `blur`, `scroll`, `parent`, `browser`, `reset`, `action`                                                                                                                                                           |
| Autocomplete                               | `value`                         | `option`                                                                                                                                                                                                                                                                        |
| Autocomplete                               | `inputValue`                    | `input`, `clear`, `reset`                                                                                                                                                                                                                                                       |
| Popover                                    | `isOpen`                        | `trigger`, `escape`, `outside`, `blur`, `scroll`, `close`, `parent`, `browser`, `action`                                                                                                                                                                                        |
| Dialog                                     | `isOpen`                        | `trigger`, `escape`, `outside`, `close` (a `method="dialog"` submit too), `browser`, `parent`, `action`                                                                                                                                                                         |
| Drawer                                     | `isOpen`                        | Dialog's, and `drag` (a swipe)                                                                                                                                                                                                                                                  |
| Drawer                                     | `snapPoint`                     | `drag`, `press` (a tap on the handle), `step` (its keys), `focus` (on what is below the screen), `reset` (it starts over once closed), `action` (an agent)                                                                                                                      |
| Tooltip                                    | `isOpen`                        | `hover`, `focus`, `trigger`, `escape`, `action`                                                                                                                                                                                                                                 |
| Tabs                                       | `value`                         | `option` (a press, Enter or Space), `navigation` (arrows, Home and End), `browser` (find in page), `action`                                                                                                                                                                     |
| Field                                      | `value`                         | `input`, `action`                                                                                                                                                                                                                                                               |
| FileField                                  | `value`                         | `input` (the dialog, or files in the input as the page starts), `drop`, `paste`, `clear` (`remove`, `clear`, an agent's `clear`), `reset`, `action`                                                                                                                             |
| Slider                                     | `value`                         | `drag` (a thumb, and Escape back), `press` (the track), `step` (a key), `input` (a screen reader), `reset`, `action`                                                                                                                                                            |
| Calendar                                   | `value`                         | `option` (a press, Enter or Space; a range's second end), `drag` (a range, or one of its ends), `reset`, `action`, `clear` (an agent's)                                                                                                                                         |
| Calendar                                   | `month`                         | `step` (Previous and Next), `navigation` (a key past the days shown), `option` (a day of the month before or after, a select), `drag` (one released on such a day), `action`                                                                                                    |
| DateField, DateInput, TimeField, TimeInput | `value`                         | `input` (a digit, a separator, AM/PM, Backspace, Delete, paste, cut), `step` (a key), `commit` (what was half typed, on leaving or Enter), `reset`, `action`, `clear` (an agent's)                                                                                              |
| DatePicker                                 | `value`                         | `option` (a day picked), and DateField's                                                                                                                                                                                                                                        |
| DatePicker                                 | `isOpen`                        | `trigger` (the button, a press on the field, Alt + Arrow Down), `input` (typing), `option` (a pick), `commit` (Enter in a segment), `escape`, `outside`, `close`, `blur`, `scroll`, `browser`, `parent`, `action`                                                               |
| Splitter                                   | `layout`                        | `drag`, `step` (arrows, Home and End), `collapse`, `reset` (a double-click), `resize`, `action`                                                                                                                                                                                 |
| Disclosure                                 | `isExpanded`                    | `trigger`, `browser` (find in page), `action`                                                                                                                                                                                                                                   |
| DisclosureGroup                            | `value`                         | `trigger`, `browser` (find in page), `action`                                                                                                                                                                                                                                   |
| Tree                                       | `value`                         | `option` (a row that selects), `press` (a row that checks), `navigation` (Shift with a key, Ctrl+A), `action`                                                                                                                                                                   |
| Tree                                       | `expandedKeys`                  | `trigger` (a press, Enter or Space), `navigation` (Right, Left and `*`), `action`                                                                                                                                                                                               |
| TagGroup                                   | `value`                         | `option` (a press, Enter or Space), `action`, `clear` (an agent's)                                                                                                                                                                                                              |
| TagGroup                                   | `remove`, a commit event        | `clear` (Delete, Backspace, the remove button), `action` (an agent's)                                                                                                                                                                                                           |
| TagField                                   | `value`                         | `commit` (Enter, a delimiter, a paste, Tab to the tags, blur), `clear` (a tag removed; the clear button; an agent's `clear`), `action`, `reset`                                                                                                                                 |
| TagField                                   | `inputValue`                    | `input`, `commit` (the text an addition takes), `clear` (Escape, the clear button), `action`, `reset`                                                                                                                                                                           |
| ToastRegion                                | `dismiss`, a commit event       | `timeout`, `close`, `press` (its action), `escape`, `drag` (a swipe), `action` (the queue's `close()`, an agent's)                                                                                                                                                              |

A change an agent makes has the source `agent` and the reason `action`: `clear` when it clears a value, and `step` for a number field's steppers.

## Action events

Added on 2026-12-08 (owner, #362; decision D1, pending actions). An action
event reports something a person ran, rather than a value that changed:
Button's `press`, MenuList's and Menu's `action`. Its callback gets the
action's details, and the action can wait: what ran is pending until the
wait settles (Button spec, Pending; Menu spec, Pending actions). It is
UI SDK's action (`references/ui-sdk/packages/core/src/foundation/kernel/action.ts`,
`packages/web/src/action.ts`), in UniAria's event model.

```ts
interface ActionDetails<EventType = unknown> {
  /** Who ran it (Sources). */
  readonly source: ChangeSource;
  /** The DOM event behind it, when there is one. */
  readonly event?: EventType;
  /** Keeps the action pending until `promise` settles. */
  waitUntil(promise: PromiseLike<unknown>): void;
}

onPress?: (event: PressEvent, details: ActionDetails) => unknown;
```

- **Declaring one.** `event<Detail>({ isAction: true })` under `events`.
  Its callback gets `(detail, details)` and may return a value: a Promise,
  or any thenable, counts as if passed to `waitUntil()`. It has no reason
  and can't be cancelled: it isn't a change. Its source is a change's
  (Sources), so an agent's step reports `agent`.
- **`waitUntil()`** works only while the event is reported, as
  `ExtendableEvent.waitUntil()` does: a call after the callback returned,
  or after the element's event finished dispatching, throws. Several waits
  are one, which settles when every one has, and rejects with the first
  rejection once every one has (`Promise.allSettled`), so pending never
  ends while a wait still runs.
- **Reporting one.** `ctx.emit(name, detail, change?)` returns what the
  action waits for: `undefined` when nothing waited, else a Promise of the
  waits. `change` carries the source and the event, as `changeOf()` makes
  them; its reason is ignored. The definition hands the Promise to
  `createPending` in `dom/`, which marks what ran pending, handles a
  rejection and announces a long wait (interaction layer, Pending actions).
  A definition that ignores it leaves a rejection unhandled, so every
  definition with an action event tracks it.
- **Composition.** A composer passes a composed definition's action on by
  returning its own `ctx.emit()` from the callback it gives (Menu's
  `onAction` to MenuList), so a wait on the composer's event counts for the
  composed one, which tracks it. A composer whose callback returns nothing
  (ToggleButton's, and the triggers' of Popover, Dialog and Menu, all of
  which compose Button) never makes it pending.
- **Custom elements.** The DOM event carries `source`, `event` and
  `waitUntil()` as properties, as a change event carries its details;
  `detail` stays the event's detail (the press event, the key). A listener
  calls `event.waitUntil(promise)` while the event dispatches. It isn't
  cancelable.
- **Not a wait:** a Promise that opening a popup returns, which settles
  when the popup closes: Dialog's `openForResult()`. The runtime marks it
  (`popupResult()`), and a callback that returns it doesn't make the action
  pending, so a button or a menu item that opens a dialog doesn't stay
  pending while it is open (UI SDK). Passed to `waitUntil()` on purpose, it
  waits.
- A callback that throws instead of returning a rejected Promise throws, as
  any callback does.

## Runtime changes

1. `Bindable.set(value, change?)` takes the change's `reason`, `event` and,
   from a composed definition, its details; it returns whether the value is
   now the one asked for (`false` when cancelled, controlled or refused).
   Without `change`, the reason is `action` and the source `programmatic`.
   A value equal to the one now is no change and reports nothing, with one
   exception (coordinating session, delegated by @tenphi on 2026-12-24,
   #604): `hasPending` says that reports before this one still wait for
   their answer, so the value a consumer controls is old. Then it is
   reported all the same. Only TextInput sets it, for its draft; details
   passed on keep it, and a consumer doesn't see it.
2. `Bindable.reset(options)` reports the reason `reset`, with the reset
   event's source when `options.event` is given.
3. `withChangeSource(source, run)` in the runtime: the bridge's `agent`.
4. `ChangeDetails`, `ChangeReason`, `ChangeSource` and `ChangeOptions` are
   exported from `@uniaria/core`; `changeOf(reason, event?, element?)` from
   `@uniaria/core/dom` builds the options with the source.
5. Custom elements: a change event (`openchange`, `selectedchange`,
   `valuechange`) is cancelable and carries `reason`, `source` and `event`
   (the DOM event behind it, or `undefined`) as properties; `detail` is
   still the value. `preventDefault()` cancels.
6. An event declared `event<Detail>({ hasDetails: true })` reports a change
   that is done, with its details: its callback gets `(detail, details)`
   and `ctx.emit(name, detail, change)` passes them. On a custom element it
   carries `reason`, `source` and `event` and can't be cancelled. Splitter's
   `layoutCommit` is the first.
7. An event declared `event<Detail>({ isAction: true })` is an action event
   (Action events; owner, 2026-12-08, #362): its callback gets
   `(detail, details: ActionDetails)` and may return a Promise,
   `ctx.emit()` returns the action's wait, and on a custom element the
   event carries `source`, `event` and `waitUntil()`. `ActionDetails` is
   exported from `@uniaria/core`, and `popupResult()` marks a Promise that
   isn't a wait.

## Testing

- Node: the runtime's details, cancel and composition rules on
  `createInstance()`.
- Browser, every engine: each component's reasons and sources with real
  input, cancelling an uncontrolled change (state, attributes, the native
  element put back), and the custom elements' cancelable events.

## Not included

- Details on events that aren't changes (`focusChange`, `dismiss`), which
  have details of their own. Action events (`press`, `action`) have action
  details (Action events; owner, 2026-12-08, #362).
- A typed reason union per callback. `ChangeReason` is the whole
  vocabulary; each page lists its component's.
