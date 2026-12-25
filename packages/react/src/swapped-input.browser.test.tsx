/**
 * A field in a form whose focused input is another element from one render
 * to the next, or gets a callback `ref` made anew each time, is not left
 * (#607, 18): nothing checks it while the person still types.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useCheckbox } from './checkbox';
import { useForm } from './form';
import { mergeProps } from './merge-props';
import { useNumberField } from './number-field';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

interface InputProps {
  readonly round: number;
  readonly isSwapped: boolean;
}

/** What the input adds: another key, or a ref of this render. */
const added = ({ round, isSwapped }: InputProps): ComponentProps<'input'> =>
  isSwapped
    ? { autoFocus: round > 0 }
    : { ref: (element: Element | null) => void element };

function Text(props: InputProps) {
  const { parts } = useTextField({ name: 'field', isRequired: true });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Text</label>
      <input
        key={props.isSwapped ? props.round : 0}
        {...(mergeProps(parts.input, added(props)) as object)}
        id="input"
      />
    </div>
  );
}

function Count(props: InputProps) {
  const { parts } = useNumberField({ name: 'field', isRequired: true });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Count</label>
      <input
        key={props.isSwapped ? props.round : 0}
        {...(mergeProps(parts.input, added(props)) as object)}
        id="input"
      />
    </div>
  );
}

function Check(props: InputProps) {
  const { parts } = useCheckbox({
    name: 'field',
    isRequired: true,
    validationTrigger: 'blur',
  });
  return (
    <label {...parts.root}>
      <input
        key={props.isSwapped ? props.round : 0}
        {...(mergeProps(parts.input, added(props)) as object)}
        id="input"
      />
      <span {...parts.label}>Agree</span>
    </label>
  );
}

const find = <T extends HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it.each(
  (
    [
      ['a TextField', Text],
      ['a NumberField', Count],
      ['a Checkbox', Check],
    ] as const
  ).flatMap(([name, Field]) => [
    [name, 'another input that takes focus', Field, true] as const,
    [name, 'a new ref on each render', Field, false] as const,
  ]),
)(
  '%s with %s is not left, and is once focus goes',
  async (_, _how, Field, isSwapped) => {
    let next!: () => void;
    let field!: () => { isTouched: boolean; status: string } | undefined;
    function App(): ReactNode {
      const [round, setRound] = useState(0);
      next = () => flushSync(() => setRound((last) => last + 1));
      const form = useForm({ validationTrigger: 'blur' });
      field = () => form.instance.getState().fields.field;
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <Field round={round} isSwapped={isSwapped} />
            <button type="button" id="other">
              Other
            </button>
          </form>
        </OwnerProvider>
      );
    }
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    root.render(<App />);
    await expect.poll(() => find('input')).not.toBeNull();
    await pause(50);
    find('input').focus();
    await pause(20);
    for (let round = 0; round < 2; round++) {
      const before = find('input');
      next();
      await pause(50);
      expect(find('input') !== before).toBe(isSwapped);
      expect(document.activeElement).toBe(find('input'));
      expect(field()).toMatchObject({
        isTouched: false,
        status: 'unvalidated',
      });
      expect(find('input').hasAttribute('data-focused')).toBe(true);
    }
    await keyboard.press('Shift');
    await pointer.click(find('other'));
    find('other').focus();
    await expect.poll(() => field()?.status).toBe('invalid');
    expect(find('input').hasAttribute('data-focused')).toBe(false);
  },
);
