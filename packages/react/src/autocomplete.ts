/** `@uniaria/react/autocomplete`: Autocomplete's named hooks. */

import { autocomplete } from '@uniaria/core/autocomplete';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useAutocomplete` returns. */
export type AutocompleteHandle = BehaviorHandle<typeof autocomplete>;

/** `useBehavior(autocomplete, props)`: spread `ui.parts.<name>` onto each part. */
export const useAutocomplete: NamedCollectionHook<typeof autocomplete> =
  namedHook('Autocomplete', autocomplete, {
    items: itemSupport,
  }) as NamedCollectionHook<typeof autocomplete>;

/** `useBehaviorState` for Autocomplete: one value of its state. */
export const useAutocompleteState: NamedStateHook<typeof autocomplete> =
  useBehaviorState;
