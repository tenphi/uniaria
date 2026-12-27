# Carousel spec

Status: draft

## Summary

A carousel shows a row of slides, one or a few at a time. A person goes
through them with a finger, buttons, or a picker. It can also go on by itself.

The main idea: **the browser scrolls, and UniAria follows.** The slides are in
an element that scrolls and snaps, by your CSS. A finger, a trackpad and a
wheel work as everywhere, also before any script runs. UniAria knows which slide is
shown, moves to another one, and tells a screen reader about it.

- **WAI-ARIA pattern:** [Carousel](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/):
  basic, or tabbed when you render a picker.
- **Builds on:** item parts, `createRovingFocus` (the picker),
  `createRepeatPress` (the buttons), `createHover`, `createFocusWithin`, and what
  `dom/scroll-picker.ts` already does with scrolling. That part becomes a shared
  module rather than a copy.
- **Owner:** none.
- **Custom element:** yes, `<uni-carousel>`, hosting consumer markup.
- **Level:** a control, not a field.

### What is new

Scroll snap alone gives you a row that swipes. These are missing, and each one
is easy to get wrong by hand:

| Missing today                                                                     | Here                                        |
| --------------------------------------------------------------------------------- | ------------------------------------------- |
| Which slide is shown, as state, without a render per scroll                       | [The current slide](#the-current-slide)     |
| Buttons that know the ends, also when you press them fast                         | [Moving](#moving)                           |
| Slides out of sight that Tab still reaches                                        | [Slides out of sight](#slides-out-of-sight) |
| A picker that is one tab stop                                                     | [Keyboard](#keyboard)                       |
| A slide show that a person can stop, and that stops by itself at the right moment | [Rotation](#rotation)                       |

### Build steps

Each with its own scenarios and pull requests, scenarios first:

1. **Slides, buttons and the picker.** Also `shouldLoop`, which scrolls back to
   the other end. The element and the default styles.
2. **Rotation,** with its button.
3. **Dragging with a mouse,** and a loop without the way back.

### Not part of it

- **Vertical carousels.** They catch the wheel of a person who scrolls the page.
  A later addition, if someone needs one ([question 5](#open-questions)).
- **Looks:** the size of a slide, the gap, how many fit, whether the next one peeks in. It is
  all your CSS, and UniAria reads the result.
- **Fades between slides.** Nothing scrolls then. Tabs without arrows, or
  Presence, does it.
- **Virtualized slides.**
- **Clones for the loop.** They double ids, form fields and what is read.

## Anatomy

| Part           | Element            | Attributes UniAria owns                                         | Notes                                                                                            |
| -------------- | ------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| root           | `section` or `div` | `role="region"`, `aria-roledescription`; state attributes       | Its name is yours: `aria-label="New arrivals"`. Leave out the word "carousel": the role says it. |
| rotationButton | `button`           | `type="button"`, `aria-label`, `aria-controls`                  | Step 2. Put it first: a person must find it before the slides. Your own `aria-label` wins.       |
| viewport       | `div`              | `id`, `aria-live`, `aria-atomic="false"`                        | The element that scrolls. It holds the slides, and nothing else.                                 |
| previous, next | `button`           | `type="button"`, `aria-label`, `aria-controls`, `aria-disabled` | Optional, but see [Pointer and touch](#pointer-and-touch). Your own `aria-label` wins.           |
| picker         | `div`              | `role="tablist"`, `aria-label`                                  | Optional. The dots or thumbnails. Your own `aria-label` wins.                                    |

Item parts, one element per slide, keyed by its key (`data-key` in custom
elements):

| Part  | Element            | Attributes UniAria owns                                                                                                                                                               | Notes                                          |
| ----- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| slide | any; usually `div` | `id`, `aria-label`; `role="group"` with `aria-roledescription`, or `role="tabpanel"` while there is a picker; `inert` ([Slides out of sight](#slides-out-of-sight)); state attributes | A direct child of the viewport.                |
| tab   | `button`           | `type="button"`, `id`, `role="tab"`, `aria-selected`, `aria-controls`, `aria-label`, `tabindex`; state attributes                                                                     | Inside the picker. Your own `aria-label` wins. |

Development warns when the root has no name, when the viewport can't scroll or
doesn't snap, and when there is rotation without a `rotationButton`.

### The CSS that makes it work

UniAria writes none of it: without it nothing breaks, the slides are just all there.

```css
[data-element='Viewport'] {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
}
[data-element='Slide'] {
  flex: 0 0 100%; /* or 40%, for a few at a time */
  scroll-snap-align: start;
}
```

`@uniaria/styles` has it. UniAria reads `scroll-snap-align` and `scroll-padding`, so a slide
rests where your CSS says: at the start or in the center.

## Props

| Prop                                  | Type                                                   | Default                                   | Bindable | Change event     | Notes                                                                                             |
| ------------------------------------- | ------------------------------------------------------ | ----------------------------------------- | -------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| items                                 | `readonly Item[]`                                      | `[]`                                      | no       | —                | The slides, in order. Without it, the element reads them from its markup, as Tabs.                |
| getKey                                | `(item: Item) => string`                               | `item.key`                                | no       | —                |                                                                                                   |
| getSlideLabel                         | `(item: Item, index: number, count: number) => string` | `item.textValue`, else "3 of 10"          | no       | —                | Names the slide and its tab. Property only.                                                       |
| value                                 | `string \| null`                                       | `null`                                    | yes      | `valueChange`    | The key of the current slide. `null` is the first one.                                            |
| moveBy                                | `'view' \| 'slide'`                                    | `'view'`                                  | no       | —                | How far a button goes: by all that fit, or by one. The same when one slide shows.                 |
| shouldLoop                            | `boolean`                                              | `false`                                   | no       | —                | Next on the last slide goes to the first. Attribute `loop`.                                       |
| isRotating                            | `boolean`                                              | `false`                                   | yes      | `rotatingChange` | Step 2. It goes on by itself. `defaultRotating` for one that starts so.                           |
| rotationInterval                      | `number`                                               | `5000`                                    | no       | —                | Step 2. How long each slide stays, in ms.                                                         |
| allowsMouseDrag                       | `boolean`                                              | `false`                                   | no       | —                | Step 3. A mouse can drag the slides. Text in them can't be selected then. Attribute `mouse-drag`. |
| roleDescription                       | `string`                                               | `'carousel'`                              | no       | —                | These six are texts a screen reader says. Translate them.                                         |
| slideRoleDescription                  | `string`                                               | `'slide'`                                 | no       | —                |                                                                                                   |
| previousLabel, nextLabel              | `string`                                               | `'Previous slide'`, `'Next slide'`        | no       | —                |                                                                                                   |
| startRotationLabel, stopRotationLabel | `string`                                               | `'Start slide show'`, `'Stop slide show'` | no       | —                | Step 2.                                                                                           |
| pickerLabel                           | `string`                                               | `'Slides'`                                | no       | —                |                                                                                                   |

`Item` is whatever the accessors read. Without them it is
`{ key: string; textValue?: string }`.

## Events, actions and public state

**`valueChange`** with the slide's key, once per move, never for the slides on the
way. Its reason:

| Reason       | When                                         |
| ------------ | -------------------------------------------- |
| `step`       | Previous or next                             |
| `option`     | A press on a tab                             |
| `navigation` | A key in the picker                          |
| `scroll`     | A finger, a wheel, a scrollbar, a native key |
| `focus`      | Focus went to a slide out of sight           |
| `timeout`    | Rotation (step 2)                            |
| `drag`       | A mouse (step 3)                             |
| `action`     | An action or an agent                        |

**`rotatingChange`** (step 2) with a `boolean`: `press`, `focus`, `scroll`, `step`, `option`,
`navigation`, `drag` or `action`.

**Actions:** `showPrevious()`, `showNext()`, `show(key)`; step 2: `startRotation()`,
`stopRotation()`.

**Public state:**

| Field                | Type             | Meaning                                                                |
| -------------------- | ---------------- | ---------------------------------------------------------------------- |
| value                | `string \| null` | The bindable's value.                                                  |
| currentKey           | `string \| null` | The current slide. `null` only without slides.                         |
| currentIndex         | `number`         | Its place, from 0; `-1` without slides. For your "3 / 10".             |
| hasPrevious, hasNext | `boolean`        | Whether a button would move. With `shouldLoop`, both once it can move. |
| isRotating           | `boolean`        | Step 2.                                                                |
| isRotationPaused     | `boolean`        | Step 2. It rotates, and waits for a moment.                            |
| isDragging           | `boolean`        | Step 3.                                                                |

A component that reads none of them renders once, whatever a person does.

## The current slide

- **A stop** is a place where the viewport can rest. Each slide has one. The last few can share
  theirs when several fit: the row ends, so they can't go to the start.
- **The current slide is the one asked for,** as long as the viewport is at its stop. So a
  press on the tab of slide 10 makes 10 the current one, also when 8, 9 and 10 share
  a stop.
- **After a scroll** to another stop, the current slide is the first of that stop.
- **It changes when the scrolling rests,** not on the way: `scrollend`, or 120 ms
  without a scroll where a browser doesn't have it yet. A button, a tab or a key changes it
  at once, and the scrolling follows.
- **A key that no slide has,** and `null`, show the first slide. No `valueChange` comes.
- **Slides that come and go:** the browser keeps the shown one in place when one is
  put in before it, and when the size changes (measured in Chromium). When the current
  one goes, its neighbor at the same place becomes the current one.

### Controlled

`value` is the truth. After a swipe, the viewport is already at another slide, so:

- `valueChange` asks for that slide.
- When the app takes it, nothing moves.
- When the app says no with `cancel()`, or sets another slide, the viewport scrolls
  there.
- When nothing comes for a second, it scrolls back to the slide `value` names. A late answer
  after that still counts.

## Moving

- **By `scrollTo()`,** smooth, or at once under reduced motion. Only the viewport
  scrolls, never the page.
- **From the slide asked for, not from the pixels.** Two fast presses on Next go two
  slides on, in one move.
- **A person wins.** A finger or the wheel stops UniAria's move. Where it rests counts.
- **Holding a button** goes on, as in NumberField. It stops at the end, and never loops.
- **At the ends** a button is `aria-disabled` and keeps focus. With `disabled`, focus
  would be lost as you reach the end.
- **`shouldLoop`** scrolls all the way back in steps 1 and 2. Step 3 goes on in the same
  direction, by the CSS `order` of the slides. No API changes with that.
- **Right to left** works by the page's direction: Next goes left.

## Slides out of sight

Tab must not go to a link in a slide that nobody sees.

- **One slide at a time:** when at every stop just one slide shows, the others are
  `inert`. Also for a screen reader there is one slide then, as in the APG's examples.
- **Several at a time:** nothing is `inert`. It is a list a person reads through, and
  one that peeks in stays clickable. Focus that goes to a slide out of sight scrolls it
  in, as the browser does, and it becomes the current one.
- **UniAria measures which of the two it is,** so it can change with the width of the
  screen.
- **`inert` changes at rest,** so both slides can be seen and used while they move.
- **A slide with focus isn't made `inert`** while it is on its way out. Focus goes to the new
  current slide first, when the slide it was in has left. A person who pressed Next keeps focus on
  Next.
- **Server HTML has no `inert`,** and neither has a page without JavaScript: all slides
  can be reached there.
- **Find in page** doesn't look into `inert`. That is a price of it, and the same as in
  the APG's examples, which hide the slides.

## Keyboard

| Key          | Where        | Behavior                                                                             |
| ------------ | ------------ | ------------------------------------------------------------------------------------ |
| Tab          | —            | The rotation button, the slide's content, the other buttons, the picker: your order. |
| Enter, Space | a button     | Presses it.                                                                          |
| Left, Right  | a tab        | Shows the slide before or after, and focuses its tab. Goes round.                    |
| Home, End    | a tab        | The first or last slide.                                                             |
| Left, Right  | the viewport | The browser's own scrolling, by a slide.                                             |

**The viewport gets no keys from UniAria.** Browsers make an element that scrolls a tab
stop when nothing in it takes focus, and its arrow keys scroll (checked in
Chromium). In a slide with a field or a slider, the arrows are that one's.
The APG gives slides no keys either. UI SDK does ([question 4](#open-questions)).

## Focus

- The buttons, the picker and rotation never move focus.
- A tab that is pressed keeps focus, as in Tabs. Tab goes on to the slide's content.
- When a slide with focus is removed, focus goes to the new current slide's first
  focusable element, else to the viewport.

## Rotation

Step 2. WCAG 2.2.2 asks for a way to stop what moves by itself for more than 5 seconds.
Stopping on hover or focus alone isn't enough, so render the `rotationButton`.

**Stopped** is for good: `isRotating` is `false`, until the person or the app starts it again.
**Paused** is for the moment: the time left is kept.

| What happens                                                          | Rotation              |
| --------------------------------------------------------------------- | --------------------- |
| Keyboard focus comes into the carousel, except on the rotation button | **stops**             |
| The person moves: a button, a tab, a swipe, a wheel, a drag           | **stops**             |
| A press on the rotation button                                        | stops, or starts      |
| Keyboard focus is on the rotation button                              | pauses                |
| A mouse or pen is over the carousel, a finger is on it                | pauses                |
| The page is hidden, or nothing of the carousel is on the screen       | pauses                |
| Something modal is open over it                                       | pauses                |
| The last slide, without `shouldLoop`                                  | goes to the first one |

- **Reduced motion:** it starts stopped. The button still starts it: the person
  asked for it then. Slides change at once.
- **The button says what it does,** "Stop slide show" or "Start slide show", and has no
  `aria-pressed`, as the APG asks.
- **On its own it is silent:** `aria-live` is `off` while it rotates, and `polite` once
  it is stopped.
- **It never moves focus,** and doesn't go on while a slide has it.

## ARIA and state attributes per state

| State                       | Part           | Attributes                                                      |
| --------------------------- | -------------- | --------------------------------------------------------------- |
| always                      | root           | `role="region"`, `aria-roledescription="carousel"`              |
| not rotating                | viewport       | `aria-live="polite"`                                            |
| rotating, also paused       | viewport       | `aria-live="off"`                                               |
| rotating                    | every part     | `data-rotating`; + `data-paused` while it waits                 |
| without a picker            | slide          | `role="group"`, `aria-roledescription="slide"`, `aria-label`    |
| with a picker               | slide          | `role="tabpanel"`, `aria-label`, no `aria-roledescription`      |
| current                     | slide, tab     | `data-current`; the tab: `aria-selected="true"`, `tabindex="0"` |
| not current                 | tab            | `aria-selected="false"`, `tabindex="-1"`                        |
| at least half of it shows   | slide          | `data-in-view`                                                  |
| out of sight, one at a time | slide          | `inert`                                                         |
| no slide that way           | previous, next | `aria-disabled="true"`, `data-disabled`                         |
| dragging                    | every part     | `data-dragging`                                                 |

## Pointer and touch

- **A finger, a pen, a trackpad and the wheel** scroll natively.
- **A mouse** has nothing to swipe with. Render the buttons or a picker. WCAG 2.5.7 asks for
  them too once a mouse can drag (step 3).
- **A drag** (step 3) follows the mouse, goes on at its speed when it is let go, and rests at a
  stop. The click it ends with presses nothing.

## Styling tokens

| Token                                                                | On               | Meaning                                                                             |
| -------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| `data-current`                                                       | slide, tab       | The current one.                                                                    |
| `data-in-view`                                                       | slide            | At least half of it shows. Changes while it scrolls.                                |
| `data-disabled`                                                      | previous, next   | No slide that way.                                                                  |
| `data-rotating`, `data-paused`                                       | every part       | Step 2.                                                                             |
| `--rotation-interval`                                                | root             | Step 2. For a bar that fills: an animation of this length, paused by `data-paused`. |
| `data-dragging`                                                      | every part       | Step 3.                                                                             |
| `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible` | the buttons, tab | As Button's.                                                                        |

UniAria writes no style of its own in steps 1 and 2. Step 3 turns
`scroll-snap-type` off inline during a drag, and writes `order` for the loop.

## Expected spoken output

| Action                 | Spoken                                               |
| ---------------------- | ---------------------------------------------------- |
| Into the carousel      | "New arrivals, carousel"                             |
| Next, without a picker | the slide that comes: "2 of 6, slide", then its text |
| A tab                  | "2 of 6, tab, selected, 2 of 6"                      |
| The rotation button    | "Stop slide show, button"                            |

**To check with real readers in step 1:** whether `aria-live` says a slide that was
`inert` and isn't any more. The APG's examples use `display: none`, where it works. If
it stays silent, UniAria says the slide's label through its announcer instead.

## Deviations from the WAI-ARIA pattern

- **Focus on the rotation button pauses, and doesn't stop.** The APG stops
  rotation for focus on any element. But then the button changes to "Start slide show" as a person
  comes to it with Tab, and Enter, meant to stop the slide show, would start it again.
  Nothing moves while it has focus, either way.
- **The slides scroll,** where the APG's examples swap them. The pattern says nothing against it.

The APG's first example starts rotation again as focus leaves, though the pattern says
to do so only when a person asks. The pattern wins here (decided by the coordinating
session, delegated by @tenphi on 2026-12-24).

## Compared with others

|                     | UniAria                       | UI SDK                              | Zag, Ark UI     | Embla               |
| ------------------- | ----------------------------- | ----------------------------------- | --------------- | ------------------- |
| Moves by            | native scrolling, scroll snap | the same, with a spring for buttons | the same        | its own `translate` |
| Says where it is    | a slide's key                 | a page, from 1                      | a page, from 0  | an index            |
| How many show       | your CSS, measured            | `slidesPerPage`                     | `slidesPerPage` | your CSS            |
| Slides out of sight | `inert` with one at a time    | `inert` and `aria-hidden`, always   | not documented  | nothing             |
| Loop                | by CSS `order` (step 3)       | by CSS `order`                      | yes             | by `translate`      |
| Keyboard focus      | stops rotation                | stops rotation                      | not documented  | stops it            |
| Reduced motion      | starts stopped                | starts stopped                      | not documented  | not documented      |
| ARIA                | written                       | written                             | written         | none                |

- **A key, not a page.** Pages depend on the width of the screen, so a page
  in a URL or in the app's state means other slides on a phone. A key means the same
  everywhere, survives slides that are put in, and is what Tabs has.
- **No spring for the buttons:** the browser's smooth scrolling does it without a script
  per frame.
- Cube UI Kit and React Aria have no carousel.

## Open questions

Each with a recommendation. A spec with open questions is not approved.

1. **The value: a slide's key, or a page's number?** Recommended: the key
   (above).
2. **Rotation while the rotation button has focus: pause, or stop as the APG says?**
   Recommended: pause (Deviations).
3. **`inert` with one slide at a time only?** The coordinating session agreed to it on
   2026-12-26. It means that UniAria measures, and that a carousel can change from one to the other
   as the window does.
4. **Arrow keys on the slides themselves, as in UI SDK?** Recommended: no. The picker
   has them, and the browser's own work on a viewport without anything focusable. Adding them
   later breaks nothing.
5. **Vertical carousels?** Recommended: later, when someone needs one.
6. **The names `picker` and `rotationButton`.** The APG says "slide picker" and
   "rotation control". UI SDK says indicator group and play toggle.
