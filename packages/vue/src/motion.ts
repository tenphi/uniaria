/**
 * `@uniaria/vue/motion` (motion spec, resolved question 3): `useSpring`, an
 * element moved by springs that can be caught halfway, through
 * `createSpring` from `@uniaria/core/motion`. For a card that follows a
 * finger, with no definition to write. It renders nothing: motion goes
 * straight to the element.
 */

import { createSpring } from '@uniaria/core/motion';
import type {
  ElementSpring,
  SpringElement,
  SpringOptions,
} from '@uniaria/core/motion';
import type { MaybeRefOrGetter } from 'vue';
import { getCurrentScope, onScopeDispose, toValue } from 'vue';

/**
 * Springs for the element of a template ref. Call it in `setup()`, and what
 * it returns from events and once mounted. The latest `options` are used
 * from the next `to()`. When the scope ends it stops, and takes away the
 * inline styles it wrote.
 */
export function useSpring(
  element: MaybeRefOrGetter<SpringElement | null | undefined>,
  options: MaybeRefOrGetter<SpringOptions>,
): ElementSpring {
  const spring = createSpring(() => toValue(element) ?? null, {
    get response() {
      return toValue(options).response;
    },
    get dampingRatio() {
      return toValue(options).dampingRatio;
    },
  });
  if (getCurrentScope()) onScopeDispose(() => spring.cancel());
  return spring;
}

export type {
  ElementSpring,
  SpringElement,
  SpringMotionOptions,
  SpringOptions,
  SpringValueName,
  SpringValues,
} from '@uniaria/core/motion';
