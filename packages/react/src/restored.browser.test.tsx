/**
 * What the browser puts back after Back, once React has hydrated the page
 * already (#583): Chromium does it right after `DOMContentLoaded`, with no
 * event. `packages/elements/src/restored.browser.test.ts` covers the fields.
 */

import { Activity, StrictMode, useLayoutEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';

import { comeBack, goBackTo } from '../../core/src/dom/restored.fixture';
import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import type { FormHandle } from './form';
import { useForm } from './form';
import { countStarts, hydrated } from './hydration.fixture';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';
import { useTextField } from './text-field';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Hydrates `app` in a page after Back; `restore` puts its values back. */
async function hydrateEarly(app: ReactElement) {
  const page = countStarts(app);
  const restore = comeBack();
  const container = document.createElement('main');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  root = hydrateRoot(container, page);
  await hydrated(page);
  await settle();
  return {
    inputs: [...container.querySelectorAll('input')],
    restore,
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
  isRequired = false,
}: {
  readonly onChange: (value: readonly string[]) => void;
  readonly isRequired?: boolean;
}) {
  const [value, setValue] = useState<readonly string[]>([]);
  const group = useCheckboxGroup({
    value,
    isRequired,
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

it.each(['a hover', 'focus', 'a render'])(
  '%s just after the values came back loses no tick',
  async (what) => {
    const onChange = vi.fn();
    let renderAgain!: () => void;
    function Page() {
      const [count, setCount] = useState(0);
      renderAgain = () => setCount(count + 1);
      return <Channels key="same" onChange={onChange} isRequired={count > 0} />;
    }
    const page = await hydrateEarly(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    const [first] = page.inputs;
    await page.restore(
      () => {
        for (const input of page.inputs) input.checked = true;
      },
      () => {
        if (what === 'focus') first!.focus();
        else if (what === 'a render') flushSync(renderAgain);
        else {
          first!.closest('label')!.dispatchEvent(
            new PointerEvent('pointerover', {
              bubbles: true,
              pointerType: 'mouse',
            }),
          );
        }
      },
    );
    expect(page.inputs.map((input) => input.checked)).toEqual([true, true]);
    expect(onChange.mock.calls).toEqual([[['mail', 'sms']]]);
  },
);

it('ticks that the owner of a group refuses go back', async () => {
  function Fixed() {
    const group = useCheckboxGroup({ value: ['mail'] });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <Channel value="mail" />
          <Channel value="sms" />
        </div>
      </OwnerProvider>
    );
  }
  const page = await hydrateEarly(<Fixed />);
  await page.restore(() => {
    page.inputs[0]!.checked = false;
    page.inputs[1]!.checked = true;
  });
  expect(page.inputs.map((input) => input.checked)).toEqual([true, false]);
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

it('a reset while the field is hidden wins over the text that came back', async () => {
  const onValueChange = vi.fn();
  let show!: (isShown: boolean) => void;
  function Page() {
    const [isShown, setShown] = useState(true);
    show = (next) => flushSync(() => setShown(next));
    return (
      <form>
        <Activity mode={isShown ? 'visible' : 'hidden'}>
          <Name onValueChange={onValueChange} />
        </Activity>
      </form>
    );
  }
  const page = await hydrateEarly(<Page />);
  const [input] = page.inputs;
  await page.restore(
    () => (input!.value = 'hello'),
    () => {
      show(false);
      input!.form!.reset();
      show(true);
    },
  );
  expect(input!.value).toBe('');
  expect(onValueChange).not.toHaveBeenCalled();
});

it('a value that the app sets while the field is hidden wins over the text that came back', async () => {
  const onValueChange = vi.fn();
  let show!: (isShown: boolean) => void;
  let setCity!: (city: string) => void;
  function City() {
    const [city, set] = useState('');
    setCity = set;
    return (
      <Name
        value={city}
        onValueChange={(next) => {
          onValueChange(next);
          set(next);
        }}
      />
    );
  }
  function Tab({ children }: { readonly children: ReactElement }) {
    const [isShown, setShown] = useState(true);
    show = (next) => flushSync(() => setShown(next));
    return (
      <Activity mode={isShown ? 'visible' : 'hidden'}>{children}</Activity>
    );
  }
  const page = await hydrateEarly(
    <Tab>
      <City />
    </Tab>,
  );
  const [input] = page.inputs;
  await page.restore(
    () => (input!.value = 'Rome'),
    () => show(false),
  );
  setCity('Paris');
  await settle();
  show(true);
  await settle();
  expect(input!.value).toBe('Paris');
  expect(onValueChange).not.toHaveBeenCalled();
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

const FIELDS = ['first', 'last', 'city', 'email'] as const;
type Values = Record<(typeof FIELDS)[number], string>;

/** One state object for them all, written from the last render's. */
function Address({
  onChange,
  held = {},
}: {
  readonly onChange: (text: string) => void;
  readonly held?: { form?: Values };
}) {
  const [form, setForm] = useState<Values>({
    first: '',
    last: '',
    city: '',
    email: '',
  });
  held.form = form;
  return FIELDS.map((name) => (
    <Name
      key={name}
      name={name}
      value={form[name]}
      onValueChange={(value) => {
        onChange(`${name}=${value}`);
        setForm({ ...form, [name]: value });
      }}
    />
  ));
}

it('fields of one state object all come back, reported once each', async () => {
  const reports: string[] = [];
  const page = await hydrateEarly(
    <Address onChange={(text) => reports.push(text)} />,
  );
  await page.restore(() => {
    for (const input of page.inputs) input.value = `my ${input.name}`;
  });
  await settle();
  expect(page.inputs.map((input) => input.value)).toEqual(
    FIELDS.map((name) => `my ${name}`),
  );
  expect(reports).toEqual(FIELDS.map((name) => `${name}=my ${name}`));
});

it('an owner that refuses holds nobody up: all ask in one task', async () => {
  const order: string[] = [];
  function Page() {
    const [value, setValue] = useState('');
    return (
      <>
        <Name value="fixed" onValueChange={() => order.push('refused')} />
        <Name
          value={value}
          onValueChange={(next) => {
            order.push('asked');
            setValue(next);
          }}
        />
      </>
    );
  }
  const page = await hydrateEarly(<Page />);
  await page.restore(
    () => {
      for (const input of page.inputs) input.value = 'old';
    },
    // One task after another, from now on.
    () => {
      const tick = () => {
        order.push('task');
        if (order.length < 40) setTimeout(tick);
      };
      setTimeout(tick);
    },
  );
  expect(page.inputs.map((input) => input.value)).toEqual(['fixed', 'old']);
  const at = order.indexOf('refused');
  expect(order.slice(at, at + 2)).toEqual(['refused', 'asked']);
});

it.each([false, true])(
  'a field that another one wrote is waited for too (a callback throws: %s)',
  async (isThrowing) => {
    const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
    window.addEventListener('error', onError);
    let held = {};
    function Article() {
      const [form, setForm] = useState({ title: '', slug: '', city: '' });
      held = form;
      return (['title', 'slug', 'city'] as const).map((name) => (
        <Name
          key={name}
          value={form[name]}
          onValueChange={(value) => {
            const own = { ...form, [name]: value };
            setForm(name === 'title' ? { ...own, slug: 'made-up' } : own);
            if (isThrowing) throw new Error('a consumer threw');
          }}
        />
      ));
    }
    const page = await hydrateEarly(<Article />);
    await page.restore(() => {
      ['Title', 'own', 'City'].forEach((text, index) => {
        page.inputs[index]!.value = text;
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 350));
    window.removeEventListener('error', onError);
    expect(held).toEqual({ title: 'Title', slug: 'own', city: 'City' });
    expect(onError).toHaveBeenCalledTimes(isThrowing ? 3 : 0);
  },
);

it('a field with focus is waited for too, since its text is only a draft', async () => {
  const held: { form?: Values } = {};
  const page = await hydrateEarly(
    <Address onChange={() => undefined} held={held} />,
  );
  // As with `autofocus`, before the values are back.
  page.inputs[0]!.focus();
  await page.restore(() => {
    for (const input of page.inputs) input.value = `my ${input.name}`;
  });
  await settle();
  expect(held.form).toEqual({
    first: 'my first',
    last: 'my last',
    city: 'my city',
    email: 'my email',
  });
});

it('a text that its owner was asked for already holds nobody up', async () => {
  const onRefused = vi.fn();
  let took = Infinity;
  let start = 0;
  const page = await hydrateEarly(
    <>
      <Name value="fixed" onValueChange={onRefused} />
      <Name onValueChange={() => (took = performance.now() - start)} />
    </>,
  );
  const [first, last] = page.inputs;
  await page.restore(
    () => {
      first!.value = 'old';
      last!.value = 'old';
    },
    () => {
      // Typed just after the values came back: a draft now.
      first!.focus();
      first!.value = 'new';
      first!.dispatchEvent(new InputEvent('input', { bubbles: true }));
      start = performance.now();
    },
  );
  await settle();
  expect(onRefused.mock.calls.map(([value]) => value)).toEqual(['new']);
  expect(first!.value).toBe('new');
  expect(took).toBeLessThan(60);
});

it('a press on "select all" while the group waits stays', async () => {
  function All() {
    const { parts } = useCheckbox({ isParent: true });
    return (
      <label {...parts.root}>
        <input {...parts.input} />
        <span {...parts.label}>All</span>
      </label>
    );
  }
  function Topics() {
    const [value, setValue] = useState<readonly string[]>([]);
    const group = useCheckboxGroup({ value, onValueChange: setValue });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <All />
          <Channel value="x" />
          <Channel value="y" />
          <Channel value="z" />
        </div>
      </OwnerProvider>
    );
  }
  const page = await hydrateEarly(
    <>
      <Name value="fixed" />
      <Topics />
    </>,
  );
  const [first, all, x] = page.inputs;
  await page.restore(
    () => {
      first!.value = 'old';
      x!.checked = true;
    },
    () => setTimeout(() => all!.click(), 20),
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(page.inputs.slice(1).map((input) => input.checked)).toEqual([
    true,
    true,
    true,
    true,
  ]);
});

it('text typed inside a group leaves its ticks alone', async () => {
  function Topics() {
    const [value, setValue] = useState<readonly string[]>([]);
    const group = useCheckboxGroup({ value, onValueChange: setValue });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <Channel value="mail" />
          <Channel value="sms" />
          <Name />
        </div>
      </OwnerProvider>
    );
  }
  const page = await hydrateEarly(
    <>
      <Name value="fixed" />
      <Topics />
    </>,
  );
  const [first, mail, , other] = page.inputs;
  await page.restore(
    () => {
      first!.value = 'old';
      mail!.checked = true;
    },
    () =>
      setTimeout(() => {
        other!.value = 'else';
        other!.dispatchEvent(new InputEvent('input', { bubbles: true }));
      }, 20),
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(mail!.checked).toBe(true);
  expect(other!.value).toBe('else');
});

it('a callback that writes another field keeps what that one held', async () => {
  function Pair() {
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    return (
      <>
        <Name
          value={name}
          onValueChange={(value) => {
            setName(value);
            setSlug(value.toLowerCase());
          }}
        />
        <Name value={slug} onValueChange={setSlug} />
      </>
    );
  }
  const page = await hydrateEarly(<Pair />);
  await page.restore(() => {
    page.inputs[0]!.value = 'Ann';
    page.inputs[1]!.value = 'my-own';
  });
  expect(page.inputs.map((input) => input.value)).toEqual(['Ann', 'my-own']);
});

/**
 * A real Back, to a page as a server sends it, started by a module script.
 * Firefox puts the values back before the page's first script (measured on CI,
 * #585), so hydration finds them, as text typed early (#518). Chromium does it
 * right after `DOMContentLoaded`. Playwright's WebKit does it not at all, at
 * least in an iframe.
 */
it('after a real Back, fields report and send what their controls show, before the page has loaded', async () => {
  const onName = vi.fn();
  const app = (
    <>
      <Name name="name" onValueChange={onName} />
      <Terms />
    </>
  );
  const holder = window as { hydratePage?: (page: Document) => void };
  holder.hydratePage = (doc) => {
    root = hydrateRoot(doc.querySelector('form')!, app);
  };
  const controls = (page: Document) => {
    const form = page.querySelector('form')!;
    const [name, terms] = form.querySelectorAll('input');
    return { form, name: name!, terms: terms! };
  };
  const { page, finishLoading } = await goBackTo(
    `<form>${renderToString(app)}</form>` +
      '<script type="module">parent.hydratePage(document)</script>',
    (first) => {
      const { name, terms } = controls(first);
      name.focus();
      first.execCommand('insertText', false, 'hello');
      terms.click();
      expect(onName).toHaveBeenLastCalledWith('hello', expect.anything());
      onName.mockClear();
    },
  );
  delete holder.hydratePage;
  if (server.browser === 'chromium') {
    expect(page.readyState).not.toBe('complete');
  }
  const { form, name, terms } = controls(page);
  if (server.browser !== 'webkit') {
    // React hydrates in a task of its own.
    await expect.poll(() => onName.mock.calls.length).toBe(1);
  }
  const check = () => {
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
  };
  check();
  await finishLoading();
  check();
});

it.each([
  ['', false],
  [', in StrictMode', true],
])(
  'a radio comes back in a form whose group has a default%s',
  async (_name, isStrict) => {
    function Plan({ value }: { readonly value: string }) {
      const { parts } = useRadio({ value });
      return (
        <label {...parts.root}>
          <input {...parts.input} />
          <span {...parts.label}>{value}</span>
        </label>
      );
    }
    function Plans() {
      const group = useRadioGroup({ name: 'plan', defaultValue: 'free' });
      return (
        <OwnerProvider owner={group}>
          <div {...group.parts.root}>
            <span {...group.parts.label}>Plan</span>
            <Plan value="free" />
            <Plan value="pro" />
          </div>
        </OwnerProvider>
      );
    }
    let form!: FormHandle;
    function App() {
      form = useForm({});
      // The browser's own task, before the second of UniAria's two timeouts.
      useLayoutEffect(() => {
        setTimeout(() => {
          const pro = document.querySelectorAll('input')[1]!;
          pro.checked = true;
        });
      }, []);
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <Plans />
          </form>
        </OwnerProvider>
      );
    }
    // Hydrated after `DOMContentLoaded`, just before the values come back.
    comeBack();
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      {
        type: 'back_forward',
        domContentLoadedEventStart: 1,
        loadEventEnd: 0,
      } as unknown as PerformanceEntry,
    ]);
    const app = isStrict ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    );
    const page = countStarts(app);
    const container = document.createElement('main');
    container.innerHTML = renderToString(page);
    document.body.append(container);
    root = hydrateRoot(container, page);
    await hydrated(page);
    await settle();
    const inputs = [...container.querySelectorAll('input')];
    expect(inputs.map((input) => input.checked)).toEqual([false, true]);
    expect(form.instance.getState().values).toEqual({ plan: 'pro' });
  },
);
