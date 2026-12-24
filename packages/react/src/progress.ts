/** `@uniaria/react/progress`: Progress's named hooks. */

import { progress } from '@uniaria/core/progress';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useProgress` returns. */
export type ProgressHandle = BehaviorHandle<typeof progress>;

/** `useBehavior(progress, props)`: spread `ui.parts.<name>` onto each part. */
export const useProgress: NamedHook<typeof progress> = namedHook(
  'Progress',
  progress,
);

/** `useBehaviorState` for Progress: one value of its state. */
export const useProgressState: NamedStateHook<typeof progress> =
  useBehaviorState;
