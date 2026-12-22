# Native popover markup spec (`popover` and `popovertarget`)

Status: approved by @tenphi on 2026-12-21 (#448)

## Summary

The native form of a popover works without JavaScript: `popover` on the
panel, `popovertarget` on the buttons that open and close it. A page
rendered once, on the server, can ship that form and load UniAria later, or
only on the pages that need it. Today UniAria breaks it when it starts: it
makes an open panel `manual`, which hides it, and a button with
`popovertarget` opens the popover through UniAria and then closes it
natively, so the state says open while the panel is hidden.

This spec makes Popover take over the native form instead:

1. **The root's `popover`** is UniAria's while it runs, whatever the markup
   says, and goes back to the markup's value when it stops.
2. **Native invokers**, buttons whose `popovertarget` names the root, act
   through UniAria's state: UniAria cancels the browser's toggle and runs
   the button's `popovertargetaction` itself.
3. **A root already open when UniAria starts** stays open.
4. **A show or a hide UniAria didn't make** (a script's `showPopover()` or
   `hidePopover()`) goes through the state too, so the state and the panel
   never disagree.
5. **The inline state** (inline popover spec) has no `popover` at all, and
   invokers open nothing.

- **Named consumer:** Cookbook (`@tenphi/renderer`, tenphi/cookbook#234),
  whose header popovers and mobile drawer work without JavaScript today
  (`popover="auto"` and `popovertarget`), and whose initial JavaScript
  budget can't hold UniAria: it loads UniAria after the page is up, and the
  popovers keep working in between.
- **Prior art:** the HTML popover attributes themselves; GitHub's Catalyst
  and its light-DOM elements, which enhance markup that already works.

Nothing new in the API: no props, events or state. It is behavior, in every
adapter. The case that needs it is a custom element defined after its markup
is on the page; React and Vue render the root's `popover` themselves, so the
rest applies to them for invokers and scripts.

## The root's `popover`

- **UniAria's while it runs.** The root carries `popover="manual"`, or no
  `popover` while inline (inline popover spec), whatever the markup said
  (`auto`, `hint`, or an empty value, which means `auto`). Development
  doesn't warn about the markup's value.
- **The markup's again when UniAria stops**, or when the element stops being
  the root: the native form works again, as before UniAria started.

## Native invokers

An **invoker** is a button (`<button>`, or an `<input>` of a button type)
whose `popoverTargetElement` is the root: its `popovertarget` names the
root's id, or a script set the property. It may sit inside the root or
outside it, anywhere in the root's document or shadow root. UniAria counts
only the ones the browser would act on: not disabled, and not a submit
button with a form, which submits instead.

- **The browser's toggle is cancelled.** A click on an invoker has its
  default prevented, which the browser checks before it toggles the
  popover (probed with the pointer, Enter and Space). A click whose default
  is already prevented does nothing, natively or here.
- **Its action runs through the state**, from its `popovertargetaction`:

  | Action             | Closed (or closing) | Open                                  |
  | ------------------ | ------------------- | ------------------------------------- |
  | `toggle` (default) | Asks to open it.    | Asks to close it, reason `'trigger'`. |
  | `show`             | Asks to open it.    | Nothing.                              |
  | `hide`             | Nothing.            | Asks to close it, reason `'close'`.   |

  As for the trigger and the close part: uncontrolled, it opens or closes,
  and `dismiss` and `openChange` are reported; controlled, only reported.
  `isDismissable: false` doesn't stop it, as it doesn't stop the trigger.
  `isDisabled` keeps an invoker from opening the popover, as it keeps the
  trigger; closing still works.

- **The trigger and the close part** may carry `popovertarget` too, so they
  work before UniAria starts. They already act through Button's press, so
  UniAria only cancels the browser's toggle on them. A press UniAria starts
  during still acts, on its click.
- **The invoker that opened it stands in for the trigger** while the
  popover is open. `showPopover()` gets it as `source`, as the browser's
  own toggle would, so a non-modal popover follows it in the Tab order and
  CSS anchor positioning can use it as the implicit anchor. Focus moving to
  it doesn't close a non-modal popover, and focus returns to it on close
  (Focus). UniAria still places the popover against its anchor part,
  trigger frame or trigger, not the invoker, and places a popover with none
  of them nowhere (inline popover spec, A popover with no anchor).
- **Not an outside press.** A press on an invoker never closes the popover
  as a press outside, and isn't blocked (Popover spec, Resolved questions
  13): a `toggle` invoker closes an open popover once, with reason
  `'trigger'`, as the trigger does. An invoker of another popover is
  outside as before.
