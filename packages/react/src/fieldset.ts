/** `@uniaria/react/fieldset`: Fieldset's named hooks. */

import { fieldset } from '@uniaria/core/fieldset';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useFieldset` returns. */
export type FieldsetHandle = BehaviorHandle<typeof fieldset>;

/** `useBehavior(fieldset, props)`: spread `ui.parts.<name>` onto each part. */
export const useFieldset: NamedHook<typeof fieldset> = namedHook(
  'Fieldset',
  fieldset,
);

/** `useBehaviorState` for Fieldset: one value of its state. */
export const useFieldsetState: NamedStateHook<typeof fieldset> =
  useBehaviorState;
