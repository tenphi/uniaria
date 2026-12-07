/**
 * `@uniaria/core/tag-group` — the TagGroup definition. Render it with
 * `useBehavior(tagGroup, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-tag-group>` element from
 * `@uniaria/elements/tag-group`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { tagGroup } from './tag-group';

export { tagGroup } from './tag-group';
export type { TagGroupSelectionMode } from './tag-group';

export type TagGroupProps = PropsOf<typeof tagGroup>;
export type TagGroupState = StateOf<typeof tagGroup>;
