/** `@uniaria/vue/progress`: Progress's named composables, for `setup()`. */

import { progress } from '@uniaria/core/progress';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useProgress` returns. */
export type ProgressHandle = BehaviorHandle<typeof progress>;

/** `useBehavior(progress, props)`: bind `ui.parts.<name>` onto each part. */
export const useProgress: NamedHook<typeof progress> = namedHook(
  'Progress',
  progress,
);

/** `useBehaviorState` for Progress: one value of its state, as a ref. */
export const useProgressState: NamedStateHook<typeof progress> =
  useBehaviorState;
