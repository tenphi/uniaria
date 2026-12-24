/** `@uniaria/react/date-picker`: DatePicker's named hooks. */

import { datePicker } from '@uniaria/core/date-picker';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle, BehaviorProps } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useDatePicker` returns. */
export type DatePickerHandle = BehaviorHandle<typeof datePicker>;

/** What `useDatePicker` takes: `onValueChange` gets a date or none. */
type Props = ReportingProps<BehaviorProps<typeof datePicker>, string | null>;

/** `useBehavior(datePicker, props)`: spread `ui.parts.<name>` onto each part. */
export const useDatePicker: (props?: Props) => DatePickerHandle = namedHook(
  'DatePicker',
  datePicker,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
) as (props?: object) => DatePickerHandle;

/** `useBehaviorState` for DatePicker: one value of its state. */
export const useDatePickerState: NamedStateHook<typeof datePicker> =
  useBehaviorState;
