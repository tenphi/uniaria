/** `@uniaria/vue/date-field`: DateField's named composables, for `setup()`. */

import { dateField } from '@uniaria/core/date-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDateField` returns. */
export type DateFieldHandle = BehaviorHandle<typeof dateField>;

/** `useBehavior(dateField, props)`: bind `ui.parts.<name>` onto each part. */
export const useDateField: NamedHook<typeof dateField> = namedHook(
  'DateField',
  dateField,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for DateField: one value of its state, as a ref. */
export const useDateFieldState: NamedStateHook<typeof dateField> =
  useBehaviorState;
