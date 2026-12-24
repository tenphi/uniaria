/**
 * Form in React, written as its docs page does: `defaultValues` inline, so
 * they are a new object on every render, and the component renders for what
 * it reads while the form submits (#587). The conformance suite passes its
 * props once; these pass them anew each time.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

import { useForm, useFormState } from './form';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;
let renders = 0;

function mount(node: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  root.render(node);
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  renders = 0;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function Email() {
  const field = useTextField({ name: 'email', isRequired: true });
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Email</label>
      <input {...field.parts.input} />
      <p {...field.parts.error}>
        <span {...field.parts.errorText} />
      </p>
    </div>
  );
}

interface SignUpProps {
  readonly reads: 'isSubmitting' | 'submitError';
  readonly handleSubmit: (values: unknown) => unknown;
  /** Extra defaults, made anew on each render. */
  readonly more?: () => Record<string, unknown>;
}

function SignUp({ reads, handleSubmit, more }: SignUpProps) {
  renders++;
  const signup = useForm({
    defaultValues: {
      email: 'ann@example.com',
      address: { lines: ['1 Main St'] },
      ...more?.(),
    },
    handleSubmit,
  });
  const read = useFormState(signup, (state) => state[reads]);
  return (
    <OwnerProvider owner={signup}>
      <form {...signup.parts.root}>
        <Email />
        <p {...signup.parts.error}>{String(read ?? '')}</p>
        <button type="submit">Send</button>
      </form>
    </OwnerProvider>
  );
}

const find = async <T extends HTMLElement>(
  container: HTMLElement,
  selector: string,
): Promise<T> => {
  await expect.poll(() => container.querySelector(selector)).not.toBeNull();
  return container.querySelector<T>(selector)!;
};

it('submits on each press while the component renders for isSubmitting', async () => {
  const handleSubmit = vi.fn();
  const container = mount(
    <SignUp reads="isSubmitting" handleSubmit={handleSubmit} />,
  );
  const send = await find(container, 'button');
  for (let press = 1; press <= 4; press++) {
    await pointer.click(send);
    await expect.poll(() => handleSubmit.mock.calls.length).toBe(press);
  }
  expect(handleSubmit.mock.calls[0]![0]).toEqual({ email: 'ann@example.com' });
});

it('submits on each press after the last one failed', async () => {
  const handleSubmit = vi.fn(() => {
    throw new Error('Try again');
  });
  const container = mount(
    <SignUp reads="submitError" handleSubmit={handleSubmit} />,
  );
  const send = await find(container, 'button');
  for (let press = 1; press <= 4; press++) {
    await pointer.click(send);
    await expect.poll(() => handleSubmit.mock.calls.length).toBe(press);
    await expect.poll(() => container.textContent).toContain('Try again');
  }
});

it('keeps an error and a typed value when it renders with the same defaults', async () => {
  const container = mount(
    <SignUp reads="isSubmitting" handleSubmit={vi.fn()} />,
  );
  const input = await find<HTMLInputElement>(container, 'input');
  await pointer.click(input);
  await keyboard.press('End');
  await keyboard.press('!');
  const value = input.value;
  root!.render(<SignUp reads="isSubmitting" handleSubmit={vi.fn()} />);
  await expect.poll(() => renders).toBeGreaterThan(1);
  expect(input.value).toBe(value);
  // The render cost no other: nothing in the form changed.
  const before = renders;
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(renders).toBe(before);
});

it('says in development why an object made on each render drops the submit', async () => {
  class Money {
    constructor(readonly amount: number) {}
  }
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const handleSubmit = vi.fn();
  const container = mount(
    <SignUp
      reads="isSubmitting"
      handleSubmit={handleSubmit}
      more={() => ({ price: new Money(5) })}
    />,
  );
  await pointer.click(await find(container, 'button'));
  await expect
    .poll(() => warn.mock.calls.flat().join(' '))
    .toContain('defaultValues changed while a submit was checking');
  expect(handleSubmit).not.toHaveBeenCalled();
});
