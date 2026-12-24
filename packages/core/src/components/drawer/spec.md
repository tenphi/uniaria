# Drawer spec

Status: approved by @tenphi on 2026-12-24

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
   with a swipe, `side: 'none'` and `isDragDisabled`, the element, the default styles. Useful by
   itself: most drawers have one size.
2. **Snap points,** with the handle and what is below the screen.
3. **The keyboard on a phone.**

Later, as a step of its own: a drawer that leaves the page usable ([question 2](#resolved-questions)).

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

| Part                                             | Element                           | Attributes UniAria owns                                                                                                                                                                   | Notes                                                                                                                                                                                         |
| ------------------------------------------------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root                                             | `dialog`                          | Dialog's; state attributes; `translate` inline                                                                                                                                            | Your CSS puts it at its edge and gives it a size.                                                                                                                                             |
| handle                                           | any but a `button`; usually `div` | with one size: `aria-hidden="true"`; with more: `role="slider"`, `tabindex="0"`, `aria-orientation` (not at the top), `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` | Optional. The bar to drag. Its name is yours: `aria-label="Size"`. Keep it empty: a slider hides its children from a screen reader. The title goes beside it, and a drag can start there too. |
| trigger and its parts, title, description, close | Dialog's                          | Dialog's                                                                                                                                                                                  | Dialog's.                                                                                                                                                                                     |

Give every drawer a `close` button. A swipe, the backdrop and Escape are not
enough for a person who uses a switch or a screen reader.

## Props

Dialog's, unchanged: `isOpen`, `isDismissable`, `isKeyboardDismissDisabled`,
`role`, `isDisabled`, `shouldRestoreFocus`, `labelledBy`, `describedBy`. Its own:

| Prop             | Type                                                | Default                                | Bindable | Change event      | Notes                                                                                                                           |
| ---------------- | --------------------------------------------------- | -------------------------------------- | -------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| side             | `'bottom' \| 'top' \| 'start' \| 'end' \| 'none'`   | `'bottom'`                             | no       | —                 | The edge it comes from. `start` and `end` follow the writing direction. `none`: a plain Dialog ([Wide screens](#wide-screens)). |
| snapPoints       | `readonly SnapPoint[]`                              | `['full']`                             | no       | —                 | Step 2. The sizes it can rest at.                                                                                               |
| snapPoint        | `SnapPoint \| null`                                 | `null`                                 | yes      | `snapPointChange` | Step 2. The one it rests at. `null` is the first in the list.                                                                   |
| getSnapPointText | `(snapPoint: SnapPoint, percent: number) => string` | the percentage, in the page's language | no       | —                 | Step 2. What the handle says: return "Half" instead of "50%". Property only.                                                    |
| spring           | `SpringOptions \| null`                             | `{ response: 0.34, dampingRatio: 1 }`  | no       | —                 | How it moves by itself. `null`: it doesn't, and your CSS may. Property only.                                                    |
| isDragDisabled   | `boolean`                                           | `false`                                | no       | —                 | No finger and no mouse drags it. The spring, the snap points and the handle's keys and tap stay. Attribute `drag-disabled`.     |

```ts
type SnapPoint = 'full' | `${number}%` | `${number}px` | `${number}rem`;
```

On the element, `snap-points="50% full"` is a list with spaces between.

## Events, actions and public state

- **`openChange`** and **`dismiss`**: Dialog's. A swipe closes with the reason
  `drag`, as a toast's.
- **`snapPointChange`** with the snap point, never `null`. Reasons: `drag`, `press` (a tap on the
  handle), `step` (its keys), `focus`, `reset` and `action`.
- **Actions:** Dialog's `open()`, `close()` and `openForResult()`. To change the
  size from code, control `snapPoint`.
- **Public state:** Dialog's `isOpen`, `isEntering` and `isExiting`; `snapPoint`
  (never `null` here) and `isDragging`.

A component that reads none of them renders once. Dragging renders nothing.

## Who moves it

**One mover: UniAria writes `translate` on the root.** While a finger drags, it
writes it once a frame. Every other move is the spring: opening, `close()`,
Escape, the backdrop, the handle, a new snap point. So any move of an open drawer can be
caught by a finger and turned around at the speed it has. Once a close is accepted, the drawer
is closed, for the page too, and nothing catches it on its way out.

- **The spring's defaults** are UI SDK's, which it fitted to recordings of iOS
  sheets.
- **Your own enter animation:** use `opacity` or `scale`, with `data-entering` and
  `data-exiting`. The spring plays over a CSS animation or transition on
  `translate`, so nobody would see yours. Don't put a transition on `translate`: the
  drawer would lag behind the finger.
- **Your own `translate` is replaced,** so `left: 50%; translate: -50%` doesn't center a drawer.
  Use `margin-inline: auto`. With `side: 'none'`, `translate` is yours.
- **Closed is where nothing of it shows.** A drawer that floats 8 px from its edge travels its size
  plus those 8 px.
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

`--drawer-progress` goes from 0 (closed: nothing shows) to 1 (the largest snap point), with the finger too. UniAria registers it where the browser can, so it isn't inherited, and
your CSS asks for it:

```css
[data-uni='drawer']::backdrop {
  --drawer-progress: inherit;
  opacity: var(--drawer-progress);
}
```

- **Registered** (Chrome 85, Firefox 128, Safari 16.4 and later), it costs 0.21 ms a frame together
  with `translate`.
- **In an older browser** it works the same and is the slow, inherited variable of the table above.
- **While the spring runs,** no script does. `createSpring` hands the variable to the browser as an
  animation, beside the one on `translate`. The browser plays it on the main thread, so on a busy
  page the backdrop can lag behind the drawer.

## Dragging and scrolling

Probed in Chromium with emulated touches: once the browser starts to scroll, it
cancels the pointer, so `createDrag` hears nothing more. Touch events go on, and
preventing the first `touchmove` keeps the whole gesture. So a finger is followed
with touch events, and a mouse or a pen with `createDrag`.

**Who gets the finger is decided once, from its first move:**

| The finger starts                                                                                         | It moves                              | Who gets it                                                            |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| on the handle                                                                                             | along the drawer's axis               | the drawer, always                                                     |
| anywhere                                                                                                  | more across the axis than along it    | the browser: a row that scrolls sideways works                         |
| where nothing scrolls along the axis                                                                      | along the axis                        | the drawer                                                             |
| on content that scrolls, below the largest snap point                                                     | along the axis                        | the drawer, so it grows before its content scrolls                     |
| on content that scrolls, at the largest snap point                                                        | toward the edge, content at its start | the drawer                                                             |
| the same                                                                                                  | any other way                         | the content. Pulled back to its start, the drawer goes on from there   |
| on something that keeps touches for itself: its `touch-action` doesn't let the browser pan along the axis | any way                               | that element                                                           |
| on selected text, in the field with focus, or on an `input type="range"`                                  | along the axis                        | that element                                                           |
| in a popup opened from the drawer                                                                         | any way                               | the popup                                                              |
| on the backdrop                                                                                           | any way                               | nobody: neither the drawer nor the page moves. A tap closes the drawer |

- **Nested scroll areas:** the nearest one that can still scroll counts.
- **`touch-action` is the one sign,** read from the finger's element up to the drawer. Splitter,
  Slider, NumberField's scrub area, a canvas, boxes to move or resize, the handles of sortable items
  and swiped rows all write it already, and so do map libraries. A swiped row says `pan-y`, so it
  works in a bottom drawer and in one from the side. An app's own drag surface needs it anyway, or
  the browser scrolls. Probed with the real components: Splitter keeps the finger on its handle and
  8 px beside it, and a sortable item on its handle. A sortable item without a handle has no
  `touch-action`, so the drawer moves, as a page would scroll.
- **Fields need the row of their own:** a range, a text field and a `select` all have
  `touch-action: auto` (probed). A drag that starts on a field without focus moves the drawer.
- **A drag starts after 8 px** for a finger and 4 for a mouse. It ends the press it began with, so a button under the finger doesn't act. Probed: without that, a UniAria button is pressed as the drawer is let go.
- **A mouse or a pen** drags from the handle, and from what is neither text nor a control. A press that something inside has already taken (its `pointerdown` is prevented, as all of UniAria's drags do) is left alone. A mouse has a wheel for the content.
- **The page behind stays still.** Dialog's scroll lock hides its overflow, and on iOS it also adopts
  `overscroll-behavior: contain` for every element. On other systems it doesn't, and content at its
  end passes the scroll on to the page. So Drawer writes `overscroll-behavior: contain` on the root,
  never on your content. Probed in Chromium 159, without the lock: the page moved 313 px, with it 0.
  Browsers honor it on an element that doesn't scroll since Chrome 144 and Firefox 150. For older
  ones, put it on your scrolling content.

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

A snap point is how far the drawer reaches from the screen's edge, along its axis. A gap between the two counts too:

- **`'50%'`** of the screen, **`'320px'`**, **`'20rem'`**, or **`'full'`**: the drawer's own
  size, from your CSS or its content.
- **It opens at the first in the list.** The rest of the order doesn't matter: a drag and
  the handle go by size.
- **The value is the string you wrote,** so `snapPoint === '50%'` works.
- **None is larger than the drawer.** `'90%'` of a drawer that is shorter counts as its full
  size.
- **Two that come out equal** are one for a drag and the handle. The current value stays if
  it is one of them. Else the first in the list is reported.
- **A value that isn't in the list** counts as the first, with a warning in development. When the
  current one leaves the list, `snapPointChange` isn't sent (#547).
- **When the content or the screen changes size,** the drawer keeps its snap point and is
  measured again, and moves there at once. During a drag it stays under the finger, and the
  new sizes count from the release.
- **It starts over.** Once closed and out of sight, `snapPoint` goes back to its default, as a
  Command palette does. A controlled one is asked for through `snapPointChange`, with the
  reason `reset`: for its default, else for the first in the list. Nothing is asked when it is
  there already.
- **A controlled one waits for its owner** after a key or a tap on the handle. Only a drag moves
  the drawer ahead, and it comes back as in [The release](#the-release).

### What is below the screen

At a small snap point the drawer keeps its full size, and the rest of it is past the edge.
Browsers don't help there (probed in Chromium with a drawer 300 px past the edge):

- Tab goes to a button below the screen, and it stays out of sight.
- The wheel and the End key scroll the content to its end, and its last rows stay 300 px
  below the screen.

So:

- **Focus that lands past the edge grows the drawer,** to the smallest snap point that
  shows it, else to the largest. Reason `focus`.
  Focus from a press waits until it is let go. Otherwise what is pressed moves away from
  the pointer and gets no click (probed on a button that the edge cuts).
- **`--drawer-hidden-size`** is how much is past the edge, in px, without the gap between the two.
  It changes when the drawer settles, not on every frame. For a drawer at the bottom, an `::after`
  of that height on the content that scrolls brings the last rows into view. The default styles do
  this:

  ```css
  .content::after {
    content: '';
    display: block;
    height: var(--drawer-hidden-size, 0px);
    margin-bottom: calc(-1 * var(--drawer-hidden-size, 0px));
  }
  ```

  - **Not `padding-bottom`,** as this spec said first: a drawer as high as its content grows by the
    padding, so more is hidden, so the padding grows. Probed in Chromium: from 326 px up to its
    maximum, with a `ResizeObserver` loop. The negative margin keeps the `::after` out of the
    content's height.
  - **In a flex column or a grid with a `gap`,** `margin-top` takes that gap back.

## The handle

WCAG 2.5.7 asks for another way than a drag. With two or more snap points, the handle is a
slider, as Splitter's is.

| Input                              | What it does                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| An arrow along the axis            | The edge moves that way, to the next snap point. In a drawer at the bottom, Arrow Up makes it larger. |
| The arrow toward the screen's edge | The next smaller one. At the smallest, nothing: it never closes the drawer.                           |
| Home, End                          | The smallest and the largest.                                                                         |
| A tap or a click                   | The next larger one, and from the largest to the smallest.                                            |

- **Arrows follow the screen, not the value,** as Splitter's do. So Arrow Down makes a drawer at the
  top larger, and Arrow Left one at the right edge. Seen from the slider pattern, Arrow Up in a
  drawer at the top lowers the value ([Deviations](#deviations-from-the-wai-aria-pattern)).
- **The other two arrows** go by the value where VoiceOver needs it, and do nothing elsewhere (owner,
  2026-12-24, #530). At the top Arrow Right makes it larger and Arrow Left smaller, the other way
  round in a right-to-left page. At the right edge, and at the left edge of a right-to-left page,
  Arrow Up makes it larger and Arrow Down smaller.
- **At the top the slider has no `aria-orientation`.** VoiceOver's "more" is Arrow Up on a vertical
  slider, which would make this drawer smaller, and Arrow Right on one that doesn't say. The value
  `undefined` is no way out: VoiceOver calls it a "circular slider".
- **At the right edge, and at the left edge of a right-to-left page, it says
  `aria-orientation="vertical"`.** For a slider that moves sideways "more" is Arrow Right, or Arrow
  Left on a device in a right-to-left language. Those would make these drawers smaller. So VoiceOver
  says "vertical slider" there. That leaves one horizontal handle: at the left edge of a left-to-right
  page.
- **Its value** is the share of the screen the drawer covers, in whole percent, and its text
  is `getSnapPointText`.
- **With one snap point,** or when all come out equal, there is nothing to set: no role and no tab stop. It is a bar to drag, with `aria-hidden="true"`, since ARIA allows no name on an element without a role. That goes as soon as it is a slider. If it has focus when it stops being one, focus moves to the drawer.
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
  max-height: calc(100dvh - var(--keyboard-inset, 0px) - 1rem);
}
[data-uni='drawer'][data-side='bottom'][data-keyboard] {
  max-height: calc(var(--visual-viewport-height) - 1rem);
}
```

- **By `--visual-viewport-height` only with a keyboard** (#554). Without one it gets smaller when a
  person zooms in, and the drawer with it. With one it is right also when iOS has panned the page to
  show the field: `100dvh` less the inset is too much then, and puts the drawer's top out of sight.
  Zoomed in while typing, the drawer does get smaller, so all of it stays on the screen.
- **Sizes count from the edge the drawer stands on** (#552): the keyboard's top if your CSS lifts it
  above the keyboard, else the screen's. That goes for `px`, `rem`, a percentage (of what is left
  above the keyboard), `--drawer-hidden-size` and what the handle says. So `'50%'` still says 50.
  CSS that doesn't lift it leaves it behind the keyboard, at the same sizes.
- **Closed** is past the real edge of the screen.
- **A page that gets smaller itself** (`interactive-widget=resizes-content`) has an inset of 0, and all
  of it works as without a keyboard.
- **A field with focus that the keyboard would hide** grows the drawer (reason `focus`), and then
  scrolls into view.
- **Panned by the whole keyboard,** the page has an inset of 0 with the keyboard open. The drawer
  stands on the keyboard's top then, and its sizes count from there (#554).
- **At the other edges** nothing moves. The variables are there for your CSS.

## Keyboard and focus

Dialog's: Tab stays inside, Escape closes it at any snap point, and focus goes back to the
trigger. Android's back closes it, as Escape does. The handle's keys are above.

## Styling tokens

| Token                                              | On         | Meaning                                                    |
| -------------------------------------------------- | ---------- | ---------------------------------------------------------- |
| `data-open`, `data-entering`, `data-exiting`       | every part | Dialog's.                                                  |
| `data-side`                                        | every part | `bottom`, `top`, `start` or `end`. Absent with `none`.     |
| `data-dragging`                                    | every part | A finger or a mouse moves it.                              |
| `data-snap-point`                                  | every part | Step 2. The current one, as written: `50%`.                |
| `data-drag-disabled`                               | every part | `isDragDisabled`.                                          |
| `data-focus-visible`                               | handle     | Step 2. Focused by a keyboard or assistive technology.     |
| `--drawer-progress`                                | root       | 0 to 1, how far it is out ([The backdrop](#the-backdrop)). |
| `--drawer-hidden-size`                             | root       | Step 2. How much is past the edge, in px.                  |
| `--keyboard-inset` and the others, `data-keyboard` | root       | Step 3. `trackViewport`'s.                                 |

Styles UniAria writes, because dragging doesn't work without them: `translate` and
`overscroll-behavior` on the root, `touch-action: none` on the handle. Closed, it writes none
of them.

## Wide screens

A drawer on a phone is often a centered dialog on a computer. It is the same `<dialog>` in the
same place, so typed text, focus and scroll stay. Your CSS places it in a media query, and the
app sets `side` from the same query: `side={isWide ? 'none' : 'bottom'}`.

**With `side: 'none'`,** it comes from no edge, so it is Dialog and nothing more: no `translate`, no
drag, no snap points, no slider, no keyboard tracking. The handle is hidden from a screen reader, and
your CSS hides it. Your CSS animates the dialog.

- **Changed to `none` while open:** a drag ends, and it is at its CSS place at once. Focus on the
  handle moves to the dialog. `snapPoint` keeps its value.
- **Changed back while open:** it goes to its snap point at once.

A drawer from the side that should still slide in, only without dragging, is `isDragDisabled`.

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
- **The element:** attributes `side`, `snap-points` (so the prop takes such a string too), `default-snap-point`, `drag-disabled` and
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

- **Arrows follow the screen, not the value,** as Splitter's. In a drawer at the bottom both are the same.
- **At the top the handle doesn't say that it is vertical.** At the right edge, and at the left edge of
  a right-to-left page, it says that it is (#530).
- **A slider with uneven steps.** Its arrows go from snap point to snap point, not by a fixed
  amount. The value it says is always true.

## Not tested on a phone

Only Chromium on a computer, with emulated touches, and VoiceOver on macOS and NVDA on Windows
were used. These need a real phone. Each has its source:

| Claim or question                                                                                                                              | What it rests on                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS Safari decides from the first `touchmove` who gets the gesture                                                                             | UI SDK's source, and a W3C mailing list post from 2011                                                                                                                                                                                                                                      |
| iOS Safari sends touch events while it scrolls, so a pull can go on into the drawer                                                            | UI SDK's source                                                                                                                                                                                                                                                                             |
| VoiceOver's two-finger scrub closes the drawer                                                                                                 | WebKit's source: it sends the page an Escape key                                                                                                                                                                                                                                            |
| VoiceOver on iOS: a swipe up or down on the handle changes the size                                                                            | WebKit's source: it sends arrow keys. For "more" that is Up, or for a drawer at the top or the left edge of a left-to-right page Right (Left on a device in a right-to-left language). So these two are wrong where the page reads in the other direction than the device's language (#530) |
| VoiceOver on iOS: a double tap on the handle goes to the next size                                                                             | WebKit's source: it presses the element                                                                                                                                                                                                                                                     |
| TalkBack: whether a swipe changes the size                                                                                                     | Not known. Chromium sends keys only behind a flag. Without it, a slider that isn't an `<input>` doesn't move                                                                                                                                                                                |
| TalkBack: a double tap on the handle goes to the next size                                                                                     | Not known, expected: it is a click                                                                                                                                                                                                                                                          |
| VoiceOver and TalkBack go from element to element without moving focus, so they can reach content below the screen and the drawer doesn't grow | How they work. The way out is the handle, which is first in the drawer                                                                                                                                                                                                                      |
| Android's back closes the drawer                                                                                                               | Dialog's spec                                                                                                                                                                                                                                                                               |
| Pull to refresh stays off                                                                                                                      | A drag prevents the touch. For scrolling content, how `overscroll-behavior` is specified                                                                                                                                                                                                    |
| The keyboard on iOS and Android                                                                                                                | `trackViewport`, tested with a stub only                                                                                                                                                                                                                                                    |
| iOS 26 shows the page below Safari's toolbar, so a closing drawer may show there                                                               | UI SDK's source: it moves a closed sheet 120 px further                                                                                                                                                                                                                                     |
| How smooth a drag is on an iPhone                                                                                                              | UI SDK's source: 60 frames a second                                                                                                                                                                                                                                                         |

The close button and Escape don't depend on any of these.

## Changes outside this spec

| Change                                                                                                                         | Cost for those who don't use a drawer |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| Dialog, internal only: a way to close with the reason `drag`                                                                   | A few bytes                           |
| Press: nothing. It already ends on a `dragstart`, which Drawer sends to what the finger pressed (probed with a UniAria button) | None                                  |
| Motion spec: its rule about default motion names Drawer's spring as the one exception                                          | None                                  |
| ToastRegion's check for text under a mouse moves to `dom/`, for both                                                           | None                                  |
| Change details: `drag`, `focus`, `press` and `step` also cover a drawer                                                        | None                                  |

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

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **A component of its own, or props on Dialog?**
   - ✅ (a) Its own, `drawer` and `<uni-drawer>`.
   - (b) Props on Dialog.
   - Why (a): with (b), every page with a Dialog loads the dragging too, over 4.5 kB more on
     21.8.
2. **A drawer that leaves the page usable, such as a sheet over a map?**
   - ✅ (a) Later, as a step of its own, built on Popover.
   - (b) In the first version.
   - (c) Never.
   - Why (a): the browser's modal dialog always blocks the page, so this needs another base, and
     its own rules for Tab and for a press on the page.
3. **Who moves the drawer?**
   - ✅ (a) UniAria, with a spring by default. You can change it or turn it off.
   - (b) Your CSS, from a variable, as a swiped toast.
   - Why it was a question: the Motion spec said that UniAria has no default motion. This is the first.
   - Why (a): with (b), a flick stops and starts again, every app has to write the motion itself, and the variable that is fast enough is registered for the whole page ([Why not a CSS variable](#why-not-a-css-variable)).
4. **What is the handle for a screen reader?**
   - ✅ (a) A slider, as Splitter's. A tap still goes to the next size.
   - (b) A button that goes to the next size, as UI SDK.
   - (c) Nothing, only a bar to drag.
   - Why (a): both screen readers say the new size by themselves. With (b), the first press said
     nothing new. (c) leaves people who can't drag without a way to change the size.
5. **Swiping from the screen's edge to open it?**
   - ✅ (a) No.
   - (b) Yes, as Base UI.
   - Why (a): phones use the side edges to go back and the bottom edge to go home. A button opens it,
     and an app can call `open()` from a gesture of its own.
