/** `@uniaria/vue/form`: Form's named composables, for `setup()`. */

import { form } from '@uniaria/core/form';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useForm` returns. */
export type FormHandle = BehaviorHandle<typeof form>;

/** `useBehavior(form, props)`: bind `ui.parts.<name>` onto each part. */
export const useForm: NamedHook<typeof form> = namedHook('Form', form, {
  owners: ownerSupport,
});

/** `useBehaviorState` for Form: one value of its state, as a ref. */
export const useFormState: NamedStateHook<typeof form> = useBehaviorState;
