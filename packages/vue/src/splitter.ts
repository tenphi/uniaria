/** `@uniaria/vue/splitter`: Splitter's named composables, for `setup()`. */

import { splitter } from '@uniaria/core/splitter';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useSplitter` returns. */
export type SplitterHandle = BehaviorHandle<typeof splitter>;

/**
 * `useBehavior(splitter, props)`: bind `ui.parts.root` onto the root and
 * `ui.getItemProps('panel' | 'handle', key)` onto each panel and handle.
 */
export const useSplitter: NamedHook<typeof splitter> = namedHook(
  'Splitter',
  splitter,
);

/** `useBehaviorState` for Splitter: one value of its state, as a ref. */
export const useSplitterState: NamedStateHook<typeof splitter> =
  useBehaviorState;
