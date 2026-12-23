/** `@uniaria/react/date-picker`: DatePicker's named hooks. */

import { datePicker } from '@uniaria/core/date-picker';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useDatePicker` returns. */
export type DatePickerHandle = BehaviorHandle<typeof datePicker>;

/** `useBehavior(datePicker, props)`: spread `ui.parts.<name>` onto each part. */
export const useDatePicker: NamedHook<typeof datePicker> = namedHook(
  'DatePicker',
  datePicker,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for DatePicker: one value of its state. */
export const useDatePickerState: NamedStateHook<typeof datePicker> =
  useBehaviorState;
