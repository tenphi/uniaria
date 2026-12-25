/**
 * Form in React, written as its docs page does: `defaultValues` inline, so
 * they are a new object on every render, and the component renders for what
 * it reads while the form submits (#587). The conformance suite passes its
 * props once; these pass them anew each time.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useCommandPalette } from './command-palette';
import { useDialog } from './dialog';
import { useField, useFieldState } from './field';
import { useForm, useFormState } from './form';
import { mergeProps } from './merge-props';
import { OwnerProvider } from './owner';
import { useTagField } from './tag-field';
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

function Email({ hasAutofocus = false }: { readonly hasAutofocus?: boolean }) {
  const field = useTextField({ name: 'email', isRequired: true });
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Email</label>
      <input
        {...field.parts.input}
        {...(hasAutofocus ? { 'data-autofocus': '' } : {})}
      />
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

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

// A dialog that opens passes focus over its fields, and leaves the field the
// person was in (#588).
interface Opened {
  open(): void;
  values(): unknown;
  field(name: string): { isTouched: boolean; status: string } | undefined;
}

function Team({
  onReady,
  hasAutofocus = false,
}: {
  readonly onReady: (opened: Opened) => void;
  readonly hasAutofocus?: boolean;
}) {
  const team = useForm({});
  const dialog = useDialog({});
  const palette = useCommandPalette({
    items: [{ key: 'new', textValue: 'New file' }],
    shortcut: 'ctrl+k',
  });
  onReady({
    open: () => dialog.actions.open(),
    values: () => team.instance.getState().values,
    field: (name) => team.instance.getState().fields[name],
  });
  return (
    <OwnerProvider owner={team}>
      <form {...team.parts.root}>
        <People />
        <dialog {...dialog.parts.root} aria-label="Invite">
          <Email hasAutofocus={hasAutofocus} />
          <button type="button">Done</button>
        </dialog>
      </form>
      <dialog {...palette.parts.root} aria-label="Commands">
        <input {...palette.parts.input} aria-label="Search" />
        <div {...palette.parts.list} aria-label="Commands">
          <div {...palette.getItemProps('item', 'new')}>New file</div>
        </div>
      </dialog>
    </OwnerProvider>
  );
}

function People({
  hasAutofocus = false,
  isRequired = false,
}: {
  readonly hasAutofocus?: boolean;
  readonly isRequired?: boolean;
}) {
  const field = useTagField({
    name: 'people',
    isRequired,
    validationTrigger: 'blur',
    allowsCustomValue: true,
    shouldCommitOnBlur: true,
  });
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>People</label>
      <input
        {...field.parts.input}
        id="people"
        {...(hasAutofocus ? { 'data-autofocus': '' } : {})}
      />
    </div>
  );
}

async function team(hasAutofocus = false) {
  let opened!: Opened;
  const container = mount(
    <Team hasAutofocus={hasAutofocus} onReady={(next) => (opened = next)} />,
  );
  const people = await find<HTMLInputElement>(container, '#people');
  const email = await find<HTMLInputElement>(
    container,
    'dialog [data-element="Input"]',
  );
  return { opened: () => opened, people, email };
}

it.each([
  ['a dialog the page opens', false],
  ['a palette its shortcut opens', true],
])(
  'commits and checks the field the person was in, for %s',
  async (_, isPalette) => {
    const { opened, people } = await team();
    await pointer.click(people);
    for (const key of 'ada') await keyboard.press(key);
    if (isPalette) {
      await keyboard.down('Control');
      await keyboard.press('k');
      await keyboard.up('Control');
    } else opened().open();
    await expect.poll(() => document.activeElement).not.toBe(people);
    expect(opened().values()).toMatchObject({ people: ['ada'] });
    expect(opened().field('people')?.isTouched).toBe(true);
    expect(people.value).toBe('');
  },
);

it('checks no field focus passes, and one it stops at only once it is left', async () => {
  const passed = await team();
  passed.opened().open();
  await expect.poll(() => document.activeElement?.localName).toBe('dialog');
  expect(passed.opened().field('email')?.isTouched).toBe(false);
  root!.unmount();
  document.body.replaceChildren();

  const kept = await team(true);
  kept.opened().open();
  await expect.poll(() => document.activeElement).toBe(kept.email);
  expect(kept.opened().field('email')?.isTouched).toBe(false);
  await keyboard.press('Tab');
  await expect.poll(() => kept.opened().field('email')?.status).toBe('invalid');
});

it.each([
  ['with autofocus', true, false],
  ['with autofocus in StrictMode', true, true],
  ['focused by an effect', false, false],
  ['focused by an effect in StrictMode', false, true],
])(
  'checks no control that another one takes the place and focus of, %s',
  async (_, hasAutofocus, isStrict) => {
    const asked: unknown[] = [];
    const validate = (value: unknown) => {
      asked.push(value);
      return 'Unknown';
    };
    let show!: (kind: 'text' | 'email') => void;
    function Contact() {
      const [kind, setKind] = useState<'text' | 'email'>('text');
      show = (next) => flushSync(() => setKind(next));
      const field = useField({ name: 'contact', validate });
      const ref = useRef<HTMLInputElement>(null);
      useLayoutEffect(() => {
        if (!hasAutofocus) ref.current?.focus();
      }, [kind]);
      return (
        <>
          <label {...field.parts.label}>Contact</label>
          <input
            key={kind}
            {...mergeProps(field.parts.control, { ref })}
            type={kind}
            autoFocus={hasAutofocus}
          />
        </>
      );
    }
    function Page() {
      const team = useForm({ validationTrigger: 'blur' });
      return (
        <OwnerProvider owner={team}>
          <form {...team.parts.root}>
            <Contact />
            <button type="submit">Send</button>
          </form>
        </OwnerProvider>
      );
    }
    const container = mount(
      isStrict ? (
        <StrictMode>
          <Page />
        </StrictMode>
      ) : (
        <Page />
      ),
    );
    const text = await find<HTMLInputElement>(container, 'input');
    await expect.poll(() => document.activeElement).toBe(text);
    show('email');
    const email = await find<HTMLInputElement>(container, 'input');
    expect(email).not.toBe(text);
    expect(document.activeElement).toBe(email);
    await settle();
    expect(asked).toEqual([]);
    expect(email.getAttribute('aria-invalid')).not.toBe('true');

    // Left once, and checked once.
    await keyboard.press('Tab');
    await expect.poll(() => email.getAttribute('aria-invalid')).toBe('true');
    await settle();
    expect(asked).toHaveLength(1);
  },
);

it('checks no field as it renders with a ref made anew', async () => {
  const validate = vi.fn((value: unknown) =>
    String(value).length < 5 ? 'Too short' : undefined,
  );
  function Contact() {
    const field = useField({ name: 'contact', validate });
    const own = useRef<HTMLElement | null>(null);
    const value = useFieldState(field, (state) => state.value);
    return (
      <>
        <label {...field.parts.label}>Contact {String(value ?? '')}</label>
        <input
          {...mergeProps(field.parts.control, {
            ref: (element: HTMLElement | null) => {
              own.current = element;
            },
          })}
        />
      </>
    );
  }
  function Page() {
    const team = useForm({ validationTrigger: 'blur' });
    return (
      <OwnerProvider owner={team}>
        <form {...team.parts.root}>
          <Contact />
          <button type="submit">Send</button>
        </form>
      </OwnerProvider>
    );
  }
  const container = mount(<Page />);
  const input = await find<HTMLInputElement>(container, 'input');
  await pointer.click(input);
  for (const key of 'abc') await keyboard.press(key);
  await expect
    .poll(() => container.querySelector('label')?.textContent)
    .toBe('Contact abc');
  await settle();
  expect(validate).not.toHaveBeenCalled();
  await keyboard.press('Tab');
  await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
});

it('leaves the field a dialog gave its first focus when a second one opens over it', async () => {
  let opened!: Opened;
  function Stacked() {
    const team = useForm({});
    const first = useDialog({});
    const second = useDialog({});
    let isFirstOpen = false;
    opened = {
      open: () => {
        (isFirstOpen ? second : first).actions.open();
        isFirstOpen = true;
      },
      values: () => team.instance.getState().values,
      field: (name) => team.instance.getState().fields[name],
    };
    return (
      <OwnerProvider owner={team}>
        <form {...team.parts.root}>
          <dialog {...first.parts.root} aria-label="Invite">
            <People hasAutofocus isRequired />
          </dialog>
          <dialog {...second.parts.root} aria-label="Session">
            <button type="button">Stay</button>
          </dialog>
        </form>
      </OwnerProvider>
    );
  }
  for (const text of ['ada', '']) {
    const container = mount(<Stacked />);
    const people = await find<HTMLInputElement>(container, '#people');
    opened.open();
    await expect.poll(() => document.activeElement).toBe(people);
    for (const key of text) await keyboard.press(key);
    opened.open();
    await expect.poll(() => document.activeElement).not.toBe(people);
    await expect
      .poll(() => opened.field('people')?.status)
      .toBe(text ? 'valid' : 'invalid');
    expect(opened.values()).toEqual(text ? { people: ['ada'] } : {});
    root!.unmount();
    document.body.replaceChildren();
  }
});

// Typed over an error, a value that is too short yet is held back; one that is
// long enough is checked again, whatever the trigger (#590).
it.each(['blur', 'submit'] as const)(
  'checks what was too short as soon as it is long enough, with the %s trigger',
  async (validationTrigger) => {
    const asked: unknown[] = [];
    let status!: () => { status: string; errors: readonly unknown[] };
    function Code() {
      const form = useForm({ validationTrigger, defaultValues: { code: '' } });
      status = () => form.instance.getState().fields.code!;
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <CodeField asked={asked} />
            <button type="button" id="next">
              Next
            </button>
          </form>
        </OwnerProvider>
      );
    }
    const type = async (text: string) => {
      for (const key of text) await keyboard.press(key);
    };
    const container = mount(<Code />);
    const input = await find<HTMLInputElement>(container, 'input');
    input.form!.requestSubmit();
    await expect.poll(() => status().status).toBe('invalid');
    input.focus();

    await type('abc');
    expect(status()).toMatchObject({ status: 'unvalidated', errors: [] });
    expect(asked).toEqual([]);
    // Long enough and wrong.
    await type('d');
    await expect.poll(() => status().errors).toEqual(['digits only']);
    await type('e');
    await expect.poll(() => asked).toEqual(['abcd', 'abcde']);
    expect(status().errors).toEqual(['digits only']);

    // Short again: cleared, and long enough and right is right.
    input.select();
    asked.length = 0;
    await type('123');
    expect(status()).toMatchObject({ status: 'unvalidated', errors: [] });
    await type('4');
    await expect.poll(() => status().status).toBe('valid');
    expect(asked).toEqual(['1234']);

    // Wrong, then short, then left.
    input.select();
    await type('ab');
    input.form!.requestSubmit();
    await expect.poll(() => status().status).toBe('invalid');
    input.select();
    await type('abcd');
    await expect.poll(() => status().errors).toEqual(['digits only']);
    input.select();
    await type('ab');
    expect(status()).toMatchObject({ status: 'unvalidated', errors: [] });
    await pointer.click(container.querySelector('#next')!);
    await expect.poll(() => status().status).toBe('invalid');
    expect(status().errors).not.toEqual(['digits only']);
  },
);

function CodeField({ asked }: { readonly asked: unknown[] }) {
  const field = useTextField({
    name: 'code',
    isRequired: true,
    validate: (value: unknown) => {
      asked.push(value);
      return /^[0-9]+$/.test(String(value)) ? null : 'digits only';
    },
  });
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Code</label>
      <input {...field.parts.input} minLength={4} />
    </div>
  );
}
