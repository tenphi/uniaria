/**
 * `@uniaria/core/disclosure-group` — the DisclosureGroup definition, an
 * accordion. Render it with `useBehavior(disclosureGroup, props)` from
 * `@uniaria/react`, its disclosures (`@uniaria/core/disclosure`, each with a
 * `value`) inside `<OwnerProvider owner={group}>`, or the
 * `<uni-disclosure-group>` element from `@uniaria/elements/disclosure-group`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { disclosureGroup } from './disclosure-group';

export { disclosureGroup } from './disclosure-group';

export type DisclosureGroupProps = PropsOf<typeof disclosureGroup>;
export type DisclosureGroupState = StateOf<typeof disclosureGroup>;
