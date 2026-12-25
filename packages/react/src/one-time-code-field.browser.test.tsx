/**
 * OneTimeCodeField in React before and as the page becomes interactive (spec,
 * Server HTML): the input lies over the slots with its text in sight, and what
 * the consumer set on it stays.
 */

import { act } from 'react';
import type { CSSProperties } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useForm } from './form';
import { useOneTimeCodeField } from './one-time-code-field';
import { OwnerProvider } from './owner';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const SLOTS = ['0', '1', '2', '3', '4', '5'];

const completed: string[] = [];

function Code({
  style,
  hint,
  inputKey,
}: {
  style?: CSSProperties;
  hint?: string;
  inputKey?: string;
}) {
  const code = useOneTimeCodeField({
    defaultValue: '482',
    onValueComplete: (value) => completed.push(value),
  });
  const input = code.parts.input as { style?: CSSProperties };
  return (
    <div {...code.parts.root} style={{ color: 'rgb(200, 200, 200)' }}>
      <label {...code.parts.label}>Code</label>
      <div
        {...code.parts.wrapper}
        style={{ position: 'relative', width: 240, height: 40 }}
      >
        {SLOTS.map((key) => (
          <span key={key} {...code.getItemProps('slot', key)} />
        ))}
        <input
          key={inputKey}
          {...code.parts.input}
          {...(hint === undefined ? {} : { autoComplete: hint })}
          {...(style ? { style: { ...input.style, ...style } } : {})}
        />
      </div>
    </div>
  );
}

let root: Root | undefined;
let container: HTMLElement;

function serve(node: React.ReactNode): HTMLInputElement {
  container = document.createElement('div');
  container.innerHTML = renderToString(node);
  document.body.append(container);
  return container.querySelector('input')!;
}

afterEach(() => {
  root?.unmount();
  root = undefined;
  container.remove();
  vi.restoreAllMocks();
});

describe('server HTML', () => {
  it('has the input over the slots, with its text and the hints', () => {
    const input = serve(<Code />);
    const style = getComputedStyle(input);
    expect(input.value).toBe('482');
    expect(style.color).toBe('rgb(200, 200, 200)');
    expect(input.getBoundingClientRect().width).toBe(240);
    expect(input.getBoundingClientRect().height).toBe(40);
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocapitalize')).toBe('none');
    expect(input.parentElement!.getAttribute('dir')).toBe('ltr');
  });

  it('hides the text once live, and keeps a shorthand of the page', async () => {
    const error = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    const node = (padding: number) => (
      <Code style={{ padding, border: '1px solid red' }} hint="off" />
    );
    const input = serve(node(8));
    await act(async () => {
      root = hydrateRoot(container, node(8));
    });
    for (const padding of [8, 12]) {
      await act(async () => root!.render(node(padding)));
      expect(getComputedStyle(input).color).toBe('rgba(0, 0, 0, 0)');
      expect(input.style.padding).toBe(`${padding}px`);
      expect(input.style.borderTopWidth).toBe('1px');
      expect(input.getAttribute('autocomplete')).toBe('off');
    }
    const slot = container.querySelector('[data-element="Slot"]')!;
    expect(slot.textContent).toBe('4');
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps a padding of the page on another input too', async () => {
    const error = vi.spyOn(console, 'error');
    const node = (key: string) => (
      <Code inputKey={key} style={{ paddingLeft: 8 }} />
    );
    let input = serve(node('a'));
    await act(async () => {
      root = hydrateRoot(container, node('a'));
    });
    for (const key of ['a', 'b', 'b', 'b']) {
      await act(async () => root!.render(node(key)));
      input = container.querySelector('input')!;
      const { paddingLeft, paddingRight, maskImage } = getComputedStyle(input);
      expect([paddingLeft, paddingRight]).toEqual(['8px', '0px']);
      expect(maskImage).toContain('linear-gradient');
      expect(input.style.position).toBe('absolute');
    }
    expect(error).not.toHaveBeenCalled();
  });

  it('reports no code with the next key that was full before', async () => {
    completed.length = 0;
    const input = serve(<Code />);
    input.value = '482915';
    await act(async () => {
      root = hydrateRoot(container, <Code />);
    });
    input.focus();
    input.select();
    document.execCommand('insertText', false, '7');
    const slot = container.querySelector('[data-element="Slot"]')!;
    await expect.poll(() => slot.textContent).toBe('7');
    expect(completed).toEqual([]);
  });
});

describe('submitting by itself', () => {
  const calls: unknown[] = [];

  function Field() {
    const code = useOneTimeCodeField({
      name: 'code',
      shouldSubmitOnComplete: true,
    });
    return (
      <div {...code.parts.root}>
        <div {...code.parts.wrapper}>
          {SLOTS.map((key) => (
            <span key={key} {...code.getItemProps('slot', key)} />
          ))}
          <input {...code.parts.input} />
        </div>
      </div>
    );
  }

  /** The field finds its form by the `form` attribute, written after mount. */
  function Page() {
    const form = useForm({
      handleSubmit: (values) => {
        calls.push(values.code);
      },
    });
    return (
      <>
        <form {...form.parts.root} noValidate>
          <button>Send</button>
        </form>
        <OwnerProvider owner={form}>
          <Field />
        </OwnerProvider>
      </>
    );
  }

  it('sends no code twice through a Form before it in the page', async () => {
    calls.length = 0;
    const input = serve(<Page />);
    await act(async () => {
      root = hydrateRoot(container, <Page />);
    });
    input.focus();
    for (const code of ['111111', '222222', '111111']) {
      await act(async () => {
        input.select();
        document.execCommand('insertText', false, code);
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
    }
    expect(calls).toEqual(['111111', '222222']);
  });
});
