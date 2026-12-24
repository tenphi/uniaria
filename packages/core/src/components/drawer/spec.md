# Drawer spec

Status: proposed

Five questions wait for the owner: [Open questions](#open-questions).

## Summary

A drawer is a dialog that comes from an edge of the screen. A finger can drag
it, leave it at a set size, and swipe it away.

The main idea: **a drawer is a Dialog that moves.** Focus, Escape, the
backdrop, the inert page and the scroll lock are Dialog's. Drawer adds the
finger, the sizes it can rest at, and the spring that finishes each move.

- **WAI-ARIA pattern:** [Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
  Its handle is a [slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/).
- **Builds on:** Dialog (`ctx.use()`), `createDrag` for a mouse and a pen,
  `createSpring`, the gesture math, `trackViewport`.
- **Owner:** none.
- **Custom element:** yes, `<uni-drawer>`, hosting consumer markup.
- **Level:** a control, not a field.

### What is new

Dialog with your own CSS already slides in from an edge. These are missing, and
each one is easy to get wrong by hand:

| Missing today                                                              | Here                                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------- |
| A finger that moves the drawer or scrolls its content, never the wrong one | [Dragging and scrolling](#dragging-and-scrolling)     |
| A release that goes on at the speed of the finger                          | [The release](#the-release)                           |
| Sizes to rest at                                                           | [Snap points](#snap-points)                           |
| Content below the screen at a small size, which nobody can reach           | [What is below the screen](#what-is-below-the-screen) |
| Another way than a drag to change the size                                 | [The handle](#the-handle)                             |
| A field under the phone's keyboard                                         | [The keyboard on a phone](#the-keyboard-on-a-phone)   |

### Build steps

Each with its own scenarios and pull requests, scenarios first:

1. **A drawer that drags.** Every edge, the spring, scrolling content, closing
   with a swipe, `isDragDisabled`, the element, the default styles. Useful by
   itself: most drawers have one size.
2. **Snap points,** with the handle and what is below the screen.
3. **The keyboard on a phone.**

A later step, if the owner agrees: a drawer that leaves the page usable
(question 2).

### Not part of it

- **Native scroll snap as a second way to move.** The browser would move the
  drawer as it scrolls a page. UI SDK does this on touch screens. iPhones pay for
  leaving it out: UI SDK says that Safari runs script frames at 60 a second, also
  on a 120 Hz screen. Why it is out:
  - UI SDK uses it for the bottom edge only, so the other way is needed as well.
  - It needs a wrapper that scrolls and marker elements in it. UniAria doesn't add
    elements to your markup.
  - It is a second set of behavior to test and keep the same.
- **One swipe that grows the drawer and then scrolls its content.** The next
  swipe scrolls. In one swipe, a script would have to do the scrolling.
- **Swiping from the screen's edge to open** (question 5).
- **The page behind that scales down.** It is a look. `:has([data-uni='drawer'][data-open])`
  on the page does it.
- **A sidebar on wide screens.** Popover's inline state does it (`../popover/inline.md`).

## Anatomy

| Part                                             | Element                           | Attributes UniAria owns                                                                                                                    | Notes                                                              |
| ------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| root                                             | `dialog`                          | Dialog's; state attributes; `translate` inline                                                                                             | Your CSS puts it at its edge and gives it a size.                  |
| handle                                           | any but a `button`; usually `div` | with snap points: `role="slider"`, `tabindex="0"`, `aria-orientation`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` | Optional. The bar to drag. Its name is yours: `aria-label="Size"`. |
| trigger and its parts, title, description, close | Dialog's                          | Dialog's                                                                                                                                   | Dialog's.                                                          |

Give every drawer a `close` button. A swipe, the backdrop and Escape are not
enough for a person who uses a switch or a screen reader.

## Props

Dialog's, unchanged: `isOpen`, `isDismissable`, `isKeyboardDismissDisabled`,
`role`, `isDisabled`, `shouldRestoreFocus`, `labelledBy`, `describedBy`. Its own:

| Prop             | Type                                                | Default                                | Bindable | Change event      | Notes                                                                            |
| ---------------- | --------------------------------------------------- | -------------------------------------- | -------- | ----------------- | -------------------------------------------------------------------------------- |
| side             | `'bottom' \| 'top' \| 'start' \| 'end'`             | `'bottom'`                             | no       | —                 | The edge it comes from. `start` and `end` follow the writing direction.          |
| snapPoints       | `readonly SnapPoint[]`                              | `['full']`                             | no       | —                 | Step 2. The sizes it can rest at.                                                |
| snapPoint        | `SnapPoint \| null`                                 | `null`                                 | yes      | `snapPointChange` | Step 2. The one it rests at. `null` is the first in the list.                    |
| getSnapPointText | `(snapPoint: SnapPoint, percent: number) => string` | the percentage, in the page's language | no       | —                 | Step 2. What the handle says: return "Half" instead of "50%". Property only.     |
| spring           | `SpringOptions \| null`                             | `{ response: 0.34, dampingRatio: 1 }`  | no       | —                 | How it moves by itself. `null`: it doesn't, and your CSS may. Property only.     |
| isDragDisabled   | `boolean`                                           | `false`                                | no       | —                 | It is a plain Dialog ([Wide screens](#wide-screens)). Attribute `drag-disabled`. |

```ts
type SnapPoint = 'full' | `${number}%` | `${number}px` | `${number}rem`;
```

On the element, `snap-points="50% full"` is a list with spaces between.

## Events, actions and public state

- **`openChange`** and **`dismiss`**: Dialog's. A swipe closes with the reason
  `drag`, as a toast's.
- **`snapPointChange`** with the snap point. Reasons: `drag`, `press` (a tap on the
  handle), `step` (its keys), `focus`, `reset` and `action`.
- **Actions:** Dialog's `open()`, `close()` and `openForResult()`. To change the
  size from code, control `snapPoint`.
- **Public state:** Dialog's `isOpen`, `isEntering` and `isExiting`; `snapPoint`
  (never `null` here) and `isDragging`.

A component that reads none of them renders once. Dragging renders nothing.

## Who moves it

**One mover: UniAria writes `translate` on the root.** While a finger drags, it
writes it once a frame. Every other move is the spring: opening, `close()`,
Escape, the backdrop, the handle, a new snap point. So any move can be caught by a
finger and turned around at the speed it has.

- **The spring's defaults** are UI SDK's, which it fitted to recordings of iOS
  sheets.
- **Your own enter animation:** use `opacity` or `scale`, with `data-entering` and
  `data-exiting`. The spring plays over a CSS animation or transition on
  `translate`, so nobody would see yours. Don't put a transition on `translate`: the
  drawer would lag behind the finger.
- **A fade and no slide:** `spring: null`, and a transition on `opacity`. The drawer
  is at its place at once. It stays where it is while it closes, also after a swipe.
- **Reduced motion** works as `spring: null`. The default styles fade it.
- **Closing** keeps the drawer modal until the move ends, as Dialog's exit does
  today. Checked on the real `<uni-dialog>`: nothing in Dialog changes for it.

### Why not a CSS variable

`createSwipeActions` writes `--swipe-x` and ToastRegion writes `--swipe-x` and
`--swipe-y`, and your CSS moves the row or the toast. Drawer differs, because a
drawer can hold a whole page. Measured with 3,000 elements inside, in Chromium on
a computer, per frame:

| Written on every frame                              | Style work |
| --------------------------------------------------- | ---------- |
| `translate`                                         | 0.08 ms    |
| A plain variable: everything inside is styled again | 5.13 ms    |
| A variable registered with `inherits: false`        | 0.14 ms    |

A registered variable is fast enough, so speed alone doesn't decide. These do:

- **Registering is for the whole page,** and Baseline only since July 2024. Without
  it, the drawer is slow and nothing says why.
- **A CSS transition starts from standstill,** so a flick would stop and start again.
- **A spring on a variable runs on the main thread.** On `translate` it doesn't, so a
  busy page can't make it stutter.

### The backdrop

`--drawer-progress` goes from 0 (closed) to 1 (the largest snap point), with the
finger too. UniAria registers it where the browser can, so it isn't inherited, and
your CSS asks for it:

```css
[data-uni='drawer']::backdrop {
  --drawer-progress: inherit;
  opacity: var(--drawer-progress);
}
```

This works in both cases. Registered and used by the backdrop, it costs 0.21 ms a
frame together with `translate`.

## Dragging and scrolling

Probed in Chromium with emulated touches: once the browser starts to scroll, it
cancels the pointer, so `createDrag` hears nothing more. Touch events go on, and
preventing the first `touchmove` keeps the whole gesture. So a finger is followed
with touch events, and a mouse or a pen with `createDrag`.

**Who gets the finger is decided once, from its first move:**

| The finger starts                                       | It moves                              | Who gets it                                                          |
| ------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| on the handle                                           | along the drawer's axis               | the drawer, always                                                   |
| anywhere                                                | more across the axis than along it    | the browser: a row that scrolls sideways works                       |
| where nothing scrolls along the axis                    | along the axis                        | the drawer                                                           |
| on content that scrolls, below the largest snap point   | along the axis                        | the drawer, so it grows before its content scrolls                   |
| on content that scrolls, at the largest snap point      | toward the edge, content at its start | the drawer                                                           |
| the same                                                | any other way                         | the content. Pulled back to its start, the drawer goes on from there |
| on a text field, a `select`, a slider, or selected text | any way                               | that element                                                         |
| inside `data-no-drag`: a map, a canvas                  | any way                               | that element                                                         |
| in a popup opened from the drawer                       | any way                               | the popup                                                            |

- **Nested scroll areas:** the nearest one that can still scroll counts.
- **A drag starts after 8 px** for a finger and 4 for a mouse. It ends the press it
  began with, so a button under the finger doesn't act.
- **A mouse or a pen** drags from the handle, and from what is neither text nor a
  control. A mouse has a wheel for the content.
- **The page behind** never scrolls or refreshes: UniAria writes
  `overscroll-behavior: contain` on the root and on the scrolling content while a
  finger is on it. Pull to refresh couldn't be tried here
  ([Not tested on a phone](#not-tested-on-a-phone)).

### Gestures that are not a drag

- **Two fingers** are the browser's, to zoom. A second finger that lands during a drag
  ends it, and the drawer goes to the nearest snap point, never closed. Probed: preventing
  every move blocks the zoom, letting go doesn't.
- **On a zoomed page** only the handle drags, so a finger can move the page around.
- **A long press** selects text or opens a menu, as anywhere. A finger that then moves a
  selection doesn't drag.
- **A canceled touch or pointer,** Escape during a drag, or the window losing focus puts
  the drawer back where the drag began.

### What the listeners cost

A listener that can prevent a touch can make the browser wait for the page before it
scrolls. They are on the root only, and only while it is open. Measured in Chromium with a
list of 2,000 rows on an idle page: the first scroll came 48 ms after the first move, with
such a listener and with a passive one. For a busy page the numbers were too uneven to say.

## The release

- **Where it goes:** to the snap point nearest to where the speed would carry it
  (`projectDistance`). Closed counts as one, so a flick closes and a slow drag past
  half the way does too. A fast flick can pass a snap point.
- **Past the largest size,** and with `isDismissable: false` below the smallest, it
  resists (`rubberBand`) and comes back.
- **A drag never closes** a drawer with `isDismissable: false`. The `close` part and
  `close()` still do.

**When the owner of a controlled value is late or refuses.** A swipe asks for a
change and goes on moving meanwhile:

| The owner            | What a person sees                                        |
| -------------------- | --------------------------------------------------------- |
| answers after 300 ms | One smooth move. The spring takes about 520 ms (measured) |
| cancels the change   | The drawer turns around at once                           |
| never answers        | It turns around 600 ms after the release                  |

The 600 ms are the same with reduced motion and with `spring: null`. Until the owner answers,
the drawer is open: focus stays in it and the page stays inert.

## Snap points

A snap point is how much of the drawer shows, along its axis:

- **`'50%'`** of the screen, **`'320px'`**, **`'20rem'`**, or **`'full'`**: the drawer's own
  size, from your CSS or its content.
- **It opens at the first in the list.** The rest of the order doesn't matter: a drag and
  the handle go by size.
- **The value is the string you wrote,** so `snapPoint === '50%'` works.
- **None is larger than the drawer.** `'90%'` of a drawer that is shorter counts as its full
  size.
- **Two that come out equal** are one for a drag and the handle. The current value stays if
  it is one of them. Else the first in the list is reported.
- **A value that isn't in the list** counts as the first, with a warning in development.
- **When the content or the screen changes size,** the drawer keeps its snap point and is
  measured again, and moves there at once. During a drag it stays under the finger, and the
  new sizes count from the release.
- **It starts over.** Once closed and out of sight, `snapPoint` goes back to its default, as a
  Command palette does. A controlled one is asked for through `snapPointChange`, with the
  reason `reset`.

### What is below the screen

At a small snap point the drawer keeps its full size, and the rest of it is past the edge.
Browsers don't help there (probed in Chromium with a drawer 300 px past the edge):

- Tab goes to a button below the screen, and it stays out of sight.
- The wheel and the End key scroll the content to its end, and its last rows stay 300 px
  below the screen.

So:

- **Focus that lands past the edge grows the drawer,** to the smallest snap point that
  shows it, else to the largest. Reason `focus`.
- **`--drawer-hidden-size`** is how much is past the edge, in px. It changes when the drawer
  settles, not on every frame. As `padding-bottom` of the scrolling content, it brings the last
  rows into view (probed with the wheel). The default styles do this.

## The handle

WCAG 2.5.7 asks for another way than a drag. With two or more snap points, the handle is a
slider, as Splitter's is.

| Input                  | What it does                                                                |
| ---------------------- | --------------------------------------------------------------------------- |
| Arrow Up, Arrow Right  | The next larger snap point. In a right-to-left page Arrow Left, not Right.  |
| Arrow Down, Arrow Left | The next smaller one. At the smallest, nothing: it never closes the drawer. |
| Home, End              | The smallest and the largest.                                               |
| A tap or a click       | The next larger one, and from the largest to the smallest.                  |

- **Its value** is the share of the screen the drawer covers, in whole percent, and its text
  is `getSnapPointText`.
- **With one snap point,** or when all come out equal, there is nothing to set: no role, no
  tab stop. It is a bar to drag.
- **It never gets the first focus.** That goes to the element marked with `data-autofocus`,
  else to the drawer itself, as in Dialog.

What the real screen readers said for a drawer of 25%, 50% and 100%, on plain HTML
([run 1](https://github.com/tenphi/uniaria/actions/runs/51569058393)):

| Markup                                        | NVDA, first and second step | VoiceOver, first and second step                                  |
| --------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| **Slider**                                    | 50 percent. 100 percent     | 50%. 100%                                                         |
| Button named "Expand", then "Collapse"        | (nothing). Collapse         | Expand button (again). Collapse                                   |
| Button with `aria-expanded`                   | (nothing). expanded         | Full height collapsed button (again). Full height expanded button |
| Button "Resize", with an announcement of ours | 50 percent. 100 percent     | 50%. 100%                                                         |

**Escape on the handle.** NVDA keeps the first Escape for itself on a slider, and the second one
closes the drawer. It does the same in a text field of the same dialog. On a checkbox one is
enough, and with VoiceOver always
([run 2](https://github.com/tenphi/uniaria/actions/runs/51570653339)). So it is how NVDA works
with any element that uses the arrow keys, and nothing to fix here. The same run checked a text
of your own: both say "Half".

## The keyboard on a phone

Step 3. A field under the keyboard is a broken drawer, so Drawer follows the keyboard by
itself, with `trackViewport` on the root, only while it is open. It writes
`--keyboard-inset`, `--visual-viewport-height` and the others. Your CSS uses them, and the
default styles do:

```css
[data-uni='drawer'][data-side='bottom'] {
  bottom: var(--keyboard-inset, 0px);
  max-height: calc(var(--visual-viewport-height, 100dvh) - 1rem);
}
```

- A percentage counts from what is left above the keyboard.
- The field grows the drawer if it needs to (reason `focus`), and then scrolls into view.

## Keyboard and focus

Dialog's: Tab stays inside, Escape closes it at any snap point, and focus goes back to the
trigger. Android's back closes it, as Escape does. The handle's keys are above.

## Styling tokens

| Token                                              | On         | Meaning                                                    |
| -------------------------------------------------- | ---------- | ---------------------------------------------------------- |
| `data-open`, `data-entering`, `data-exiting`       | every part | Dialog's.                                                  |
| `data-side`                                        | every part | `bottom`, `top`, `start` or `end`.                         |
| `data-dragging`                                    | every part | A finger or a mouse moves it.                              |
| `data-snap-point`                                  | every part | Step 2. The current one, as written: `50%`.                |
| `data-drag-disabled`                               | every part | It is a plain Dialog.                                      |
| `--drawer-progress`                                | root       | 0 to 1, how far it is out ([The backdrop](#the-backdrop)). |
| `--drawer-hidden-size`                             | root       | Step 2. How much is past the edge, in px.                  |
| `--keyboard-inset` and the others, `data-keyboard` | root       | Step 3. `trackViewport`'s.                                 |

Styles UniAria writes, because dragging doesn't work without them: `translate` and
`overscroll-behavior` on the root, `touch-action: none` on the handle. Closed, it writes none
of them.

## Wide screens

A drawer on a phone is often a centered dialog on a computer. It is the same `<dialog>` in the
same place, so typed text, focus and scroll stay. Your CSS places it in a media query, and the
app sets `isDragDisabled` from the same query:

- **With it on,** Drawer is Dialog and nothing more: no `translate`, no drag, no snap points,
  no slider, no keyboard tracking. Your CSS animates it.
- **Turned on while open:** a drag ends, and the drawer is at its CSS place at once. Focus on
  the handle moves to the drawer. `snapPoint` keeps its value.
- **Turned off while open:** it goes to its snap point at once.

UI Kit does this with `mobileType`, which renders another component.

For a popover on wide screens, render a Popover there. It is another element, so typed text
has to live in your state.

## Drawers, dialogs and popups together

- **A drawer or a dialog over a drawer:** Dialog's rules. Escape and the backdrop close the top
  one only. A drag moves the one the finger is on.
- **A Select or a Menu inside:** its popup is in the top layer. A drag in it never moves the
  drawer.
- **The drawer below that steps back** is your CSS, with `:has()` on what is open.

## Server HTML, the element and cost

- **Server HTML** is a closed `<dialog>`, as Dialog's. The handle has no role until the drawer
  is measured, since a slider needs a value.
- **The element:** attributes `side`, `snap-points`, `default-snap-point`, `drag-disabled` and
  Dialog's. `spring` and `getSnapPointText` are properties.
- **Closed, it costs what a closed Dialog does:** no listeners, no measuring, no variables.
- **Size.** React's Dialog is 21.8 kB. With the pieces Drawer reuses it is 26.3 kB, before
  Drawer's own code (measured, brotli). The aim is 31 kB. Dialog's users pay nothing.

```html
<uni-drawer snap-points="50% full">
  <button data-uni-part="drawer-trigger">Filters</button>
  <dialog data-uni="drawer">
    <div data-element="Handle" aria-label="Size"></div>
    <h2 data-element="Title">Filters</h2>
    <div class="content">…</div>
    <button data-element="Close">Done</button>
  </dialog>
</uni-drawer>
```

## Agent bridge

Kind `drawer`. State: `open`, `snapPoint`. Actions: `setOpen` and `setSnapPoint`, which runs what
the handle does. Without snap points, `setSnapPoint` isn't offered.

## Expected spoken output

From runs 1 and 2, on plain HTML, with the sizes 25%, 50% and 100%:

| Step                   | VoiceOver                                               | NVDA                                        |
| ---------------------- | ------------------------------------------------------- | ------------------------------------------- |
| Opening                | Filters dialog with 5 items. 25% Height vertical slider | Filters, dialog. Height, slider, 25 percent |
| Arrow Up on the handle | 50%                                                     | 50 percent                                  |
| Escape                 | Open filters button                                     | Open filters, button (the second Escape)    |

The test page named the handle "Height".

## Deviations from the WAI-ARIA pattern

- **A slider with uneven steps.** Its arrows go from snap point to snap point, not by a fixed
  amount. The value it says is always true.

## Not tested on a phone

Only Chromium on a computer, with emulated touches, and VoiceOver on macOS and NVDA on Windows
were used. These need a real phone. Each has its source:

| Claim or question                                                                   | What it rests on                                                                                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| iOS Safari decides from the first `touchmove` who gets the gesture                  | UI SDK's source, and a W3C mailing list post from 2011                                                       |
| iOS Safari sends touch events while it scrolls, so a pull can go on into the drawer | UI SDK's source                                                                                              |
| VoiceOver's two-finger scrub closes the drawer                                      | WebKit's source: it sends the page an Escape key                                                             |
| VoiceOver on iOS: a swipe up or down on the handle changes the size                 | WebKit's source: it sends arrow keys                                                                         |
| VoiceOver on iOS: a double tap on the handle goes to the next size                  | WebKit's source: it presses the element                                                                      |
| TalkBack: whether a swipe changes the size                                          | Not known. Chromium sends keys only behind a flag. Without it, a slider that isn't an `<input>` doesn't move |
| TalkBack: a double tap on the handle goes to the next size                          | Not known, expected: it is a click                                                                           |
| Android's back closes the drawer                                                    | Dialog's spec                                                                                                |
| Pull to refresh stays off during a drag                                             | How `overscroll-behavior` is specified                                                                       |
| The keyboard on iOS and Android                                                     | `trackViewport`, tested with a stub only                                                                     |
| iOS 26 shows the page below Safari's toolbar, so a closing drawer may show there    | UI SDK's source: it moves a closed sheet 120 px further                                                      |
| How smooth a drag is on an iPhone                                                   | UI SDK's source: 60 frames a second                                                                          |

The close button and Escape don't depend on any of these.

## Changes outside this spec

| Change                                                                                                                   | Cost for those who don't use a drawer |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Dialog, internal only: a way to close with the reason `drag`                                                             | A few bytes                           |
| Press: probably nothing. It already ends on a `dragstart`, which Drawer can send to the pressed button. Step 1 checks it | None expected                         |
| ToastRegion's check for text under a mouse moves to `dom/`, for both                                                     | None                                  |
| Change details: `drag`, `focus`, `press` and `step` also cover a drawer                                                  | None                                  |

The dragging itself is a module that knows nothing of Dialog, so a later step can use it on
Popover. It stays internal until then.

What it shares with ToastRegion's swipe and `createSwipeActions`:

| Piece                    | Shared | Why                                                                                           |
| ------------------------ | ------ | --------------------------------------------------------------------------------------------- |
| Speed, throw, resistance | yes    | `@uniaria/core/gesture`                                                                       |
| `createDrag`             | partly | For a mouse and a pen. A finger needs touch events                                            |
| The spring               | yes    | `createSpring`. `createSwipeActions` gets it from the app, so lists without one don't load it |
| Text under a mouse       | yes    | Moved to `dom/`                                                                               |
| Who gets the finger      | no     | A toast and a row have no content that scrolls along the swipe                                |
| Where a release goes     | no     | They choose between two places, a drawer between many                                         |

## Compared

| Topic                        | UniAria                      | UI SDK                                | Base UI                  | Vaul                     | Cube UI Kit (Tray) |
| ---------------------------- | ---------------------------- | ------------------------------------- | ------------------------ | ------------------------ | ------------------ |
| Drags                        | yes                          | yes                                   | yes                      | yes                      | no                 |
| Moves with                   | `translate`, a spring        | `translate`, a spring; or scroll snap | your CSS, from variables | not compared             | a CSS transition   |
| Snap points                  | `'50%'`, `'320px'`, `'full'` | `0.5`, `320`, `'50%'`, `'content'`    | `0.5`, `320`, `'20rem'`  | yes                      | no                 |
| The handle                   | a slider                     | a button, with arrow keys             | none                     | a press goes to the next | none               |
| Focus below the screen       | grows the drawer             | not found in its source               | not found in its docs    | not compared             | —                  |
| Android's back               | closes                       | one snap point down, then closes      | not compared             | not compared             | —                  |
| Leaves the page usable       | later                        | yes, below a snap point               | yes                      | yes                      | `isNonModal`       |
| Swipe from the edge to open  | no                           | no                                    | yes                      | no                       | no                 |
| Another form on wide screens | the same element             | another component                     | not compared             | not compared             | `mobileType`       |

## Open questions

For @tenphi. Each has a recommendation (⭐):

1. **A component of its own, or props on Dialog?**
   - ⭐ (a) Its own, `drawer` and `<uni-drawer>`.
   - (b) Props on Dialog.
   - Why (a): with (b), every page with a Dialog loads the dragging too, over 4.5 kB more on
     21.8.
2. **A drawer that leaves the page usable, such as a sheet over a map?**
   - ⭐ (a) Later, as a step of its own, built on Popover.
   - (b) In the first version.
   - (c) Never.
   - Why (a): the browser's modal dialog always blocks the page, so this needs another base, and
     its own rules for Tab and for a press on the page.
3. **Who moves the drawer?**
   - ⭐ (a) UniAria, with a spring by default. You can change it or turn it off.
   - (b) Your CSS, from a variable, as a swiped toast.
   - Why it is a question: the Motion spec says that UniAria has no default motion. This would be
     the first.
   - Why (a): with (b), a flick stops and starts again, and a finger can't catch the drawer on its
     way ([Why not a CSS variable](#why-not-a-css-variable)).
4. **What is the handle for a screen reader?**
   - ⭐ (a) A slider, as Splitter's. A tap still goes to the next size.
   - (b) A button that goes to the next size, as UI SDK.
   - (c) Nothing, only a bar to drag.
   - Why (a): both screen readers say the new size by themselves. With (b), the first press said
     nothing new. (c) leaves people who can't drag without a way to change the size.
5. **Swiping from the screen's edge to open it?**
   - ⭐ (a) No.
   - (b) Yes, as Base UI.
   - Why (a): phones use the side edges to go back and the bottom edge to go home. A button opens it,
     and an app can call `open()` from a gesture of its own.