- **Without the Popover API** the browser ignores `popovertarget`, and
  `popoverTargetElement` doesn't exist. UniAria finds invokers by their
  `popovertarget` attribute, naming the root's id in the invoker's document
  or shadow root, and they work the same once UniAria starts. Until then
  the root shows, as the Popover spec's Without the Popover API says.

## A root already open when UniAria starts

A user who presses an invoker while UniAria is still loading opens the
native popover. When UniAria starts on a root the browser shows
(`:popover-open`), that show is one UniAria didn't make, and it goes through
the state as the next section says: uncontrolled, the popover stays open and
`openChange(true)` is reported; controlled, `openChange(true)` is reported,
and the popover closes unless the consumer opens it.

Staying open:

- **No frame shows it closed.** Making the root `manual` hides it (the
  browser hides a popover whose `popover` value changes; probed), and
  UniAria shows it again in the same task.
- **It doesn't enter again**: no `data-entering`, since it was already
  shown.
- **Focus stays where it was.** The browser moves focus out of a popover it
  hides, to the element focused before it opened (probed); UniAria puts it
  back inside, and keeps that element to restore focus to on close (Focus).
- **It joins the layer stack** and becomes modal, unless `isNonModal`, from
  then on: Tab wraps, the page is hidden from assistive technology, and a
  press outside closes it as the Popover spec says, no longer as the
  browser's light dismiss does.

## A show or a hide UniAria didn't make

