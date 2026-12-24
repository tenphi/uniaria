/**
 * Form in Vue, written as its docs page does: a getter that makes
 * `defaultValues` anew each time something it reads changes, here while the
 * form submits (#587).
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';

import { useForm, useFormState } from './form';
import { useTextField } from './text-field';

let app: App | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

/** Counted up as each check starts, which the form's getter reads. */
const checks = ref(0);

const Email = defineComponent({
  setup() {
    const field = useTextField(() => ({
      name: 'email',
      isRequired: true,
      validate: async () => {
        checks.value++;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return null;
      },
    }));
    return () =>
      h('div', field.parts.root, [
        h('label', field.parts.label, 'Email'),
        h('input', field.parts.input),
      ]);
  },
});

it('submits on each press while its getter makes new defaults', async () => {
  const handleSubmit = vi.fn();
  const SignUp = defineComponent({
    setup() {
      const signup = useForm(() => ({
        // Read, so the getter runs again while each submit checks.
        submitValues: checks.value < 0 ? 'all' : 'active',
        defaultValues: { email: 'ann@example.com', lines: ['1 Main St'] },
        handleSubmit,
      }));
      const isSubmitting = useFormState(signup, (state) => state.isSubmitting);
      return () =>
        h('form', signup.parts.root, [
          h(Email),
          h(
            'button',
            { type: 'submit' },
            isSubmitting.value ? 'Sending…' : 'Send',
          ),
        ]);
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(SignUp);
  app.mount(container);
  const send = container.querySelector('button')!;
  for (let press = 1; press <= 4; press++) {
    await pointer.click(send);
    await expect.poll(() => handleSubmit.mock.calls.length).toBe(press);
  }
});
