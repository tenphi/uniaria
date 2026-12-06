/**
 * `@uniaria/core/number-input` — the NumberInput definition: NumberField
 * without Field and without a form value, for definitions that compose it
 * (composition spec, NumberInput). It has no element; React and Vue render
 * it with `useBehavior(numberInput, props)`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { numberInput } from './number-input';

export { numberInput } from './number-input';

export type NumberInputProps = PropsOf<typeof numberInput>;
export type NumberInputState = StateOf<typeof numberInput>;