- **A show** (a script's `showPopover()`, `commandfor`) is cancelled in `beforetoggle` and
  asked of the state, as an invoker's `show` is: uncontrolled, UniAria opens
  the popover itself; controlled, `openChange(true)` is reported and it
  stays hidden until the consumer opens it. A cancelled `showPopover()`
  quietly does nothing (probed).
- **A hide** (a script's `hidePopover()`, `commandfor`) can't be cancelled,
  so UniAria follows it: `dismiss` with reason `'browser'`, then
  `openChange(false)`, as for a popover removed from the page while open.
  Uncontrolled, `isOpen` becomes `false`, with no closing phase, since it is
  already hidden, and focus is restored (Focus). Controlled, UniAria shows
  it again while the consumer keeps it open, as it puts back any change the
  browser made that a controlled value refused.

UniAria's own `showPopover()` and `hidePopover()` calls, and the closing
phase's, aren't shows or hides it didn't make.

## The inline state

The root has no `popover` at all while inline, the markup's included, so it
is plain content (inline popover spec). The browser opens nothing from an
invoker for an element that isn't a popover, and UniAria doesn't either:
nothing opens an inline popover.

So a page can render the native form for narrow screens (`popover` on the
root, a `popovertarget` toggle) and show the root as content on wide ones
with its own CSS until UniAria starts and makes it inline.

## Keyboard

Nothing new. Enter and Space on an invoker click it, as on any button.

## ARIA

UniAria writes nothing on an invoker that isn't a part. The browser exposes
an invoker as expanded while the root is shown (`:popover-open`), and that
wins over an explicit `aria-expanded` (probed in Chromium; Popover spec,
Resolved questions 6), so an invoker, or a trigger with `popovertarget`,
reads as expanded until the closing phase ends.

## Focus

- **On open**, as the Popover spec, except that focus already inside the
  root stays (a root already open when UniAria starts).
- **On close**, to the invoker that opened it, else the Popover spec's order
  (the trigger, else the element focused before it opened), with the
  Popover spec's exceptions (focus that already moved outside stays). For a
  root already open when UniAria starts, the element focused before it
  opened is the one the browser moved focus to as UniAria made it `manual`.
  WebKit doesn't focus a button on a click, so there the native popover
  returns focus to whatever was focused before, often the body; UniAria
  returns it to the invoker in every browser.

## Adapter surface

```html
<!-- Custom element: a drawer that works before UniAria loads -->
<button popovertarget="docs-nav">Menu</button>
…
<uni-popover>
  <nav data-uni="popover" id="docs-nav" popover aria-label="Docs">
    <button popovertarget="docs-nav" popovertargetaction="hide">Close</button>
    …
  </nav>
</uni-popover>
```

Before UniAria starts, this is the browser's `auto` popover: the Menu
button toggles it, Escape and a press outside close it. Once
`<uni-popover>` is defined, it is UniAria's modal popover: the Menu button
opens and closes it through the state, Tab wraps inside, the page is hidden
from assistive technology, a press outside closes it and reaches nothing
else, and focus returns to the Menu button.

React and Vue render the root's `popover` from the part props; an invoker is
the consumer's button with `popoverTarget` (React) or `popovertarget` (Vue)
naming the root's id.

## Changes to approved specs

Made with the implementation, each marked "Changed on <date> (owner)" in
place:

- **Popover:** native markup in Opening and closing; reason `'browser'` also
  for a hide UniAria didn't make, in Events; the invoker first, and focus
  already inside staying, in Focus; invokers in Pointer and ARIA; Resolved
  questions 6 amended (UniAria still writes no `popovertarget`, and follows
  the consumer's); the markup example in Adapter surface.
- **Inline popover:** a native invoker as the toggle that sits apart; the
  native form in Server rendering.
- **AGENTS.md, Overlays and positioning:** Popover takes over native
  popover markup.
- **`docs/components/popover.mdx`:** a section on native markup, with the
  example above.

## Conformance

Written after approval, in `conformance/src/popover/native.conformance.ts`,
in its own pull request. The scenarios this spec implies:

- An invoker outside the root opens it (`openChange(true)`, focus moves in);
  pressed again, it closes it once (`dismiss` with `'trigger'`,
  `openChange(false)`) and focus returns to it. Enter and Space do the same.
- A `show` invoker opens it and does nothing while it is open.
- Non-modal, opened by an invoker: Shift+Tab from its first element goes to
  the invoker and leaves it open.
- A `hide` invoker inside the root closes it with reason `'close'`, and
  focus returns to the invoker that opened it.
- Controlled, an invoker only reports `openChange(true)`; the root stays
  hidden.
- A trigger with `popovertarget`: one press opens it and it stays open.
- `isDisabled`: an invoker opens nothing.
- A script's `showPopover()` opens it through the state (controlled: only
  reported); a script's `hidePopover()` reports `dismiss` with `'browser'`
  and `openChange(false)`.
- Inline: an invoker opens nothing.
- A native `popover="auto"` inside the root, opened by its own invoker:
  Escape closes it and leaves the root open (#447).

Browser tests in `@uniaria/elements`, since the mount contract has no step
before UniAria starts: markup `popover="auto"` becomes `manual` without a
warning and comes back on disconnect; a root already open when the element
is defined stays open, reports `openChange(true)`, keeps focus where it was
and has no `data-entering`.

## Deviations from the WAI-ARIA pattern

None.

## Resolved questions

Decided by @tenphi on 2026-12-21 (#448), each as recommended.

1. **Take over the native form, or leave it to the consumer.** Without it a
   consumer chooses between markup that works without JavaScript and markup
   UniAria can drive. Decided: Popover takes over the root's `popover` and
   its invokers, in every adapter.
2. **How an invoker acts.** (a) Prevent the click's default and run its
   action through the state. (b) Let the browser toggle it and follow
   `toggle`: a hide can't be cancelled, so a controlled popover couldn't
   refuse it, and the reason and the invoker would be unknown. Decided: (a),
   with (b)'s following kept for shows and hides UniAria didn't make.
3. **A root already open when UniAria starts.** Decided: it stays open, with
   no frame in between and focus where it was. Written here as a show UniAria
   didn't make, so `openChange(true)` is reported instead of the element
   adopting `defaultOpen` silently, as #448 put it: the same state, in every
   adapter, with no new kind of adoption in the custom-element contract.
4. **Shows and hides UniAria didn't make.** Decided: a show is asked of the
   state; a hide is followed.
5. **The inline state.** Decided: no `popover` attribute, and invokers open
   nothing.

## Open questions

None.
