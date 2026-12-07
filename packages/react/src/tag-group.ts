/** `@uniaria/react/tag-group`: TagGroup's named hooks. */

import { tagGroup } from '@uniaria/core/tag-group';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useTagGroup` returns. */
export type TagGroupHandle = BehaviorHandle<typeof tagGroup>;

/**
 * `useBehavior(tagGroup, props)`: spread `ui.parts.list` onto the list and
 * `ui.getItemProps(part, key)` onto each tag, its cell and its remove
 * button.
 */
export const useTagGroup: NamedCollectionHook<typeof tagGroup> = namedHook(
  'TagGroup',
  tagGroup,
) as NamedCollectionHook<typeof tagGroup>;

/** `useBehaviorState` for TagGroup: one value of its state. */
export const useTagGroupState: NamedStateHook<typeof tagGroup> =
  useBehaviorState;
