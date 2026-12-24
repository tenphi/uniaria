/**
 * `@uniaria/core/one-time-code-field` — the OneTimeCodeField definition.
 * Render it with `useBehavior(oneTimeCodeField, props)` from `@uniaria/react`
 * or the `<uni-one-time-code-field>` element from
 * `@uniaria/elements/one-time-code-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { oneTimeCodeField } from './one-time-code-field';

export type { CodeCharacters } from './code';
export { oneTimeCodeField } from './one-time-code-field';

export type OneTimeCodeFieldProps = PropsOf<typeof oneTimeCodeField>;
export type OneTimeCodeFieldState = StateOf<typeof oneTimeCodeField>;
