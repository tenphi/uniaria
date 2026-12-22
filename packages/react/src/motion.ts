/**
 * `@uniaria/react/motion` (motion spec, resolved question 3): `useSpring`,
 * an element moved by springs that can be caught halfway, through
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
import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const useIsomorphicLayoutEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Springs for the element of `ref`: the same object on every render. Call
 * it from events and effects, once the element is there. The latest
 * `options` are used from the next `to()`. On unmount it stops, and takes
 * away the inline styles it wrote.
 */
export function useSpring(
  ref: RefObject<SpringElement | null>,
  options: SpringOptions,
): ElementSpring {
  const latest = useRef({ ref, options });
  useIsomorphicLayoutEffect(() => {
    latest.current = { ref, options };
  });
  const [spring] = useState(() =>
    createSpring(() => latest.current.ref.current, {
      get response() {
        return latest.current.options.response;
      },
      get dampingRatio() {
        return latest.current.options.dampingRatio;
      },
    }),
  );
  useIsomorphicLayoutEffect(() => () => spring.cancel(), [spring]);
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
