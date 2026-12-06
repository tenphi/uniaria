---
'@uniaria/core': minor
---

New `@uniaria/core/gesture` entry (#123): `createVelocityTracker`, `projectDistance`, `solveSpring`, `rubberBand` and `sectorOf`, the math that turns a drag into a throw, a spring, a stretch past an edge or a direction, as UI SDK's `/gesture`. A spring's `isSettled(time)` says when to stop the frames, and invalid arguments throw instead of returning `NaN`.
