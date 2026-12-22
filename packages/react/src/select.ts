/** `@uniaria/react/select`: Select's named hooks. */

import { select } from '@uniaria/core/select';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useSelect` returns. */
export type SelectHandle = BehaviorHandle<typeof select>;

/** `useBehavior(select, props)`: spread `ui.parts.<name>` onto each part. */
export const useSelect: NamedCollectionHook<typeof select> = namedHook(
  'Select',
  select,
  { items: itemSupport, owners: ownerSupport },
) as NamedCollectionHook<typeof select>;

/** `useBehaviorState` for Select: one value of its state. */
export const useSelectState: NamedStateHook<typeof select> = useBehaviorState;
