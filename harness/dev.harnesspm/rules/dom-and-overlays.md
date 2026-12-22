---
description: 'Ids, lifecycle, SSR, overlays and positioning'
paths: ['/packages/core/src/dom/**', '/packages/core/src/components/**']
---

# The DOM and overlays

## DOM, lifecycle and SSR

- Nothing touches `document` or `window` at module scope. Every entry has a
  Node import test (`ssr-safety.test.ts`).
- ARIA relationships use stable ids from the adapter (`useId` in React and
  Vue).
  Consumers can override every id, except an item part's, which is made from
  its component's id and the item's key and moves with them (Listbox spec,
  Resolved questions 1).
- **A part keeps an id already on its element** (owner, 2026-10-19), in
  every adapter, and every reference to the part (`for`, `aria-labelledby`,
  `aria-describedby`, `aria-controls`, `aria-activedescendant`, item ids made
  from a list's id) follows it. A part's id is, in order: the id its element
  carries, its `idOf` prop (`controlId`, `inputId`, `listId`, `triggerId`),
  then `<instance id>-<part>`. The binder writes an id only on a part whose
  element has none. It reads the element's id as the element attaches,
  before every write and on a change (a mutation observer while started),
  and hands it to the instance (`instance.adoptId()`), so `ctx.ids` is live:
  read it where it is used. An id the consumer changes is followed; one they
  remove gives the part back its own. An id equal to the part's own, or one
  the binder wrote, isn't the consumer's. Item parts never adopt.
- In React the consumer's id goes after the part spread
  (`<label {...ui.parts.label} id="email-label">`), in Vue after `v-bind`. The first render can't
  see the element, so server HTML references the id the part has without
  one (its `idOf` prop, else generated) until hydration attaches the parts;
  an `idOf` prop gives the right id before then. React keeps an id it once
  adopted while the JSX drops it, since the part props then render it, as
  React Aria's `mergeIds` does. A custom element no longer copies a part's
  id into the `*Id` prop: the part keeps it, and the prop stays the
  consumer's.
- A composed component's part (Popover's trigger on Button, NumberField's
  steppers, Combobox's button) writes its id only where the element has
  none, so Button's "the consumer owns `id`" holds. Two instances bound to
  one element (a nested component's root that is also the outer's part)
  agree on whichever id the element carries: the second adopts the first's.
- Document, window and root node come from the part elements
  (`ownerDocument`, `defaultView`, `getRootNode()`), and before any element
  from `ctx.env.document`, so components work in shadow roots and iframes.
- Global singletons (layer stack, focus-visible modality) are keyed on
  `Symbol.for('@uniaria/…')` so duplicate installs share one instance.
  The modality tracker wraps `HTMLElement.prototype.focus` once per window,
  as React Aria does, so a script's `focus()` call isn't taken for a screen
  reader moving focus. iOS scroll lock wraps it once per window too, the
  first time it locks, and passes calls through while unlocked. A wrapper
  is never removed, since that would drop any wrapper installed after it.

## Overlays and positioning

- Overlays use the top layer (Popover API, `<dialog>`); nothing moves nodes
  into a portal. The Popover API is Baseline only since January 2025 (widely
  available from July 2027), so popovers detect it (`dom/support.ts`) and,
  without it, open in place: `hidden` while closed, `position: fixed` while
  open (Popover spec).
- A press outside a modal popup (Popover by default, Select's list) closes
  it and reaches nothing else, from any button, as in React Aria, Radix and
  native menus (owner, 2026-12-07; it used to act too). The layer stack in
  `dom/` stops the press's events at the window and prevents what would
  move focus, select, follow a link, toggle a control or open a menu. There
  is no underlay and no `pointer-events: none`: hover and wheel scrolling
  stay free, and a touch that scrolls closes nothing. Popover's
  `shouldBlockOutsidePress` (`false`, or a function of the target) lets a
  press close it and act, from the primary button only; Select passes it
  on. Non-modal popups (`isNonModal`, Combobox's list) never block. Popovers
  never make the outside inert; they may hide it from assistive technology
  with `dom/` `hideOutside` (`aria-hidden`). A press on a popover's own
  trigger closes it without reopening, and `shouldCloseOnInteractOutside`
  keeps it open for chosen targets. A modal `<dialog>` makes the outside
  inert natively, so a press outside a dialog only dismisses it.
- A popover in the inline state (`isInline`; owner, 2026-10-26, the inline
  popover spec) is plain content, not an overlay: no `popover`, no layer,
  nothing opens it. Popover takes over native markup (owner, 2026-12-21,
  #448, the native markup spec): the root's `popover` is UniAria's while it
  runs and the markup's again after, a button whose `popovertarget` names
  the root acts through the state, and a show or hide UniAria didn't make
  goes through it too. A native overlay open inside the top layer takes
  Escape (#447).
- A region bound with `dom/` `bindPersistentLayer` (a toast region; owner,
  2026-12-08, #362) stays live above every layer: a press or focus there
  closes and blocks no layer, `hideOutside` leaves it exposed, and as a
  manual popover it is shown again above each popover a layer opens. A
  modal `<dialog>` still makes it inert: no script lifts that.
- Nested overlays coordinate through the global layer stack: a press closes
  every layer it is outside of, top down, stopping at one that holds it or a
  modal dialog, and closing a layer closes the layers opened from inside it.
  A press inside a lower layer that closes a blocking one above is blocked
  too. Never call `stopPropagation` or `stopImmediatePropagation` in
  components (Oxlint enforces it); only `dom/` may.
- Positioning goes through one wrapper in `dom/` whose options are CSS
  Anchor Positioning's own (`positionArea`, `positionTryFallbacks`; gaps are
  the consumer's margins), in one of two modes the page picks with
  `configure({ positioning })` (`dom/settings.ts`; owner, 2026-10-16), not
  by detection. Script mode, the default, places the part in every browser
  by CSS's rules, in-house (replacing `@floating-ui/dom`). CSS mode, opt-in,
  leaves placing it to the consumer's anchor positioning: UniAria links the
  part to its anchor and reads back the side. The default changes to CSS mode
  once anchor positioning is Baseline widely available. Scenarios that place
  a part run in both modes.
