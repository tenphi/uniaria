# Interaction layer: behaviours and status

What `packages/core/src/dom/` has to do, area by area, and how far UniAria has
got. The catalogue below was compiled from React Aria's source and tests, the
reference the design doc picks for interaction depth. UniAria reimplements the
behaviour; it does not copy React Aria's API. Use the catalogue to:

- find the behaviour, edge cases and browser bugs before building an area;
- pick unit tests (`dom/*.browser.test.ts`) and propose conformance scenarios
  (owner approval) from its numbered items;
- see which items need touch, a real device or a real screen reader
  (appendix).

Source: `references/react-spectrum`, `packages/react-aria` 3.53.1 (commit
e04377c), Apache License 2.0. Paths and line numbers point there. Code adapted
from it keeps the Apache notice (see `dom/press.ts`).

## Status

Phase 2 closed on 2026-10-15 (owner) on automated evidence: Button's
conformance in three browsers and both adapters, simulated spoken output, and
parity with a React Aria button. The screen-reader matrix moved to the last
gate. What is still unbuilt below waits for the component that needs it, and
the items marked for a real device or screen reader stay open.

| Area                    | Status                                                 | Where                                                                                                   |
| ----------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 1. Press                | Built, except as noted                                 | `dom/press.ts`, `dom/repeat-press.ts`; Button conformance                                               |
| 2. Hover                | Built                                                  | `dom/hover.ts`, `hover.browser.test.ts`; Button conformance                                             |
| 3. Focus-visible        | Built                                                  | `dom/modality.ts`, `dom/focus.ts`, their tests                                                          |
| 4. Focus-within         | Built                                                  | `dom/focus-within.ts`, its tests                                                                        |
| 5. Focus scope          | Built, except as noted                                 | `dom/focus-scope.ts`, `dom/focusable.ts`, their tests                                                   |
| 6. Interact outside     | Built                                                  | `dom/interact-outside.ts`, layer tests                                                                  |
| 7. Dismissable layers   | Built, with blocked presses and persistent layers      | `dom/layers.ts`, `dom/persistent-layer.ts`; Dialog and Popover conformance                              |
| 8. Scroll lock          | Built; iOS unverified on a device                      | `dom/scroll-lock.ts`, its tests                                                                         |
| 9. aria-hidden outside  | Built                                                  | `dom/hide-outside.ts`, `hide-outside.browser.test.ts`                                                   |
| 10. Live announcer      | Built                                                  | `dom/announcer.ts`, `announcer.browser.test.ts`                                                         |
| 11. Typeahead           | Built, wired by Listbox and Select                     | `collections/typeahead.ts`; Listbox and Select conformance                                              |
| 12. Focus recovery      | Built, wired by roving focus                           | `dom/focus-recovery.ts`; `roving-focus.browser.test.ts`                                                 |
| 13. Grid focus          | Built, as `move` for roving focus                      | `collections/grid.ts`, `dom/spatial.ts`; their tests                                                    |
| 14. Panels              | Built on presence; Tabs finds closed panels            | `dom/panel.ts`, `panel.browser.test.ts`; Disclosure and Tabs conformance                                |
| 15. Stick to bottom     | Built                                                  | `dom/stick-to-bottom.ts`, its browser tests                                                             |
| 16. Drag                | Built, with move, resize, handles, spans, pointer lock | `dom/drag.ts`, `dom/reorder.ts`, `dom/move.ts`, `dom/resize.ts`, `dom/resize-handle.ts`, `dom/spans.ts` |
| 17. Inline edit         | Built                                                  | `dom/inline-edit.ts`, its browser tests                                                                 |
| 18. Lasso               | Built                                                  | `dom/lasso.ts`, `dom/cell-range.ts`, `collections/cell-range.ts`                                        |
| 19. Context menu        | Built; iOS unverified on a device                      | `dom/context-menu.ts`, `dom/consumed-click.ts`, their tests                                             |
| 20. Mobile viewport     | Built; unverified on a device                          | `dom/viewport.ts`, `dom/input-hints.ts`, their tests                                                    |
| 21. Canvas              | Built, with connections; pinch unverified on a device  | `dom/canvas.ts`, `dom/connect.ts`, their browser tests                                                  |
| 22. Virtualization      | Built; Listbox and Tree run on it                      | `dom/virtualizer.ts`, `dom/virtual.ts`, `virtual/`, their tests                                         |
| 23. Pending actions     | Built for Button and MenuList (2026-12-08, #362)       | `dom/pending.ts`, its tests; Button, MenuList and Menu conformance                                      |
| 24. Input history       | Built                                                  | `dom/input-history.ts`, its tests                                                                       |
| 25. Scroll picker       | Built, standalone; not a Listbox option                | `dom/scroll-picker.ts`, its browser tests, `<uni-listbox>`'s in elements                                |
| 26. Preview             | Built, standalone; `createStagedPreview` in history    | `dom/preview.ts`, `history/staged-preview.ts`, their tests                                              |
| 27. Auto-resize         | Built (2026-12-08, #362)                               | `dom/auto-resize.ts`, TextInput's browser tests; TextField conformance                                  |
| 28. Selection indicator | Built for Tabs (2026-12-08, #362)                      | `dom/indicator.ts`, `indicator.browser.test.ts`; Tabs conformance                                       |
| 29. Restored values     | Built (#518, #583); a real Back in every engine        | `dom/edited.ts`, `dom/restored.ts`; `early-input` and `restored` browser tests in the adapters          |

Press is complete. Button's touch scenarios use real touch input, which only
Chromium takes in the harness (DevTools `Input.dispatchTouchEvent`), so
touch runs in Chromium alone; iOS and Android specifics (§1.23, 1.26, 1.62)
still need a device. Text-selection suppression (`dom/text-selection.ts`,
§1.58-63) applies to touch presses only, as Button's spec says (React Aria now
applies it to every pointer press), and restores after 300 ms without waiting
for CSS transitions to finish (§1.61).

Decided on 2026-12-07 (#266), link opening (§1.38-44), as in React Aria: on
an `<a href>` part, Enter keeps its default whatever the part's role, so the
browser follows the link with the modifiers held; it used to be prevented
on `<a href role="button">`, which then never navigated. A role that makes
Space press it (`role="button"`, a menu item) opens it as Space comes up
through `openLink` (`dom/link.ts`, exported for Menu's link items): a
`click` on the anchor with the key's modifiers and a `detail` of 1, which
`createPress` ignores as the click its keyup causes (`ignoreNextClick`), as
React Aria's `isOpening` does. Safari on a Mac gets WebKit's `keydown` with
`keyIdentifier: 'Enter'` instead, but only with a modifier held (React Aria
always sends it there), so a plain Space stays a click every listener hears;
that path is untested, since the harness has no macOS WebKit. Not built:
client-side routing (§1.43), which stays the consumer's, through a click
listener that prevents the default, and links on non-anchor elements
(`data-href`, §1.44). Space doesn't scroll the page there, as on a button;
React Aria leaves Space's default alone on any `<a href>`. `opensElsewhere` (2026-12-08, #362) tells
whether a link press opens somewhere else (a modifier key, `download`, a
`target` other than `_self`), so a link tab follows it without selecting,
as a browser would. A link tab selects on Enter as the key goes down, not
on the click the browser fires for it: Chromium and WebKit send that click
as a virtual one (`detail` 0, no pointer type), and Firefox with `detail` 1
and `mozInputSource` 6 (keyboard), which `isVirtualClick` doesn't count,
as React Aria's doesn't. The tab marks the key so a press skips the virtual
one.

Fixed on 2026-12-07 (press review): a click stopped before it reaches the
part (a child's `stopPropagation`, or an ancestor's before the element
adapter's delegated listener) ends the press without `press` through a
document capture sentinel, as React Aria does (§1.11); it used to click the
part a second time 80 ms later, and stay pressed when that click was
stopped too. A chord, the primary button coming up while another is held,
releases the press on its `pointermove`, so the click that follows
activates, as on a native button; React Aria waits for the `pointerup`,
which comes with the other button and leaves the press on until the next
release. `createItemPress` cancels a press whose item becomes disabled, as
`createPress` does. Inside a shadow root, press reads its document
`pointerup` and `keyup` by composed path, focus within and `createFocus`
read focus from the part's own root, and the modality tracker finds a text
field in a shadow root, since the document sees all of them as the host.
In a closed shadow root a press listens at its own root first, which sees
the whole path, and a layer asks its root what is under the pointer (#620).

Fixed on 2026-12-22: a press can start before UniAria does, as on a
Cookbook site, where the press loads it. The part never saw the
`pointerdown`, so it ignored the click, while Popover had already cancelled
the browser's own toggle: the first tap on a menu button did nothing. The
click now does the whole press, focus included, when its part joined the
window's pressables after a pointer last went down (`isEarlierPress` in
`dom/press-engine.ts`). Only the browser's own click counts, and none a key makes.
`createItemPress` does the same. Checked with a
mouse in every browser, and with touch in Chromium alone; iOS needs a device.

Since 2026-12-22 (#457), Button makes press, hover and focus with the first
event that reaches it (`lazyHandlers` in `dom/lazy.ts`): a page has far more
buttons than anyone presses. Two things can't wait, so Button does them as its
root attaches: `preparePressable()`, which records that the part was there
before the pointer went down (`isEarlierPress` above), and the input tracker,
which must see the input that comes before the first focus. A root that has
focus by then gets its interactions at once. `createPress` still does its own
`preparePressable()`; `createPlainPress`, which a lazy definition uses, leaves
it to the definition.

Decided on 2026-12-07: a native control nested in a pressable part (a link,
a button, any `<input>`, a `<select>`, a `<textarea>`, a `<summary>`,
editable content) keeps its own Enter and Space. When the key's target
(`composedPath()[0]`) is such a control and not the part, the part neither
prevents the key's default nor presses, and the click the control's
activation causes presses nothing either, a disabled part's included: the
part remembers the control until just after the key comes up, since
Firefox gives the click Enter causes on a link a `detail` of 1, which
`isVirtualClick` doesn't take for a click with no pointer behind it. A
screen reader activating the control clicks it with no pointer behind it
(`isVirtualClick`), which can't be told from the click a key causes in
Chromium and WebKit, so it doesn't press the part either. React Aria's
`shouldPreventDefaultKeyboard`
reads the key's target too (§1.32-33), so it leaves the default alone, but
`isValidKeyboardEvent` reads the part, so it still presses it. A pointer
press on the control still presses the part, as in React Aria, and the part
being the native element itself is unchanged. `createItemPress`'s
`activeKey()` is the item a press started on while it lasts, the
pointer over it or not, so MenuList keeps hover off its other items until
the press ends (Menu, step 1).

Items press like parts since 2026-12-22 (#472). `createItemPress` used to have
no keys and no long press, so a grid of buttons built outside UniAria needed
a component per item; it now does all `createPress` does, for every item of
one instance. One engine runs both (`dom/press-engine.ts`), and keys
(`press-keys.ts`) and long press (`press-hold.ts`) plug into it:

- `createPress` and `createItemPress` take keys, and a long press when the
  options have `onLongPress`.
- UniAria's own lists handle their keys, so they take `createPlainItemPress`,
  the engine alone.
- Button takes `createPlainPress`, with keys but no long press (#457). Menu
  gives its trigger one with `addLongPress()`.

What differs for items: a `keydown` another handler prevented doesn't press,
since roving focus's typeahead takes Space first, and the long press
description is the consumer's (`createDescription`), one for all items.
`createItemHover` is `createHover` for items, taken from what Listbox, Tabs,
Tree, TagGroup and MenuList each did alone. Handlers get the item's key, so
one set serves every item, and `followItems()` writes the changed ones again.

Since #614, a touch elsewhere ends the hover of an item that a mouse still rests
on, as on a laptop with both; a mouse that goes on tells by its `pointerleave`.
The browser sends the resting mouse no new `pointerenter`, so in both `createHover`
and `createItemHover` its next real move hovers again (`isRestingMove()` leaves
WebKit's move after a scroll out).

Decided on 2026-12-07 (#266): a touch focuses the part only as it is
released over it, in `createPress` and `createItemPress`, as iOS focuses a
tapped control natively; a mouse or pen still focuses on `pointerdown`.
Focusing as the finger went down blurred a focused text field, and closed
its keyboard, for a touch that turned into a scroll; a scroll's or a
cancel's `pointercancel`, or a release elsewhere, now moves no focus.
React Aria leaves a touch's focus to the browser's compatibility
`mousedown`, after `pointerup` too (§1.20). NumberInput's steppers, which
focus themselves, focus the button for a touch as it presses. Drags
(`createDrag`, under Slider and Splitter, and `createArea`) still focus on
`pointerdown`: their `touch-action: none` means a touch there never turns
into a scroll. Select and Combobox already opened, and focused their
trigger, on a touch's release.

Press focus (`createPressFocus` in `dom/focus.ts`), which focuses a native
checkbox or radio a pointer presses, on it or on its `label`, focuses as a
mouse or pen press ends. A touch focuses as its compatibility `mouseup`
comes instead: its `mousedown` comes after `pointerup` and, on a label,
takes focus off the control, which gave a tap a focus, a blur and a second
focus. A touch whose `pointerdown` is prevented sends no mouse events and
focuses at `pointerup`; another press gives the wait up. Checked in
Chromium alone (`focus.browser.test.ts`); iOS needs a device.

Focus a pointer press moves doesn't match the browser's `:focus-visible`,
as focus the browser moves for a press itself doesn't. A script's `focus()`
does when nothing had focus before or what had it matched, so the first
press on a page showed a ring in CSS bound to `:focus-visible`, though
`data-focus-visible` was off (found on a Cookbook site). `focusFromPress`
(`dom/focusable.ts`) passes `focusVisible: false` in those cases, and every
press that focuses goes through it: press, item press and long press, press
focus, drag, area, canvas, preview, Slider's thumbs and NumberInput's
steppers. The option is newly Baseline (Chrome 145, Firefox 104, Safari
18.4); an older browser ignores it. A press that focuses a text field
leaves it out, since browsers always show focus there, and so does a key
held for a long press. Known limit: after `focusVisible: false`, Chromium
doesn't match `:focus-visible` for a key pressed while focus stays, as it
does after a native click (probed in Chromium 159), and `focus()` on the
focused element doesn't change it. So Escape on a popover opened by the
first press returns to a trigger without it; `data-focus-visible` is on.

Long press and repeat press (issue #116) are built on press. `createPress`
takes `onLongPress` and `longPressDelay` (500 ms), after React Aria's
`useLongPress`: a mouse, pen or touch press held over the part ends without
`press` (`pressstart`, `pressend`, `longpress`), the click its release causes
is prevented, and a touch or a pen opens no context menu until 100 ms after
the release. As in React Aria, text stays unselectable until the release,
the part gets `-webkit-touch-callout: none` while it takes a long press, and
a move of more than 10 px gives the long press up (a drag under
`touch-action: none` fires no `pointercancel`). Where React Aria runs a second `usePress` and cancels the first with
a synthetic `pointercancel`, UniAria ends the press inside the one state
machine. React Aria's `onLongPressStart` and `onLongPressEnd` bracket each
wait (`longpressend` before `pressend`, where React Aria reports it inside
its second press's end), its `pointerType` is `longPressPointerTypes`
(mouse, pen and touch by default, where React Aria takes mouse and touch),
and the target takes focus when the long press fires, as in React Aria,
even with `shouldPreventFocusOnPress`. Screen readers never long press, and
keys only when `longPressPointerTypes` names `keyboard` (#150): UI SDK's
`bindHold` holds from Space and Enter by default, for a hold-to-confirm
button, and React Aria never does, since its menu trigger has the
context-menu key. UniAria keeps React Aria's default and takes keys on
request, never on a link or a submit button, whose keydown the browser acts
on. After a key's long press, its repeats and keyup are swallowed until it
comes up (UI SDK's `swallowKey`: Enter's repeats would press again and
Space's keyup would click), and blur gives a key's hold up, as in UI SDK.
UI SDK's Escape cancel is left out: it stops the key's propagation so a
dialog around stays open, which UniAria never does. `isHolding()` and
`isHeld()` are UI SDK's `data-holding` and `data-held`; the definition
writes them and `--hold-delay`, since createPress writes no attributes.
So `longPressDescription` is React Aria's `accessibilityDescription`
(#150): a hidden element per text and root (`createDescription`,
`dom/description.ts`, React Aria's `useDescription`, but in the part's
shadow root when it has one) that `descriptionId()` names while long press
is enabled, left off in keyboard modality as React Aria's preview trigger
does, unless keys hold too. `isKeyboardOnly` is the opposite, React Aria's
tag removal hint: named only while the last input was a keyboard, or a
screen reader on a device without touch (`'ontouchstart' in window`, as
React Aria reads it). `createTextDescriptions` holds one per text
for item parts, as a menu item's spoken shortcut (Menu spec, Resolved
questions 11). `createRepeatPress`
(`dom/repeat-press.ts`) is React Aria's `useSpinButton` timing that
NumberField had inline: a step at once, then every 60 ms after 400 ms; a
touch repeats after 600 ms and steps once on a release that never repeated.
A repeat that stops at a bound keeps the press held, so the context menu
stays prevented until release, and NumberField keeps the held stepper
enabled until then. As UI SDK's hold does, the window losing focus, Escape
or a buttonless mouse move stops a repeat whose release the page missed. Neither is on Button yet: its props would
need a spec change.

Focus scope, not built yet: the focus manager (§5.44-45; Toolbar walks
the tabbable elements in its root with `focusableWalker` itself, as React
Aria's `useToolbar` does with its own), the cancelable restore event (§5.22-23),
waiting for CSS transitions before restoring in virtual modality (§5.25).
Shadow DOM (§5.49, #602, #610): a scope sees focus across open shadow
roots and slots, and Tab visits what they hold (`dom/shadow.ts`,
`nextTabStop()`). It stops where the browser's own Tab does, which
`packages/elements/src/tab-order.browser.test.ts` compares; the exceptions
are listed there and in `siblingAcross()`. The top-layer exception (§5.11) is persistent
layers (below). Focus-within doesn't
watch for a focused control becoming disabled in Firefox (§4.7).

Typeahead is a DOM-free core (`createTypeahead`, `findByText`) that each
collection component wires to `keydown`, Listbox first. That wiring owns:
calling `handleKey(event, search)` with a `findByText` search from the
focused key over the item keys; focusing the returned key without selecting
it (§11.13) and calling `preventDefault` when `isHandled`; ignoring keydowns
whose target sits outside the collection element (§11.11) or in a text input
inside an item (§11.12: React Aria's row stops their propagation, UniAria checks
the target instead); making sure an earlier Space handler, such as an item's
press, leaves Space alone while `isSearching(event.timeStamp)` (§11.7); and
not calling `handleKey` at all when typeahead is turned off (§11.14).
Select's closed trigger wires it the same way, searching from the selected
key and selecting the match instead of focusing it, as a native `<select>`
does.

Focus recovery (issue #113) follows the data, as Listbox's own does: when
the focused item leaves the collection or can't take focus anymore, focus
moves a microtask later to the next item of the old order that can, else the
previous one, else a container, without scrolling (a row a virtualized
list hasn't rendered is scrolled to and focused once it renders, as
Listbox's virtual focus is), and only while focus is
lost (on the body, or still in the item, read in the item's own tree, since
in a shadow root the document's `activeElement` is the host; UI SDK reads
the document's). `createRovingFocus` runs it for
every composite built on it. Listbox keeps its own code for it, since it
also moves its virtual focus and pins virtualized rows. `keepFocus`
(owner, 2026-12-08, #362; UI SDK's) keeps focus on an element a script
moves or a framework renders anew under the same key: it puts lost focus
back a microtask and a task later, and after every later change in the
element's tree (a mutation observer, since Firefox and WebKit drop focus
without a `focusout`), until the person acts again, focus goes elsewhere,
or 10 s pass. Lost means on the body, on a removed, disabled or inert
element, or on an ancestor (UI SDK's rule); UI SDK tries only once and
reads the document's `activeElement`. `createReorder`, `createTransfer`,
`createTreeReorder` and `createSpans` use it for the item they move, also
when the consumer applies the move later and a keyed diff (Vue's) drops
focus. React Aria has no such helper: an item of its collections focuses
itself when it renders as the focused key. Focus on the root of an empty
composite goes to the first item that arrives. Page Up and Page Down
come with grids: `gridMove()`'s `pageRows`. A `fallback` that returns
`undefined` keeps the rule for that item, so a tree sends focus to the
branch that closed around the focused row (React Aria's tree) and leaves a
deleted row to the rule. It also moves the tab stop when the item focused
last leaves while focus is elsewhere, so a tree closed by `collapseAll()`
from a button outside it keeps its tab stop on the branch around that row;
`null` leaves the tab stop to `initialKey()` or the first item. Roving focus moves focus with `preventScroll`,
then `scrollIntoView({ block: 'nearest' })`, as React Aria's collections do
(Chromium's own focus scroll centers), and ignores keys an IME composition
owns.

Controls inside items (#150) follow React Aria's grid list with its
`'arrow'` keyboard navigation (`useGridListItem`) and its grid cells
(`useGridCell`): with `hasItemControls()`, Left and Right walk the focusable
elements inside the item, then move on, and go around inside it at an end;
Tab and Shift+Tab focus the composite's last or first tabbable element so
the browser's Tab leaves from there (`useSelectableCollection`); and focus
the keyboard brings in onto a control moves to the tab stop unless the tab
stop's item holds it (its `onFocus`). Where it differs: React Aria stops
Up and Down from reaching the controls and dispatches them again from the
row, which UniAria can't do without `stopPropagation`, so a control that
prevents a key keeps it; native range and radio inputs keep their arrows;
a control that takes focus by a pointer makes its row the tab stop in any
modality, where React Aria skips that while focus is visible; and there is
no `'tab'` mode, where Tab visits a row's controls: without the option the
browser's Tab already does.

Grid focus (issue #114) is roving focus with a `move`, as UI SDK's Calendar
does, rather than a second focus manager: `gridMove()` (`collections/grid.ts`,
DOM-free) is the APG grid's keys over the collection's keys row by row with
a column count, and `spatialMove()` (`dom/spatial.ts`, scoring from UI SDK's
`nearestInDirection`) moves by the items' boxes on screen. Cells are item
keys, not `row:col` pairs, so a grid gets selection and recovery from the
collection like any list. `shouldWrapRows` lets Left and Right go on to the
next row, as a calendar's days do (React Aria's calendar moves by date).
An item that isn't rendered yet is remembered and focused once its element
attaches (UI SDK's pending move): `focus(key)` on an item with no element,
or one that can't take focus yet (a disabled item, until it is enabled),
or a `move` to a key the collection lacks, which still reaches `onMove` so
a calendar turns the month. The attach flushes the store, so a watch hears
it, and focus moves after the flush, once the binder wrote the `tabindex`;
only while focus is where it was (compared in the composite's own tree, for
a shadow root), on the body or nowhere, and for one
second at most (UI SDK waits one task, which a virtualizer's render a frame
later misses). The item focused last leaving while focus is elsewhere moves
the tab stop to its neighbour (React Aria's `useListState`), and recovery
prefers an enabled item when disabled ones take focus (Cube UI Kit).
`rootProps()` is React Aria's collection props: the root out of the Tab
order (`-1`, against Firefox's focusable scroll containers), in it while no
item can take focus, and focus on it passed on to the tab stop; recovery
falls back to it. `allowsTypeahead()` runs Listbox's `createTypeahead` and
`findByText` over the items that can take focus, in the root's language;
React Aria builds typeahead into every collection, here it is opt-in, since
the APG's toolbar has none. Modifiers (#150) follow React Aria's
`withShiftSel`: Shift and its non-contiguous modifier (Ctrl, Alt on Apple
devices) move focus as the plain key does in roving focus, `gridMove`,
`treeKeyAction` and `spatialMove`, and `navigationIntent`
(`collections/navigation.ts`) tells `onMove` which, so a list that selects
extends on Shift and leaves the selection on Ctrl. What the page keeps is
left alone: Alt off Apple (Back and Forward), Meta with an arrow, Ctrl with
an arrow on a Mac. Keys typed in a text field, in an item or as one, are
the field's, as the APG toolbar's text inputs keep their arrows.
`allowsPageKeys()` is React Aria's `getKeyPageBelow` on the DOM: Page keys
move by the root's visible height in its scroll box, to the first or last
item when it doesn't scroll, and also when a `move` leaves them alone, so a
tree on `treeKeyAction` pages through its visible rows (#150). Across and
right to left, items are measured from the root's right edge; React Aria's
`getItemRect` measures from the left there, so its Page Down goes to the
last item. A grid keeps
`gridMove`'s `pageRows`, since a page move by key order would change
column. `treeKeyAction`'s `shouldToggleOnEnter` is React Aria's Enter on a
tree with no row action. A tree virtualizes on roving focus (the Tree
spec, step 2): `layout()` tells roving focus where the rows sit, rendered or
not, so the page keys measure by it rather than by the elements, and a key
whose target isn't rendered makes it the tab stop, scrolls to it by its
position (the virtualizer's `scrollTo` after the flush) and focuses it once
its element attaches, as a pending item does. Tree pins the focused row, the
tab stop and the row focused last, with the branches around them, so the
fallback for a branch that closes around focus finds its element. Not
built: virtualizing a grid on roving focus, which waits for a component
that virtualizes one.

Panels (issue #118) are `createPresence` plus UI SDK's `bindPanel` ideas:
`hidden="until-found"` behind detection (`supportsHiddenUntilFound`, not
Baseline: no Safari), `beforematch` calling the definition's `onReveal`,
which reports the existing `browser` reason, the attribute put back when an
opening is refused, the attribute left for the browser to remove after its
own `beforematch`, since the HTML spec's ancestor revealing algorithm stops
before an outer closed panel once the inner one lost it during its event
(#185), and `--panel-height` and `--panel-width` measured while
opening and closing (`interpolate-size` isn't Baseline), caught up on start
after a change made while stopped, as presence does, and taken at once for
a change that is the panel's initial state all the same (`shouldSkipEnter`,
`shouldSkipExit`: a disclosure's group linking after it started). Tabs
takes the finding part as `createFindable` (2026-12-08, #362), behind its
`isFindable` prop: one per Tabs, binding each panel while the prop is on (a
`hidden` observer and a `beforematch` listener per panel, none while it is
off), so the panel being revealed keeps `until-found` while the browser
removes it, and only that one. `createPanel` binds its one panel the same
way, only while `isFindable()` is on, so a disclosure that isn't findable
(or is disabled) takes no `beforematch`, a script's included. Tabs takes no presence or size variables
from it, since its panels show at once.

Restored values (#583) are `followRestored` in `dom/restored.ts`, beside
`isEdited` (`dom/edited.ts`, #518), which reads what a person did before the
component started. After Back, Chromium puts the values of native controls
back a few milliseconds after `DOMContentLoaded`, without an event, which is
after a module script started the page; with an image that takes long, `load`
comes much later. It does so only when the navigation's type is
`back_forward`, never after a visit or a reload. So only in such a page, a
component reads its control once more, two nested timeouts after
`DOMContentLoaded`: the value was there in 288 of 288 Backs, slow ones
included, and one timeout or one frame was often too early (measured, #585).
What the component and its control hold is noted again at `DOMContentLoaded`,
so a default that a script set before isn't a person's change. All controls
are noted before the first one takes anything, and before any component writes:
one field's change makes its form write the others again, one radio's write
unchecks another, and a hover or a focus in those milliseconds makes a
component write its old value over what came back. A field that a person
changes meanwhile, told by its `input` or `change`, is left alone, and so is
one whose value changed.

A component that stops in those milliseconds and starts again on the same
control, as in React's StrictMode, keeps what was noted.

What came back, and what a component finds in its control as it starts (#518),
ask in one line (`askInTurn()`, #595), in the order the components started. A
field whose value no code of the page holds asks at once. The others ask one
after another within one task, or the fields of one state object would each
write over the last one's change, and a person who acts meanwhile would meet a
field that still shows its old value. React renders in a microtask only what
was set during a person's event, so each asks in a `change` event sent to an
element of no document, and the next one waits 10 microtasks: with that, 12 of
12 fields of one React state object kept their values, without it 2 (measured,
#595). An owner that refuses holds nobody up. One that answers in a later task
is not waited for. A form checks what came back
without announcing the errors. The browser saves no
control with `autocomplete="off"` and no hidden input (measured, #586). With a
real Back in an iframe (measured on CI), Firefox puts the values back before
the page's first script, which #518 covers, and only to controls in the page's
HTML, not to those a script made. Playwright's WebKit puts none back.

The selection indicator (2026-12-08, #362) is UI SDK's `bindIndicator` as
`createIndicator`: the selected item's box, measured against the list's
padding box, written as custom properties on the list, with `start` and
`end` from the list's right edge in right to left, over its scrolled
content, and without a scale around it (the rect's size over the list's
layout size). It measures again on a selection, a resize of the list or an
item (one `ResizeObserver` per indicator), an item's element detaching (the
target may go while its item stays), a `dir` change around the list and a
change in the items, after the store has flushed, so the binder has
written the change first. `dir` is watched by `watchDirection()` in
`dom/locale.ts`: one `MutationObserver` per root node (the document, and
each shadow root the list sits in), shared by every indicator there, as
`watchLanguage()` shares one for `lang`. A list that isn't rendered
(`checkVisibility()` false) keeps its last box, so a closed container
doesn't make the indicator jump from zero; the variables are left out
until the first measure, with `data-measured` marking when they hold one.
`directionBetween` compares the centres of the item left and the one
selected along the orientation, as UI SDK's function of the same name
does. React Aria has no indicator: its `SelectionIndicator` is a view
transition in React Aria Components.

Stick to bottom (issue #120) is UI SDK's `createStickToBottom` as an
interaction on a part: following while at the end, letting go on a wheel,
touch or key going up before any frame lands, `hasUnseen`, and
`keepDistanceFromEnd()` (UI SDK's `prepend()`). The row that keeps its place
while not following is React Aria's (`ScrollAnchor.ts`'s
`captureScrollAnchor`): the row nearest the top whose top edge is in view,
else the least clipped, where UI SDK takes the first row partly in view,
which moves when that row grows above the view. Fixes over UI SDK: a
resize that lands after the reader scrolled but before the scroll's event
takes the scroll first instead of snapping back to the end; rows are
observed by their border box, so padding that grows counts; a wheel or key
that a scroller inside takes (a code block that can still go up, or one
with `overscroll-behavior`) doesn't let go; and a scroll up by the reader
forgets the position set here last, which a scroll to the end that moved
nothing left behind, so the scrollbar coming back to the end follows
again. A `smooth` `scrollToBottom()` lands at once while the page's window
matches `(prefers-reduced-motion: reduce)` (decided 2026-12-07), read at
the call from the element's window (`dom/motion.ts`); it is the only
smooth scroll UniAria starts besides scroll lock's iOS scroll into view
(§8.11), which follows the same rule. React Aria
anchors through its virtualizer's layout instead and follows the end only
within `threshold` with no notion of letting go; its chat announces new
messages only while focus is in the prompt, which is left to the definition.
Not built: anchoring through a virtualizer, whose rows aren't all in the
DOM.

Decided on 2026-12-07 (#266), a slow touch: a `touchmove` used to only
forget the position set here, leaving its scroll to decide, as in UI SDK,
since a touch may still turn down. A finger dragged slowly while content
grows every frame then never got `threshold` from the end, and following
snapped it back each frame. Now a finger that has moved 8 pixels down the
screen (up the content) from its highest point since it touched, more than
it moved across, lets go, unless a scroller inside takes it; while it keeps
going that way, a scroll within `threshold` of the end doesn't follow again,
and moving 8 pixels back up the screen ends that. Only the first finger
counts, and a second one (a pinch) none. Checked in Chromium with real touch
input through DevTools (`cdp()` in `stick-to-bottom.browser.test.ts`), where
the browser's touch slop and scroll apply. On a phone, open
`/stick-to-bottom-touch.html` on the docs site
(`apps/docs/public/stick-to-bottom-touch.html`, its script built from
`apps/docs/demo/stick-to-bottom-touch.ts`).

Scroll picker (#362, decided 2026-12-08) is UI SDK's `bindScrollPicker`, a
standalone binding on the element that scrolls, so no component's API
changed: the option at the center of a scroll-snapping listbox is its
value. From UI SDK: scrolling selects what the center passes and settles on
the nearest enabled option at rest (`scrollend`, else 120 ms without a
scroll, since `scrollend` is only Baseline 2025); the list's own selection
glides there without selecting on the way; a mouse drag turns snapping off,
coasts after a flick (`projectDistance`) and presses nothing on release;
Page Up and Page Down where the list doesn't take them; `--picker-offset`;
measuring through a scaling transform and right to left. Beyond UI SDK:
UniAria's Listbox moves only focus with its keys, so focus a key moves
between options selects and centers it, after the key's handler is done,
since the Listbox scrolls the focused option into view afterwards (End used
to cut the glide short); Tab into the list goes on to the selected option,
which the wheel may have moved since the option focused last (Firefox
scrolls the focused option into view first); a glide something cut short
goes on to its option once more; focus from a pointer or a screen reader selects
nothing; a disabled or read-only list selects nothing and settles back on
its value; the center is the snapport's, inside `scroll-padding`; an
instant scroll of its own that something moved within the frame counts as
a person's scroll; Page keys reach a list in a shadow root; and the click a
drag's release causes is consumed and prevented, never stopped. Not built,
and each needs a Listbox spec change: a Listbox prop that binds it, a way
to keep the Listbox from scrolling the focused option into view (UI SDK's
`keepInView`), and selection that follows focus. React Aria and Cube UI
Kit have no wheel picker: their date and time fields are spinbutton
segments. Touch and momentum are the browser's own scrolling, unverified
on a device.

Files from outside (FileField spec, step 2) are `createFileDrop` in
`dom/file-drop.ts`, with `readPastedFiles` and `followPastes`. UI SDK's
`file-drop.ts` gave the tracking of page drags, the guard and the rule about a
paste's text. Where it differs: one tracker per window works out who gets the files
in the capture phase, before any area's own handler, so the innermost area wins
whichever framework it is in; each area takes them in its part's handler, so an event
that the page prevented there stays with the page; and what ends a drag is the
`dragleave` of the last entered element, not a set of entered ones. An element that is
removed sends none (measured), so after a second without any event the drag is over.
A closed shadow root enters and leaves as its host, which is counted. With real drags in
Chromium (DevTools' `Input.dispatchDragEvent`): a file dropped beside the area opened a
new tab without it, and nothing happens with it.

Drag (issue #111) is React Aria's `useMove`, which Cube UI Kit's resizable
panels and column resizers use, with UI SDK's `bindDrag` additions. From
React Aria: the press's default is prevented (no text selection, no native
drag), moves are measured from `clientX` and `clientY` (`movementX` is 0 in
Safari and scaled on Android Chrome), touch keeps text unselectable until it
lifts, and each arrow key is a drag of its own with a delta of ±1. From UI
SDK: `threshold` before a pointer drag starts, `onDragStart` returning
`false`, pointer capture, Escape canceling (with its default prevented
rather than its propagation stopped), a mouse moving with no button down
ending the drag, and the click after a drag of 3 px or more prevented, only
in the release's task. Where it differs from React Aria: `offsetX` and
`offsetY` since the press come with each report, so a size is its start
value plus the offset with no rounding adding up; `pointercancel`, Escape,
the window losing focus (dnd-kit cancels when the page is hidden), disabling
and stopping end the drag with `isCanceled`, so the definition puts back what
it moved, and `dragend`'s `cause` says which (decided 2026-12-07), so a
value control tells them apart: Slider, Area and Splitter put the value
back on Escape and the window losing focus, and keep what the drag reached
on `pointercancel` (a touch that scrolls, a system gesture), disabling and
a stop; a stop also commits what a press that never moved or a held key
reached (settled in #266); a new press of the same kind ends a drag whose
release
the page missed; and the part gets `touch-action: none` inline, yielding to
the consumer's, where React Aria leaves it to the consumer. Arrows are
physical, as in both. `shouldStart` and `pointerTypes` came with the lasso.
The interactions that ask for a value (`createReorder`, `createTransfer`,
`createTreeReorder`, `createMove`, `createResize`, `createSpans`,
`createViewport`, `createConnect`, `createArea`, `createCellRange`) ask
through a callback that gets the change's details (`requestChange` in
`dom/change.ts`), and take the change as refused only when those are
cancelled: by the consumer, or by the owner of the bindable they were
passed on to. Neither what the callback returns nor what `Bindable.set()`
returns is read, since a controlled value arrives on the owner's next
render, after the request. Those that start a drag on a press offer it to
`createDrag` and take it only in `shouldStart`, so a second finger, which
the drag leaves, never replaces the first one's press.

Pointer lock came with NumberField's scrub area (#362), from UI SDK's
number input: with `shouldLockPointer()`, a mouse drag asks for the lock
once it starts, where `supportsPointerLock()` finds `requestPointerLock`
(not Baseline: no Safari on iOS; a page forces it off with the fallbacks
switch's `{ pointerLock: false }`). While locked, the offsets go on by
`movementX` and `movementY`, and `x` and `y` stay where the pointer was
locked; when the lock ends mid-drag, the offsets go on from where they were
and `clientX` counts from there. A refusal, thrown or rejected, leaves the
drag unlocked; the drag releases the lock when it ends, and one granted
after that at once. Its listeners go once nothing more can come, also when
the lock ends mid-drag, so a stale one never releases a later drag's lock.
Only a lock the drag asked for counts: one held for something else is
neither read nor released. Each report's `isPointerLocked` says which; a
`dragend` Escape caused carries its `keydown`. React Aria
and Cube UI Kit have no pointer lock. Touch and pen never lock, and the
lock's own Escape, which the browser may keep from the page, leaves the
drag going on unlocked, unverified on a real device or Safari.

Resize handles (Splitter spec, Hit area and cursor; #362) are UI SDK's
`resizable-handles.ts`: `bindResizeHandle()` in `dom/resize-handle.ts`
registers a handle, and one set of listeners per document finds the handles
a press or a hover is on or beside (10 px for a mouse or a pen, 24 for a
touch), starts the drag of the nearest and of one that crosses it, and shows
the cursor on the whole page. The press is heard on the window, after the
page's handlers and those custom elements delegate to the document, so
content that prevents it keeps it. The click after a press beside a handle
is stopped at the window. Where it differs from UI SDK: the cursor is in an
anonymous layer, never `!important`; what is laid over the container keeps
its presses with its markup in a panel too; a hover ends over a frame; and a
double-click beside a handle is the handle's. A touch beside a handle is
held from scrolling by preventing its `touchmove`, from a listener added as
it goes down: unverified on a real iPhone.

Reordering (issue #111) is UI SDK's `createReorder` on `createDrag`, with
the DOM-free math in `collections/reorder.ts` (`moveKeys`, `dropIndex`,
`gridDropIndex`, UI SDK's `movedTo`, `dropIndex` and `gridDropIndex`). It
added the `drag` change reason. Enter or Space grabs, as in UI SDK, the
arrows, Home and End move a draft, Enter or Space drops, Escape, Tab and
focus leaving put it back; `allowsAltArrows` adds the APG rearrangeable
listbox's Alt+Arrow moves, off by default since Alt+Left is Back off Apple
platforms. Where it differs from UI SDK: Escape is only prevented, never
stopped; the keys come from `grabKeys()`, so a list where Space selects
grabs with Enter alone, as React Aria's keyboard drag starts (Enter and
Space still drop, whichever keys grab); a key from a
control inside the item, or a press in a text field, is left to it; and
`itemProps(key, handlers)` takes the item's other handlers, keeps the keys
it takes from them, and ends their press with `dragstart` when a drag
starts, since a press doesn't check `defaultPrevented`. With
`hasPreview()` (UI SDK's `preview`), a copy of the item from
`bindDragPreview` follows the pointer in the top layer while the item marks
where it drops. Where the copy differs from UI SDK's: UniAria elements
inside it become plain elements, since an upgraded copy would start an
instance that joins its group or form through an id, while other custom
elements stay (`isUniHost`), so another library's icon that renders into
its shadow root shows in the copy; a copy of an element in a shadow
root goes into that root, so its styles apply; it also keeps the wrapping
and a list item's marker (the body's `disc` showed one on a copied `<li>`),
and its fields leave the forms they name with `form`, which they would
otherwise submit and validate with twice. A grid's rows come from the
items' boxes (`gridRows`): an item starts a row once it starts below the
shortest item of the row so far, and a row reaches to its lowest bottom or
the next row's top, so a short item beside a taller one (images in a grid,
`align-items: start`) counts by its row, where UI SDK compares the pointer
with each box and Up and Down counted a row by equal tops; an item that
spans two rows still starts the second. Focus goes back where it was in
the item, a handle or a "Move up" button, else the item, after a key, a
pointer drop or `move()`, as UI SDK's `keepingFocus` does; before, a
handle-only list (a button handle on an item that takes no focus) lost
focus to the body on the first move, so the keys stopped. Items that
change mid-move keep a moved block after the same item (an item added
before it used to shift it), and a block not moved yet follows the item,
as `createTransfer` and `createTreeReorder` do, so a drop without a move
never undoes the owner's change. Not
built: a key hint on each item (React Aria's
`aria-describedby`) and React Aria's native drag and drop, which UI Kit's
ListBox reordering uses; moving between lists is `createTransfer`, below.
A stop mid-move ends the draft and invalidates its items itself, since
watchers don't run once the instance has stopped, so a restart (Vue's
`<KeepAlive>`) shows nothing picked up. It ends the draft before it
cancels the drag, so the drag's end finds nothing to put back and
announces nothing; `createTransfer` and `createTreeReorder` stop the same
way, and the same happens when the dragged item (or, in a transfer, the
list it moved to) leaves mid-drag, so its copy, its auto scroll and its
`--drag-x` go with it rather than staying until the release.

All three read the reading direction from the list: `createTransfer` from
its list part, `createReorder` and `createTreeReorder` from the moving
item's parent element, so an item with a `dir` of its own swaps nothing
(the pointer used to read another item, and the keys the moving one).
`isReversed()` on `createReorder` and `createTransfer` is for a list laid
out in reverse (`column-reverse`, `row-reverse`): the drop math counts the
other way along the axis (`dropIndex` and `gridDropIndex` with
`isReversed`, which a right-to-left row flips back) and each arrow's step
flips, so both follow the screen. Home and End keep the first and last
place, the positions screen readers hear, and a grid's rows still run top
to bottom. It is an option, not read from computed style, which every
pointer move would read; a tree has none, since it runs top to bottom.
During a pointer drag, the arrows, Home, End, Page Up, Page Down, Enter,
Space and the grab keys are prevented, never stopped, and `itemProps()`
keeps them from the item's other handlers, so roving focus, which ignores
a prevented key, and a press or a selection don't act under the pointer;
before, only Escape, the drag's own, was taken. A key whose target isn't
an item (focus on a list with `aria-activedescendant`) isn't seen.

Moving between lists (#111) is UI SDK's `createTransfer`: `createReorder`
across lists, with a draft of every list, one `onTransfer(lists, change,
move)` at the drop (reason `drag`, `move` saying what went where), the
arrows along a list moving in it and the arrows across moving to the next
list that `accepts()` the item at the same place, a pointer drag that
always floats a `bindDragPreview` copy and goes to the list under the
pointer or the nearest, auto scroll, and focus following the item into its
new list. React Aria has no keyboard move between lists (its
`useDraggableCollection` and `useDroppableCollection` drag between them
with the native drag and drop API, and a keyboard drag picks a drop target
with Tab), so UI SDK's keys stand. Where it differs from UI SDK: `axis`
also takes lists of items that run left to right, stacked; the reason is
`drag` with the source saying how, as in `createReorder`; `listProps()`
marks the list the item is in (`data-drop-target`); and keys, presses and
text fields are handled as in `createReorder`. Not built: moving into a
virtualized list.

Reordering a tree (#111) is UI SDK's `createTreeReorder`: the tree is a
flat list of `{ key, level }` rows, levels from 1 as `aria-level` counts
(UI SDK's depths start at 0), an item and the rows under it move as one
block through a draft, and the drop asks once (`onTreeReorder(rows,
change, move)`, reason `drag`, `move` naming the new parent and place). Up
and Down move it between the rows on screen at the level it aims for,
skipping places it can't go; Left and Right take it out a level and in
one; a pointer goes a level per `indent()` sideways; a block never adopts
the rows below it (`treeLevelRange`), and `maxLevel()` limits its deepest
row. The pure math is in `collections/tree-reorder.ts`. React Aria's tree
drags with the native drag and drop API, and a keyboard drag picks a drop
target with Tab, so UI SDK's keys stand; Cube UI Kit's tree table only
drops on rows its `dropOnRow.isTarget` accepts, which `accepts(key,
parent)` covers here, at the nearest level a parent takes the row. Where
it differs from UI SDK as well: the pointer drag scrolls near an edge and
keeps the row under the pointer (`--drag-x`, `--drag-y`) without a
preview, as `createReorder` does; Home and End go to the first and last
place the row fits rather than giving up where it doesn't; the keys skip
a place inside a collapsed item (one whose rows are all off screen) as
they skip a refused one, since the row would leave the screen and focus
with it, while a pointer may still drop there; and keys, presses, handles
and text fields are handled as in `createReorder`. A row is on screen when
it has an element that isn't `hidden`, so a tree that renders every row,
closed branches' rows `hidden`, moves past them as past rows it doesn't
render. Tree runs on it (the Tree spec, step 3): Alt+Enter picks a row up
through `grab()`, since Enter and Space press a row, and a mouse or pen
drags it with a preview. A virtualized tree reorders among the rows it
renders, so Home and End stop at the first and last of those. Not built:
expanding a collapsed item a row moves into, and keys that reach rows a
virtualized tree doesn't render.

Moving in two dimensions (issue #123, reduced scope) is UI SDK's
`createMove` on `createDrag`: a pointer drags an item, or its `group()`,
through a draft offset the items get as `--move-x` and `--move-y`, and the
drop asks for every position once (reason `drag`); Alt with an arrow
nudges a `step()` (reason `step`); `snap()` returns the offset and guides;
`scale()` follows a zoomed canvas; Escape puts the items back. React Aria
has no keyed equivalent (its `useMove` is `createDrag`). Cube UI Kit's one
real case is Cube Cloud's dashboard board, outside the package: its
`BoardDragActiveProvider` publishes a flag that flips only as a board drag
starts and ends, so `Tabs` doesn't render on every move, which a selector
on `draft() !== null` gives here. Where it differs from UI SDK: the draft stays inside `bounds()` for
the whole group, so nothing jumps back on the drop, and so does a nudge, so
a group at a bound keeps its gaps; a call from code lands
where it asks rather than on whole units; the items, or a `handle`, get
`touch-action: none`; a press in a text field, or one a control inside the
item prevented, is left to it, as in `createReorder`; and the offset is
CSS variables the consumer applies, not an inline `translate`, as
`createReorder`'s `--drag-x` is. A nudge leaves out the group's keys
`positions()` lacks, as a drop does; a `step()` of 0 is whole units, as
in `createResize`; and a drag scrolls for the item the pointer holds,
not the group's first, which may have no element. Everything #123 lists
is built: `createConnect` is the last.

Resizing boxes (issue #123) is UI SDK's `createResize` on `createDrag`: a
press on a handle (`n` to `sw` by compass point) that moves 3 px drags its
edges through a draft box, a press on the box moves it (`allowsMove()`),
and the drop asks for the boxes once (reason `drag`); Shift on a corner
keeps the starting ratio unless `aspect()` sets one; the arrows on a
handle move its edges (Shift a large step), an edge handle along its own
axis only, and on an edge Home and End reach the smallest and largest
size and the Page keys take a large step (reason `step`); `snap()`,
`scale()`, Escape and `draw()`, which pulls a new box out of a press on
empty space and leaves one a box or a handle took (UI SDK's `accepts()`),
are UI SDK's. Handles are sliders, as in UI SDK's image
cropper, so a screen reader in browse mode passes the arrows on: the value
is the width (the height for `n` and `s`) with the size as its text,
following the committed box rather than the draft, so a drag is heard
once; a move, a drawn box and a call from code are announced, since no
focused slider speaks for them. Where it differs from UI SDK: every box
always carries `--resize-x`, `--resize-y`, `--resize-width` and
`--resize-height` (the draft's while dragged), so one CSS rule places
every box with no inline `left` or `top`; a drop or a key puts the edges
it moved on the grid and then inside the limits again, rather than
rounding the whole box, which could leave them; Alt with an arrow moves
the box, as on `createMove`'s items, rather than plain arrows; handles
carry no cursor (`resizeCursors` lists them for the consumer's CSS);
`isDisabled()` stops the user only, so `resizeTo()` and `resizeBy()` still
work, as `moveTo()` does; `resizeTo()` lands inside the limits rather
than as given, `aspect()` included (the size that changed more leads, as
on a corner); and a drag ends the press `itemProps()` was given with its
`dragstart`, as in `createReorder`. A drop asks for no box `boxes()` lost
mid-drag, like one another person deleted, and a box drawn on a surface
that scrolls itself grows with that scroll. React Aria has no box resizing (its
`useMove` is `createDrag`); Cube UI Kit resizes one edge at a time
(`ResizablePanel`, `ColumnResizer`, with a focusable `separator`), which
Splitter covers.

Spans on tracks (issue #123) are UI SDK's `createSpans` on `createDrag`
and the span math in `collections/spans.ts` (`spanValueOnGrid`,
`fitSpan`, `isSpanFree`, `stackSpans`): a press on a span that moves 3 px
moves it along its track and to the nearest track across, one on an
`edge` part resizes it, and one on an empty stretch draws a span
(`create()`, the start floored and the end ceiled onto the grid, as in UI
SDK); the spans live in a draft the definition renders, since a span
changes track, and the drop asks for them once (reason `drag`); a click
on a track makes a span `size()` long; the arrows along a track move a
focused span a step, with Shift its end, the arrows across move it to the
next track in `tracks()` order or document order, and Delete or Backspace
delete it (reason `step`, and `clear` for a delete); with
`allowsOverlap()` false, a drag stops where the span would overlap
another. Where it differs from UI SDK: every span carries `--span-start`,
`--span-size`, `--span-lane` and `--span-lanes`, so one CSS rule places
spans and their lanes, rather than an inline style; edges are an item
part, not `data-span-edge` markup, and only they get `touch-action:
none`, so a timeline full of spans still scrolls by touch; Delete reports
`clear` and `allowsDelete()` turns it off; a click that makes a span
reports `press`; a track a moving span is over carries
`data-drop-target`, as `createTransfer`'s lists do; spans that change
mid-drag keep the dragged one where it is, or end the drag if it went;
and keys, presses and text fields are handled as in `createMove`. A press
becomes the one a drag runs from only once `createDrag` takes it
(`shouldStart`), so a second finger or another pointer never takes over a
drag, nor makes a span; `createConnect` does the same with its ports.
React Aria and Cube UI Kit have no spans.

A canvas's pan and zoom (issue #123) is UI SDK's `createViewport`, in
`dom/canvas.ts` (`dom/viewport.ts` is the mobile viewport): one
`transform` on a world part pans and zooms every item, and
`toCanvas`, `toScreen`, `rectOf`, `visible`, `fit` and `reveal` are UI
SDK's math, with the origin at the surface's padding box rather than its
border box. The wheel pans and Ctrl or ⌘ with it zooms at the pointer
(clamped to ±50 px a turn, `e^(-delta / 100)`); a trackpad pinch arrives
the same way in every engine, Safari from 15, so no `gesturechange`
handler is needed. A press on empty space (`shouldPan()`) pans after
3 px and prevents the click after, a second finger pinches, and the middle
button or Space held pans from anywhere; that press is taken in the
surface's capture phase with `preventDefault()`, never
`stopImmediatePropagation()`, so `createMove`, `createResize` and
`createSpans`, which leave a prevented press, leave it. The wheel listener
is the surface's own and not passive, since React and a document-level
delegate both register wheel listeners passive, where `preventDefault()`
does nothing. Where it differs from UI SDK: the view goes through
`view()` and `onViewChange()` with the shared reasons (`scroll`, `drag`,
`step`, `focus`, `action`); a wheel over a box inside that can still
scroll that way scrolls it, as React Flow's `nowheel` class lets a
consumer ask for by hand; Shift with a vertical wheel pans across; the
arrows pan a focused surface; keyboard focus reveals the item it reaches,
but focus a press moved doesn't, since createDrag focuses an item as it
grabs it; and a scroll the browser gives the surface (focus and
`scrollIntoView()` scroll an `overflow: hidden` box) becomes a pan once
it ends (`scrollend`, else 120 ms after its last `scroll` event, since
`scrollend` isn't Baseline), so a smooth scroll isn't cut short, and only
goes back with `revealsFocus()` false, instead of UI SDK's findable pane with a spacer, which adds a node to the
consumer's tree. Not built: find in page reaching an item off screen,
which needs that pane, and panning near the edge while an item drags.
React Aria and Cube UI Kit have no canvas.

Drawing connections (issue #123) is UI SDK's `createConnect` on
`createDrag`: a press on a port that moves drags a loose line whose end
snaps onto the nearest port `canConnect()` allows within `radius()` (28
screen px), measured as the drag starts, and letting go there calls
`onConnect()` (reason `drag`); the keyboard begins at `start(port)`, from
a key the definition puts on the focused node, since ports are small and
usually `aria-hidden`, and `keydown()` sends each arrow to the nearest
allowed port that way (`nearestInDirection`), Enter or Space connects
(reason `option`) and Escape or Tab lets go, every step announced
assertively. Ports carry `data-connect` (`source`, `target`,
`candidate`). Where it differs from UI SDK: `createDrag` takes the press
and prevents it, so a node's `createMove` leaves it, rather than
`stopPropagation()`; a press that never moves draws nothing, rather than a
draft at once; a press anywhere lets go of a keyboard connection, which in
UI SDK only Escape and Tab do; ports get `touch-action: none` from the
interaction rather than the consumer's markup; a port's default name is
its `aria-label` or text before its key; messages get both ports' names
rather than a `label` function; and `onDraftChange()` lets the loose line
be drawn without a render. A port that left the page since the drag or
the keyboard began is passed over: nothing snaps to it, and a drop from
or onto one, or Enter onto one, connects nothing. React Aria and Cube UI
Kit have no connections.

Virtualization (issue #127) is UI SDK's `createVirtualizer` as
`dom/virtualizer.ts`, on the `Virtualizer` engine `@uniaria/core/virtual`
supplies (TanStack's `virtual-core`, behind UniAria's interface), and
Listbox's virtualization (its spec, `components/listbox/virtualization.md`)
now runs on it, adding only sections, option positions and Page Up and Page
Down by geometry. It renders the rows in and near the view plus `keep()`'s
keys, positions them with `translate` and logical insets through the
binder, measures rows by key with a `ResizeObserver` (ignoring a hidden
row's 0), and before the scroller has a size renders the first
`initialItemCount`. `scrollTo(key, { align })` takes `auto`, `start`,
`center` and `end`; the scroll margin is measured from the `list` part, and
again when what comes before it inside the scroller resizes (never the list
itself, whose length it writes: observing that loops the `ResizeObserver`),
so a sticky header inside the scroller is counted and a row scrolled to
shows below it, as UI SDK's `scrollToIndex` does (the engine's own
`scrollMargin` would put it under the header); `onEnd()` runs once per row
count when the last row in view, without the overscan, is within
`endThreshold` rows of the end, as UI SDK's does. The engine lets a scroll
that keeps a row in place land once the binder has written the list's new
length (`committed()`, TanStack's `_willUpdate`), so a row growing above
the view at the end of the list doesn't move it; it starts at the
scroller's offset (TanStack's `initialOffset`), so a restart doesn't scroll
back to the start; it writes a right-to-left horizontal offset signed, as
it reads it; it shows the rows shifted while TanStack holds a correction
during an overscroll bounce or an iOS fling; and rows already rendered when
measuring turns on are observed from then on. Where it differs from UI SDK:
rows are keys, not indexes; `overscan` is 10, Listbox's, not 4; the margin
is measured rather than given in px; and find in page doesn't reach rows
that aren't rendered (UI SDK's `findable`), nor does a grid or masonry
(`lanes`) virtualize. React Aria's virtualizer keeps the focused row
rendered as `keep()` does; Cube UI Kit virtualizes flat lists with
TanStack's React package.

The gesture math (issue #123) is UI SDK's `/gesture` as its own entry,
`@uniaria/core/gesture`: a velocity tracker (least squares over 70 ms, 0
after 40 ms at rest), `projectDistance`, `solveSpring`, `rubberBand` and
`sectorOf`, DOM-free. A spring adds `isSettled(t)`, and invalid arguments
throw. React Aria and Cube UI Kit have none.

Motion (`packages/core/src/motion/spec.md`) is built, as its own entry,
`@uniaria/core/motion`, on the solver above: `springEasing()`, a spring as
`linear()`; `createSpring()`, one element on springs that turn around at
their speed, played by the Web Animations API, so presence waits for them;
and `createLayoutMotion()`, items that slide to a new place. All land at
once under reduced motion. It may import `dom/`; `dom/` never imports it, and
takes a spring from the consumer instead (`createSwipeActions`' `spring`).
React Aria and Cube UI Kit have none.

Swipe actions (issue #123) are UI SDK's `createSwipeActions` on
`createDrag` and the gesture math: a press that moves 8 px across, more
than up or down, swipes the row's `content` through `--swipe-x`; a release
past half the actions, or a flick (0.3 px/ms), opens them; past them a row
resists, or with `onFullSwipe` runs the action past `fullSwipe()` of its
width (`data-full` first); one row opens at a time, and a press outside or
a tap on the open row closes it; Left and Right open a side and move
through its actions, the arrow toward the content and Escape close it; a
closed side is `inert`; rows get `touch-action: pan-y`. Where it differs
from UI SDK: Escape and a cancelled pointer put the row back as it was
rather than settle it; `onOpenChange` reports each change with its
details; the two sides are two item parts; the open offset is measured as
the row opens, so `connectItem()` reads no layout; and a swipe ends the
press `rowProps()` was given with its `dragstart`, as in `createReorder`.
createDrag prevents the press's default, so a press on a button in the
content doesn't focus it (a press on the open actions isn't a swipe, and
keeps its default).
With `spring`, a row settles on it at the speed it was let go with, over the
consumer's `translate`, and a swipe that starts meanwhile takes it from
where it shows.
React Aria and Cube UI Kit have no swipe actions.

A two-dimensional value (issue #123) is UI SDK's `createArea` on
`createDrag`: a press moves the thumb under it and a drag follows (y bottom
to top, x with the reading direction), Escape puts the value back, the
arrows step an axis (Shift ten steps), Page Up and Page Down step y by a
tenth of its range, and Home and End take x to its ends. What screen
readers get is React Aria's `useColorArea` rather than UI SDK's single
`role="slider"` thumb, since a lone slider can't tell a phone's screen
reader about the second axis: two native range inputs inside the thumb,
`aria-roledescription` "2D slider", the one last used the only Tab stop and
the other `aria-hidden` until a key or a swipe changes the value, Up and Down moving
focus to the y input, each input saying its axis first and then the other,
and both reachable on iOS and Android, where a swipe sets one. Where it
differs from React Aria: Home and End go to x's ends, as UI SDK's and a
native range's do, not a page step; Shift steps ten steps rather than a
page; and a swipe's `input` commits at once, as in Slider, a controlled
value once it arrives as asked (`dom/asked.ts`, which also
has the rule for an owner that answers late). Where it differs
from UI SDK as well: `onCommit` reports only a change, once held keys are
let go (Slider's rule); the position is `--area-x` and `--area-y` in
percentages, from the inline start and the top, rather than an inline
`inset-inline-start` and `top`; and the reasons are Slider's (`press`,
`drag`, `step`, `input`). Escape and the window losing focus put back the
value exactly, even one off the step grid, a press that hasn't moved yet
included (decided 2026-12-07; the press listens for the blur itself, since
`createDrag` reports no `dragend` before a drag starts), while
`pointercancel` and stopping the instance end a press or held keys as
finished, as a stop ends a drag. Cube UI Kit has no color area.

Inline edit (issue #121) is UI SDK's `createInlineEdit` as an interaction:
Enter or F2 starts with the text selected, a printable key starts over with
it (opt-in here, `shouldStartOnType`, since a list's typeahead takes
letters), Enter saves, Escape puts the text back, unchanged text ends
without saving, `onCommit` returning `false` keeps editing, and focus goes
back to where editing started only when it was lost with the input. Cube UI
Kit's `InlineInput` adds the rest: a double click or a click starts it
(`startOn`), text is trimmed and empty text cancels (`shouldTrim`,
`allowsEmpty`), focus leaving can cancel instead of save
(`shouldCommitOnBlur`), and for 500 ms after an action, before the input is
typed in, a focus taken away (a closing menu giving it back to its trigger)
goes back to the input. React Aria has no inline edit: React Spectrum's
editable cell opens a popover form, with Escape cancelling and a press
outside saving, which matches the defaults here. Where it differs from UI
SDK: Tab is left to the browser and focus leaving saves, where UI SDK
prevents Tab and returns it for a grid to move on; Escape's propagation
isn't stopped (its default is); a printable key counts astral characters
as one; a window losing focus saves nothing; starting another key saves the
one being edited first (empty text ends it, and only a refused save keeps
it), and an input that stays for the next key is filled again; focus lost
while `onCommit` runs (Chromium blurs an input removed then) saves nothing
more; and an action with no event gives focus back to the
focusable element around the input, not to what had focus. Roving focus
leaves keys typed in a text field to it, so the input's arrows stay its own
inside a composite (#150). Not built: UI Kit's optimistic value while an
async save runs, which is the definition's.

Input history (owner, 2026-12-08, #362) is UI SDK's `createInputHistory`:
ArrowUp brings back the previous value, ArrowDown the next, and ArrowDown
past the newest the draft; edits to a value brought back last until the
entries change, and with `getEntryKey` entries made again keep the place.
A text input gives both arrows to it; a textarea only from its first row
going up and its last going down, wrapped rows counted, and never with
text selected. Keys with a modifier, an IME's, keys already handled, a
read-only field, an open popup (`aria-expanded="true"`, `data-open`) and
number, email and password inputs are left alone. React Aria and Cube UI
Kit have none. Where it differs from UI SDK: `write` gets the change's
details (reason `navigation`) and a value is refused only when they are
cancelled, as with `requestChange()`, since a controlled bindable's
`set()` returns `false` until the owner renders, and an owner that keeps
the old value without cancelling is noticed on the next key the field
gets, which puts the place back; the edge is `isAtEdge`;
the wrapped rows are measured with a range over a hidden copy's text
rather than a zero-width space, which would add a place to wrap, and
without Chromium's non-standard `createValueRange`; and setting the caret
on an input without a selection (email, number) is skipped rather than
thrown. It takes no setup context: it renders nothing and adds no
listener.

Lasso (issue #122) is UI SDK's `createLasso` on `createDrag`, for which
the drag gained `shouldStart` (a press on an item is left alone, default and
focus included) and `pointerTypes`. React Aria and Cube UI Kit have no
lasso. As in UI SDK: a 3 px threshold, item boxes read once when it starts,
the rectangle and the touched keys in state, Shift adding to the selection,
one selection change when the pointer lifts, and Escape letting go. Where it
differs: touch is left out, so a finger scrolls the surface (UI SDK lassos
with any pointer); Command on Apple platforms and Ctrl elsewhere add too,
as React Aria's non-contiguous selection key does; boxes are in the
surface's content coordinates, so it scrolling while drawing keeps them
right and the rectangle follows; only the items whose touched state changed
are rewritten (`invalidateItems`); and the announcement is opt-in
(`message`), with no English default. Cell ranges are UI SDK's range math on
keys rather than row and column numbers (`cellRange`, its `edges` for
`data-range-edge`, `cellRangeChanges` for invalidating, `cellsToText` and
`textToCells`). `createCellRange` is UI SDK's interaction on them, beside
roving focus rather than its own grid focus: Shift with the arrows, Home
and End grows the range from the active cell, which keeps focus, Ctrl or
Command to the edge; Shift+Space takes rows, Ctrl+Space columns, Ctrl+A
every cell, Escape drops it; a key the roving focus handles drops it too; a
mouse or pen drag paints and Shift with a press stretches. Where it differs
from UI SDK: touch doesn't paint, so a finger scrolls; a key from a control
inside a cell is left to it; `cellProps(key, handlers)` wraps the cell's
other handlers and ends their press when a paint starts; the reasons are
UniAria's (`navigation`, `press`, `drag`, `action`); a range that lost a
corner when cells went is no range, so Shift grows one from the active cell
and Escape is left alone (UI SDK's cells are row and column numbers, which
can't go); and a short last row, which UI SDK's grids never have, stops
Shift with Right and End at its last cell, is taken alone by Shift+Space,
and puts an edge beside its missing cells. Not built: ranges over rows that
aren't rendered.

Auto scroll (#111, #123) is UI SDK's `createAutoScroll`, which
`createReorder`, `createMove`, `createLasso` and `createCellRange` run
while a pointer drags (`autoScroll`, `false` to turn it off): within
`edge` px (48) of a scroller's edge it scrolls up to `speed` px a frame
(18), the faster the closer, every frame while the pointer rests; the
innermost scroller under the pointer first, each axis on its own, then the
page, vertically only; a scroller that can't go further hands over to the
next one out; a pointer past the edge it was over, in line with it, keeps
scrolling it; `inset()` starts an edge past a sticky header. After each
frame that scrolled, and after any scroll it didn't do of the page or of an
element under the pointer as the drag began (the wheel, the keyboard, a
script), `onScroll` gets how far each scroller went, and
`scrolledAround()` sums the ones around an element: a reorder finds the
place under a pointer at rest again and keeps its item under it (placed
again in a microtask, where React and Vue render, so the frame paints it
in place), a move grows its draft by the content's scroll, a lasso redraws
and a cell range repaints to the cell under the pointer. React Aria's
`useAutoScroll` serves native drag and drop in WebKit on macOS only, from a
fixed 20 px band, and pointer drags get none, so UI SDK's behavior stands.
Where it differs from UI SDK: it goes through the pointer's document and
that document's window rather than the globals, so a drag inside an iframe
scrolls there; and a scroller goes no further than the end it had when
the drag began scrolling it (either sign, for an axis that runs right to
left), since an item translated to follow the pointer (`--drag-y` without
a preview, `--move-y`) adds the distance scrolled to the scroll area and
would scroll on past the content. Content added during the drag is
reached by the next one.

Context menus (#150) are React Aria's `useContextMenu`: `createContextMenu`
for a part and `createItemContextMenu` for a collection's items. The
`contextmenu` event covers a right click, Control+click, Shift+F10, the Menu
key, Android's long press and VoiceOver; its default is prevented, and a
nested element that prevented it first keeps it. Control+Enter on a Mac
falls back to a 10 ms wait for a `contextmenu` that some Safari and Chrome
versions never send, as React Aria does, without preventing the key, and
unlike React Aria not for a key a handler prevented (a message field that
sends on Control+Enter). iOS
sends none at all, so a touch held for 500 ms within 10 px opens it there.
Then, as in Cube UI Kit's `bindTouchContextMenu`, the menu owns the gesture:
a bubbling `pointercancel` ends the presses around the element, and the
click its release causes is consumed (`dom/consumed-click.ts`), a mark on
the event that `createPress` and `createItemPress` skip. No hold starts in a
text field or on a `pointerdown` another handler prevented (UI Kit). Where
it differs from React Aria: the event
says the pointer type, keyboard included (a `contextmenu` within a second of
Shift+F10, the Menu key or Control+Enter); an outer target doesn't call
`stopPropagation` but leaves a prevented event alone; and the release after
an iOS hold doesn't press. The iOS hold needs a device check.
From a key, the point is the middle of the element focused inside the
target, as Chromium reports the key's `contextmenu` (probed in Chromium
158), else the target's middle, so a list's or a tree's focused row is where
its menu opens; the callback also gets the DOM event that asked (Menu's
context menus, 2026-12-07).

Submenus (Menu spec, Submenus) take UI SDK's safe area, `createSafeArea`
(`dom/safe-area.ts`). When the pointer leaves the item of an open submenu,
the area starts from its last place on the item. While it moves inside the
triangle to the submenu's near edge, 8 px past its corners, and keeps
getting closer to that edge, the items it crosses take no hover. Resting
300 ms gives the hover it held back to the item under it, and ends the area.
React Aria's `useSafelyMouseToSubmenu` sets `pointer-events: none` on the
parent menu instead, and UI Kit has only a 300 ms timer. A submenu's popup is a nested Popover place: the layer
stack closes it with the menu it opened from (its `source` is its item, so
reason `'parent'`). It is non-modal, so a press on a parent's item isn't
blocked, and focus going back to its item closes nothing. Only a pointer
that moves acts: hover over an item that comes to lie under a resting
pointer, as a submenu opens, opens and closes nothing, since Firefox sends
`pointerover` there.

Mobile viewport helpers (#125) are UI SDK's `bindViewport`,
`bindAvoidKeyboard`, `matchesSheet` and `inputHints`, as `trackViewport`,
`avoidKeyboard`, `isSmallTouchScreen` and `inputHints` in `dom/`. The
keyboard is measured from the visual viewport against the page before a
field took focus, on screen (scaled by the zoom), with one set of listeners
per window under `Symbol.for('@uniaria/viewport/v1')`. Where it differs
from UI SDK, after React Aria's `useViewportSize`: the inset drops to 0 as
focus leaves the fields, since iOS reports the visual viewport only after
the keyboard has closed, and stays 0 until the page shows it gone, a field
takes focus or a second passes; the width leaves out a classic scrollbar
(CSS WG issue 8099); and a keyboard is reported only while the primary
pointer is coarse (owner, 2026-12-07, #266), since a desktop window resized
or DevTools docked while a field has focus shrinks the page the same way.
That also hides the keyboard of Android with
`interactive-widget=resizes-content` on a device driven by a mouse or a
trackpad. `avoidKeyboard` reads the element's own translate
where a transition running on it ends, so binding it again while lifted
isn't thrown off by the cleanup's transition back down. React Aria ignores
every resize while pinch-zoomed; UniAria keeps UI SDK's rule, which counts
no inset on a zoomed page only while no keyboard is measured. The tests
drive a stubbed `visualViewport`
in Chromium, so iOS panning, Android resizing and safe areas need a device.
Not built: Android's `interactive-widget=overlays-content`, where the
keyboard changes no viewport (React Aria skips it too), and the
VirtualKeyboard API, which isn't Baseline. Components don't use these
helpers yet: Dialog and Popover keep their own placement.

Pending actions (#362, decision D1) are UI SDK's `runAction` and
`announcePending` (`references/ui-sdk/packages/core/src/foundation/kernel/action.ts`)
as `createPending(ctx, options)` in `dom/pending.ts`, which Button, Menu's
items, Combobox's create option and Dialog's confirm share. An action event
(change details spec, Action events) reports what ran, and `ctx.emit()`
returns its wait: a Promise the callback returned or passed to
`waitUntil()`. The helper:

- `track(wait, key?)` marks `key` pending, or the whole component without
  one, until `wait` settles, and returns a Promise of whether it resolved,
  which never rejects; with no wait it does nothing and returns
  `undefined`. A rejection ends pending, is handled there, so it never
  surfaces as an unhandled rejection, and `warn()` reports it in
  development with the reason. The component keeps no error state; Menu
  reads the result to stay open.
- `isPending(key?)` says whether `key`, or the whole component, is pending;
  `keys()` lists the keys pending now, a new array on each change, so a
  list can invalidate its items by the difference (the same array until
  then, so a `pendingKeys` state stays equal); `isAnyPending()` covers
  both. An `isPending` option adds pending the consumer holds (Button's
  `isPending` prop) to the whole component's.
- The component refuses what is pending itself: Button passes
  `isDisabled() || isPending()` to `createPress`, which prevents the click,
  and MenuList refuses its pending items. `createPress` lets the click a
  keyboard press that just ran causes through, even when the press made
  the part disabled, so Space still submits a form, or opens a link, once. Pending sets no attributes:
  each component writes `aria-disabled="true"`, `aria-busy="true"` and
  `data-pending` on its part.
- The announcement: once `isAnyPending()` has held for 1000 ms, the live
  announcer says the `announcement` option (`'Loading'` when unset;
  nothing for `''`) politely, in the document of the `part` option's
  element. Settling first, or the instance stopping, cancels it, and
  nothing is said on settle, since what the action did speaks for itself.
  One announcement per stretch of pending, however many keys join it.
  React Aria announces assertively on start and end while focused, through
  a progress bar; UI SDK's rule is kept, so quick actions stay silent.
- A Promise from opening a popup (Dialog's `openForResult()`, marked by the
  runtime's `popupResult()`) isn't a wait when a callback returns it, so
  `ctx.emit()` never returns it.

Preview (#362, decided 2026-12-08) is UI SDK's `createPreview`
(`foundation/direct-manipulation/preview.ts`): a preview beside the value,
so the page shows `preview ?? value` and the value changes once, on a
choice. From UI SDK: a press on an option slides across the others,
measured once, each previewing in turn, letting go on one chooses it and
off them puts the page back; Escape ends a slide; Enter or Space chooses
what shows, else the focused option; Escape puts the page back and is left
alone with nothing shown; the chosen option and disabled ones preview as
nothing; only a keyboard preview (`navigation`, passed to `show()` from
roving focus's `onMove`) is announced, with `label` and `message`. Beyond
UI SDK: `itemProps()` brings `data-previewing` and every handler, hover
included, and leaving one option for the next clears nothing between;
focus leaving the options (or `group`) clears, except mid-slide and when
the window loses focus, where UI SDK leaves that to the consumer; every
change carries change details, and cancelling them refuses a preview or a
choice; letting go on the chosen option chooses it, as a click does; the
window losing focus and `pointercancel` end a slide; a slide's click is
prevented and consumed, a click no slide took (a screen reader's) chooses;
options get `touch-action: none` inline unless set, or when touch doesn't
slide (`slidePointerTypes`); the announcement is polite. Roving focus's
handlers go first, so its typeahead keeps Space. React Aria and Cube UI Kit
have no preview. `createStagedPreview` in `@uniaria/core/history` shows
options that are values for the page's controls through `stageChanges`:
one option at a time, the last ask carried out, a choice `accept()`ed.

Auto-resize (#362, the TextField spec's Growing with its text) is UI SDK's
`fitContent` as `createAutoResize(ctx, { part, isEnabled, text })` in
`dom/auto-resize.ts`, which TextInput runs for `shouldAutoResize`. A
`<textarea>` part gets an inline `field-sizing: content` where
`supportsFieldSizing()` says the browser has it (Baseline low: Chrome 123,
Firefox 152, Safari 26.2). Elsewhere it measures Cube UI Kit's off-screen
mirror (MIT, its `use-auto-size-text-area.ts`), which copies the
textarea's width and type, and sets an inline `height`: the mirror's
`scrollHeight`, plus padding and borders under `border-box`, measured after
each flush that changes the text, on a width change (ResizeObserver) and
once `document.fonts.ready` settles (`loadingdone` isn't Baseline). The
width is the layout's (the computed `width`, or `clientWidth` with a
classic scrollbar), never the transformed rect; the mirror is
`position: fixed` at the viewport's corner, so a right-to-left page gets no
overflow to scroll to.
UI SDK and React Spectrum measure the live textarea, which collapses it
for a frame and moves a scrolled list beside it. Limits are the CSS
`min-height` and `max-height`, as UI SDK's. An inline `field-sizing` or
`height` the consumer set first wins, and a height someone else writes
later (the resize handle) stops the fallback until the prop is turned off
and on, which measures over it (a stop and start keeps it); turning the
prop off removes only what it wrote. The fallback is tested by forcing it
(`Symbol.for('@uniaria/fallbacks/v1')`, `{ fieldSizing: false }`).

Hide outside (`hideOutside`, `keepVisible`) works across shadow roots
(§9.20, #620): it hides what is beside a target in each root around it, and
watches those roots. It keeps the live announcer
(`[data-uni-live-announcer]`) and persistent layers exposed (§9.9-10; see
Where UniAria differs). §9.16 and §9.21 still need a real screen
reader.

Scroll lock has both strategies (§8.1-13). The iOS one is tested with a
mocked platform in Chromium and WebKit (touches in Chromium only, the
others have no touch events to dispatch); §8.8-13 and 15 still need an
iPhone and an iPad. Non-iOS focus override (§8.14, React Aria's
`UNSTABLE_overrideFocus`) and the Android `interactive-widget` check
(§8.16) are not built.

## Where UniAria differs

These are decided; follow them rather than the catalogue.

- **No `stopPropagation`.** Components never stop propagation (AGENTS.md,
  Oxlint). React Aria stops it for nested pressables (§1.53-56, 1.19) and for
  the outside `pointerdown` and `click` of the top overlay (§7.12); only the
  layer stack in `dom/` stops a blocked press outside (below). Instead,
  every pressable element joins a per-window registry and a pressable ignores
  events whose target sits inside a nearer one, which works whichever
  instance sees the event first (the element adapter's delegation, as
  React's, shows the inner one first); nested overlays coordinate through
  the global layer stack. `createItemPress` registers each
  item element as it attaches, so an item part inside another (a tag's
  remove button, a menu item's inline action) presses only itself
  (TagGroup spec, Changes outside this spec).
- **Press events.** `pressstart`, `pressend`, `press`; there is no `pressup`
  or `presschange` (§1.1, 1.13, 1.45), no `shouldCancelOnPointerExit` (§1.8)
  and no `continuePropagation` (§1.19).
- **No PressResponder** (§1.57). Instances compose through the DOM
  (design decision 11).
- **`touch-action`** is set inline on the pressable part by press, unless the
  part has an inline value of its own. React Aria injects a stylesheet and an
  attribute (§1 model), which needs a CSP nonce.
- **Modality** is one tracker per window under
  `Symbol.for('@uniaria/modality/v1')`, created on first use and never
  torn down (§3.17 tears down on `beforeunload`). It still wraps
  `HTMLElement.prototype.focus`, as React Aria does (§3.7). The iOS emulated
  mouse window for hover lives in the same tracker. Before any input,
  `isFocusVisible()` asks the browser's `:focus-visible`, where React Aria
  counts focus as visible (§3): a press that loads UniAria comes before the
  tracker. `get()` stays `null`, which a focus scope reads as TalkBack. For
  the same reason, focus within the emulated mouse window is the touch's,
  not a screen reader's. Focus the window gets
  back with no input on the page is restored focus to React Aria (§3.8,
  §3.11), but a Tab or Shift+Tab inside a frame, or in the browser's own
  controls, brings it too: the tracker tells it apart
  (`isFocusFromOutside()`, #439) without changing the modality, and
  Toolbar takes it for a Tab coming in. `isWindowBlurred()` says the window
  lost focus and hasn't got it back, from its own events: ToastRegion stops
  its timers then. `document.hasFocus()` would also be false in a frame
  nobody has clicked yet, where toasts would never go.
- **Focus scopes are one part element** (React Aria brackets a fragment with
  sentinel spans), live while `isActive()` holds, because a closed popover
  keeps its instance. A scope's logical parent is the innermost scope around
  it in the DOM, else the active scope. Ending a scope restores focus when
  focus is still inside its (now hidden) element, not only when it fell to
  the body. Containment skips a Tab whose default was already prevented, so
  the Tab-out redirect needs no `stopPropagation`, and a `MutationObserver`
  notices a removed focused element, which gets no `focusout` in WebKit.
  The fallback for focus lost in a scope ends with the scope element itself.
  Shift+Tab out of a scope that restores but doesn't contain goes to the
  element focus came from, when Tab reaches it, not to the tabbable before
  it (§5.28): the scope sits right after that element, as the Popover API's
  `source` orders a popover (Popover spec, Keyboard).
- **Focus-within listens on the part element**, not through part handlers,
  so a component has nothing to merge for it. Several parts can be watched
  as one (Select's trigger and popup), with no element around them.
- **Focus-within waits out a removed item** (§4 edge cases). Chromium fires a
  `focusout` for nowhere on a focused element as it is removed, while it
  is still in the page, and the list then moves focus to another item, so
  React Aria's `useFocusWithin` reports a blur and a focus. An item whose
  list moves focus back (`markRecoverable()` in `dom/focus-recovery.ts`:
  `createFocusRecovery`'s items, Listbox's options, Tabs' tabs) makes
  focus within wait two tasks on such a `focusout` (Tabs moves focus a
  task after the removal) and end then only if focus isn't back inside,
  so it reports nothing when focus comes back. Focus landing outside
  meanwhile ends it at once.
- **The custom-element binder delivers a bubbling event to every part on
  its path**, innermost first, as React calls each ancestor part's handler
  (owner decision, 2026-10-14). An event that doesn't bubble reaches only
  its target's part.
- **Live announcer** (§10). Plain functions: `announce(message, options)`
  with `politeness`, `timeout` and `document` options,
  `clearAnnouncer(politeness?, document?)` and `destroyAnnouncer(document?)`.
  `prepareAnnouncer(document?)` makes the regions ahead of the first message.
  One container per document (React Aria has one for the global document),
  stored on its window under `Symbol.for('@uniaria/announcer/v1')` and
  marked `data-uni-live-announcer`. Messages sent during the 100 ms Safari
  delay wait and go in together, in order (§10.3); `clearAnnouncer` drops
  waiting messages too. Empty messages are ignored rather than kept forever
  (§10.8). A container something else removed (a body swap) is replaced, with
  the delay again, on the next message. There is no test-environment shortcut
  (§10.13): tests use fake timers.
- **An open modal dialog hosts the announcer** (Dialog spec, Resolved
  questions 7). A modal `<dialog>` makes the page outside it inert, and
  Chromium then drops the container from the accessibility tree (probed:
  ignored as `activeModalDialog`), which `data-uni-live-announcer` can't
  prevent. `hostAnnouncer(element)` moves the container to the end of the
  element until the returned function releases it; hosts stack, the topmost
  one still in the document has it, and the container goes back to the start
  of `<body>` after the last. A move waits the 100 ms Safari delay again.
  A move takes the messages out of the container, since NVDA reads one that
  moves along again (#266, probed: every message of the last 7 s, each time
  a dialog opened or closed). A message that went in less than 500 ms before
  the move goes in again after it, unless a key or a pointer was pressed
  since: VoiceOver lost most messages sent as a dialog with a 200 ms exit
  animation closed. Of messages dropped at the move, VoiceOver had read none
  at 100 ms, 5 of 8 at 200 ms and all from 350 ms on, and NVDA all from 50 ms.
- **Persistent layers** (owner, 2026-12-08, #362).
  `bindPersistentLayer(element)` keeps a region, such as a toast region,
  live above every layer, after UI SDK's function of that name. React Aria
  marks such a region with `data-react-aria-top-layer` (§5.11, 6.7, 9.9).
  The registry is per window under
  `Symbol.for('@uniaria/persistent-layers/v1')`: a `Map` from each element
  to how many bindings hold it. `isInPersistentLayer(node)` reads it.
  - A press in it closes no layer and is never blocked, and Escape there
    closes none. A layer inside the region, or opened from it (its `source`
    is in it, as a menu in a toast, or in a layer opened from it, as that
    menu's submenu), still closes for a press elsewhere in it; UI SDK and
    React Aria ignore every press in the region.
    `interactOutside` ignores presses in it too, as React Aria's does.
  - Focus moving into it closes no layer on blur, and a containing focus
    scope doesn't pull it back, as React Aria's `FocusScope` lets focus into
    the top layer. UI SDK's popups close when focus moves into it.
  - `hideOutside` keeps it exposed. One bound while a call is active is
    exposed at once: each call reveals what it hid on the way to it and
    hides the other children instead, leaving what newer calls expose.
    Unbound, it is hidden again. A call from a copy of UniAria from before
    persistent layers keeps hiding it.
  - Shown as a manual popover, it is shown again (`hidePopover()`, then
    `showPopover()`, focus kept) above each popover a layer opens, from a
    capturing `beforetoggle` listener and a microtask, so before the next
    paint; UI SDK waits for `toggle`, a task later. As in UI SDK, one
    listener per document serves every binding, counted, and shows each
    region once. Only a layer's popover counts, and not one in the region
    or opened from it, directly or through other layers, so a popover that
    shows itself again to stay on top can't race it, as in UI SDK. An auto
    popover is left alone, since showing it would close the others. The
    event doesn't leave a shadow root, so a popover that opens in one
    raises nothing yet. UI SDK's `keepOnTop`, which keeps toasts above
    other persistent layers, is not built.
  - A native modal `<dialog>` wins. Probed in Chromium, Firefox and WebKit:
    everything outside an open modal dialog is inert, a popover shown after
    it or shown again included, and a press there hits the dialog, so its
    backdrop. CSS `interactivity: auto` exists only in Chromium and doesn't
    lift it. So the region is never shown again while a `dialog:modal` is
    open: drawn above, it would only send presses to the backdrop and close
    the dialog. UI SDK's modals are manual popovers with `inert` on the
    page, which it lifts for the region; UniAria's Dialog uses `showModal()`.
    So `bindPersistentLayer` can't replace `hostAnnouncer`: the live
    announcer still has to move into an open modal dialog to be heard (see
    Open questions).
- **Modal dialogs** (`dom/modal-dialogs.ts`, ToastRegion spec, Over a modal
  dialog; internal).
  - `topModalDialog(doc, path?)` is the topmost open modal `<dialog>`, a
    foreign one included. The browser tells no order, but focus can only be in
    the topmost: so it is the dialog a key was pressed in (`path`), else the
    one focus is in, else the topmost layer UniAria opened, else the last one
    in the document. Shortcuts pause under it, and a toast region shows its
    toasts inside it.
  - `watchModalDialogs(elements, listener)` says when one may have opened or
    closed: a mutation observer on the `open` attribute, and on removals only
    while a modal dialog is open. ToastRegion watches only while its queue has
    toasts, so an empty region costs nothing.
  - Not seen: a dialog in a shadow root that is neither UniAria's nor around
    one of the `elements`, until focus is in it.
- **Presence** (`dom/presence.ts`, Dialog spec, Resolved questions 5).
  `createPresence(ctx, { part, isOpen })` reports `isShown`, `isEntering` and
  `isExiting`. Opening shows at once and is entering for two frames, so a
  transition starts from the entering styles. Closing stays shown while the
  finite, running animations of the part and its subtree finish
  (`getAnimations({ subtree: true })`, which includes `::backdrop` in
  Chromium and WebKit), read a frame after the exiting attribute is written;
  reopening cancels the exit. A page can get no frames: a tab in the
  background gets none, and WebKit on a loaded machine holds them back for
  up to a second while keys and timers go on. So the exit waits 100 ms for
  one at most (`afterFrame()`, `dom/after-frame.ts`, which toasts and a
  form's failed submit use too), and on a hidden page no exit animation
  counts (#543). React Aria reads `getAnimations()` without the subtree.
  `shouldSkipExit()`, read as it closes, hides it at once instead: a tooltip
  another one replaces (Tooltip spec, Warm-up). Until it first
  starts, it follows `isOpen()` rather than the state it set up with, so an
  owner React's or Vue's context links after setup (a grouped disclosure)
  renders it open on the first render and the server; panels' size
  variables do the same. What the part played before the exit counts only on
  the part itself and its `::backdrop` (`exitAnimations()`), since an exit
  that reverses an entering animation keeps its object: another
  pseudo-element's, such as a toast's progress bar, would hold it open.
  ToastRegion plays each toast's exit with the same function.
- **Restored focus is marked** (`dom/restore-focus.ts`, Tooltip spec, Resolved
  questions 8). An overlay that returns focus as it closes calls
  `restoreFocus(element)`, which holds the element under
  `Symbol.for('@uniaria/restoring-focus/v1')` on its window while it focuses
  it; `isRestoringFocus(element)` reads it in a `focus` listener, so a
  tooltip doesn't open for focus coming back to its trigger. Dialog, Popover
  and focus scopes restore through it.
- **Where focus returns once its origin has closed** (`dom/return-focus.ts`,
  #523). A dialog that a menu item, or another dialog's button, opened
  remembers an element that is hidden by the time it closes. So an overlay
  notes on its root where it returns focus (`noteReturn()`) and forgets it as
  it opens again (`forgetReturn()`), and `returnFocus(targets)` follows the
  note of the closed overlay around a target. It does so also while that
  overlay still plays its exit animation: a target in it could take focus,
  and would lose it at the end. `awaitReturn(root)` and `focusOrigin(doc)`
  cover a menu that returns focus a task later: what opens in between takes
  the menu as where focus was. Dialog, Popover and Menu use it.
- **Leaving view** (`dom/in-view.ts`). `isInView(element)` and
  `watchLeavingView(ctx, read, onLeave)`, an `IntersectionObserver` on the
  element `read()` returns: a popover or tooltip closes once its trigger has
  been scrolled out of view (Popover spec, Resolved questions 10).
  `isInView` walks the flat tree (assigned slot, parent, shadow host), so
  the scrolling boxes around a shadow host clip what is inside it.
- **A press outside a modal popover only closes it** (owner decision,
  2026-12-07, Popover spec Resolved questions 13; until then one click
  outside closed a popover and acted on what it hit, after Cube UI Kit).
  React Aria gets this from an underlay and from stopping the outside
  `pointerdown` and `click` at the document (§7.12); UniAria has no
  underlay, so hover and wheel scrolling stay free. The layer stack decides
  at `pointerdown`: a press that closes a layer whose
  `shouldBlockOutsidePress(target)` is true is blocked. Its events
  (`pointerdown` to `click`, `auxclick`, `dblclick`, `contextmenu`, and
  `touchstart` and `touchend`) stop at the window, in the capture phase
  before any other listener, and the mouse ones are prevented: no focus,
  text selection, native `<select>`, link, control or browser menu. Pointer
  and touch events are never prevented, so a touch can still scroll, and a
  touch that scrolls (`pointercancel`) closes nothing. Any button closes
  then, on the `click`, `auxclick` or `contextmenu` that ends the press, and
  the listeners outlive the last layer until the press ends. A click from a
  key or a screen reader (`isVirtualClick`) is never blocked. The modality
  tracker is told of the press, since its document listener never sees it.
  - A press let through (`shouldBlockOutsidePress` false, a non-modal
    popover, a layer that doesn't block) acts as before: one click on a
    button outside runs it and closes the popover, and one click on another
    popover's trigger opens that popover and closes this one, as with the
    browser's own light dismiss. Only the primary button closes then.
  - Popovers therefore never make the outside inert and put no underlay
    over it. They may hide it from assistive technology (`hideOutside`
    without `shouldUseInert`). A modal `<dialog>` still makes the outside
    inert, so a press outside a dialog only dismisses it.
  - The Popover component (phase 4) owns the rest of UI Kit's pattern: a
    press on its own trigger closes it without reopening, and
    `shouldCloseOnInteractOutside` keeps it open for chosen targets (UI
    Kit's `data-popover-keep`, such as calendar cells). Its spec settles
    where focus lands after such a click.
  - Nested layers resolve Escape through `defaultPrevented` instead of
    `stopPropagation` (§7.1). The stack reads Escape on the window, after
    the bubble phase, so what handles it inside the top layer first (a
    combo box closing its list or putting its text back) prevents it, and
    the layer stays open. A native overlay open inside the top layer that
    the browser closes on Escape itself (an `auto` or `hint` popover, a
    modal `<dialog>`) takes it the same way: the stack leaves the Escape
    unprevented, so the browser closes that one (#447). The modal, popover
    and close-on-scroll compositions (§7.17-24) belong to the Popover
    component.
- **A press closes every layer it is outside of** (Popover spec, Resolved
  questions 9), top down, as the native popover and UI Kit's menus do; React
  Aria closes only the top one (§7.11, 7.13). The stack is one listener set
  per window under `Symbol.for('@uniaria/layers/v1')`. At `pointerdown`
  it works out which layers the press will close and the `click` closes
  them, so a layer can ask `isClosingPress()` in between: a modal popover's
  focus containment lets pointer focus go where a press it lets through
  puts it (Resolved questions 5). It stops at a layer that holds the press;
  one that stays open (not dismissable, or kept by
  `shouldCloseOnInteractOutside`) doesn't stop it. A modal layer (`isModal`, Dialog) closes only when it is on top
  and shields the layers below it.
  - Closing a layer closes the layers above it that it holds, or whose
    `source()` (a popover's anchor) it holds, with reason `'parent'`, as the
    native popover and Zag do; React Aria gets it by unmounting. Stopping a
    layer that is still open closes no one.
  - `shouldCloseOnBlur(next)` gets the element focus moved to, so a
    non-modal popover stays open when focus goes to its trigger.
- **Positioning** (`dom/position.ts`, Popover spec, Resolved questions 3 and
  11; Tooltip spec, Resolved questions 1) is not in the catalogue: React Aria
  computes positions in script (`useOverlayPosition`). `createPosition(ctx,
options)` places a floating part against an anchor while active and
  reports the side it landed on, in the mode the page-wide `positioning`
  setting names (`dom/settings.ts`, `configure()` and `getSettings()` under
  `Symbol.for('@uniaria/settings/v1')` on `globalThis`; owner, 2026-10-16).
  Its options are CSS's own (owner, 2026-10-16): a `position-area` on one
  side of the anchor, optionally with an alignment span, and a
  `position-try-fallbacks` list. Gaps are the part's margins, from the
  consumer's CSS.
  - Script mode (the default) places the part itself, in every browser, by
    the browsers' rules (probed in Chromium 153 and WebKit 26.6; the OddBird
    polyfill was the reference): an option fits when its margin box fits the
    area it names; the last option that fit stays while it fits; try tactics
    swap margins; the margin box is shifted into the viewport. It checks
    every frame while active. `@floating-ui/dom` did this until 2026-10-16;
    CSS's area rules don't map onto its placements. It measures the part
    from the viewport's top left when it first places it and whenever its
    size changes, so content that grows while it is open widens it as the
    browsers' areas allow, instead of wrapping in the room right of where it
    was (fixed 2026-12-07).
  - Plain logical keywords and try tactics follow the page's direction,
    which CSS takes from the body (the principal writing mode), and `self-`
    keywords the part's own (probed in Chromium 158; Firefox 155 and WebKit
    26.6 apply `flip-start` as if left to right, and WebKit takes the
    direction from `<html>` when both set one). A CSS `zoom` on the part or
    around it is followed in both modes: boxes are measured on screen, and
    insets and variables written in the part's own pixels
    (`currentCSSZoom`, else the computed `zoom` up the flat tree: WebKit
    26.6 has no `currentCSSZoom`). Writing modes other than horizontal
    aren't handled: `block-start` is always the top.
  - CSS mode (opt-in) leaves placing the part to the consumer's CSS. UniAria
    writes inline `position-anchor` (a name unique in the window, added to
    the anchor's `anchor-name` list after the names the consumer's style
    sheets give it, which an inline value would otherwise replace; when it
    stops, the property is left to their CSS again) and, every frame while
    active, reads the side back from the computed `position-area`, else
    from where the part is. Engine differences are the consumer's: Firefox
    155 doesn't shift an oversized part into the viewport, and misplaces a
    part whose direction differs from the page's (probed). A browser
    without anchor positioning gets a development warning.
  - An anchor may be a point in viewport pixels, where a context menu was
    asked (Menu's context menus, 2026-12-07): script mode places the part
    against a zero-size box there, and a point is placed by script in CSS
    mode too, since CSS anchors only to an element. For CSS mode, Menu
    moves its `anchor` part to the point with `pinToPoint()` (inline
    `position: fixed`, the inset, a zero size, margin, padding and border,
    all put back when it unpins) and places against that.
  - Both modes write `--anchor-width`, `--available-width` and
    `--available-height` (the most room in any option, so a `max-height`
    never stops a fallback; in CSS mode, from the applied option and the
    options it could have come from) and place the arrow part. UniAria writes
    `inset` as longhands and puts back every inline style it replaced when it
    stops.
- **Feature detection and its development switch** (`dom/support.ts`).
  `supportsPopover` and `supportsAnchorPositioning` read a window property
  under `Symbol.for('@uniaria/fallbacks/v1')`: `{ popover: false }` forces
  the fallback in a browser that has the Popover API, so tests run both
  paths; `{ anchorPositioning: false }` tests CSS mode's warning. Components
  read it when they start.
- **Parts can arrive late.** A custom element connects before its children
  are parsed, so anything that needs a part element runs through
  `partEffect()`.
- **Typeahead has no timer and no listeners.** The query expires when more
  than 1000 ms separate two keystrokes, measured with the events'
  `timeStamp` (§11.5), so there is no timeout to clear on unmount and §11.15
  is moot. `handleKey` returns `{ isHandled, key }` instead of focusing,
  calling `preventDefault` and stopping propagation (§11.7, 11.13); the
  caller does the first two and never the third.
- **Typeahead keeps the query on a miss** until a second passes without a
  keystroke, and handles every key that joins it, as `<select>` does in
  Chromium (`TypeAhead`, `select_type.cc`) and Firefox
  (`HTMLSelectEventListener.cpp`): a typo leaves focus where it is instead
  of starting a new query on the next letter, and Space types a space
  within a second of any keystroke, matched or not (owner decision,
  2026-10-14). React Aria empties the query and leaves the key unhandled
  when a letter misses (§11.6), but keeps it when a Space misses (§11.7).
  Disabled items never match, the focused one included (React Aria starts
  at the focused key without checking it), and an empty query matches
  nothing.
- **Overlays use the top layer.** `<dialog>` and the Popover API replace
  portals, so the portal rules (§1.55, 2.11, 4.8, 11.11) become plain DOM
  containment, and a modal `<dialog>` already makes the outside inert.
- **Hide outside** (§9) is `hideOutside(targets, { root, shouldUseInert })`
  and `keepVisible(element)`, which always returns a function. It is only
  for modal overlays that are not a modal `<dialog>` (a modal popover); a
  modal `<dialog>` makes the outside inert natively (owner decision,
  2026-10-14). Where it differs from `ariaHideOutside`:
  - A newer call lifts what older calls hid on the way to its targets: a
    target or an ancestor of one that an older call hid loses the attribute
    while the newer call is active, and its other children are hidden
    instead. Overlays stay mounted, so a nested modal placed outside its
    parent modal's element is already hidden by the parent's call when it
    opens; React Aria mounts portals on open and never meets this. Each
    call records what it hides and lifts, and the newest call with a say
    decides, so calls revert in any order.
  - What opens over a modal popover without hiding the page itself, a modal
    `<dialog>` or a non-modal popover, calls `exposeOver(element)` while it is
    shown: every active call exposes it, also one that has hidden it already
    (#745). React Aria's non-modal popover is only kept from being hidden
    later (§9.19).
  - State is per window under `Symbol.for('@uniaria/hide-outside/v1')`,
    with one count per attribute: an `aria-hidden` call and an `inert` call
    each add and remove their own attribute. React Aria shares one count, so
    a nested `inert` call over an `aria-hidden` one leaves the outside
    focusable, and removing `aria-hidden` also clears an `inert` someone
    else set (§9.18).
  - An element someone else hid is skipped with its subtree; React Aria
    hides its children (§9.3-4).
  - An added node is judged where it is when the records arrive, not by the
    record's parent, so a node added outside and moved into a target before
    the observer runs stays exposed (§9.12). Children added to a hidden row
    are hidden one by one, as the first walk does; React Aria skips them
    (§9.16).
  - When the newest call reverts, the previous one walks its root again
    before observing, so nodes added while it was suspended are hidden too;
    React Aria leaves them exposed (§9.15). It walks before the newest call
    lets go, so a node both hide keeps its attribute throughout.
  - Reverting twice is harmless. With no targets and no root, it does
    nothing.
- **Scroll lock on iOS** (§8.7-17), allowed by the owner on 2026-10-14:
  - The `overscroll-behavior` rule is a constructed stylesheet adopted by
    the document, inside an anonymous `@layer`. React Aria prepends a
    `<style>` with the page's CSP nonce; a constructed sheet needs none.
  - The `focus()` wrapper is installed once per window, the first time iOS
    locks, and passes calls through while no lock holds. React Aria puts
    the original back on unlock (§8.18), which would drop a wrapper
    installed after it, such as the modality tracker's.
  - Keyboard detection has no state: the keyboard is open while the visual
    viewport, times its zoom, is 100 px or more shorter than the layout
    viewport. The wrapper scrolls two frames after focus if the keyboard
    is already as the focused element implies (open for a text field),
    else on the visual viewport's `resize` that makes it so, and after
    600 ms at the latest. React Aria tracks the screen size from focus on,
    debounces resizes outside WebKit and learns whether a device has an
    on-screen keyboard (§8.15, 8.17); on an iPad with a hardware keyboard,
    UniAria scrolls a focused text field 600 ms late.
  - Scrolling into view centres the element in the part of each scroll
    parent above the keyboard when it starts above the parent or ends
    below that part. React Aria compares the end with the parent's top
    plus the element's own height, which reads as a slip. The scroll is
    smooth, as React Aria's, but lands at once under reduced motion.

## Open questions for the owner

None now. **Toasts under a modal dialog** was answered on 2026-12-22 (owner,
ToastRegion spec, Resolved questions 1): a region outside an open modal
`<dialog>` is inert, persistent layer or not, so each modal dialog holds a
region of its own on the same queue, and the toasts move to it (Modal
dialogs, above).

## Catalogue conventions

Markers on items:

- `[iOS Safari]`, `[Android]`, `[Firefox]`, `[Safari]`, `[macOS]`, `[Chrome]`: behaviour is specific to that platform/engine (gated by `src/utils/platform.ts` UA/platform sniffing, or a documented engine quirk).
- `[VoiceOver]`, `[TalkBack]`, `[JAWS/NVDA]`: screen-reader-specific.
- `[touch]`: needs real touch input. Playwright `hasTouch` + `page.touchscreen.tap()` covers single taps only; long-press, drag, scroll, and pinch need CDP `Input.dispatchTouchEvent` or a real device.
- `[device]`: depends on real mobile engine behaviour (iOS WebKit, Android Chrome, on-screen keyboard) that desktop Playwright WebKit/Chromium does not reproduce. Unit-test with platform mocks; verify on a device.
- `[SR]`: needs a real screen reader to verify the user-visible outcome. The event _signature_ can usually be simulated (see `[synthetic]`).
- `[synthetic]`: drive it by dispatching a hand-crafted event (`dispatchEvent(new PointerEvent(...))`). Synthetic events are untrusted (`isTrusted === false`). That matters for focus-visible, which ignores untrusted focus events, and for the JAWS/NVDA virtual-click check, which requires `isTrusted`.
- Unmarked items can be driven by Playwright mouse/keyboard or plain DOM calls.

Event phase notation: `el` = listener on the target element (React's delegated handlers act like bubble listeners on the element), `doc` = `document`, `win` = `window`, `(cap)` = capture, `(bub)` = bubble.

---

## 1. Press (`src/interactions/usePress.ts`, `textSelection.ts`, `utils.ts`, `utils/isVirtualEvent.ts`, `utils/openLink.tsx`)

### Model

Each pressable keeps one state record:

- Fields: `isPressed`, `didFirePressStart`, `isOverTarget`, `activePointerId`, `pointerType` (`mouse|pen|touch|keyboard|virtual`), `target`, `isTriggeringEvent` (re-entrancy guard), `metaKeyEvents` (macOS keyup workaround), and `disposables` (fallback timer, prevent-focus cleanup).

Element-level handlers:

- Listens for `pointerdown`, `mousedown`, `pointerup`, `pointerenter`, `pointerleave`, `click`, `keydown`, and `dragstart`.

Listeners added on `pointerdown`:

- `pointerup` and `pointercancel` on the owner `doc (bub)`.
- If the matching `pointerup` lands over the target, it also adds a `doc (cap)` `click` sentinel and an 80 ms fallback timer.

Pointer press completion:

- Completion is deferred from `pointerup` to the `click` event: `pressup`, `pressend`, then `press`, then the `onClick` prop.

Keyboard press listeners:

- Keydown is handled on `el`.
- Keyup is handled by a `doc (cap)` listener, so it still fires if focus moved or a child stopped propagation.

Event order and gating:

- Events fire as `pressstart → presschange(true) → [pressup] → pressend → presschange(false) → press`.
- `press` fires only when the end is "wasPressed" and the pressable is not disabled.

Propagation:

- Every handler stops propagation unless a press handler calls `e.continuePropagation()`. This is how nested pressables resolve.

Markup:

- Pressables get `data-react-aria-pressable`.
- A once-per-document `<style id="react-aria-pressable-style">` sets `touch-action: pan-x pan-y pinch-zoom` on them (`usePress.ts:963-991`).

### Behaviours

**Mouse / pen / generic pointer**

1. Mouse sequence (left button): pointerdown → pointerup → click. Events fire exactly in this order: `pressstart{pointerType:'mouse'}`, `presschange(true)`, `pressup`, `pressend`, `presschange(false)`, `press`, then the onClick prop. (`test/interactions/usePress.test.js:76`)
2. `pointerdown` and `mousedown` are not default-prevented, so the browser focuses the element natively on mousedown. (`usePress.test.js:99-103`, `:1868`)
3. Pressing with a non-left button (`button !== 0`) does nothing: no press events and no onClick handling. (`:992`)
4. `PressEvent.x/y` are client coordinates relative to the target's bounding rect. A keyboard press reports the element centre. (`:5329`, `:5503`)
5. `PressEvent.target` is always the pressable element, even when the pointer is on a descendant. (`:404`: target is `el.parentElement`)
6. Press, leave the element (same pointerId) → `pressend` (no `press`) + `presschange(false)`. Re-enter → `pressstart` + `presschange(true)` again. Release over the target, then click → `pressup`, `pressend`, `press`. (`:485` second half)
7. Press, leave, release outside (doc pointerup whose target is not inside) → the press is cancelled. A later pointerenter does not restart it, because `activePointerId` was cleared. (`:485` first half)
8. With `shouldCancelOnPointerExit`, leaving cancels the press entirely; re-entering does not fire `pressstart`. (`:804`)
9. A `pointercancel` on the document cancels the press: `pressend` (no `press`) + `presschange(false)`. (`:691`)
10. A `dragstart` on the target cancels the press. (`:749`)
11. If a descendant's click handler calls `stopPropagation`, the doc-capture sentinel sees the click but the pressable's onClick never runs. When the 80 ms timer fires, the press is cancelled: no `pressup`, no `press`, no onClick. (`:404`)
12. `pointerType: 'pen'` is passed through unchanged to the press events.
13. A `pointerup` over the element when it is not pressed (the press began elsewhere) fires only `onPressUp`. There is no start, end, or press. This supports drag-to-release menus. (`usePress.ts:615-625`; `:3506`)
14. With `isDisabled`, no press events and no onClick fire, and the click is `preventDefault`ed, which blocks native link navigation. (`:1356`; `usePress.ts:456`)
15. If the element becomes disabled while pressed, the press is cancelled immediately: `pressend` without `press`. (`usePress.ts:334-344`)
16. With `preventFocusOnPress`, mousedown does not move focus to the target. The browser's focus is reverted to the previously active element, and the intermediate focus/blur events are swallowed via `win/root (cap)` + `stopImmediatePropagation`. (`:1022`, `:3543`; `utils.ts:121-205`)
17. Under `preventFocusOnPress`, if nothing else was focused or the target is already active, prevent-focus is a no-op. (`utils.ts:129-131`)
18. If an `onPressUp` handler calls `target.click()` re-entrantly, no extra events fire, because the `isTriggeringEvent` guard blocks it. (`:3506`)
19. `onPressStart` with `continuePropagation()` lets the original pointerdown keep bubbling. The default is `stopPropagation`.

**Touch** (pointer events with `pointerType:'touch'`)

20. A tap (pointerdown → touchstart → pointerup → touchend → compat mouse events + focus → click) gives `pressstart{touch}` … `press{touch}` + onClick. Focus is applied by the browser at click time, not at pointerdown. (`:181`) `[touch]`
21. On pointerdown, the target's implicit pointer capture is released (`hasPointerCapture` → `releasePointerCapture`) so that `pointerleave` and `pointerenter` fire while the finger moves. (`:485`, `:678`; `usePress.ts:572-583`) `[touch]`
22. If `hasPointerCapture` returns false, `releasePointerCapture` is not called. (`:678`)
23. Long press where the browser fires no click and does not focus: 80 ms after pointerup the element is focused (with `preventScroll`) and `element.click()` is invoked, giving a full press with `pointerType:'touch'` plus onClick. (`:295`) `[touch]` `[iOS Safari]` `[Android]` `[device]`
24. A real click within 80 ms clears the fallback timer, so there is no double press (the timer is in `disposables`, run by `cancel`).
25. A touch that starts on a pressable and turns into a scroll makes the browser fire `pointercancel`, enabled by `touch-action: pan-x pan-y pinch-zoom`. The press is cancelled with no `press`. `[touch]` `[device]`
26. Double-tap-to-zoom click delay is removed by the injected `touch-action`. Pinch-zoom still works. `[touch]` `[device]`

**Keyboard**

27. Space or Enter keydown on the focused pressable → `pressstart{keyboard, key}`. The matching keyup → `pressup`, `pressend`, `press`, then onClick is called with a synthesized `MouseEvent('click')` built from the key event. (`:2621`; `usePress.ts:366-384`)
28. Accepted keys: `' '`, `'Enter'`, `'Spacebar'`, or `code === 'Space'`. (`usePress.ts:1028`)
29. A keydown with `repeat: true` never starts a press. A repeated keydown, then keyup elsewhere, produces no events. (`:3296`)
30. Keydown on A, then focus moves, then keyup on another element → `pressend` (no `pressup`, no `press`, no onClick). State resets, so the next Space on A works normally. (`:3176`)
31. Keyup is caught on `doc (cap)`, so a child calling `stopPropagation` on keyup does not strand the press. (`usePress.ts:409-429`)
32. Enter/Space on a div or a `button[type=button]` has keydown and keyup default-prevented.
    - Not prevented: `button[type=submit|reset]`, `<a href>`, inputs where the key is a valid activation key, and Enter on macOS (any element). (`usePress.ts:1148-1179`)
33. `<input type=checkbox|radio>`:
    - Enter → no press and no `preventDefault`, so implicit form submission still happens.
    - Space → press, and the default is not prevented, so the native toggle happens. (`:3317`)
34. If the pressable element itself is a text `<input>`, a `<textarea>`, or contentEditable, the keyboard never triggers a press. (`usePress.ts:1029-1034`)
35. `<input type=button|submit|reset|image|file|color|range>` accepts both Enter and Space and never `preventDefault`s. (`usePress.ts:1193-1198`)
36. Modifier flags (shift, ctrl, meta, alt) are copied onto every press event, for both keyboard and pointer. (`:880`, `:2980`)
37. `[macOS]` Holding Meta suppresses keyup for other keys.
    - Sequence: keydown Meta → keydown Enter{metaKey} → keyup Meta.
    - On the Meta keyup, synthetic keyups are dispatched for the recorded keys, so the full press completes with `key:'Enter'` and metaKey. (`:3075`; `usePress.ts:435-447, 529-538`)

**Links**

38. `<a href>` with no role:
    - Space does nothing (no press events).
    - Enter → full press.
    - The native click (Enter's default action) is not double-handled, and navigation is left to the browser. (`:2702`)
39. An element with `role="link"`: only Enter presses; Space is ignored. (`:2799`)
40. `<a href role="button">`:
    - Space presses.
    - On keyup, usePress opens the link itself with `openLink(target, modifiers)`, because the browser only activates links on Enter.
    - A hidden symbol on the event ensures a single open when several usePress instances share the element. (`:2891`; `usePress.ts:512-525`)
41. `[Safari]` `[macOS]` (non-iPad): `openLink` dispatches a `keydown` with `keyIdentifier:'Enter'` instead of a `click`, because WebKit ignores modifier keys on synthetic clicks. On all other platforms it dispatches a `MouseEvent('click', {detail:1, modifiers})`. (`openLink.tsx:109-127`)
42. While `openLink` runs (`openLink.isOpening`), the dispatched click or keydown is ignored by usePress's onClick and by modality tracking. (`usePress.ts:454`; `useFocusVisible.ts:88,105`)
43. Client-side routing applies only when all of these hold:
    - `target` is absent or `_self`,
    - the link is same-origin,
    - it has no `download` attribute,
    - none of meta, ctrl, alt, or shift is held.

    The target is read with `getAttribute('target')`, because Firefox defaults `link.target` to `_parent` inside iframes. (`openLink.tsx:92-104`) `[Firefox]`

44. Non-anchor link elements (`data-href`, etc.) open by creating a temporary `<a>` inside the target, dispatching on it, then removing it. (`openLink.tsx:132-157`)

**Virtual clicks** (screen readers, `element.click()`, keyboard-activated native clicks)

45. A click with `detail === 0` and no `pointerType`, on a pressable that is not pressed, fires `pressstart`, `pressup`, `pressend`, `press` (all `pointerType:'virtual'`), then onClick, synchronously. Note that `pressup` comes before `pressend`. (`:3429`, `:1034`) `[synthetic]`
46. `element.click()` from script is treated as a virtual press.
47. A pointerdown with `width === 0 && height === 0` (non-Android) is treated as a screen-reader event: it and its pointerup are ignored, and the following click produces a virtual press. (`:1034`; `usePress.ts:548-555`) `[VoiceOver]` `[iOS Safari]` `[synthetic]`
48. `[Android]` A zero-size pointerdown is NOT treated as virtual and gives a normal mouse press. (`:1126`)
49. `[Android]` `[TalkBack]` A pointerdown with `width:1, height:1, pressure:0, detail:0, pointerType:'mouse'` is virtual. (`:1220`; `isVirtualEvent.ts:49-56`) `[synthetic]`
50. On a non-Android platform, the same `width:1/height:1/pressure:0` pointer is a real press. Safari always reports `pressure:0` (WebKit 206216). (`:1317`)
51. `[JAWS/NVDA]` `[Firefox]` A trusted click with `pointerType === ''` is virtual. (`isVirtualEvent.ts:27-30`) `[SR]`
52. `[Android]` `[TalkBack]` A click that carries a `pointerType` is virtual only if `buttons === 1`. (`isVirtualEvent.ts:35-37`) `[SR]`

**Nested pressables, portals, responders**

53. With nested pressables, a click on the inner one fires its press events, and the outer receives none. The default stops propagation. This holds for the mouse, pointer, and touch paths. (`:3923`)
54. If the inner handlers call `continuePropagation()`, the outer also receives `pressstart`, `pressup`, `pressend`, and `press`. (`:3949`)
55. Events whose target is not a DOM descendant of the pressable (React portal bubbling) are ignored, e.g. pressing inside a dialog opened from a pressable. (`:4019`) For UniAria: ignore events whose target is outside the element's DOM subtree.
56. Any left `click` or `mousedown` that reaches a pressable has its propagation stopped, even when no press was in progress. (`usePress.ts:491-493, 611`)
57. PressResponder: press props given to an ancestor responder are merged (not overwritten) into the nearest descendant pressable. The ref is forwarded to it. A warning is logged if no pressable registers. (`test/interactions/PressResponder.test.js:20-85`) Overlays reset this context (`ClearPressResponder`, `src/overlays/Overlay.tsx:86`).

**Text-selection suppression**

58. Non-iOS:
    - pointerdown/touchstart → inline `user-select: none` on the pressed element only (not the page).
    - Press end or cancel → the previous inline value is restored.
    - If the `style` attribute ends up empty, it is removed. (`:1425`, `:3663`, `:3777`)
59. Non-iOS: if `user-select` was changed to something else during the press, it is kept on release. Unrelated inline style changes made during the press survive. (`:3839`, `:3871`)
60. `[iOS Safari]` A press start sets `document.documentElement.style.webkitUserSelect = 'none'` on the whole page, because long-press selects neighbouring text. (`:3589`; `textSelection.ts:17-46`) `[touch]`
61. `[iOS Safari]` The page value is restored 300 ms after press end, and then only after `runAfterTransition`, i.e. once all running CSS transitions finish. It is restored only if the value is still `none`. (`:3625`; `textSelection.ts:56-83`)
62. `[iOS Safari]` Pressing a second element during the 300 ms restore window keeps `none`. Restore happens 300 ms after the last release. (`:3693`, `:3735`)
63. `[iOS Safari]` If the pressable unmounts mid-press, the page's user-select is still restored. (`:3817`; `usePress.ts:993-1005`)
64. `allowTextSelectionOnPress` disables all user-select changes.

### Edge cases and browser bugs worked around

- Press is fired from `click`, not `pointerup`, which avoids problems when the DOM mutates between pointerup and click (RSP #1513, Chromium 40732224) (`usePress.ts:663-666`).
- iOS and Android skip the click after a long press. Hence the 80 ms fallback, which must be ≥ 32 ms because iOS delays clicks on non-form elements for hover emulation (`usePress.ts:667-683`).
- Click tracking uses a `doc (cap)` sentinel, so a child's `stopPropagation` is detected rather than hanging the press (`usePress.ts:684-687`).
- Safari fires no `pointercancel` on drag start (`usePress.ts:706`).
- Pointer capture is released so touch can leave the target (`usePress.ts:572-583`).
- `touch-action: manipulation` was rejected: in Safari it suppresses `pointercancel` on scroll (WebKit 240917) (`usePress.ts:980-982`).
- VoiceOver iOS pointer events have wrong coordinates and target (WebKit 222627/223202), so they are ignored (`usePress.ts:548-551`).
- TalkBack sometimes reports 1×1 pointers (`isVirtualEvent.ts:43-48`).
- macOS drops keyup while Meta is held (Chromium 1393524, WebKit 55291, Mozilla 1299553) (`usePress.ts:435-441`).
- On macOS, Control+Enter is never `preventDefault`ed ("contextmenu shortcut") (`usePress.ts:1190-1193`). UniAria does the same.
- Hit-testing via rect overlap with touch radius (`isOverTarget`, `usePress.ts:1108-1146`) exists only in the TouchEvent fallback, which runs only in JSDOM. With pointer events, "over target" comes from `pointerenter`/`pointerleave` plus the pointerup target.
- `preventFocus` walks up to the nearest focusable ancestor (what the browser actually focuses). It listens on the shadow root when the target is inside one, and re-focuses the old element on `focusin` (`utils.ts:121-205`).
- Non-iOS user-select is per element because page-level toggling was slow (RSP #1609, `textSelection.ts:27-29`).

### Global singletons

- `textSelection.ts:34-36`: `state` (`default|disabled|restoring`), `savedUserSelect`, and `modifiedElementMap`. iOS toggles a page-wide style, so overlapping presses on different elements must share one state machine to avoid races.
- `openLink.isOpening` (a function property). It lets usePress and useFocusVisible ignore the events openLink itself dispatches.
- One injected `<style>` per document (`STYLE_ID`).
- `utils.ts:113` `ignoreFocusEvent`. It is set while `preventFocus` is active, so modality tracking ignores the transient focus/blur.

---

## 2. Hover (`src/interactions/useHover.ts`)

### Model

Per-instance state:

- `{isHovered, pointerType, target}`.

Element listeners:

- `pointerenter` / `pointerleave` on `el`.

Global listeners:

- On hover start, a `doc (cap)` `pointerover` listener ends the hover if the pointer is over anything outside the element. It is removed on hover end.

Touch-emulation filter:

- A module-level flag `globalIgnoreEmulatedMouseEvents` is set for 500 ms after any `doc (bub)` `pointerup` with `pointerType:'touch'`.
- That `doc` listener is reference-counted across all hover instances (`hoverCount`).

Touch never hovers.

### Behaviours

1. Mouse enter → `hoverstart{pointerType:'mouse', target:el}`, `hoverchange(true)`. Leave → `hoverend`, `hoverchange(false)`. (`test/interactions/useHover.test.js:80`)
2. Entering through or over a child still reports `target` as the hook's element. (`:117`)
3. `pointerType:'touch'` enter/leave produces no hover events and no hovered state. (`:155`, `:257`, `:558`) `[touch]`
4. A pen (`pointerType:'pen'`) hovers like a mouse; only `touch` is excluded. (`useHover.ts:111`)
5. For 500 ms after any touch `pointerup` in the document, a `pointerType:'mouse'` pointerenter is ignored. This is the iOS emulated mouse hover. (`:173`) `[touch]` `[iOS Safari]`
6. After the 500 ms window, a real mouse hover works normally. (`:198`)
7. `isDisabled` → no events. (`:58`)
8. Becoming disabled while hovered → `hoverend` immediately. (`:268`; `useHover.ts:230-237`)
9. If the hovered element's content is removed under the pointer, no `pointerleave` arrives. The next `pointerover` on an element outside → `hoverend`. (`:320`)
10. A second `pointerenter` while already hovered is a no-op, so there is no duplicate `hoverstart`.
11. A `pointerleave` whose target is not inside the element (portal bubbling) is ignored. (`:646`)

### Edge cases and browser bugs

- iOS fires `pointerenter` twice, once as `touch` and once as `mouse` (WebKit 214609, `useHover.ts:35-37`).
- The 500 ms timeout exists so that desktop touch screens do not permanently block mouse hover (`:44-50`).
- After an element is removed, Chrome fires `pointerover` on the new target immediately; Safari and Firefox fire it only after a 1 px move (`useHover.ts:122-125`). Tests should move the mouse by 1 px.

### Global singletons

- `globalIgnoreEmulatedMouseEvents`. Emulated events can land on a different element than the touch, so filtering must be global.
- `hoverCount`. It reference-counts the single `doc` pointerup listener.

---

## 3. Focus-visible and input modality (`src/interactions/useFocusVisible.ts`, `src/focus/useFocusRing.ts`)

### Model

Module-level state:

- `currentModality` (`null|keyboard|pointer|virtual`).
- `currentPointerType`.
- `hasEventBeforeFocus`.
- `hasBlurredWindowRecently`.
- `changeHandlers: Set`.
- A per-`Window` setup map.

Listeners, installed once per window at module load or on first use:

- `doc (cap)`: `keydown`, `keyup`, `click`, `invalid`, `pointerdown`, `pointermove`, `pointerup`.
- `win (cap)`: `focus` (registered on the window so it runs before framework listeners).
- `win (bub)`: `blur`.
- `beforeunload`: tears everything down.

Programmatic focus:

- `HTMLElement.prototype.focus` is patched (with `defineProperty`) so that programmatic `focus()` marks "event before focus" and does not change modality.

Visibility rule:

- `isFocusVisible()` is `modality !== 'pointer'`, so the initial `null` counts as visible.

Notifications:

- Change handlers are notified on keyboard, pointerdown/mousedown, and unexplained focus. They are not notified on pointermove/pointerup or virtual clicks.

### Behaviours

1. An unmodified keydown or keyup anywhere → modality `keyboard`, and handlers are called with `true`. Each keydown and each keyup notifies. (`useFocusVisible.test.js:439`: key a, a, Esc, Esc, then mousedown gives `[true,true,true,true,false]`)
2. Keys with meta, ctrl, or (non-Mac) alt held, and the bare keys Control, Shift, and Meta, do not change modality. `[macOS]`: Alt/Option combinations DO switch to keyboard. (`useFocusVisible.ts:74-84`)
3. pointerdown/mousedown → `pointer`, and handlers are called with `false`. mouseup does not notify. (`:439`)
4. `pointermove` and `pointerup` set modality to `pointer` silently, without notifying.
   - Consequence: Tab to element A (ring visible), move the mouse without clicking, then programmatically focus B. B's ring is not visible, while A's subscription saw no change. (`useFocusVisible.ts:95-102`)
5. A virtual click (`detail 0`, no pointerType) → modality `virtual` (silent). (`useFocusVisible.ts:104-110`)
6. A trusted focus event with no preceding key/pointer event and no programmatic `focus()` → modality `virtual`, and handlers are notified. Examples: iOS form next/previous buttons, screen-reader cursor focus. (`useFocusVisible.ts:139-145`) `[iOS Safari]` `[VoiceOver]` `[device]`
7. `el.focus()` from script does not change modality, thanks to the prototype patch. (`useFocusVisible.ts:190-205`)
8. Keyboard navigation, then switching browser tabs away and back: the browser's restored focus keeps modality `keyboard`, so the ring stays visible. (`:132`)
9. Clicking, then switching tabs away and back: modality stays `pointer`, so there is no ring. (`:142`)
10. `[Safari]` On tab return, the window/element focus pair is fired twice. The ring state is still preserved, because a window-level focus re-arms `hasBlurredWindowRecently`. (`:153`, `:163`; `useFocusVisible.ts:121-130`)
11. Window blur, then focus (switching apps or windows): same as 8 and 9. (`:174`, `:184`)
12. Untrusted focus events, and focus events targeting `document` or `window`, never change modality. Firefox fires extra window/document focus events on the first click into an iframe. (`useFocusVisible.ts:132-137`) `[Firefox]`
13. A form `invalid` event (capture), followed by focus moving within the same microtask (a forms library focusing the first invalid field) → modality `keyboard`. (`useFocusVisible.ts:162-172`)
14. Text-input subscribers are not notified for keyboard events other than Tab and Escape. A subscriber is a text input if it passes `isTextInput`, or if the active element is a text input, textarea, or contentEditable. (`:455` gives `[true,true,false]`; `useFocusVisible.ts:376-402`)
15. `useFocusRing` subscribes to changes only while its element is focused. Unfocused rings receive no callbacks. (`:500`)
16. `autoFocus` → the initial focus-visible state is `true` regardless of modality. (`useFocusVisible.ts:409`)
17. iframes: `addWindowFocusTracking(elInIframe)` installs the same listeners in the iframe's window. It returns a teardown that also restores the original `focus`. It is torn down automatically on `beforeunload`. (`:231-330`)
18. Pointer down then Esc inside an iframe that has its own tracking → the ring shows. (`:417`)
19. Setup must not throw when `HTMLElement.prototype.focus` is an accessor-only property, which `@testing-library/user-event` creates. (`:212`)
20. While `preventFocus` is active (`ignoreFocusEvent`), focus and window-blur events are ignored. (`useFocusVisible.ts:113,152`)
21. `setInteractionModality(m)` notifies handlers with a null event; `pointer` maps to pointerType `mouse`. (`useFocusVisible.ts:328-332`)
22. Events dispatched by `openLink` (`isOpening`) are ignored. (`useFocusVisible.ts:88,105`)
23. During SSR, `useInteractionModality` returns `null`. (`useFocusVisible.ts:357`)

### Edge cases and browser bugs

- Control/Shift keydowns arrive when keyboard-navigating back to a tab (`useFocusVisible.ts:75`).
- Safari double focus pair on tab return (RSP #7468, `useFocusVisible.test.js:84-112`).
- The focus listener is on `window (cap)` so it runs before framework handlers (`:213-215`).
- On page load, modality is `null`, so `isFocusVisible()` returns true. An autofocused element on load will show a ring.
- A Tab inside an `<iframe>` fires its `keydown` in the frame. Leaving the frame, the page gets a window `focus`, then the element's `focus` and a `focusin` whose `relatedTarget` is `null`, and only then the key's `keyup`; by the window `focus`, `activeElement` is already `body`, not the frame. A click back fires `pointerdown` first. (Probed in Chromium, Firefox and WebKit, #439.)

### Global singletons

- All of the state listed above, plus the patched `HTMLElement.prototype.focus`. Modality is a property of the user, not of a component, and it must be known before any component's focus handler runs.
- The per-window map supports multiple documents (iframes).

---

## 4. Focus-within (`src/interactions/useFocusWithin.ts`, `utils.ts:37-111`)

### Model

Per-instance state:

- `isFocusWithin`.

Element listeners:

- `focus` / `blur`, which in React are delegated `focusin`/`focusout` (bubble).

Focus-in handling:

- Focus-in fires only if the event target is inside the element and is actually `document.activeElement`.

Focus-out handling:

- Focus-out fires only when `relatedTarget` is outside the element.

Global listeners:

- While focused-within, a `doc (cap)` `focus` listener synthesizes a blur when focus lands outside without a native blur, e.g. when the focused node was removed.

Disabled elements:

- A per-focus `MutationObserver` on the focused `<button|input|select|textarea>` watches `disabled` and dispatches `blur`/`focusout`, for engines that do not fire one.

### Behaviours

1. Focusing the element itself or any descendant → `onFocusWithin(e)` + `onFocusWithinChange(true)`, exactly once. (`useFocusWithin.test.js:27`, `:54`)
2. Moving focus between descendants → no blur/focus pair, because `relatedTarget` is inside.
3. Focus moving outside, or lost (`relatedTarget` null) → `onBlurWithin` + `onFocusWithinChange(false)`.
4. `isDisabled` → no handlers at all. (`:89`)
5. Events bubble to ancestor focus handlers by default. An inner handler calling `stopPropagation()` prevents the outer one from seeing them. (`:113`, `:140`)
6. Focus a button inside, the button removes itself (no blur fires), then focus an outside input → synthesized `blur` with `target` = the container and `relatedTarget` = the input, plus `change(false)`. (`:191`)
7. A focused descendant button that gets `disabled` → `onBlurWithin` fires, asynchronously after the MutationObserver. (`:167`) `[Firefox]` is the engine named as not firing focusout.
8. Focus events bubbling from portal children (target not a DOM descendant) are ignored. (`useFocusWithin.ts:54-57`)
9. If an earlier handler already moved focus elsewhere (the target is no longer active), the focus event is ignored. (`useFocusWithin.ts:89-94`)

### Edge cases and browser bugs

- React does not fire onBlur for disabled elements (facebook/react#9142).
- Per the code comment, Firefox does not fire focusout when the focused element becomes disabled, while other browsers do. `focusout` fires before the MutationObserver callback, so there is no double blur (`utils.ts:60-63`).
- Browsers fire no blur when the focused element is removed (`useFocusWithin.ts:106-108`). `[Chrome]` Chromium now does: a `focusout` with no `relatedTarget` while the element is still in the page, so a list that moves focus to another item reports a blur and a focus in React Aria. UniAria waits for such an item's focus to come back (Where UniAria differs).

### Global singletons

- None. The `doc` listener is per instance.

---

## 5. Focus scope (`src/focus/FocusScope.tsx`, `focusSafely.ts`, `utils/isFocusable.ts`, `utils/isElementVisible.ts`, `utils/runAfterTransition.ts`)

### Model

Scope membership:

- A scope is the list of top-level DOM nodes between two hidden sentinel `<span>`s (`FocusScope.tsx:205-207`). Membership is DOM containment in any of those nodes.

Global state:

- `activeScope`: the innermost scope that last received focus.
- `focusScopeTree`: the logical parent/child tree, independent of DOM, so portaled children count as children.

Per-scope state:

- `nodeToRestore`: captured at render time, before children autofocus.
- `focusedNode`: the last focused element inside, used by containment.
- A pending `rAF`.

Containment listeners (`contain`):

- `doc (bub)` `keydown` for Tab.
- `doc (bub)` `focusin`, plus `focusin` on each scope node.
- `focusout` on each scope node, which schedules an rAF check.

Restore listeners (`restoreFocus`, not `contain`):

- `doc (cap)` `keydown` for Tab-out.
- `focusin` for active-scope tracking.

Plain scopes:

- `focusin` only, to track the active scope.

Restore on unmount:

- Unmount restore runs in the layout cleanup and then an rAF.
- It dispatches a cancelable, bubbling `react-aria-focus-scope-restore` event on the node before focusing it.

Focusable/tabbable definitions:

- Focusable/tabbable is selector-based, then filtered: not `inert`, and visible (`checkVisibility({visibilityProperty:true})`, not inside `[data-react-aria-prevent-focus]`).

### Behaviours

**Containment**

1. In a `contain` scope, Tab and Shift+Tab cycle through its tabbable elements and wrap at both ends. (`test/focus/FocusScope.test.js:52`, `:89`)
2. Tab order skips:
   - `tabindex=-1`, `disabled`, and `hidden`,
   - `display:none`, `visibility:hidden`, and `visibility:collapse`,
   - `contenteditable="false"`.

   It includes `contenteditable` and `contenteditable="plaintext-only"`. (`:130`, `:174`, `:235`)

3. Tab with Alt, Ctrl, or Meta, or during IME composition (`isComposing`), is not intercepted. (`:215`; `FocusScope.tsx:354-364`)
4. Tabbing into an `<input>` inside a contained scope selects all of its text: tab, then Delete, empties it. (`:402`)
5. A contained scope with no tabbable element swallows Tab: `preventDefault`, nothing focused. (`FocusScope.tsx:388-394`)
6. With two sibling `contain` scopes, programmatically focusing an element of the inactive one pulls focus back to the last focused node of the active one. (`:235` end)
7. Focus entering from outside (e.g. Tab from the browser address bar) → restored to the last focused element in the scope, or the first tabbable. (`:291`)
8. Focus lost to `<body>` (element `.blur()`, mousedown on a non-focusable backdrop): after one rAF, the element that lost focus is re-focused if still connected, otherwise the first tabbable. (`:335`)
9. The re-focus in 8 uses `preventScroll`, so a tall modal in a scrollable overlay does not jump when the backdrop is pressed. (`react-aria-components/test/Modal.browser.test.tsx:83`) Chrome and Safari move focus to body on backdrop mousedown; Firefox does not.
10. Clicking into an `<iframe>` inside the scope is allowed. The rAF check reads `document.activeElement` rather than `relatedTarget` (which is null). (`:373`)
11. Focus may always move into `[data-react-aria-top-layer]` elements (toasts) even while contained. (`FocusScope.tsx:493-496`)
12. `[Android]` `[Chrome]` `[TalkBack]` The blur re-focus is skipped when modality is `virtual` or `null`. This means focus _can_ leave a contained modal with TalkBack. (`FocusScope.tsx:428-433`) `[SR]` `[device]`
13. Turning `contain` off cancels any pending rAF re-focus. (`FocusScope.tsx:342-348`)
14. Unmounting during the blur rAF window leaks no rAF. (`:2516`)
15. When the focused element is removed and no tabbable element remains, the first _focusable_ one receives focus (e.g. a `tabIndex=-1` dialog). (`:822`)

**Restore**

16. A scope mounts while X is focused, then unmounts with focus inside → after an rAF, X is focused again. (`:427`)
17. `nodeToRestore` is captured during render, so a child with native `autoFocus` does not become the restore target. (`:463`)
18. Restore happens only if focus was "lost to body" by the time the rAF runs. If something else took focus deliberately, nothing happens.
19. If, at unmount, focus is outside the scope (the user moved it, e.g. clicked another button), there is no restore. (`:871`)
20. A dynamically added child of the scope that holds focus at unmount still triggers restore. (`:567`)
21. If `nodeToRestore` is disconnected:
    - walk up ancestor scopes' `nodeToRestore` values,
    - else focus the first tabbable/focusable element in the nearest still-mounted ancestor scope (skipping empty scopes),
    - else leave focus on body without throwing. (`:741` it.each, `:2100`)
22. The restore event can be `preventDefault`ed by an ancestor, which cancels focusing. (`:937`)
23. The restore event does not escape out of an enclosing FocusScope: each scope's top-level nodes stop its propagation. (`:970`)
24. Closing scope A when another scope's `nodeToRestore` lies inside A → that scope inherits A's `nodeToRestore`. Example: Menu → Dialog → close returns focus to the Menu trigger. (`:2146`; `FocusScope.tsx:1060-1073`)
25. Restore uses `focusSafely`. In `virtual` modality it waits for running CSS transitions, then focuses only if focus did not move (or fell to body) in the meantime. (`focusSafely.ts:24-49`) `[VoiceOver]` `[iOS Safari]`
26. Restore skips elements that are no longer connected (`focusSafely` early return). (`test/interactions/focusSafely.test.js:31`)

**Tab order leaving a restoreFocus scope (portal-friendly)**

27. In a `restoreFocus` scope (not contain), Tab from the last element goes to the next tabbable _after the trigger_ (`nodeToRestore`), not to the next in DOM order. (`:606`, `:499`)
28. Shift+Tab from the first element goes to the tabbable _before the trigger_. (`:645`, `:533`)
29. If the scope immediately follows the trigger in the DOM, its own elements are skipped when computing "next after trigger". (`:679`)
30. A scope without `restoreFocus` keeps native DOM tab order. (`:718`)
31. If `nodeToRestore` is `<body>` or disconnected, it is cleared and native DOM order applies. (`:2069`)
32. If nothing tabbable exists after the trigger:
    - when the trigger is in no scope, the focused element is blurred, so focus goes to the browser chrome;
    - otherwise the trigger itself is focused (menu-in-popover → Tab closes back to the menu trigger). (`FocusScope.tsx:733-744`)

**Auto-focus**

33. `autoFocus` focuses the first tabbable descendant on mount, falling back to the first focusable. (`:1007`)
34. If something inside is already focused (native `autoFocus`), nothing is done. (`:1025`)
35. Auto-focus happens on mount only; toggling the prop later does nothing. (`FocusScope.tsx:564-579`)

**Nested scopes and active scope**

36. Focusing a child scope makes it active, even when it is portaled outside the parent's DOM. (`:1719`)
37. A `contain` child inside a `contain` parent locks Tab inside the child, whether it is a direct child or nested deeper in the DOM. (`:1761`, `:1811`)
38. A child scope without `contain` (with or without `restoreFocus`): Tab flows through the child and wraps within the parent's containment. (`:1850`, `:1890`)
39. While a contained child is active, focusing an element of the ancestor scope is blocked; you can move into children, but not out. (`:1930`)
40. Unmounting nested contained scopes makes the nearest surviving ancestor active, and its containment applies. (`:1930`)
41. A portaled child scope without `contain` under a contained parent: both parent and child elements can be focused freely. (`:2001`)
42. A portaled child scope _with_ `contain` locks focus in the child. (`:2034`)
43. A new scope mounted outside the active scope (e.g. a dialog opened from a menu) is re-parented under the active scope in the tree. (`FocusScope.tsx:98-118`)

**Focus manager and tabbable rules**

44. `focusNext`/`focusPrevious`/`focusFirst`/`focusLast` accept `{from, tabbable, wrap, accept}`. `wrap` loops around, `tabbable` restricts to tabbables, and `accept(node)` filters. (`:1041`-`:1395`)
45. In the scope's focus manager, `from` is only the starting node. Tree order then visits `from`'s own descendants first: mousedown on group 2 → `focusNext({from: group2, tabbable})` focuses the first tabbable _inside_ group 2 (item3), and group 1 focuses item2. (`:1154`, `:1349`)
    - The exported `getFocusableTreeWalker(root, {from})` behaves differently: it rejects `from`'s descendants. (`FocusScope.tsx:860-863`; the scope manager does not pass `from` to it, `:229`)
46. Radio groups:
    - Only the checked radio of a same-`name` group is tabbable.
    - If none is checked, a radio is skipped when the walker's current node is a same-name radio. Consecutive unchecked radios collapse to the first, but a same-name radio after an intervening element is reachable again. (`:1434` expected order: button1, radio0, button2, radio3, button3, radio5, button4)
    - A group outside a `<form>` is resolved via `document.querySelectorAll` by name. (`:1500`, `:1629`)
47. A form with a single radio does not crash (`namedItem` returns an Element, not a RadioNodeList). (`:1692`; `FocusScope.tsx:313-325`)
48. A closed `<details>` exposes only its `<summary>`; `inert` ancestors exclude descendants. (`isElementVisible.ts:42-52`, `isFocusable.ts:50-61`)
49. Shadow DOM: containment, nested shadow roots, restore across the shadow boundary, and autofocus all work. (`:2241`-`:2415`)

### Edge cases and browser bugs

- Firefox does not move focus back into the dialog without the rAF re-focus (`FocusScope.tsx:423`).
- Android Chrome TalkBack enters an infinite focus-coercion loop (issuetracker 384844019, `:428-430`).
- Browsers fire no blur on removal, so restore checks `activeElement === body` (`:779-791`).
- The tree is cloned before the restore rAF, because nodes are removed during unmount (`:787-789`).
- Virtualized collections reuse DOM nodes, which is why the restore event is customizable (`:832-834`).
- `checkVisibility` is used when available (`isElementVisible.ts:15-16,57-62`).

### Global singletons

- `activeScope`. Only one scope may own containment at a time, and the decisions span portals.
- `focusScopeTree`. The parent/child relation follows logical nesting (portals), not DOM order. Restore needs ancestry after nodes unmount.
- The `runAfterTransition` registry: `transitionsByElement` and `transitionCallbacks`, fed by `doc` `transitionrun`/`transitionend` and per-element `transitioncancel`. It tracks per property, because Chrome may fire both `transitionend` and `transitioncancel`.

---

## 6. Interact outside (`src/interactions/useInteractOutside.ts`)

### Model

Per-instance state:

- `isPointerDown`.

Listeners, registered in an effect on the ref element's owner document:

- `doc (cap)` `pointerdown` and `doc (cap)` `click`.

Sequence:

- A valid outside pointerdown sets `isPointerDown` and calls `onInteractOutsideStart`.
- A subsequent valid outside click calls `onInteractOutside`.

"Outside" means:

- `!event.composedPath().includes(ref.current)`,
- left button only,
- target still in the document,
- not inside `[data-react-aria-top-layer]`.

### Behaviours

1. pointerdown, pointerup, click on `document.body` → `onInteractOutside` fires once. The same sequence inside the ref → nothing. (`useInteractOutside.test.js:40`)
2. `onInteractOutsideStart` fires at pointerdown, before the click. (`useInteractOutside.ts:44-51`)
3. Non-left buttons (`button > 0`) are ignored for both pointerdown and click. (`:56`)
4. A pointerdown that happened before the hook mounted, followed by a click after mount → no fire. (`:71`)
5. pointerdown inside, drag, release outside → no fire: `isPointerDown` was never set.
6. A target removed from the document by the time of the event (e.g. a menu item that unmounts on pointerdown) → ignored. (`useInteractOutside.ts:126-130`)
7. A target inside `[data-react-aria-top-layer]` (toasts) → ignored. (`:131-134`)
8. Shadow DOM: clicking inside or on the popover inside an open shadow root does not fire; clicking outside the popover, or outside the shadow DOM entirely, fires. (`useInteractOutside.shadow.test.js:56-96`)
9. Elements added dynamically outside count as outside. (`.shadow.test.js:151`)
10. `isDisabled` → no listeners are attached. (`:167`)
11. iframes: the listeners attach to the iframe document that owns the ref. (`:196-440`)
12. Keyboard and focus movement never count as interact-outside (pointer only).

### Edge cases and browser bugs

- `click` is used instead of `pointerup` because of an Android Chrome issue (Chromium 40732224) `[Android]` (`useInteractOutside.ts:77-79`).
- Capture phase "fixed combobox" (`:77`).
- `composedPath` sees into open shadow roots only; closed roots cannot be detected (`:141-145`).

### Global singletons

- None in the hook. Overlay ordering lives in `useOverlay`, see §7.

---

## 7. Dismissable layers (`src/overlays/useOverlay.ts`, `useModalOverlay.ts`, `usePopover.ts`, `Overlay.tsx`, `DismissButton.tsx`, `useCloseOnScroll.ts`, `interactions/useKeyboard.ts`, `createKeyboardShortcutHandler.ts`)

### Model

The overlay stack:

- The module-level `visibleOverlays` array is a stack of refs. A ref is pushed when `isOpen` and spliced out on close or unmount.

Escape:

- Handled by `keydown` on the overlay element (bubble), through the `useKeyboard` shortcuts map `{Escape}`.
- It only fires when focus is inside the overlay.
- It closes only if this overlay is the top of the stack.

Outside press:

- Uses `useInteractOutside`, which is enabled only when `isDismissable && isOpen`.
- At pointerdown, the current top overlay is remembered.
- The top overlay stops propagation of both the outside pointerdown and the click at `doc (cap)`.
- It closes only if it was the top at pointerdown.

Blur close:

- `shouldCloseOnBlur` uses focus-within.

Modal and popover composition:

- Modal = useOverlay + scroll lock + `ariaHideOutside(..., {shouldUseInert:true})` + FocusScope `restoreFocus contain` via `Overlay` (contain is dropped while exiting).
- Popover: modal by default; non-modal variants use `keepVisible`.

### Behaviours

1. Escape keydown inside an open overlay → `onClose`, plus `preventDefault` and `stopPropagation`. (`test/overlays/useOverlay.test.js:126`)
2. Escape closes even when `isDismissable` is false. (`:134`)
3. `isKeyboardDismissDisabled` → Escape is not handled: no `preventDefault`, and it propagates. (`useOverlay.ts:131-137`; `createKeyboardShortcutHandler.ts:205-215`)
4. Auto-repeat Escape (`repeat:true`) and Escape during IME composition are ignored. Holding Escape closes only one layer. (`useKeyboard.ts:55-61`)
5. Escape with modifiers (e.g. Shift+Escape) does not match the shortcut and is not handled. (`createKeyboardShortcutHandler.ts:165-170, 201-204`)
6. Escape pressed while focus is outside the overlay → nothing.
7. With two overlays open, Escape inside the top one closes only it, because the stack-top check applies. (`useOverlay.ts:94-98`)
8. `isDismissable` → an outside pointerdown + click calls `onClose`. This holds for the mouse, pointer, and touch paths. (`:55`)
9. `shouldCloseOnInteractOutside(target)` returning false → no close; returning true → close. (`:64`, `:80`)
10. Not dismissable → an outside press does not close. (`:96`)
11. Two dismissable overlays, outside press → only the most recently opened closes. Once it unmounts, the next outside press closes the first. (`:105`)
12. When the overlay is top, the outside `pointerdown` and `click` are `stopPropagation`ed at `doc (cap)`.
    - The element under the pointer therefore receives no pointerdown or click.
    - `mousedown`, focus change, and `pointerup` are not stopped.
      (`useOverlay.ts:100-126`)
13. If the top overlay changed between pointerdown and click, the overlay that was top at pointerdown is the one that closes. (`useOverlay.ts:102,121-125`)
14. `shouldCloseOnBlur` (popovers): focus moving to an element outside → `onClose`. (`useOverlay.ts:148-171`)
15. `shouldCloseOnBlur` with `relatedTarget === null` (switching tabs, the VoiceOver/Chrome Ctrl+Option+Arrow bug) → no close. (`useOverlay.ts:151-155`) `[VoiceOver]` `[Chrome]`
16. `shouldCloseOnBlur` with focus moving into a child FocusScope (e.g. a menu inside the dialog, or a portaled submenu) → no close. (`useOverlay.ts:157-162`)
17. A popover opened from a modal, then an outside click: the popover closes and the modal stays open. (`react-aria-components/test/Dialog.test.js:727`)
18. Modal popover (default):
    - `isDismissable`, `shouldCloseOnBlur`,
    - scroll locked,
    - outside content made `inert`. (`usePopover.ts:99-139`)
19. Non-modal popover:
    - not outside-dismissable (except submenus),
    - no scroll lock,
    - registered with `keepVisible` so a parent modal's aria-hide observer does not hide it,
    - closes when an ancestor of the trigger scrolls. (`usePopover.ts:105,122,128-139`)
20. Close-on-scroll ignores scroll events whose target is an `<input>` or `<textarea>` (caret scrolling in a combobox) and scrolls in regions not containing the trigger. (`useCloseOnScroll.ts:44-58`; `test/overlays/useOverlayTrigger.test.js:38-66`)
21. A modal or popover that is entering (animating in) uses `keepVisible` instead of hiding outside, so a parent modal does not hide it. (`useModalOverlay.ts:88-92`)
22. `Overlay` wraps content in `FocusScope restoreFocus contain={shouldContainFocus||contain && !isExiting}`. During the exit animation focus may leave. (`Overlay.tsx:76-80`)
23. DismissButton is a visually hidden `<button tabIndex=-1>` labelled "Dismiss" (localized) that calls `onDismiss`. It lets screen-reader users close overlays without Escape. (`DismissButton.tsx:30-46`) `[SR]`
24. Opening an overlay whose child has `autoFocus` leaves focus on that child. The overlay container does not steal focus. (`:44`)

### Edge cases and browser bugs

- RSP #4130 and #4922: focus lost to body must not close (`useOverlay.ts:151-155`).
- Blur runs before focus, so during `onBlurWithin` the active scope is still the outer overlay (`:157-159`).
- The top-most-only rule applies to both Escape and outside press.

### Global singletons

- `visibleOverlays`. Only the top-most layer may close on Escape or outside press, and the order must be known across independent overlay instances.

---

## 8. Scroll lock (`src/overlays/usePreventScroll.ts`, `utils/keyboard.tsx`, `utils/runAfterKeyboard.ts`, `utils/domHelpers.ts:98-131`)

### Model

Reference counting:

- `preventScrollCount` counts active locks.
- The first lock installs a strategy; the last unlock runs its `restore`. Unlock order does not matter.

Standard strategy (everything except iOS WebKit):

- `overflow:hidden` on `<html>`.
- If a classic scrollbar is present, `scrollbar-gutter: stable`, or `padding-right: <scrollbar width>` where `scrollbar-gutter` is unsupported.
- With the modal-only `UNSTABLE_overrideFocus`, programmatic focus is also patched.

iOS WebKit strategy:

- `overflow:hidden` on `<html>`.
- A prepended `<style>` sets `@layer { * { overscroll-behavior: contain } }`.
- `doc (cap, passive:false)` `touchstart` and `touchmove` listeners block window scrolling.
- `HTMLElement.prototype.focus` is patched to always `preventScroll`, then scroll the element into view inside its own scroll parents after the on-screen keyboard settles.
- A `doc (cap)` `blur` handler steers keyboard-related focus moves.

Restoring styles:

- All style edits use `setStyle`, which restores the exact prior inline value and priority.

### Behaviours

1. Lock → `<html>` gets `overflow:hidden`; unlock → removed. (`test/overlays/usePreventScroll.test.js:23`) Note: it is `documentElement`, not `body`.
2. Nested locks: the page stays locked until the last one releases, in either unmount order. (`:33`, `:49`)
3. Toggling `isDisabled` to true releases the lock. (`:65`)
4. A pre-existing inline `overflow` or `padding-right` value (and its `!important` priority) is restored exactly on unlock. (`domHelpers.ts:98-131`)
5. With a visible classic scrollbar, layout does not shift:
   - `scrollbar-gutter: stable` is applied to `<html>`;
   - `padding-right` is used where `scrollbar-gutter` is unsupported;
   - with overlay scrollbars (width 0), neither is applied. (`usePreventScroll.ts:76-82`)
6. Non-modal popovers do not lock; modal popovers and modals do. (`usePopover.ts:128-130`; `useModalOverlay.ts:78-81`)
7. `[iOS Safari]` Lock injects the `overscroll-behavior: contain` style into `<head>` (with a CSP nonce if one is present) and removes it on unlock. (`usePreventScroll.ts:144-159`)
8. `[iOS Safari]` `[touch]` A touchmove starting on non-scrollable content, or on `<html>`/`<body>`, is `preventDefault`ed, so the window does not scroll. (`usePreventScroll.ts:161-171`) `[device]`
9. `[iOS Safari]` `[touch]` A touchmove inside a nested scroller that actually overflows is allowed. A scroller styled `overflow:auto` that does not overflow is prevented, so scroll chaining is blocked (WebKit 243452). (`:173-184`) `[device]`
10. `[iOS Safari]` `[touch]` These moves are always allowed:
    - two-finger touches (pinch-zoom),
    - touches starting on text that is part of a non-collapsed selection,
    - anything in a `<input type=range>` composed path,
    - a focused input with a non-empty selection range (selection handles).
      (`:116-142, 163`) `[device]`
11. `[iOS Safari]` Programmatic `el.focus()` while locked never scrolls the page.
    - `el.focus({preventScroll:true})` does nothing further.
    - Otherwise, after the keyboard opens or closes (or immediately if no keyboard change is expected), `el` is smooth-scrolled to the centre of its scroll parents' visible area. The bottom is clamped to `visualViewport` so it sits above the keyboard, and the scroll is clamped to the valid range. (`:223-301`) `[device]`
12. `[iOS Safari]` Blur where `relatedTarget` is a text input/textarea/contentEditable → that element is re-focused programmatically so the override (11) scrolls it. (`:202-209`) `[device]`
13. `[iOS Safari]` Blur with `relatedTarget === null` (keyboard "Done") → focus moves to the nearest ancestor `[tabindex]` (e.g. the dialog) with `preventScroll`. This keeps a later tap on the same input producing a blur/focus. (`:209-217`) `[device]`
14. Non-iOS with `UNSTABLE_overrideFocus` (modal opt-in): the same focus override. The blur handler from 12 and 13 is installed only if `supportsKeyboard()`. (`:84-85`)
15. Keyboard detection (`keyboard.tsx`):
    - The keyboard is "open" when the visual viewport height drops by ≥ 100 px within 600 ms of focusing a text input.
    - WebKit fires one resize per transition; other engines are debounced 150 ms.
    - Orientation changes swap width and height. (`keyboard.tsx:19-20, 136-255`) `[device]`
16. `[Android]` With `<meta name=viewport content="interactive-widget=overlays-content">`, the keyboard is treated as unsupported, so scrolling happens immediately. (`keyboard.tsx:150-154, 283-287`) `[device]`
17. `runAfterKeyboard` and `runAfterKeyboardTransition`:
    - Without keyboard support, they flush synchronously.
    - Otherwise they wait two frames to see where focus lands, then poll every 50 ms.
    - Flush is guaranteed after 600 ms, with WebKit given 200 ms more after the opening resize.
      (`runAfterKeyboard.ts:17-19, 76-145`; `test/utils/runAfterKeyboard.test.ts`)
18. Locking and unlocking multiple times restores the original `HTMLElement.prototype.focus` (the one seen at lock time). (`usePreventScroll.ts:249-255`)

### Edge cases and browser bugs

- The iOS comment block lists four reasons `overflow:hidden` is insufficient (`usePreventScroll.ts:89-108`):
  - collapsed toolbars,
  - the keyboard not resizing the layout viewport,
  - input centring on tap,
  - next/previous buttons scrolling the page.
- The overscroll style must exist _before_ `touchstart` as of iOS 26 (`:147`).
- WebKit 243452: overscroll-behavior fails for non-overflowing scrollers (`:173-178`).
- `touch-action: pan-x` cannot be added automatically to fix horizontal-only scrollers, because it must be set before touchstart (`:175-178`).
- `<html>` overflow:hidden lets `scrollIntoViewport()` detect a scroll lock (`:110-111`).
- Two separate prototype patches of `focus` exist: useFocusVisible and scroll lock. UniAria must chain them deliberately.

### Global singletons

- `preventScrollCount` and `restore`. One page-level lock is shared by all overlays.
- The patched `HTMLElement.prototype.focus`. Every `focus()` call site must be covered.
- Keyboard `state` and the `runAfterKeyboard` queues (`transitionCallbacks`, `resizeCallbacks`, `listenersByWindow`). There is only one on-screen keyboard.

---

## 9. aria-hidden outside (`src/overlays/ariaHideOutside.ts`)

### Model

Input:

- `ariaHideOutside(targets, {root=document.body, shouldUseInert})` keeps the target elements exposed.

Initial walk (TreeWalker over `root`, including `root` itself):

- First, every `[data-live-announcer]` and `[data-react-aria-top-layer]` element is added to the visible set.
- Nodes that contain a visible node are skipped (descended into).
- Visible nodes and descendants of hidden nodes are rejected. The exception: children of a hidden `role=row` are still hidden individually.
- Everything else is hidden: `aria-hidden="true"`, or `inert=true` when `shouldUseInert` and supported.

Reference counting:

- A module-level `WeakMap` ref-counts hidden elements.
- Elements already hidden by someone else (refCount 0 and already aria-hidden/inert) are left untouched and not tracked.

Dynamic content:

- A `MutationObserver` (childList, subtree) on `root` hides nodes added outside the targets.

Nested calls:

- The module-level `observerStack` keeps only the newest call's observer connected.
- The returned revert decrements the counts and reconnects the previous observer.

`keepVisible(el)`:

- Adds `el` to the top observer's visible set.

### Behaviours

1. Siblings of the target and siblings of each of its ancestors (up to `root`) get `aria-hidden="true"`. The target and its ancestors do not. (`test/overlays/ariaHideOutside.test.js:21`)
2. Multiple targets all stay visible. (`:52`)
3. A container that is already hidden is not traversed, so its children get no attribute. (`:83`)
4. A pre-existing `aria-hidden="true"` is left in place and survives revert. (`:116`)
5. Revert removes exactly the attributes this call added. (`:21`, `:83`)
6. Elements added outside while active are hidden asynchronously, after the MutationObserver tick. (`:148`)
7. Elements added into an already-hidden container get no attribute of their own; elements added elsewhere outside do. (`:175`)
8. Elements added _inside_ a target stay visible. (`:275`)
9. A newly added subtree containing a `[data-react-aria-top-layer]` descendant: the top-layer element stays visible, its siblings are hidden, and the wrapper is skipped. (`:210`)
10. A top layer is recognised by attribute presence (`data-react-aria-top-layer=""`). The live announcer must be `data-live-announcer="true"` when added dynamically. (`:244`; `ariaHideOutside.ts:21-23`)
11. Live announcer nodes anywhere in `root` are never hidden. This is required because the announcer is prepended to `<body>` as a sibling of app content. (`ariaHideOutside.ts:96-101`)
12. A node added and then immediately re-parented (the mutation record has a disconnected parent): it is hidden only if its new location is outside the targets. (`:314`, `:349`; `ariaHideOutside.ts:180-183`)
13. Nested calls: call 1 keeps `[button, radios]`, call 2 keeps `[button]`.
    - Radios are hidden while call 2 is active.
    - Reverting call 2 re-exposes the radios.
    - Reverting call 1 re-exposes everything. (`:385`)
14. Nested calls reverted out of order give the same end state; the refcounts keep shared nodes hidden until the last revert. (`:424`)
15. Only the newest call's MutationObserver is connected. When it reverts, the previous one reconnects. (`ariaHideOutside.ts:164-168, 287-295`)
16. `[VoiceOver]` `[iOS Safari]` Hiding a `role=row` also hides each of its descendants individually, because VoiceOver ignores aria-hidden on rows (WebKit 222623). Content inside the visible row is untouched. (`:463`) `[SR]`
17. A reordered list (React moves nodes) does not leave stale aria-hidden after revert. (`:500`)
18. `shouldUseInert` (used by modals and modal popovers): `inert` is applied instead of aria-hidden. This also removes outside content from tab order and pointer hit-testing. Unhiding clears both `aria-hidden` and `inert`. (`ariaHideOutside.ts:58-77`; `useModalOverlay.ts:92`)
19. `keepVisible(el)` registers `el` with the current top call, so that `el` (a non-modal popover, or an entering modal) is not hidden when mutations add it later. It returns an un-register function. (`ariaHideOutside.ts:299-307`)
20. Shadow DOM:
    - Direct parents of the shadow host are not hidden.
    - Siblings in outer and nested shadow roots are hidden.
    - Each enclosing shadow root gets its own observer (behind a feature flag).
      (`:604`-`:873`)
21. Verifying that a screen reader cannot reach hidden content needs a real SR. The DOM attributes can be asserted directly. `[SR]`

### Edge cases and browser bugs

- WebKit 222623: role=row exception (`ariaHideOutside.ts:104-113`).
- The TreeWalker excludes its root, so the root is evaluated manually (`:132-144`).
- MutationObserver does not cross shadow boundaries, so there is one observer per shadow root. Disconnect-per-target is impossible (whatwg/dom#126), so shadow observers are separate instances (`:79-93, 209-251`).

### Global singletons

- `refCountMap`. Overlapping modals hide overlapping sets of nodes, and an element must stay hidden until every caller reverts.
- `observerStack`. A parent's observer must not hide a child modal's newly mounted content. Only the topmost call's observer is active.

---

## 10. Live announcer (`src/live-announcer/LiveAnnouncer.tsx`)

### Model

Instance:

- A lazily created module singleton.

DOM structure:

- One visually hidden `<div data-live-announcer="true">`, prepended to `document.body`.
- Inside it, two `role="log"` regions: `aria-live="assertive"` and `aria-live="polite"`, both with `aria-relevant="additions"`.

Announcing:

- Each `announce()` appends a fresh child node to the matching log, and the node is removed after a timeout.

API:

- `announce(message, assertiveness='assertive', timeout=7000)`.
- `clearAnnouncer(assertiveness)`.
- `destroyAnnouncer()`.

Implementation:

- Vanilla DOM, with no framework rendering. It registers no event listeners.

### Behaviours

1. The first `announce()` creates the container (visually-hidden styles: 1×1 px, clipped, `position:absolute`) as the first child of `<body>`, containing an assertive log and then a polite log. (`LiveAnnouncer.tsx:89-127`)
2. The first message is delivered 100 ms after the container is created. Safari does not announce into a region inserted too recently. Later calls append immediately. (`:30-53`) `[Safari]` `[VoiceOver]`
3. Consequence of 2: two `announce()` calls within the first 100 ms appear in the DOM in reverse order, because the second is appended immediately and the first after the delay. (`:30-56`)
4. If the announcer is destroyed before the 100 ms delay elapses, the pending first message is dropped. (`:47`)
5. The default politeness is `assertive`; `'polite'` goes to the polite log. (`:27, 152-156`)
6. Each call appends a new `<div>` child, so repeating the same string is announced again (an addition, not a text change). (`:143-156`)
7. Message nodes are removed after `timeout` (default 7000 ms, or a per-call value such as 4000 or 500). (`:16, 158-162`)
8. Empty-string messages are appended but never removed. (`:158`)
9. An object message `{'aria-labelledby': id}` creates a child with `role="img"` and `aria-labelledby`, so the SR reads another element's text. (`:144-147`)
10. `clearAnnouncer('assertive' | 'polite')` empties that log; a falsy argument clears both. Usage pattern: `clearAnnouncer('assertive')` before announcing a new spinbutton value. (`:165-177`; `src/spinbutton/useSpinButton.ts:150-155`)
11. `destroyAnnouncer()` removes the container. The next `announce()` recreates it, with the 100 ms delay again. (`:71-76, 129-136`)
12. The container stays exposed while modals hide or `inert` everything else (§9.11).
13. In test environments (`IS_REACT_ACT_ENVIRONMENT` or `jest` global), the first message is announced synchronously. (`:36-53`)
14. Actually hearing the announcement, and checking that assertive messages interrupt and polite ones queue, needs VoiceOver, NVDA, JAWS, or TalkBack. `[SR]`

### Edge cases

- The Safari delay was found empirically; the code comment notes that waits under 100 ms were inconsistent (`:32-34`).
- The announcer is implemented without React to avoid version-specific root APIs (`:78-83`). This is irrelevant for UniAria, which uses plain DOM anyway.

### Global singletons

- `liveAnnouncer`. AT tracks live regions that exist before content changes; a single persistent pair of regions avoids duplicates and missed announcements.

---

## 11. Typeahead (`src/selection/useTypeSelect.ts`, `ListKeyboardDelegate.ts:367-388`, `useSelectableList.ts:82`)

### Model

Per-instance state:

- `{search: string, timeout}`.

Listeners on the collection element:

- `keydown` (bubble) and `keydown` (capture), installed only when the delegate implements `getKeyForSearch`.

Search sequence:

- Each printable key is appended to `search`.
- The search runs from the focused key (inclusive), then from the top.
- On a match: focus the matching key, call `onTypeSelect`, and `preventDefault`/`stopPropagation`.

Buffer reset:

- The buffer clears 1000 ms after the last keystroke, or immediately on a miss.

Space handling:

- The capture listener treats Space as part of the query while a search is in progress, so Space does not toggle selection mid-word.

Matching:

- Uses `Intl.Collator({usage:'search', sensitivity:'base'})` on the prefix of each item's `textValue`.

### Behaviours

1. Typing letters in quick succession narrows the match: B → "B…" item, then L → "Bl…", then E → "Ble…". (`@adobe/react-spectrum/test/listbox/ListBox.test.js:615`)
2. Matching is case- and accent-insensitive (collator base sensitivity). (`useSelectableList.ts:82`)
3. The search starts at the focused item _inclusive_, so typing B while focused on "Bar" stays on "Bar".
   - A repeated letter extends the query ("bb"); it does not cycle through items starting with b.
   - After the timeout, typing B again stays on the same B item. (`ListBox.test.js:716`; `ListKeyboardDelegate.ts:373-385`)
4. If no item at or after the focused one matches, the search wraps and runs from the top. (`ListBox.test.js:733`)
5. The buffer resets 1000 ms after the last keystroke. (`useTypeSelect.ts:21, 138-141`; `ListBox.test.js:716`)
6. A miss resets the buffer immediately and does not `preventDefault`, so the key behaves natively. (`useTypeSelect.ts:129-135`)
7. Space while a search is in progress (non-empty buffer) is appended to the query in the capture phase, with `preventDefault` and `stopPropagation`: "foo bar" works. (`ListBox.test.js:631`)
8. Space with an empty buffer, i.e. after the 1000 ms timeout, falls through to selection. (`ListBox.test.js:659`; `useTypeSelect.ts:104`)
9. Keys typed with Ctrl, Meta, or Alt held are ignored.
10. Named keys (`Enter`, `ArrowDown`, `F1`, `Process`, `Dead`) are ignored. A key is printable if `key.length === 1`, or if it does not start with an ASCII letter (multi-code-unit non-ASCII). (`useTypeSelect.ts:161-171`)
11. Keystrokes from portaled children (target not a DOM descendant) are ignored. (`useTypeSelect.ts:103`)
12. Keystrokes typed into a text input inside a collection item must not trigger typeahead. The row stops propagation of non-Tab keydowns from its children. (`react-aria-components/test/GridList.test.js:2014`; `src/gridlist/useGridListItem.ts:361-367`)
13. On a match, `onTypeSelect(key)` is called and `focusedKey` is updated. Selection is not changed by typeahead itself. (`useTypeSelect.ts:120-124`)
14. `disallowTypeAhead` on the collection disables it entirely. (`useSelectableCollection.ts:743-746`)
15. The pending timer is cleared on unmount. (`useTypeSelect.ts:144-149`)

### Edge cases

- Space handling relies on capture/bubble ordering. The capture listener calls `stopPropagation` only if no earlier handler already did (`useTypeSelect.ts:56-65`).
- No IME/`isComposing` check exists. IME keydowns arrive as `Process`, which the printable filter rejects.

### Global singletons

- None.

---

## Appendix: Playwright feasibility summary

- **Drivable with Playwright mouse and keyboard:**
  - mouse press paths (§1.1-19),
  - keyboard press (§1.27-40, except macOS-only items run on a mac runner),
  - virtual clicks via `el.click()` / `dispatchEvent` (§1.45-46),
  - hover with a mouse,
  - focus-visible keyboard/pointer transitions,
  - focus-within,
  - FocusScope (all except TalkBack),
  - interact-outside,
  - dismissable layers,
  - desktop scroll lock,
  - aria-hide (DOM assertions),
  - announcer DOM,
  - typeahead.
- **Needs touch emulation (`hasTouch`) or CDP touch:**
  - §1.20-26 and §1.60-63,
  - §2.3, 2.5,
  - §8.8-10.
- **Needs real iOS/Android engines:**
  - iOS text-selection timing,
  - iOS scroll-lock touch rules, keyboard-aware focus scrolling, and the blur steering,
  - Android TalkBack signatures,
  - long-press click suppression.

  Unit-test these with platform mocks (`navigator.platform`, `userAgent`, `maxTouchPoints`, `visualViewport`) as React Aria does.

- **Needs a real screen reader (to verify outcome):**
  - VoiceOver zero-size pointers (§1.47),
  - JAWS/NVDA and TalkBack virtual clicks (§1.49-52),
  - TalkBack containment bypass (§5.12),
  - row hiding (§9.16),
  - announcements (§10.14),
  - DismissButton (§7.23).

  The event signatures can be simulated with `[synthetic]` events, except the JAWS check, which requires `isTrusted`.
