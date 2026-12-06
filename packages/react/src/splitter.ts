/** `@uniaria/react/splitter`: Splitter's named hooks. */

import { splitter } from '@uniaria/core/splitter';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useSplitter` returns. */
export type SplitterHandle = BehaviorHandle<typeof splitter>;

/**
 * `useBehavior(splitter, props)`: spread `ui.parts.root` onto the root and
 * `ui.getItemProps('panel' | 'handle', key)` onto each panel and handle.
 */
export const useSplitter: NamedHook<typeof splitter> = namedHook(
  'Splitter',
  splitter,
);

/** `useBehaviorState` for Splitter: one value of its state. */
export const useSplitterState: NamedStateHook<typeof splitter> =
  useBehaviorState;
