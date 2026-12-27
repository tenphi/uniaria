# Popover spec

Status: approved by @tenphi on 2026-10-16

## Summary

A popover: a dialog anchored to the element that opens it, over the page.
While a modal one is open, a press outside only closes it (Resolved
questions 13). Cube UI Kit's `DialogTrigger type="popover"` is the model
(its Picker, DatePicker, ColorPicker and FilterPicker panels). UniAria shows the
popover in the top layer with the Popover API in manual mode (`popover="manual"`,
`showPopover({ source })`, Resolved questions 1), places it next to its trigger by
script or by the consumer's CSS anchor positioning (Resolved questions 3), and adds what the
browser leaves out or does its own way: the open state, Escape and outside
dismissal through the layer stack, focus on open and close, and a closing
phase for exit animations, all reused from Dialog.

One definition, `popover`, holds the trigger, an optional anchor, the popover,
an optional arrow, its title and description, and a close button.

Two specs beside this one add to it: the inline popover spec
(`./inline.md`), an inline state in which the root is plain content (a
responsive drawer), and the native markup spec (`./native.md`, #448), in
which Popover takes over `popover` and `popovertarget` markup that already
works without script. Each change they make here is marked in place.

- **WAI-ARIA pattern:** none. The APG has no popover pattern. The trigger
  follows [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/)
  (`aria-expanded`), the content follows
  [Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
  (`role="dialog"`, a name, Escape, focus in and back). The APG's own anchored
  date picker is a modal dialog
  (`references/aria-practices/content/patterns/dialog-modal/examples/datepicker-dialog.html`).
- **Builds on:** Button (`ctx.use`, twice: the trigger and the close button);
  `createLayer`, `createFocusScope`, `createPresence`, `hideOutside` and the
  modality tracker from `dom/`. New in `dom/`: the positioning wrapper (Resolved
  questions 3), and layer-stack changes for nested popovers (Resolved questions 9).
- **Owner:** none.
- **Tooltip:** takes a Tooltip through its `tooltip` link (Tooltip spec, Resolved
  questions 2): the tooltip instance in React (`tooltip: hint.instance`),
  and on elements the `<uni-tooltip>` it sits in directly or a `tooltip`
  attribute naming one's id. On the trigger: hover, focus and presses
  count there, and it carries the tooltip's id beside its own
  attributes. Opening the popover is a press, so the tooltip closes;
  focus the popover returns to the trigger doesn't open it again.
- **Custom element:** yes, `<uni-popover>`, wrapping the trigger and the
  popover, which hosts consumer markup.

Not part of Popover:

- **Menus, Select and Combobox lists.** They compose Popover with `ctx.use`
  and decide their own trigger ARIA, focus and keys in their specs. Combobox
  keeps focus in its input and anchors to its field group, which is why
  Popover has an `anchor` part and a non-modal mode.
- **Tooltip** (next): hover and focus triggers, no focus inside. It reuses the
  positioning wrapper, the arrow and the closing phase.
- **Looks.** UI Kit's `mobileType` (a tray on small screens), sizes and
  slots are styles a design system picks.
- **Anchoring to a point** (a context menu at the pointer): Menu's spec.
- **UI Kit's "a Button pressed inside closes its popover"** (Resolved questions 12).
- **A trigger linked by id** (changed on 2026-10-26 (owner, `./inline.md`)): a toggle that no
  element wraps with the root, as a drawer's in a page header, opens it
  with `open()` and keeps its own ARIA, or is a native invoker
  (changed on 2026-12-21 (owner, `./native.md`, #448), Opening and closing).

## Anatomy

| Part                             | Element                                 | Attributes UniAria owns                                                                                                                                                                                       | Notes                                                                                                                                                                          |
| -------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| trigger                          | `button`                                | Button's (`type`, `tabindex`, `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, `data-disabled`); `id` (unless it has one), `aria-expanded`, `aria-controls` while open; state attributes | Optional. A press toggles the popover. No `popovertarget` (Resolved questions 6). Button's `elementType` is the trigger's tag, so another element gets Button's role and keys. |
| anchor                           | any                                     | none                                                                                                                                                                                                          | Optional. The popover is placed against it instead of the trigger (UI Kit's `targetRef`).                                                                                      |
| root                             | any; usually `div`                      | `id` (unless it has one), `popover="manual"`, `role="dialog"`, `tabindex="-1"`, `aria-labelledby`, `aria-describedby`, `data-placement`; state attributes; positioning styles (Positioning)                   | Hidden while closed. UniAria never sets the `popover` attribute's other values.                                                                                                |
| arrow                            | any                                     | `aria-hidden="true"`, `data-placement`; its offset along the edge (Positioning)                                                                                                                               | Optional (Resolved questions 11).                                                                                                                                              |
| title                            | any; usually a heading                  | `id` (unless it has one); state attributes                                                                                                                                                                    | Optional. Names the popover through `aria-labelledby`.                                                                                                                         |
| description                      | any                                     | `id` (unless it has one); state attributes                                                                                                                                                                    | Optional. Linked through `aria-describedby` while rendered.                                                                                                                    |
| close                            | `button`                                | Button's                                                                                                                                                                                                      | Optional. A press closes the popover even when it isn't dismissable. A visually hidden one lets touch screen-reader users close a modal popover (Resolved questions 4).        |
| triggerLabel, triggerDescription | any, inside the trigger; usually `span` | `id` (unless it has one)                                                                                                                                                                                      | Optional: Button's `label` and `description` for the trigger.                                                                                                                  |
| triggerFrame, triggerExtras      | any; usually `div` and `span`           | the trigger's state attributes                                                                                                                                                                                | Optional: Button's `frame` and `extras` for the trigger, outside the popover.                                                                                                  |

Changed on 2026-10-22 (owner): the four trigger parts of the items spec
(`../button/items.md`, Triggers built on Button, Extras), marked
`popover-trigger-label`, `-description`, `-frame` and `-extras`. While the
`triggerLabel` is rendered, it names the popover in the trigger's place. A
press on an extra is outside the trigger: an open popover closes and the
extra acts.

The popover's name, in order: `labelledBy` and a rendered title, an
`aria-label` on the root, else the trigger (`aria-labelledby` = the trigger's
id, as React Aria's DialogTrigger does), or its `triggerLabel` while rendered
(changed on 2026-10-22 (owner)). Development warns when it has none
of these, and when it opens while a modal `<dialog>` that doesn't contain it
is open (the dialog makes it inert: Opening and closing).

State attributes on every part: `data-open` while open, `data-entering` for
the first two frames after opening, `data-exiting` while closing, as Dialog.

Render the root always; it is hidden while closed. Place it right after the
trigger in the DOM when you can: older browsers order Tab by the DOM (Focus).

The trigger and the anchor sit outside the popover, so they are marked
`data-uni-part="popover-trigger"` and `data-uni-part="popover-anchor"` rather
than `data-element` (root AGENTS.md → Part markers).

A part keeps an `id` the consumer gives its element, in both adapters, and
every reference to the part follows it; UniAria writes an `id` only on a
part that has none (root AGENTS.md → DOM, lifecycle and SSR).

## Props

| Prop                         | Type                                          | Default                     | Bindable | Change event | Notes                                                                                                                                                         |
| ---------------------------- | --------------------------------------------- | --------------------------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| isOpen                       | `boolean`                                     | `false`                     | yes      | `openChange` |                                                                                                                                                               |
| isNonModal                   | `boolean`                                     | `false`                     | no       | —            | Tab leaves the popover, the page stays exposed to assistive technology, and focus leaving closes it (Resolved questions 4).                                   |
| isDismissable                | `boolean`                                     | `true`                      | no       | —            | Escape, a press outside and (non-modal) focus leaving close it. `false` turns all three off; the trigger, the close part and the consumer still close it.     |
| isKeyboardDismissDisabled    | `boolean`                                     | `false`                     | no       | —            | Escape alone doesn't close it.                                                                                                                                |
| shouldCloseOnInteractOutside | `((target: Element) => boolean) \| undefined` | —                           | no       | —            | Returns `false` to keep the popover open for a press on `target` (UI Kit's `data-popover-keep`). Property only on the element.                                |
| shouldBlockOutsidePress      | `boolean \| ((target: Element) => boolean)`   | `true`                      | no       | —            | A press outside that closes a modal popover reaches nothing else. `false`, or a function returning `false` for `target`, lets it act (Resolved questions 13). |
| isDisabled                   | `boolean`                                     | `false`                     | no       | —            | The trigger can't open it.                                                                                                                                    |
| shouldRestoreFocus           | `boolean`                                     | `true`                      | no       | —            | Focus goes back on close (Focus).                                                                                                                             |
| shouldFocusOnOpen            | `boolean`                                     | `true`                      | no       | —            | Focus moves into the popover on open (Focus). Combobox turns it off, so focus stays in its input (its Resolved questions 10). Attribute `focus-on-open`.      |
| positionArea                 | `PositionArea`                                | `'bottom'`                  | no       | —            | CSS `position-area`: a side, optionally an alignment span. Script mode only (Positioning).                                                                    |
| positionTryFallbacks         | `string`                                      | `'flip-block, flip-inline'` | no       | —            | CSS `position-try-fallbacks`. Script mode only (Positioning).                                                                                                 |
| labelledBy                   | `string \| undefined`                         | —                           | no       | —            | More ids for `aria-labelledby`.                                                                                                                               |
| describedBy                  | `string \| undefined`                         | —                           | no       | —            | More ids for `aria-describedby`.                                                                                                                              |
| isInline                     | `boolean`                                     | `false`                     | no       | —            | The root is plain content: not a popover, nothing opens it (changed on 2026-10-26 (owner, `./inline.md`)). Attribute `inline`.                                |

## Events

| Event        | Detail       | When                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openChange` | `boolean`    | The trigger, a dismissal or the close part asks to open or close it. Never for a value the consumer sets.                                                                                                                                                                                                                                                                                                                                |
| `dismiss`    | `{ reason }` | Before `openChange(false)`, for each close the user asked for. `reason`: `'escape'`, `'outside'`, `'trigger'` (a press on its own trigger), `'close'`, `'blur'` (non-modal), `'scroll'` (Resolved questions 10), `'parent'` (a popover it was opened from closed, Resolved questions 9), or `'browser'` (removed from the page while open, or hidden by a script's `hidePopover()`: changed on 2026-12-21 (owner, `./native.md`, #448)). |

## Public state

| Field      | Type                                                  | Meaning                                                                       |
| ---------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| isOpen     | `boolean`                                             | The current value.                                                            |
| isEntering | `boolean`                                             | The first two frames after opening, for enter animations.                     |
| isExiting  | `boolean`                                             | Closed, but still shown until its exit animations end.                        |
| placement  | `'top' \| 'bottom' \| 'left' \| 'right' \| undefined` | The side it was placed on, after fallbacks; `undefined` while it isn't shown. |
| isInline   | `boolean`                                             | The prop's value (changed on 2026-10-26 (owner, `./inline.md`)).              |

## Actions

Added on 2026-10-19 (owner): the definition's internal API is not public,
and these are the only members of it consumers may call. They are
`instance.actions`, the React handle's `actions` and methods of the element
(`popover.open()`). Each runs in a batch.

| Action    | Effect                                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `open()`  | Asks to open the popover, as the trigger does. Uncontrolled, it opens and, with `shouldFocusOnOpen`, focus moves in (Focus); controlled, only `openChange(true)` is reported. `isDisabled` disables the trigger only, so `open()` still opens. Nothing while open. |
| `close()` | Asks to close it. Uncontrolled, the closing phase runs and focus is restored (Focus); controlled, only `openChange(false)` is reported. No `dismiss` event: no user asked. Nothing while closed.                                                                   |

## Opening and closing

- **The native popover.** The root carries `popover="manual"` and UniAria calls
  `showPopover({ source })` and `hidePopover()` itself (Resolved questions 1).
  Manual popovers ignore Escape, outside presses and other popovers opening
  (probed), so every close runs through the state, the layer stack and the
  closing phase. `source` is the trigger: it puts the popover right after the
  trigger in the Tab order (probed in both engines), and older browsers ignore
  the argument.
- **Opening.** When `isOpen` turns true, UniAria calls `showPopover()`, places it
  (Positioning), joins the layer stack, hides the page from assistive
  technology unless non-modal, and moves focus (Focus).
- **Closing.** When `isOpen` turns false, the popover enters its closing phase:
  `data-exiting`, off the layer stack (Escape and presses go to what's below),
  focus no longer contained, the page exposed again. When its animations end,
  UniAria calls `hidePopover()` and restores focus. Reopening while closing
  cancels it, and moves focus inside as any opening does, when it went out
  meanwhile.
- **Controlled.** A dismissal, the trigger or the close part only reports
  `dismiss` and `openChange(false)`; the popover stays open until the
  consumer sets `isOpen` to `false`.
- **Removed while open.** The browser hides it without `toggle` events, and
  focus inside falls to the body (probed). UniAria restores focus and reports
  `dismiss` with reason `'browser'`, as Dialog.
  One whose element is only replaced, as by another `key`, stays open with the
  new one (#724; decided by the coordinating session, delegated by @tenphi on
  2026-12-24).
- **With a modal Dialog.** A modal `<dialog>` makes everything outside it
  inert, including popovers in the top layer (probed), so a popover used in a
  dialog must be inside the dialog's element (no portals, so it is when its
  markup is). A Dialog opened from inside a popover stacks above it and leaves
  it open underneath (manual popovers stay open; probed); closing the dialog
  returns focus into the popover.
- **What opens over a modal popover from elsewhere** in the page, such as a
  Dialog or a non-modal popover an app opens by code, is exposed to assistive
  technology while it is shown, though the page around it stays hidden (#745;
  decided by the coordinating session, delegated by @tenphi on 2026-12-24).
- **Server rendering.** The server HTML has the root with `popover="manual"`,
  which hides it where the Popover API exists. A `defaultOpen` popover opens
  after hydration. Or, with a custom element, the native form
  (changed on 2026-12-21 (owner, `./native.md`, #448)): `popover="auto"` and invokers work before
  UniAria loads, and UniAria takes them over when it does.
- **Without the Popover API** (Resolved questions 2): the popover opens in place,
  `hidden` while closed, `position: fixed` while open, and the consumer gives
  it a `z-index`.
- **The inline state** (changed on 2026-10-26 (owner, `./inline.md`)). While `isInline` is true
  the root is plain content: no `popover`, `role`, `tabindex` or ARIA from
  UniAria, shown, not on the layer stack, with no focus scope, and the
  trigger has no `aria-expanded`. Nothing opens it: the trigger, `open()`
  and native invokers do nothing, and every part carries `data-inline`.
  Turning it on while open reports `openChange(false)` with no `dismiss`
  and keeps focus where it is inside; turning it off with focus inside
  hides the root and moves focus to the trigger.
- **Native markup** (changed on 2026-12-21 (owner, `./native.md`, #448)). The root's `popover` is
  UniAria's while it runs (`manual`), whatever the markup says, and goes
  back to the markup's value when it stops. A button whose `popovertarget`
  names the root (a native invoker) acts through the state: UniAria cancels
  the browser's toggle and runs its `popovertargetaction` itself (`toggle`
  opens or closes with reason `'trigger'`, `show` only opens, `hide` closes
  with reason `'close'`). A root the browser shows before UniAria starts
  stays open, reports `openChange(true)`, marks no entering frames and keeps
  focus inside. A script's `showPopover()` is asked of the state, and a
  script's `hidePopover()` is followed: `dismiss` with `'browser'` and
  `openChange(false)`, with no closing phase; a controlled popover the
  consumer keeps open is shown again.

## Keyboard

| Key            | Where               | Behavior                                                                                                                                                                                                                                             |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter, Space   | trigger             | Toggles the popover (Button's press). Closing reports reason `'trigger'`.                                                                                                                                                                            |
| Escape         | in the open popover | Closes the top popover with reason `'escape'` when it is dismissable and keyboard dismiss isn't disabled. A widget inside that handles Escape prevents it, and the popover leaves it alone, as it does while a native overlay inside is open (#447). |
| Escape         | trigger, while open | The same (non-modal popovers, where focus can return to the trigger while it is open), as APG's disclosure navigation example closes on Escape.                                                                                                      |
| Tab, Shift+Tab | in a modal popover  | Moves through its tabbable elements and wraps at both ends, as UI Kit (Resolved questions 4).                                                                                                                                                        |
| Tab, Shift+Tab | in a non-modal one  | Continues the page's order as if the popover sat right after the trigger: Shift+Tab from its first element goes to the trigger, Tab from its last goes to what follows the trigger (native with `source`, probed; the focus scope elsewhere).        |
| Enter, Space   | close               | Closes the popover with reason `'close'`.                                                                                                                                                                                                            |

## ARIA and state attributes per state

| State            | Part       | Attributes                                                                                                             |
| ---------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| closed           | trigger    | `aria-expanded="false"`                                                                                                |
| closed           | root       | `id`, `popover="manual"`, `role="dialog"`, `tabindex="-1"`, `aria-labelledby`, `aria-describedby`                      |
| open             | trigger    | `aria-expanded="true"`, `aria-controls` = the root's id                                                                |
| open             | every part | + `data-open`; the root is `:popover-open`, in the top layer                                                           |
| open             | root       | + `data-placement`; positioning styles                                                                                 |
| open, modal      | the page   | `aria-hidden="true"` on everything outside the root, through `hideOutside` (no `inert`: hover and scrolling stay free) |
| first two frames | every part | + `data-entering`                                                                                                      |
| closing          | every part | − `data-open`, + `data-exiting`; the page is exposed again                                                             |
| trigger disabled | trigger    | Button's `disabled` or `aria-disabled`, `data-disabled`                                                                |

No `aria-haspopup` and no `aria-modal` (Resolved questions 6). Chromium's
tree shows the popover as a non-modal dialog and gives a `source` no implicit
`aria-expanded` (probed), so UniAria's own attributes are the only ones.

While inline (changed on 2026-10-26 (owner, `./inline.md`)), the root has
only its `id` and state attributes, and the trigger no `aria-expanded`.
UniAria writes nothing on a native invoker that isn't a part (changed on
2026-12-21 (owner, `./native.md`, #448)): the browser exposes it as
expanded while the root is `:popover-open`, until the closing phase ends,
and that wins over an explicit `aria-expanded` (probed in Chromium).

## Focus

- **On open**, as Dialog: the first element inside marked `autofocus` or
  `data-autofocus`, else the root itself (`tabindex="-1"`), so a screen reader
  reads its name first. With `shouldFocusOnOpen` off, focus stays where it
  is. `showPopover()` focuses an `autofocus` element on its
  own (probed); UniAria moves focus either way. A marked element rendered only
  as the popover opens takes focus too, by Dialog's rule (#645). Page code
  that calls `open()` and then focuses the trigger in the same task loses that
  focus again (#621): `shouldFocusOnOpen={false}` is the way.
- **Moved in the page while open** (#622), as when rows are sorted: it is shown
  again. A move takes focus from nowhere, and gives it back only to what had it
  inside. What was opened later stays over it: the moved one waits, and is
  shown once that has closed, before focus comes back to it. While it waits it
  blocks nothing: the page isn't hidden, scrolls and takes presses. A move into
  another
  shadow root is seen when it happens in one task. A popover opened from the
  moved one, and placed at an anchor inside it, closes with it out of view.
  The browser's own `toggle` events report the move.
- **Taken out of the page while open, and back** (#622), by React's `Activity`,
  Vue's `<KeepAlive>` or a custom element's host: the same rules, but a modal one
  takes focus from the page, since it hides that, unless one over it has it.
  Overlays keep the order they opened in, whichever comes back first. One that
  another opened meanwhile goes under that. As it closes, focus goes where it
  would have gone without the stop. One whose element is replaced counts as
  opened anew, and is over the others, and so does one that closed and opened
  again while it was out of the page (decided by the coordinating session,
  delegated by @tenphi on 2026-12-24).
- **Opened while its element is out of the page** (#701), as where an app renders
  into an element that it puts in the page later: it opens as it arrives.
  - It is shown then, over what opened meanwhile.
  - It takes focus as ever, but a non-modal one only if focus hasn't moved since
    it opened: the person may have gone on. Focus that an overlay took as both
    arrived is no such move. Where focus stays elsewhere, Escape goes to the
    overlay that has it.
  - Until then `isOpen` is true, and it does nothing to the page: it hides, locks
    and catches nothing. Escape on the trigger closes it, as ever. Closed before,
    it stays closed.
  - Its entering phase isn't held back: it plays if the element arrives within two
    frames.
  - One put into a shadow root that is in the page already, or into another
    document (an iframe's, a new window's), isn't seen until something changes in
    the page outside that.
- **While open, modal.** Tab wraps inside. A press outside moves no focus,
  since it reaches nothing (Resolved questions 13). One that
  `shouldBlockOutsidePress` lets through and that will close the popover lets
  focus go where the press puts it; any other focus that leaves is brought
  back (Resolved questions 5).
- **While open, non-modal.** Tab moves in and out as in the Keyboard table;
  focus moving to something outside the popover and its trigger closes it with
  reason `'blur'`, except when focus goes nowhere (switching tabs) or into a
  layer above (React Aria's rule, already in the layer stack).
- **Opened by a native invoker** (changed on 2026-12-21 (owner, `./native.md`, #448)), the invoker
  stands in for the trigger while it is open: Tab order, the blur exception
  and focus on close. A root the browser showed before UniAria started keeps
  focus where it was inside.
- **On close**, after the closing phase, when `shouldRestoreFocus`: Dialog's
  order (the native invoker that opened it, else the trigger, else the
  element focused before it opened, or where the closed overlay around that
  one returns focus), unless focus
  has already moved to an element outside the popover and its trigger. So a
  press outside that only closed the popover returns focus to the trigger, as
  Escape does. After a press that went through (non-modal, or let through by
  `shouldBlockOutsidePress`), focus stays on what the press focused (a field;
  a button in Chromium), and goes to the trigger when the press focused
  nothing (the body, or a button in WebKit). Natively focus stays on the body
  (probed).

## Pointer

- **Trigger.** Button's press toggles the popover, from every input. The
  trigger is never outside: a press on it while open closes it once, with
  reason `'trigger'`, and doesn't reopen it. The trigger's press handler does
  the closing, and the layer leaves the trigger alone: a press on it is never
  blocked.
- **Outside.** A press outside closes it with reason `'outside'` when it is
  dismissable and `shouldCloseOnInteractOutside` doesn't return `false`.
  UniAria closes on the `click`, after the `pointerdown` (React Aria; Android
  Chrome). A press that doesn't close it is never blocked.
- **Blocked** (Resolved questions 13). A press outside that closes a modal
  popover reaches nothing else, as if an underlay caught it: no handler on
  what it hit runs, focus doesn't move, no text is selected, no link,
  control or native `<select>` acts. Any button closes it then, and the
  browser's menu doesn't open; it closes on the `click`, `auxclick` or
  `contextmenu` that ends the press. The layer stack stops the press's
  events at the window and prevents their defaults; there is no underlay
  and the page is never inert, so hover and wheel scrolling stay free, and
  a touch that scrolls closes nothing and scrolls.
- **Let through.** `shouldBlockOutsidePress: false`, or a function that
  returns `false` for the press's target, lets a press outside act as it
  closes the popover, as a non-modal popover always does: one click on
  another popover's trigger closes this popover and opens that one. Only the
  primary button closes it then.
- **Inside.** Presses inside never close it, except on the close part.
- **Native invokers** (changed on 2026-12-21 (owner, `./native.md`, #448)) act as the trigger does: a
  press on one is never outside, and its `click` runs its action through
  the state, so the browser toggles nothing. On the trigger or the close
  part, `popovertarget` only has its toggle cancelled.
- **The backdrop** (changed on 2026-10-26 (owner, `./inline.md`)): a press on a manual popover's
  `::backdrop` reaches the page below it (probed), so it is a press
  outside, blocked as any other.
- **Nested popovers** (Resolved questions 9): a press inside a popover that was
  opened from inside another is inside both. A press inside the outer one that
  closes a modal inner one is blocked too, unless the inner one lets it
  through, as a submenu will for its parent menu.

## Positioning

The positioning wrapper in `dom/` (Resolved questions 3) places the root against
the anchor part, else the `triggerFrame` (changed on 2026-10-22 (owner), the
items spec), else the trigger. With none of them it places nothing, and the
consumer's CSS places the root, as a drawer or a sheet
(changed on 2026-10-26 (owner, `./inline.md`)). Otherwise it places it in one of two modes the page picks once,
with `configure({ positioning })` from `@uniaria/core/dom` (owner,
2026-10-16). Both follow CSS Anchor Positioning (owner, 2026-10-16, with the
Tooltip spec's Resolved questions 1).

**Script mode** (`'script'`, the default) places it from the props, in every
browser:

- **`positionArea`** is a CSS `position-area` value on one side of the
  anchor, optionally with the other axis's `center` or a `span-*` keyword:
  `bottom` centres it below, `bottom span-right` puts it below with the left
  edges aligned. Plain logical keywords follow the page's writing mode (the
  top layer's containing block), `self-` ones the popover's own (probed).
  Corners and areas over the anchor aren't supported: the arrow needs a side.
- **`positionTryFallbacks`** is a CSS `position-try-fallbacks` value: `none`,
  or a list of try tactics (`flip-block`, `flip-inline`, `flip-start`, and
  combinations) and `position-area` values. The default,
  `flip-block, flip-inline`, tries the opposite side on either axis.
- **Gaps are the root's `margin`**, from the consumer's CSS: the margin facing
  the anchor is the gap, the others keep the popover off the viewport's
  edges, and a fallback flips them with the area (try tactics swap margins;
  probed).
- **UniAria places it**, `position: fixed` with `top` and `left`, by the
  rules Chromium and WebKit follow (probed; the OddBird polyfill was the
  reference): an option fits when the popover's margin box fits the area it
  names, the last option that fit stays while it fits, and the margin box is
  shifted into the viewport. It checks every frame while open. It writes
  `position` and the `inset` longhands on the root. `@floating-ui/dom` did
  this until 2026-10-16 (Resolved questions 3).

**CSS mode** (`'css'`, opt-in) leaves placing it to the consumer's CSS
anchor positioning, and the two props are ignored:

```ts
import { configure } from '@uniaria/core/dom';

configure({ positioning: 'css' });
```

```css
.popover {
  inset: auto; /* a popover's own is 0 */
  position-area: bottom span-right;
  position-try-fallbacks: flip-block;
  margin: 8px 0;
}
```

- **UniAria links it to its anchor**: inline `position-anchor`, with a name
  unique in the window added to the anchor's own `anchor-name` list, after
  the names the consumer's CSS gives it.
- **It reads the side back** from the computed `position-area`, which names
  the fallback the browser applied, else from where the popover is (a
  consumer placing it with `anchor()` insets), for `data-placement`. It
  checks every frame while open.
- **The rest is the browser's and the consumer's**: what CSS allows, how an
  engine shifts an oversized popover (Firefox 155 doesn't; probed), and a
  browser without anchor positioning, which UniAria warns about in
  development.

**In both modes**, UniAria writes the variables (Styling tokens) and places
the arrow, and puts back every inline style it replaced when the popover
closes. Everything else on the root is the consumer's.

- **The arrow** (Resolved questions 11): UniAria measures and writes its offset along
  the popover's edge; the consumer's CSS puts it on the side `data-placement`
  names. CSS anchor positioning can't place it (probed).
- **Scrolling** (Resolved questions 10).

## Styling tokens

| Token                                                                                          | On                                | Meaning                                                                     |
| ---------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------- |
| `data-uni="popover"`                                                                           | root                              | The root part.                                                              |
| `data-uni-part="popover-trigger"`, `data-uni-part="popover-anchor"`                            | trigger, anchor                   | Which part an element is: they sit outside the root.                        |
| `data-element`                                                                                 | its other parts                   | Which part an element is.                                                   |
| `data-open`, `data-entering`, `data-exiting`                                                   | every part                        | Open; the first two frames after opening; closing until its animations end. |
| `data-inline`                                                                                  | every part                        | The inline state (changed on 2026-10-26 (owner, `./inline.md`)).            |
| `data-placement`                                                                               | root, arrow                       | The side it was placed on, after fallbacks.                                 |
| Button's `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, `data-disabled` | trigger, close                    | As Button.                                                                  |
| `--anchor-width`                                                                               | root                              | The anchor's width, in pixels (for `min-width`).                            |
| `--available-width`, `--available-height`                                                      | root                              | The most room it could take, in pixels, in any of its options.              |
| `isOpen`, `isEntering`, `isExiting`, `placement`, `isInline`                                   | public state (`useBehaviorState`) | The same, for a framework's own bindings.                                   |

The variables resolve on the root only, so use them there, not on its
children. Nothing caps the size unless the consumer uses them.

## Expected spoken output

Confirmed with `@guidepup/virtual-screen-reader` in Chromium and WebKit for a
trigger "Size" and a popover with a Width field and an Apply button.

| State                        | Spoken phrase                         |
| ---------------------------- | ------------------------------------- |
| the trigger, closed          | `button, Size, not expanded`          |
| the trigger, open            | `button, Size, 1 control, expanded`   |
| opened, focus on the popover | `dialog, Size` (named by the trigger) |
| with a title "Column size"   | `dialog, Column size`                 |
| Tab to the field             | `textbox, Width`                      |

The virtual screen reader honors `aria-hidden`, so scenarios check that a
modal popover's page is hidden by walking it.

## Adapter surface

```tsx
// React
const size = useBehavior(popover, {
  positionArea: 'bottom span-right',
  onOpenChange,
});
return (
  <>
    <button {...size.parts.trigger}>Size</button>
    <div {...size.parts.root}>
      <div {...size.parts.arrow} />
      <label>
        Width <input />
      </label>
      <button {...size.parts.close}>Apply</button>
    </div>
  </>
);
```

```html
<!-- Custom element -->
<uni-popover position-area="bottom span-right">
  <button data-uni-part="popover-trigger">Size</button>
  <div data-uni="popover">
    <div data-element="Arrow"></div>
    <label>Width <input /></label>
    <button data-element="Close">Apply</button>
  </div>
</uni-popover>
```

```html
<!-- Native markup (changed on 2026-12-21 (owner, `./native.md`, #448)): it works
     before the element is defined, and through UniAria after -->
<button popovertarget="docs">Menu</button>
<uni-popover>
  <nav data-uni="popover" id="docs" popover="auto" aria-label="Docs">
    <button popovertarget="docs" popovertargetaction="hide">Close</button>
    …
  </nav>
</uni-popover>
```

Element attributes: `default-open`, `non-modal`, `keyboard-dismiss-disabled`,
`dismissable="false"`, `block-outside-press="false"`, `disabled`,
`restore-focus="false"`, `position-area`, `position-try-fallbacks`,
`labelled-by`, `described-by`, `inline` (changed on 2026-10-26 (owner, `./inline.md`)). Properties: those by prop name, `isOpen`
(controlled), `shouldCloseOnInteractOutside`, and `shouldBlockOutsidePress`,
which also takes a function. Events: `openchange`, `dismiss`. The trigger
and the root must both be inside `<uni-popover>`.

## Mapping from Cube UI Kit

| UI Kit                                                                       | UniAria                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DialogTrigger type="popover"` + `Dialog`                                    | One `popover` with a trigger part.                                                                                                                                         |
| `targetRef`                                                                  | The anchor part.                                                                                                                                                           |
| `placement`, `offset`, `crossOffset`, `containerPadding`, `shouldFlip`       | `positionArea`, `positionTryFallbacks` and the root's `margin` (Positioning; UI Kit's offset 8 and padding 12 become the design system's margins).                         |
| `shouldUpdatePosition`                                                       | Always.                                                                                                                                                                    |
| `isDismissable`, `isKeyboardDismissDisabled`, `shouldCloseOnInteractOutside` | The same. `isDismissable` gates the press outside before it happens, not in `onClose`.                                                                                     |
| `data-popover-keep`                                                          | `shouldCloseOnInteractOutside` returning `false`; a design system can check the same attribute.                                                                            |
| `onDismiss(action)`                                                          | `dismiss` with a `reason`.                                                                                                                                                 |
| `shouldRestoreFocus`                                                         | The same.                                                                                                                                                                  |
| `--overlay-min-width` set from the trigger's width                           | `--anchor-width`, kept current.                                                                                                                                            |
| `maxHeight` written by React Aria                                            | `--available-height`.                                                                                                                                                      |
| `data-placement`                                                             | `data-placement` and `placement`.                                                                                                                                          |
| `hideArrow`, `arrowProps` (never rendered)                                   | The arrow part.                                                                                                                                                            |
| the `open`, `enter`, `entered` and `exit` mods; 350 ms exit                  | `data-open`, `data-entering`, `data-exiting`; exit waits for the animations.                                                                                               |
| peers closing each other (`usePopoverSync`)                                  | A press on another trigger is outside, so it closes this one. Opening one by script doesn't.                                                                               |
| a Button pressed inside closes the popover                                   | Resolved questions 12.                                                                                                                                                     |
| closing on scroll; `keepOpenOnScroll`                                        | Resolved questions 10.                                                                                                                                                     |
| the hidden DismissButton                                                     | A close part, visually hidden if it shouldn't show.                                                                                                                        |
| `type`, `mobileType`, `mobileViewport`                                       | Styles; a design system renders a Dialog instead on small screens. A popover that is content on wide screens is `isInline` (changed on 2026-10-26 (owner, `./inline.md`)). |

## Differences from React Aria, Zag and native behavior

Each row was a choice for the owner, approved with the resolved questions as
recommended in the last column.

| #   | Topic                | Cube UI Kit                                 | React Aria                                | Zag, native                                                               | Decided                                                    |
| --- | -------------------- | ------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1   | Element              | `div` in a portal                           | `div` in a portal, `z-index: 100000`      | Zag: portal; native: top layer                                            | Top layer, `popover="manual"` (Q1)                         |
| 2   | Modal by default     | Tab wraps; page exposed                     | Yes: page inert, scroll locked, underlay  | Zag: non-modal; native: non-modal                                         | Tab wraps, page hidden from AT only, scroll free (Q4)      |
| 3   | Outside press        | Swallowed, except known controls            | Swallowed (second click acts)             | Native: closes on `pointerdown`, click still acts                         | Modal: swallowed, any button; opt out per target (Q13)     |
| 4   | Initial focus        | Priority buttons, else the dialog           | The dialog                                | Zag: first tabbable; native: `autofocus` only                             | Marked element, else the popover (as Dialog)               |
| 5   | Focus after outside  | Trigger, unless focus moved outside         | Trigger when focus was lost               | Zag: as React Aria; native: stays on the body                             | Trigger; where a press let through put it (Q5, Q13)        |
| 6   | Trigger ARIA         | `aria-expanded`; `aria-controls` while open | The same; no `aria-haspopup` for dialogs  | Zag: + `aria-haspopup="dialog"`, `aria-controls` always; native: expanded | As UI Kit (Q6)                                             |
| 7   | Positioning          | React Aria's JS                             | JS, recomputed on resize, never on scroll | Zag: Floating UI; native: CSS anchor                                      | Script, or the consumer's CSS anchor (Q3)                  |
| 8   | Scroll               | Closes when a trigger ancestor scrolls      | Modal: locked; non-modal: closes          | Zag: follows                                                              | Follows; closes when the trigger scrolls out of view (Q10) |
| 9   | Nested outside press | Closes the top one; menus close the chain   | Closes the top one                        | Native: every popover the press is outside of                             | Every popover the press is outside of (Q9)                 |
| 10  | Arrow                | Props, never rendered                       | `OverlayArrow`                            | Zag: arrow part                                                           | Arrow part (Q11)                                           |

## Deviations from the WAI-ARIA pattern

None from a pattern, since the APG has none for popovers. Against the Dialog
(Modal) pattern it borrows from: a modal popover leaves the page hoverable
and scrollable, never inert (owner decision), and has no `aria-modal`; initial focus goes to the
popover unless an element is marked, as in Dialog.

## Resolved questions

Decided by @tenphi on 2026-10-16, each as recommended; question 13 on
2026-12-07.

1. **`popover="manual"`, with UniAria owning every close.** `popover="auto"`
   would give light dismiss and Escape for free, but on the browser's terms
   (probed): it closes on `pointerdown`, not on the click (React Aria's
   Android rule); its closing `beforetoggle` can't be cancelled, so a
   controlled popover can't refuse; any unrelated `auto` popover opening
   closes it; a modal `<dialog>` opening anywhere else closes it; and Escape
   closes it with focus anywhere, outside UniAria's layer stack. Spectrum Web
   Components uses `manual` for its modal and tooltip overlays for similar
   reasons (several modals stacking; tooltips beside an open popover). The
   cost: nested popovers are UniAria's job (question 9). Decided: manual.
2. **Without the Popover API** (Chrome before 114, Firefox before 125, Safari
   before 17; Baseline 2025-01): AGENTS.md requires a fallback. Decided: the
   popover opens in place, `hidden` while closed and `position: fixed` while
   open, placed by the positioning wrapper; the consumer gives it a `z-index`; a transformed,
   filtered or `contain`ed ancestor clips and offsets it (documented, as
   Spectrum Web Components does). Server HTML shows it until UniAria starts in
   those browsers. The alternative was no fallback, which needed an exception
   to AGENTS.md.
3. **The positioning wrapper, and `@floating-ui/dom` as a dependency.**
   (a) CSS anchor positioning where it works, written as inline styles, with
   `@floating-ui/dom` (^1.8, about 7 kB gzipped) loaded by dynamic import only
   in browsers without it; UniAria makes Floating UI's flips sticky and reads the
   side back from the computed `position-area`. (b) Floating UI everywhere now
   (one behavior, 7 kB always, JS on every scroll), CSS anchors later. (c) CSS
   anchors only, against AGENTS.md. Our CI's three engines all support anchor
   positioning, so (a) needs a development switch that forces the fallback,
   and the scenarios run on both paths. The design doc already chose (a); the
   dependency is new to the repo. Decided: (a), and add the dependency.
   Amended 2026-10-16 (owner, with the Tooltip spec's Resolved questions 1):
   the wrapper's props became CSS's own, and the fallback is UniAria's,
   following the browsers' rules; CSS's area, margin and fallback rules don't
   map onto Floating UI's placements, so `@floating-ui/dom` is gone.
   Amended again 2026-10-16 (owner): no detection for positioning. A
   detected fallback has to match the consumer's CSS, and anchor positioning
   lets that be almost anything, so the page picks a mode instead
   (Positioning): script, the default, in every browser; or CSS, opt-in,
   placed by the consumer's own anchor positioning. The scenarios run in
   both. The default changes to CSS once anchor positioning is Baseline
   widely available.
4. **Modal by default.** UI Kit wraps Tab inside a popover but leaves the page
   exposed to screen readers; React Aria makes the page inert, locks scroll and
   adds an underlay; Zag and the native popover are non-modal. Decided: a
   popover is modal by default for the keyboard and assistive technology (Tab
   wraps, `hideOutside` with `aria-hidden`), never for the pointer (owner
   decision), with no scroll lock; `isNonModal` gives the native behavior
   (Tab flows past it, the page stays exposed, focus leaving closes it). A
   touch screen-reader user leaves a modal popover through a close part, which
   a design system may visually hide (React Aria renders hidden dismiss
   buttons; UniAria renders nothing). Amended 2026-12-07 (owner, question
   13): modal for the pointer too, in that a press outside only closes it;
   hover and scrolling stay free, and the page is still never inert.
5. **Focus and a press outside.** Containment would pull focus back from a
   field the user just clicked outside. Decided: when a press outside will
   close the popover, containment lets focus go where the press puts it, the
   press acts on what it hit (a click on a button outside runs it; owner,
   2026-10-16), and the close doesn't restore focus when it landed on an
   element; when the press doesn't close it (not dismissable, or kept by
   `shouldCloseOnInteractOutside`), focus comes back as UI Kit's does.
   Amended 2026-12-07 (owner, question 13): this holds for a press that
   `shouldBlockOutsidePress` lets through; a blocked press moves no focus, so
   the close returns it to the trigger, as Escape does.
6. **Trigger ARIA.** Decided: `aria-expanded` always, `aria-controls` only
   while open, no `aria-haspopup` (UI Kit and React Aria: screen readers read
   most `aria-haspopup` values as "menu"). UniAria doesn't use `popovertarget`:
   it would toggle the popover natively behind the state, and its implicit
   `aria-expanded` overrides an explicit `aria-expanded="false"` (probed).
   Amended on 2026-12-21 (owner, `./native.md`, #448): UniAria still writes
   no `popovertarget`, but follows the consumer's: it cancels the browser's
   toggle and acts through the state (Opening and closing). Zag
   and Spectrum Web Components' newer popover add `aria-haspopup="dialog"`
   and keep `aria-controls` while closed.
7. **The trigger names the popover when nothing else does** (React Aria's
   DialogTrigger; heard as "dialog, Size"). The alternative was to require a
   title, `labelledBy` or `aria-label` and warn without one, as Dialog does.
   Decided: the trigger as the last fallback.
8. **One definition with trigger, anchor, arrow, title, description and close
   parts**, as Dialog, and React Aria's `Placement` strings and UI Kit's
   defaults (`'bottom'`, offset 8, container padding 12, flip on). Decided:
   yes. Amended 2026-10-16: `positionArea` (`'bottom'`) and
   `positionTryFallbacks` (`'flip-block, flip-inline'`) replaced the placement
   props, and the gaps are the consumer's margins (Positioning).
9. **Nested popovers.** A popover opened from inside another stacks above it,
   and Escape closes the top one. Two choices touch the layer stack in `dom/`:
   - A press outside both: React Aria closes only the top one (a second click
     closes the parent); the native popover and UI Kit's menus close every
     popover the press is outside of. Decided: every popover the press is
     outside of, top down, stopping at a popover that contains the press or a
     modal dialog (which, as now, closes only when it is on top).
   - Closing a popover closes the popovers opened from inside it, with reason
     `'parent'`, as the native popover and Zag do; React Aria and UI Kit get it
     by unmounting. A manual popover inside a hidden one would otherwise stay
     open, invisible. Decided: yes.
10. **Scrolling.** In CSS mode the browser keeps the popover by its trigger;
    in script mode UniAria recomputes as it scrolls. (a) Follow the
    trigger, and close with reason `'scroll'` (without restoring focus, which
    would scroll the page back) when the trigger is scrolled out of view,
    found with an IntersectionObserver. Focus does go back where the trigger
    itself is hidden, as with the overlay around it: nothing was scrolled
    (decided by the coordinating session, delegated by @tenphi on
    2026-12-24). (b) Close when any scroll container of
    the trigger scrolls, as UI Kit and React Aria's non-modal popovers do. (c)
    Follow only, as Zag; Chromium then hides it when the trigger leaves a
    scroll container and WebKit doesn't (probed). Decided: (a).
11. **The arrow part now.** UI Kit documents `hideArrow` but never renders one;
    Tooltip, next, needs it, and so does the wrapper. Decided: an optional
    arrow part in Popover now, positioned along the edge by UniAria in both
    modes.
12. **UI Kit's "a Button pressed inside closes its popover."** Every UI Kit
    Button inside a popover closes it after its handler runs, unless marked
    `data-popover-keep` or a popover trigger. That is a rule of UI Kit's
    Button, not of the popover. Decided: leave it to the design system's
    Button, which calls the popover's `api.close()` (or sets `isOpen`); UniAria
    adds nothing.
13. **A press outside a modal popover acts no longer** (owner, 2026-12-07).
    Until then one press outside closed the popover and acted on what it
    hit, as in Cube UI Kit (Resolved questions 5). React Aria's underlay,
    Radix's modal popups and native menus swallow it instead.
    Decided: a press outside that closes a modal popover is blocked by
    default. It reaches nothing else (no handler, no focus, no selection, no
    link, control or native `<select>`), any button closes it and keeps the
    browser's menu shut, and a press inside a popover below that closes a
    modal one above is blocked too. The layer stack in `dom/` does it with
    window listeners that stop the press's events and prevent their
    defaults; there is no underlay and no `pointer-events: none`, so the
    real target stays known, hover and wheel scrolling stay free, the
    element creates no node, and a touch that scrolls closes nothing. The
    opt-out is `shouldBlockOutsidePress`, `true` by default: `false`, or a
    function of the target returning `false`, lets the press close the
    popover and act, as before (options on a list's rows, right clicks on a
    canvas opening the next menu at once). Its attribute is
    `block-outside-press`, with `="false"`; the property takes a function.
    Select passes it to its Popover, Menu will too, and a submenu will let
    presses in its parent menu through with the function. Non-modal
    popovers never block, as React Aria's non-modal ones: Combobox's list
    keeps focus in its input and a press outside closes and acts. A modal
    `<dialog>`, Tooltip and a non-modal Dialog are unchanged.

## Open questions

None.
