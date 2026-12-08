/**
 * `@uniaria/core/fieldset` — the Fieldset definition. Render it with
 * `useBehavior(fieldset, props)` from `@uniaria/react` or the
 * `<uni-fieldset>` element from `@uniaria/elements/fieldset`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { fieldset } from './fieldset';

export { fieldset } from './fieldset';

export type FieldsetProps = PropsOf<typeof fieldset>;
export type FieldsetState = StateOf<typeof fieldset>;
