/**
 * The focus state of one control follows where focus is, not only the events
 * it hears (#691): an element that the page moves by hand sends no `focusout`
 * in Firefox and WebKit, and a listener that comes first can move focus on
 * before the control hears of it.
 */

import { releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useButton } from './button';
import { useCheckbox } from './checkbox';
import type { FormHandle } from './form';
import { useForm } from './form';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const onFocusChange = vi.fn<(isFocused: boolean) => void>();
const told = () => onFocusChange.mock.calls.map(([isFocused]) => isFocused);

function Name({ validate }: { readonly validate?: () => string }) {
  const { parts } = useTextField({
    name: 'name',
    onFocusChange,
    ...(validate ? { validate } : {}),
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Name</label>
      <input {...parts.input} />
    </div>
  );
}
function News() {
  const { parts } = useCheckbox({ onFocusChange });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>News</span>
    </label>
  );
}
function Save() {
  const { parts } = useButton({ onFocusChange });
  return <button {...parts.root}>Save</button>;
}

const CONTROLS = [
  ['a text field', Name, 'input'],
  ['a checkbox', News, 'input'],
  ['a button', Save, 'button'],
] as const;

/** The control in a wrapper, with a place to move it to, and another button. */
function show(app: React.ReactElement, selector: string) {
  onFocusChange.mockClear();
  document.body.innerHTML = '<main></main><button id="other">Other</button>';
  root = createRoot(document.querySelector('main')!);
  // The place is in the app: outside of it, React hears nothing.
  flushSync(() =>
    root!.render(
      <>
        {app}
        <section />
      </>,
    ),
  );
  const control = document.querySelector<HTMLElement>(`main ${selector}`)!;
  return {
    control,
    place: document.querySelector('section')!,
    other: document.querySelector<HTMLElement>('#other')!,
    isMarked: () => document.querySelector('main [data-focused]') !== null,
  };
}

describe.each(CONTROLS)('%s', (_name, Control, selector) => {
  it('that the page moves by hand says that focus left, at the latest as it goes elsewhere', async () => {
    const { control, place, other, isMarked } = show(<Control />, selector);
    control.focus();
    await settle();
    expect(told()).toEqual([true]);
    const home = control.parentElement!;
    place.append(control);
    await settle();
    other.focus();
    await settle();
    expect(told()).toEqual([true, false]);
    expect(isMarked()).toBe(false);
    // And it hears of the next time.
    control.focus();
    await settle();
    expect(told()).toEqual([true, false, true]);
    home.append(control);
  });

  it('whose focus a listener sends on at once has none', async () => {
    const { control, other, isMarked } = show(<Control />, selector);
    const sendOn = () => other.focus();
    document.addEventListener('focusin', sendOn, { once: true, capture: true });
    control.focus();
    await settle();
    expect(document.activeElement).toBe(other);
    expect(told().at(-1) ?? false).toBe(false);
    expect(isMarked()).toBe(false);
  });

  it('that a listener gives focus back to has it', async () => {
    const { control, other, isMarked } = show(<Control />, selector);
    control.focus();
    await settle();
    const giveBack = () => control.focus();
    document.addEventListener('focusout', giveBack, {
      once: true,
      capture: true,
    });
    other.focus();
    await settle();
    // Where the browser lets it: focus can go on to the other all the same.
    const isBack = document.activeElement === control;
    expect(told().at(-1)).toBe(isBack);
    expect(isMarked()).toBe(isBack);
  });
});

it('a field moved by hand is checked as on a blur, once focus is elsewhere', async () => {
  let form!: FormHandle;
  function Page() {
    form = useForm();
    return (
      <OwnerProvider owner={form}>
        <form {...form.parts.root}>
          <Name validate={() => 'No'} />
        </form>
      </OwnerProvider>
    );
  }
  const { control, place, other } = show(<Page />, 'input');
  control.focus();
  document.execCommand('insertText', false, 'Ann');
  await settle();
  const home = control.parentElement!;
  place.append(control);
  other.focus();
  await settle();
  expect(form.instance.getState().fields.name!.errors).toEqual(['No']);
  home.append(control);
});
