/**
 * `@uniaria/core/motion` (motion spec): springs for what opens, moves and
 * is thrown. An entry of its own, so a page without springs loads nothing.
 */

export type { SpringOptions } from './curve';
export { createLayoutMotion } from './layout-motion';
export type {
  LayoutMotion,
  LayoutMotionContext,
  LayoutMotionOptions,
} from './layout-motion';
export { createSpring } from './spring';
export type {
  ElementSpring,
  SpringElement,
  SpringMotionOptions,
  SpringValueName,
  SpringValues,
} from './spring';
export { springEasing } from './spring-easing';
export type { SpringEasing, SpringEasingOptions } from './spring-easing';
