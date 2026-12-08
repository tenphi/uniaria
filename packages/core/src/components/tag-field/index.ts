/**
 * `@uniaria/core/tag-field` — the TagField definition. Render it with
 * `useBehavior(tagField, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-tag-field>` element from
 * `@uniaria/elements/tag-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { tagField } from './tag-field';

export { tagField } from './tag-field';
export type {
  TagFieldRejection,
  TagFieldRejectionReason,
  TagFieldShownRejection,
  TagFieldTag,
} from './tag-field';

export type TagFieldProps = PropsOf<typeof tagField>;
export type TagFieldState = StateOf<typeof tagField>;
