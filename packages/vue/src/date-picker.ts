/** `@uniaria/vue/date-picker`: DatePicker's named composables, for `setup()`. */

import type { PropsOf } from '@uniaria/core';
import { datePicker } from '@uniaria/core/date-picker';
import type {
  DatePickerSelectionMode,
  DatePickerValueOf,
} from '@uniaria/core/date-picker';
import type { MaybeRefOrGetter } from 'vue';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDatePicker` returns. */
export type DatePickerHandle = BehaviorHandle<typeof datePicker>;

/** What `useDatePicker` takes: `selectionMode` says what `onValueChange` gets. */
type Props<M extends DatePickerSelectionMode> = Omit<
  ReportingProps<PropsOf<typeof datePicker, Event>, DatePickerValueOf<M>>,
  'selectionMode'
> & { readonly selectionMode?: M | undefined };

/** `useBehavior(datePicker, props)`: bind `ui.parts.<name>` onto each part. */
export const useDatePicker: <M extends DatePickerSelectionMode = 'single'>(
  props?: MaybeRefOrGetter<Props<M>>,
) => DatePickerHandle = namedHook('DatePicker', datePicker, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => DatePickerHandle;

/** `useBehaviorState` for DatePicker: one value of its state, as a ref. */
export const useDatePickerState: NamedStateHook<typeof datePicker> =
  useBehaviorState;
