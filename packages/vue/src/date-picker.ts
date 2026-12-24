/** `@uniaria/vue/date-picker`: DatePicker's named composables, for `setup()`. */

import type { PropsOf } from '@uniaria/core';
import { datePicker } from '@uniaria/core/date-picker';
import type { MaybeRefOrGetter } from 'vue';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDatePicker` returns. */
export type DatePickerHandle = BehaviorHandle<typeof datePicker>;

/** What `useDatePicker` takes: `onValueChange` gets a date or none. */
type Props = ReportingProps<PropsOf<typeof datePicker, Event>, string | null>;

/** `useBehavior(datePicker, props)`: bind `ui.parts.<name>` onto each part. */
export const useDatePicker: (
  props?: MaybeRefOrGetter<Props>,
) => DatePickerHandle = namedHook('DatePicker', datePicker, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => DatePickerHandle;

/** `useBehaviorState` for DatePicker: one value of its state, as a ref. */
export const useDatePickerState: NamedStateHook<typeof datePicker> =
  useBehaviorState;
