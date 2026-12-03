/** `@uniaria/react/dialog`: Dialog's named hooks. */

import { dialog } from '@uniaria/core/dialog';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useDialog` returns. */
export type DialogHandle = BehaviorHandle<typeof dialog>;

/** `useBehavior(dialog, props)`: spread `ui.parts.<name>` onto each part. */
export const useDialog: NamedHook<typeof dialog> = namedHook('Dialog', dialog);

/** `useBehaviorState` for Dialog: one value of its state. */
export const useDialogState: NamedStateHook<typeof dialog> = useBehaviorState;
