/** `@uniaria/react/disclosure`: Disclosure's named hooks. */

import { disclosure } from '@uniaria/core/disclosure';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useDisclosure` returns. */
export type DisclosureHandle = BehaviorHandle<typeof disclosure>;

/**
 * `useBehavior(disclosure, props)`: spread `ui.parts.<name>` onto each part.
 */
export const useDisclosure: NamedHook<typeof disclosure> = namedHook(
  'Disclosure',
  disclosure,
);

/** `useBehaviorState` for Disclosure: one value of its state. */
export const useDisclosureState: NamedStateHook<typeof disclosure> =
  useBehaviorState;
