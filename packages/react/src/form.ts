/** `@uniaria/react/form`: Form's named hooks. */

import { form } from '@uniaria/core/form';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useForm` returns. */
export type FormHandle = BehaviorHandle<typeof form>;

/** `useBehavior(form, props)`: spread `ui.parts.<name>` onto each part. */
export const useForm: NamedHook<typeof form> = namedHook('Form', form);

/** `useBehaviorState` for Form: one value of its state. */
export const useFormState: NamedStateHook<typeof form> = useBehaviorState;
