---
title: Gestures
description: '@uniaria/core/gesture: the math that turns a drag into a throw, a spring, a stretch past an edge or a direction.'
---

`@uniaria/core/gesture` turns pointer movement into motion that feels
physical: a sheet you flick open, a list you pull to refresh, a stroke that
picks a wedge of a radial menu. It answers the questions between the
pointer and your animation frames:

- **Speed.** `createVelocityTracker` reads how fast the pointer moved just
  before it let go. A pointer that stopped first reads 0, so holding still is
  never a flick.
- **Throws.** `projectDistance` says how far that speed carries as it slows
  down, so you pick where it comes to rest.
- **Springs.** `solveSpring` gives a spring's position and speed at any
  moment, settling with or without a bounce.
- **Resistance.** `rubberBand` makes a pull past an edge move less the
  farther it goes.
- **Direction.** `sectorOf` turns a stroke into one of a few equal wedges.

Each is plain math: numbers in, numbers out, with no DOM. To move an element
on a spring, [`createSpring`](./motion.md#createspring) does the rest of this
page's work for you. For anything else, a canvas or a value of your own, you
keep the position and run the frames; follow the pointer with
[`createDrag`](./dom.md#createdrag) or your own handlers. It is an entry of
its own, so a page that never imports it doesn't load it.

```ts
import {
  createVelocityTracker,
  projectDistance,
  rubberBand,
  sectorOf,
  solveSpring,
} from '@uniaria/core/gesture';
```

## A sheet you can throw

A bottom sheet that rests open or closed. A slow drag settles on the nearer
one; a flick carries to the one it points at; a pull past either end
resists; a spring glides it there from the speed it was let go at.

`height` and `setHeight()` are yours: the sheet's height in pixels, written
to the page. It rests at 0 (closed) or 320 (open).

```ts
const tracker = createVelocityTracker();
let from = 0;
let frame = 0;

const drag = createDrag(ctx, {
  part: 'handle',
  onDragStart: () => {
    cancelAnimationFrame(frame);
    tracker.reset();
    from = height;
  },
  onDrag: ({ offsetY, event }) => {
    const wanted = from - offsetY;
    tracker.add(event.timeStamp, wanted);
    // Past either end, the sheet resists.
    const past = wanted > 320 ? wanted - 320 : wanted < 0 ? wanted : 0;
    setHeight(wanted - past + Math.sign(past) * rubberBand(Math.abs(past), 40));
  },
  onDragEnd: ({ event }) => {
    const speed = tracker.velocity(event.timeStamp);
    const thrown = height + projectDistance(speed, 0.994);
    const target = thrown > 160 ? 320 : 0;
    const spring = solveSpring(0.4, 1, height - target, speed);
    const start = performance.now();
    const tick = () => {
      const t = performance.now() - start;
      if (spring.isSettled(t)) return setHeight(target);
      setHeight(target + spring.position(t));
      frame = requestAnimationFrame(tick);
    };
    tick();
  },
});
```

Cancel the frame when the component goes away too. For someone who prefers
reduced motion (`matchMedia('(prefers-reduced-motion: reduce)')`), skip the
spring and set the end at once. Give every gesture another way that works from the keyboard
and with assistive technology: here, the handle is a
[Slider](../components/slider.mdx) whose keys run the same spring.

## createVelocityTracker

```ts
createVelocityTracker(options?: VelocityTrackerOptions): VelocityTracker
```

A tracker for one axis; track x and y with one each.

| Method                | Description                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add(time, position)` | Adds a sample: the position at `time` ms. Use the event's `timeStamp`, so the time is when the move happened. A sample no later than the last is ignored. |
| `velocity(time)`      | The speed at `time`, in pixels per millisecond, positive while the position grew; 0 when the newest sample is older than `staleAfter`.                    |
| `reset()`             | Forgets every sample: call it as each gesture starts.                                                                                                     |

It fits a curve through the last `horizon` milliseconds of samples, so one
jittery move doesn't throw it off.

| Option       | Default | Description                                                                 |
| ------------ | ------- | --------------------------------------------------------------------------- |
| `horizon`    | `70`    | How far back samples count, in ms before the newest.                        |
| `staleAfter` | `40`    | How long the pointer may rest, in ms, before it counts as stopped.          |
| `maxSpeed`   | `8`     | The fastest speed it reads, in px/ms either way, so a wild flick is capped. |
| `capacity`   | `20`    | How many samples it keeps.                                                  |

## projectDistance

```ts
projectDistance(velocity: number, rate: number): number
```

How far something thrown at `velocity` travels before it stops, slowing by
`rate` each millisecond: the share of its speed left after one. 0.998 glides
like a scrolling page (1 px/ms travels 499 px); 0.99 stops after 99 px. Add
it to where the pointer let go and settle on the resting place nearest that
point. A `rate` outside 0 to 1 throws.

## solveSpring

```ts
solveSpring(response: number, dampingRatio: number, displacement: number, velocity: number): Spring
```

A damped spring, measured from its target. `response` is how long one swing
takes without damping, in seconds; a `dampingRatio` of 1 settles without
overshooting, less bounces. `displacement` is where it starts, as a distance
from the target, and `velocity` how fast it's already going: pass the
release speed and the motion carries on from the throw. Any unit works, as
long as the speed is in that unit per millisecond.

| Method                      | Description                                                                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `position(t)`               | The distance from the target `t` ms after it started.                                                                                                                                              |
| `velocity(t)`               | The speed then, per ms.                                                                                                                                                                            |
| `isSettled(t, tolerances?)` | Whether it's within `positionTolerance` (0.5) of the target and slower than `velocityTolerance` (0.02): time to stop the frames. A bouncing spring crosses the target at speed, so both must hold. |

Sampling allocates nothing, so a frame loop calls it every frame. A
`response` of 0 or less, or a negative `dampingRatio`, throws.

## rubberBand

```ts
rubberBand(overshoot: number, dimension: number, coefficient?: number): number
```

How far a pull of `overshoot` past an edge shows, as iOS stretches a
scrolling view: it grows toward `dimension` and never reaches it. A larger
`dimension` is a looser band; `coefficient` (0.55) sets how fast it
stiffens. 0 or less shows as 0.

## sectorOf

```ts
sectorOf(dx: number, dy: number, count: number, options?: SectorOptions): number
```

The wedge, from 0 to `count - 1`, that a stroke of `dx`, `dy` from its start
points into, clockwise from the top: with four, 0 is up, 1 right, 2 down and
3 left. Each wedge is centered on its direction. Inside `deadZone` (18 px) it
returns -1, so a stroke too short to point anywhere chooses nothing. `start`
turns the wedges by a fraction of a turn. Directions are on the screen, the
same in a right-to-left page.

```ts
sectorOf(30, -2, 4); // 1, right
sectorOf(dx, dy, 6, { deadZone: 24, start: 1 / 12 });
```
