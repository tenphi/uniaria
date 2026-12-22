/** `@uniaria/vue/disclosure`: Disclosure's named composables, for `setup()`. */

import { disclosure } from '@uniaria/core/disclosure';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDisclosure` returns. */
export type DisclosureHandle = BehaviorHandle<typeof disclosure>;

/** `useBehavior(disclosure, props)`: bind `ui.parts.<name>` onto each part. */
export const useDisclosure: NamedHook<typeof disclosure> = namedHook(
  'Disclosure',
  disclosure,
  { owners: ownerSupport },
);

/** `useBehaviorState` for Disclosure: one value of its state, as a ref. */
export const useDisclosureState: NamedStateHook<typeof disclosure> =
  useBehaviorState;
