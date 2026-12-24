/**
 * What the browser puts back after Back, once React has hydrated the page
 * already (#583): Chromium does it between `load` and `pageshow`, with no
 * event. The page is an iframe held open while it loads, as in
 * `packages/elements/src/restored.browser.test.ts`, which covers the fields.
 */

import { StrictMode, useState } from 'react';
import type { ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { countStarts, hydrated } from './hydration.fixture';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Hydrates `app` in a page still loading; `restore` ends the loading. */
async function hydrateEarly(app: ReactElement) {
  const page = countStarts(app);
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><body><main>${renderToString(page)}</main>`);
  const container = doc.querySelector('main')!;
  root = hydrateRoot(container, page);
  await hydrated(page);
  await settle();
  return {
    inputs: [...container.querySelectorAll('input')],
    async restore(write: () => void) {
      frame.contentWindow!.addEventListener('load', write, { once: true });
      doc.close();
      await vi.waitFor(() => expect(doc.readyState).toBe('complete'));
      await settle();
    },
  };
}

function Channel({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}

function Channels({
  onChange,
}: {
  readonly onChange: (value: readonly string[]) => void;
}) {
  const [value, setValue] = useState<readonly string[]>([]);
  const group = useCheckboxGroup({
    value,
    onValueChange: (next) => {
      onChange(next);
      setValue(next);
    },
  });
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Channels</span>
        <Channel value="mail" />
        <Channel value="sms" />
      </div>
    </OwnerProvider>
  );
}

function Name(props: {
  readonly value?: string;
  readonly onValueChange?: (value: string) => void;
}) {
  const { parts } = useTextField(props);
  return (
    <div {...parts.root}>
      <label {...parts.label}>Name</label>
      <input {...parts.input} />
    </div>
  );
}

it('a controlled group gets every checkbox in one change', async () => {
  const onChange = vi.fn();
  const page = await hydrateEarly(
    <StrictMode>
      <Channels onChange={onChange} />
    </StrictMode>,
  );
  await page.restore(() => {
    for (const input of page.inputs) input.checked = true;
  });
  expect(page.inputs.map((input) => input.checked)).toEqual([true, true]);
  expect(onChange.mock.calls).toEqual([[['mail', 'sms']]]);
});

it('a text field takes the text, and reports it once', async () => {
  const onValueChange = vi.fn();
  const page = await hydrateEarly(<Name onValueChange={onValueChange} />);
  await page.restore(() => (page.inputs[0]!.value = 'hello'));
  expect(page.inputs[0]!.value).toBe('hello');
  expect(onValueChange).toHaveBeenCalledOnce();
  const [text, details] = onValueChange.mock.calls[0]!;
  expect(text).toBe('hello');
  expect(details.reason).toBe('input');
  expect(details.event).toBeUndefined();
});

it('a text its owner refuses goes back', async () => {
  const onValueChange = vi.fn();
  const page = await hydrateEarly(
    <Name value="Ann" onValueChange={onValueChange} />,
  );
  await page.restore(() => (page.inputs[0]!.value = 'hello'));
  expect(onValueChange).toHaveBeenCalledOnce();
  expect(page.inputs[0]!.value).toBe('Ann');
});

it('a callback that throws leaves the other fields alone', async () => {
  const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener('error', onError);
  const onValueChange = vi.fn();
  const page = await hydrateEarly(
    <>
      <Name
        onValueChange={() => {
          throw new Error('a consumer threw');
        }}
      />
      <Name onValueChange={onValueChange} />
    </>,
  );
  await page.restore(() => {
    for (const input of page.inputs) input.value = 'hello';
  });
  window.removeEventListener('error', onError);
  expect(onValueChange).toHaveBeenCalledOnce();
  expect(onError).toHaveBeenCalledOnce();
});
