/** `@uniaria/vue/file-field`: FileField's named composables, for `setup()`. */

import { fileField } from '@uniaria/core/file-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useFileField` returns. */
export type FileFieldHandle = BehaviorHandle<typeof fileField>;

/**
 * `useBehavior(fileField, props)`: bind `ui.parts.<name>` onto each part, the
 * input inside the trigger, and render an item per file of
 * `useFileFieldState(ui, (s) => s.value)` with
 * `ui.getItemProps(part, getFileKey(file))` on it and its remove button.
 */
export const useFileField: NamedHook<typeof fileField> = namedHook(
  'FileField',
  fileField,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for FileField: one value of its state, as a ref. */
export const useFileFieldState: NamedStateHook<typeof fileField> =
  useBehaviorState;
