# Motion spec

Status: approved by @tenphi on 2026-12-22

## Summary

Springs for the things UniAria already moves or opens: a sheet let go
halfway, a row that slides to its new place, an indicator that follows the
selected tab. A spring has no fixed duration, so it can be caught and turned
around at any moment, at the speed it already has. That is what makes motion
feel physical, and what a CSS transition with a fixed curve can't do.

The owner asked for it on 2026-12-22, with
[vael-ui](https://vael-ui.dev/motion/) as the example.

- **Entry:** `@uniaria/core/motion`. A page that doesn't import it loads
  nothing.
- **Builds on:** `solveSpring` and `createVelocityTracker`
  (`@uniaria/core/gesture`), presence, `prefersReducedMotion`.
- **New dependencies:** none.

## What there is today

| Piece                                      | What it does                                                               | What is missing                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `solveSpring`                              | The math: position and speed at any time                                   | Nothing plays it                                                                     |
| `createDrag`, `createSwipeActions`         | Follow the finger, and know the speed it let go at                         | The release settles with the consumer's CSS transition, which starts from standstill |
| Presence                                   | Keeps a closing part shown until its animations finish (`getAnimations()`) | —                                                                                    |
| `createIndicator`                          | Writes the selected item's box as CSS variables                            | A CSS transition moves it, with a fixed curve                                        |
| `createReorder`, TagGroup, Toast (planned) | Items change places                                                        | They jump                                                                            |

## Principles

- **UniAria moves, the consumer decides how it looks.** The consumer picks
  the spring and what moves. UniAria has no default motion, with one exception:
  the spring that moves a Drawer, however it opens, closes or is let go (owner,
  2026-12-24, the Drawer spec). The rest is `@uniaria/styles`'.
- **No renders.** Motion goes straight to the element, as all internal state
  does.
- **The Web Animations API plays it, not a frame loop.** `linear()` easing is
  Baseline widely available, so a spring becomes a curve the browser plays by
  itself, off the main thread for `translate`, `scale`, `rotate` and
  `opacity`. Presence already waits for such an animation, so exits work with
  no new code. A frame loop would be invisible to it.
- **Reduced motion lands at once,** at the end value, with every callback.
- **Individual transform properties** (`translate`, `scale`, `rotate`; Baseline
  widely available), so the consumer's own `transform` stays theirs.

## Step 1: `springEasing()`

A spring as a CSS curve. DOM-free, so it also runs at build time.

```ts
springEasing({ response: 0.35, dampingRatio: 0.85 });
// { easing: 'linear(0, 0.0025 0.78%, …, 1)', duration: 511 }
```

| Parameter      | Type     | Notes                                                         |
| -------------- | -------- | ------------------------------------------------------------- |
| `response`     | `number` | Seconds one swing takes; as `solveSpring`                     |
| `dampingRatio` | `number` | `1` settles without overshoot, less bounces                   |
| `velocity`     | `number` | The speed it starts with, in distances per ms. `0` by default |

It ends once a thousandth of the spring's swing is left: under half a pixel
for 400.

`@uniaria/styles` takes a spring as a token, with no JavaScript on the page:
`$uni-dialog-easing` beside `$uni-dialog-transition`, and
`$uni-overlay-easing` beside `$uni-overlay-transition`. Both are `ease-out`
until a theme sets them, so the default look, Cube UI Kit's, is as it was.

## Step 2: `createSpring()`

One element, moved by springs that can be interrupted.

```ts
const sheet = createSpring(element, { response: 0.4, dampingRatio: 0.8 });

sheet.set({ y: 120 }); // At once: follows the finger.
sheet.to({ y: 0 }, { velocity: { y: tracker.velocity(time) } }); // Lets go.
sheet.to({ y: 400 }); // Caught halfway: turns around at its speed.
await sheet.settled;
```

- **Values:** `x`, `y` (px), `scale`, `rotate` (degrees), `opacity`, and a
  CSS variable (`--panel-height`) for anything else. A variable can't run off
  the main thread; the docs say so.
- **Interrupting:** `to()` reads the running spring's position and speed from
  `solveSpring`, not from the computed style, so it forces no layout.
- **How it plays:** keyframes sampled from the solver, since a curve can't
  describe a spring that starts at speed on its target. A line between two
  of them stays within half a pixel over 400. A CSS variable isn't
  registered, so the browser jumps from one keyframe to the next: it gets
  one per frame of a 120 Hz screen.
- **What stays:** the end value is the inline style from the start, under
  the animation. `stop()` keeps the element where it is; `cancel()` puts
  back the inline styles the element had.
- **In a definition,** it runs in a `partEffect()` and stops with the
  instance.
- **`useSpring(ref, options)`** in `@uniaria/react/motion` and
  `@uniaria/vue/motion` cancels on unmount and takes the latest options.
- **First users:** `createSwipeActions`, whose `spring` option settles a row
  at the speed it was let go with (passed in, so a page without springs
  loads none), then Drawer.

## Step 3: `createLayoutMotion()`

Items that slide to their new place when a list changes: a reorder, a removed
tag, a sorted table, a stack of toasts.

- It keeps the last place of each rendered item, measures after a change, and
  plays the difference as a spring on `translate`.
- **When it measures:** in a microtask after items attach or detach, or
  after `watch()` changes (what the order comes from). React and Vue report
  a removed element before they remove it, so measuring at once would read
  the old layout. Several changes in one update are one motion.
- **A place is a layout offset,** from the container: a scroll or an item's
  own motion doesn't change it. A `ResizeObserver` keeps the places right
  when something else moves the items, which slides nothing.
- Items that enter or leave are the consumer's CSS. An item that a framework
  removed is gone: UniAria never keeps a node the consumer dropped.
- It measures only rendered items, so a virtualized list costs what is on
  screen.
- **Options:** the item part, the spring, `watch`, the container part (the
  root by default), and `stagger` in ms from one item to the next.
  `update()` measures after a change it can't hear of.

## What it leaves out

| vael-ui has                                           | Here                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `motion` prop on every component                      | No: which part moves, and how, is the look. CSS and `springEasing()`                                               |
| Named entrances (`rise`, `pop`), sequences, timelines | No: presentation. The Web Animations API and other libraries do it                                                 |
| Exits for an element the framework removes            | No: overlays stay mounted, and other nodes are the consumer's                                                      |
| `when: 'visible'`                                     | No: an `IntersectionObserver` that sets a class, in the consumer's code                                            |
| Scroll progress                                       | Later, as state in a CSS variable. The browser's own scroll-driven animations are Baseline only since October 2026 |

## Accessibility

- `prefers-reduced-motion: reduce` is read at each call, from the element's
  window, and lands every spring at once.
- Focus and announcements never wait for motion.
- An element in motion takes input: nothing sets `pointer-events` or `inert`
  for a spring.

## Tests

- **Node:** the curve against the solver, within half a pixel over 400; the
  settle time; invalid arguments.
- **Browsers:** position and speed carry over when interrupted; presence
  waits for a spring; reduced motion; no renders in React and Vue; stopping
  with the instance leaves no animation.
- **Size:** a limit of its own. Aim: 1 kB for step 1, 4 kB for all three.
  Built: 0.9 and 2.6 kB.

## Resolved questions

Settled as recommended when the owner approved this spec (2026-12-22).

1. **Does motion belong here?** Yes, for the mechanics above: catching a
   sheet at its speed is behavior, like following the finger is. The values
   stay the consumer's, since UniAria never ships a look.
2. **Its own entry, or part of `@uniaria/core/gesture`?** Its own. Gesture is
   math with no DOM, and stays so.
3. **A hook in React and Vue (`useSpring(ref, options)`)?** Yes, in step 2:
   someone who only wants to move a card shouldn't have to write a
   definition. It cleans up, and renders nothing.
4. **Something for plain HTML, such as a Cookbook page?** Not yet. Step 1's
   tokens cover CSS, and a script can call `createSpring()`. Decide after
   step 2, from what people build.
5. **Motion before or after Toast?** Toast first. It works with CSS
   transitions, and step 3 improves its stack later.
