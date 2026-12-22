/** `@uniaria/vue/tag-group`: TagGroup's named composables, for `setup()`. */

import { tagGroup } from '@uniaria/core/tag-group';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useTagGroup` returns. */
export type TagGroupHandle = BehaviorHandle<typeof tagGroup>;

/**
 * `useBehavior(tagGroup, props)`: bind `ui.parts.list` onto the list and
 * `ui.getItemProps(part, key)` onto each tag, its cell and its remove
 * button.
 */
export const useTagGroup: NamedCollectionHook<typeof tagGroup> = namedHook(
  'TagGroup',
  tagGroup,
  { items: itemSupport },
) as NamedCollectionHook<typeof tagGroup>;

/** `useBehaviorState` for TagGroup: one value of its state, as a ref. */
export const useTagGroupState: NamedStateHook<typeof tagGroup> =
  useBehaviorState;
