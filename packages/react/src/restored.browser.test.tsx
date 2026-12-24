/**
 * What the browser puts back after Back, once React has hydrated the page
 * already (#583): Chromium does it between `load` and `pageshow`, with no
 * event. The page here says that it is still loading, as in
 * `packages/elements/src/restored.browser.test.ts`, which covers the fields.
 */

import { StrictMode, act, useState } from 'react';
import type { ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { countStarts, hydrated } from './hydration.fixture';
import { OwnerProvider } from './owner';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Hydrates `app` in a page still loading; `restore` ends the loading. */
async function hydrateEarly(app: ReactElement) {
  const page = countStarts(app);
  const loading = vi
    .spyOn(document, 'readyState', 'get')
    .mockReturnValue('loading');
  const container = document.createElement('main');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  root = hydrateRoot(container, page);
  await hydrated(page);
  await settle();
  return {
    inputs: [...container.querySelectorAll('input')],
    async restore(write: () => void) {
      loading.mockRestore();
      write();
      window.dispatchEvent(new Event('pageshow'));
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
  readonly name?: string;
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

function Terms() {
  const { parts } = useCheckbox({ name: 'terms' });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>I agree</span>
    </label>
  );
}

/**
 * A real Back, to a page as a server sends it. Firefox puts the values back
 * before the page's first script (measured on CI, #585), so hydration finds
 * them, as text typed early (#518). Chromium does it by `pageshow`, after it.
 * Playwright's WebKit does it not at all, at least in an iframe.
 */
it('after a real Back, fields report and send what their controls show', async () => {
  const onName = vi.fn();
  const page = (
    <>
      <Name name="name" onValueChange={onName} />
      <Terms />
    </>
  );
  const holder = window as {
    hydratePage?: (page: Document) => void;
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };
  // `act` hydrates at once, inside the page's script. Otherwise the page may
  // load first, and Chromium's values would be there already.
  holder.hydratePage = (doc) => {
    holder.IS_REACT_ACT_ENVIRONMENT = true;
    act(() => {
      root = hydrateRoot(doc.querySelector('form')!, page);
    });
    delete holder.IS_REACT_ACT_ENVIRONMENT;
  };
  const address = (html: string) =>
    URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const frame = document.createElement('iframe');
  const load = async (go: () => void) => {
    const loaded = new Promise((resolve) =>
      frame.addEventListener('load', resolve, { once: true }),
    );
    go();
    await loaded;
    // `pageshow` comes after `load`.
    await settle();
  };
  await load(() => {
    frame.src = address(
      `<!doctype html><form>${renderToString(page)}</form>` +
        '<script>parent.hydratePage(document)</script>',
    );
    document.body.append(frame);
  });
  const controls = () => {
    const form = frame.contentDocument!.querySelector('form')!;
    const [name, terms] = form.querySelectorAll('input');
    return { form, name: name!, terms: terms! };
  };
  const before = controls();
  before.name.focus();
  before.form.ownerDocument.execCommand('insertText', false, 'hello');
  before.terms.click();
  expect(onName).toHaveBeenLastCalledWith('hello', expect.anything());
  onName.mockClear();
  await load(() => {
    frame.contentWindow!.location.href = address('<!doctype html><p>Next</p>');
  });
  await load(() => frame.contentWindow!.history.back());
  delete holder.hydratePage;
  const { form, name, terms } = controls();
  if (server.browser !== 'webkit') {
    expect([name.value, terms.checked]).toEqual(['hello', true]);
    expect(onName).toHaveBeenCalledOnce();
    expect(onName.mock.calls[0]![0]).toBe('hello');
  }
  const data = new FormData(form);
  expect(data.get('name')).toBe(name.value);
  expect(data.has('terms')).toBe(terms.checked);
  // The checkbox holds what it shows: the root carries its state.
  expect(terms.closest('label')!.hasAttribute('data-selected')).toBe(
    terms.checked,
  );
});
