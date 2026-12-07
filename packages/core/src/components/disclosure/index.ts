/**
 * `@uniaria/core/disclosure` — the Disclosure definition, a section whose
 * panel shows and hides under its trigger. Render it with
 * `useBehavior(disclosure, props)` from `@uniaria/react`, or the
 * `<uni-disclosure>` element from `@uniaria/elements/disclosure`. In an
 * accordion, give each a `value` inside a DisclosureGroup
 * (`@uniaria/core/disclosure-group`).
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { disclosure } from './disclosure';

export { disclosure } from './disclosure';

export type DisclosureProps = PropsOf<typeof disclosure>;
export type DisclosureState = StateOf<typeof disclosure>;
