/** `@uniaria/react/date-field`: DateField's named hooks. */

import { dateField } from '@uniaria/core/date-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useDateField` returns. */
export type DateFieldHandle = BehaviorHandle<typeof dateField>;

/** `useBehavior(dateField, props)`: spread `ui.parts.<name>` onto each part. */
export const useDateField: NamedHook<typeof dateField> = namedHook(
  'DateField',
  dateField,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for DateField: one value of its state. */
export const useDateFieldState: NamedStateHook<typeof dateField> =
  useBehaviorState;
