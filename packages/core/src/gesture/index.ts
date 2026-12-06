/**
 * `@uniaria/core/gesture` (issue #123): the math that turns pointer
 * movement into a throw, a spring, a stretch past an edge or a direction.
 * DOM-free and an entry of its own, so a page that never throws anything
 * doesn't load it.
 */

export {
  createVelocityTracker,
  projectDistance,
  rubberBand,
  sectorOf,
  solveSpring,
} from './gesture';
export type {
  SectorOptions,
  Spring,
  SpringSettledOptions,
  VelocityTracker,
  VelocityTrackerOptions,
} from './gesture';
