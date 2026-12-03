/** `@uniaria/react/autocomplete`: Autocomplete's named hooks. */

import { autocomplete } from '@uniaria/core/autocomplete';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useAutocomplete` returns. */
export type AutocompleteHandle = BehaviorHandle<typeof autocomplete>;

/** `useBehavior(autocomplete, props)`: spread `ui.parts.<name>` onto each part. */
export const useAutocomplete: NamedHook<typeof autocomplete> = namedHook(
  'Autocomplete',
  autocomplete,
);

/** `useBehaviorState` for Autocomplete: one value of its state. */
export const useAutocompleteState: NamedStateHook<typeof autocomplete> =
  useBehaviorState;
