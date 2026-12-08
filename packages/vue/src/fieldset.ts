/** `@uniaria/vue/fieldset`: Fieldset's named composables, for `setup()`. */

import { fieldset } from '@uniaria/core/fieldset';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useFieldset` returns. */
export type FieldsetHandle = BehaviorHandle<typeof fieldset>;

/** `useBehavior(fieldset, props)`: bind `ui.parts.<name>` onto each part. */
export const useFieldset: NamedHook<typeof fieldset> = namedHook(
  'Fieldset',
  fieldset,
);

/** `useBehaviorState` for Fieldset: one value of its state, as a ref. */
export const useFieldsetState: NamedStateHook<typeof fieldset> =
  useBehaviorState;
