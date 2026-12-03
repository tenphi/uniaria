/** `@uniaria/vue/dialog`: Dialog's named composables, for `setup()`. */

import { dialog } from '@uniaria/core/dialog';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useDialog` returns. */
export type DialogHandle = BehaviorHandle<typeof dialog>;

/** `useBehavior(dialog, props)`: bind `ui.parts.<name>` onto each part. */
export const useDialog: NamedHook<typeof dialog> = namedHook('Dialog', dialog);

/** `useBehaviorState` for Dialog: one value of its state, as a ref. */
export const useDialogState: NamedStateHook<typeof dialog> = useBehaviorState;
