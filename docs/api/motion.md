---
title: Motion
description: '@uniaria/core/motion: springs as CSS, springs you can catch halfway, and items that slide to their new place.'
---

`@uniaria/core/motion` moves elements on springs. The
[Motion guide](../guide/motion.mdx) says when to use which, with live demos.
It is an entry of its own, so a page that never imports it doesn't load it.

```ts
import {
  createLayoutMotion,
  createSpring,
  springEasing,
} from '@uniaria/core/motion';
```

## Spring options

Every function takes a spring, as [`solveSpring`](./gesture.md#solvespring)
has it.

| Option         | Type     | Description                                                                                              |
| -------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `response`     | `number` | How long one swing takes, in seconds. Above 0.                                                           |
| `dampingRatio` | `number` | `1` settles without overshooting, less bounces, more creeps. Above 0: without damping, it never settles. |

A spring never quite stops. It counts as at rest once what is left of its
motion is a thousandth of where it started: under half a pixel for 400.

## springEasing

```ts
springEasing(options: SpringEasingOptions): SpringEasing
```

A spring as a CSS easing. It needs no DOM, so it runs in a build script as
well.

- **`options`** are a spring's, and `velocity`: the speed it starts with, in
  distances per millisecond. A release at 1 px/ms with 200 px to go is
  `0.005`. `0` by default.
- **It returns** `easing`, a `linear()` with as few points as follow the
  spring within half a pixel over 400, and `duration` in ms.

```ts
const { easing, duration } = springEasing({
  response: 0.35,
  dampingRatio: 0.85,
});
element.style.transition = `translate ${duration}ms ${easing}`;
```

A transition that is interrupted starts again from standstill. For an element
the user can catch, use `createSpring()`.

## createSpring

```ts
createSpring(
  element: SpringElement | (() => SpringElement | null),
  options: SpringOptions,
): ElementSpring
```

Springs for one element. Pass a function when the element comes later or is
replaced: it is read at each call.

```ts
const sheet = createSpring(element, { response: 0.4, dampingRatio: 0.8 });

sheet.set({ y: 120 }); // At once: follows the finger.
sheet.to({ y: 0 }, { velocity: { y: tracker.velocity(time) } }); // Lets go.
sheet.to({ y: 400 }); // Caught halfway: turns around at its speed.
await sheet.settled;
```

| Member                 | Description                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `set(values)`          | Puts values there at once.                                                                                                             |
| `to(values, options?)` | Springs values there from where they are now, at the speed they have.                                                                  |
| `value(name)`          | Where a value is now, also on its way. It reads no style, so it costs no layout.                                                       |
| `velocity(name)`       | How fast a value moves now, in its unit per ms.                                                                                        |
| `settled`              | A promise that resolves once nothing moves: at rest, or stopped. A spring sent elsewhere meanwhile is waited for too.                  |
| `stop()`               | Stops where it is, and keeps the element there.                                                                                        |
| `cancel()`             | Stops, and gives every inline style it wrote back its earlier value: the element is where your CSS puts it. Call it when you are done. |

**Values**, each on a spring of its own:

| Name         | Unit     | Starts at | Writes            |
| ------------ | -------- | --------- | ----------------- |
| `x`, `y`     | px       | 0         | `translate`       |
| `scale`      | a number | 1         | `scale`           |
| `rotate`     | degrees  | 0         | `rotate`          |
| `opacity`    | a number | 1         | `opacity`         |
| `--any-name` | a number | 0         | that CSS variable |

- **Where they start.** A spring doesn't read your CSS: call `set()` first when
  the element isn't at the value above.
- **CSS variables** move whatever you build from them, as
  `height: calc(var(--panel-height) * 1px)`. The browser lays the page out
  again for each frame of such a height, so prefer the others.

**Options of `to()`:**

| Option     | Description                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `velocity` | The speed each value starts with, in its unit per ms. Without it, a value goes on at the speed it has. |
| `delay`    | How long to wait first, in ms.                                                                         |

**What to know:**

- **The end value is the element's inline style from the start,** with the
  animation over it. Nothing is left to do when the spring ends.
- **Reduced motion.** When the user prefers it, `to()` lands at once and
  `settled` resolves. It is read at each call.
- **Overlays.** One that closes stays shown until a spring on it, or inside
  it, is done.
- **CSS transitions.** Don't put one on a property a spring moves.

In a [definition](../guide/custom-components.md), make it when the part
attaches, and cancel it when it goes:

```ts
partEffect(ctx, 'root', (element) => {
  spring = createSpring(element, { response: 0.4, dampingRatio: 0.8 });
  return () => spring.cancel();
});
```

## useSpring

```ts
// @uniaria/react/motion
useSpring(ref: RefObject<SpringElement | null>, options: SpringOptions): ElementSpring

// @uniaria/vue/motion
useSpring(
  element: MaybeRefOrGetter<SpringElement | null | undefined>,
  options: MaybeRefOrGetter<SpringOptions>,
): ElementSpring
```

`createSpring()` for an element of your component. It returns the same object
for the component's whole life, renders nothing, and cancels on unmount. New
`options` count from the next `to()`. Call its methods from events and
effects, once the element is on the page.

## createLayoutMotion

```ts
createLayoutMotion(ctx, options: LayoutMotionOptions): LayoutMotion
```

Slides the items of a [definition](../guide/custom-components.md) to their
new place when the list changes: a reorder, a removed item, a sorted table.
Call it in `setup()`.

| Option                     | Description                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`                     | The item part whose elements slide.                                                                                                          |
| `response`, `dampingRatio` | The spring.                                                                                                                                  |
| `watch?()`                 | What the order comes from, such as `ctx.props.items`: the places are read again when it changes. Not needed for items that only come and go. |
| `container`                | The part the places are measured from; `root` by default.                                                                                    |
| `stagger`                  | How much later each item starts than the one before it, in ms. 0 by default. An item already on its way doesn't wait.                        |

It returns `update()`, which reads the places now and slides what moved: after
a change it can't hear of, such as a class that turns the list into a grid.

- **What slides.** An item that was on the page before the change and after
  it. One that enters has nowhere to come from, and one you removed is gone.
- **What doesn't.** A scroll, a window resized or a row that grows moves items
  without a slide.
- **Caught on its way,** an item goes on from where it shows, at the speed it
  has.
- **Focus and screen readers** never wait: the list is in its new order at
  once.
- **Place items with layout:** flow, flex, grid, or `top` and `left`. An item
  placed by a `transform` or `translate` of its own doesn't slide.
- **Cost.** It reads every rendered item with one layout, so a virtualized
  list costs what is on screen.
