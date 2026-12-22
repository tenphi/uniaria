/** `@uniaria/react/tag-field`: TagField's named hooks. */

import { tagField } from '@uniaria/core/tag-field';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useTagField` returns. */
export type TagFieldHandle = BehaviorHandle<typeof tagField>;

/**
 * `useBehavior(tagField, props)`: spread `ui.parts.input` onto the input
 * and `ui.parts.tagList` onto the tag list, and render a tag per value of
 * `useTagFieldState(ui, (s) => s.tags)` with `ui.getItemProps(part, key)`
 * on it, its cell and its remove button.
 */
export const useTagField: NamedCollectionHook<typeof tagField> = namedHook(
  'TagField',
  tagField,
  { items: itemSupport, owners: ownerSupport },
) as NamedCollectionHook<typeof tagField>;

/** `useBehaviorState` for TagField: one value of its state. */
export const useTagFieldState: NamedStateHook<typeof tagField> =
  useBehaviorState;
