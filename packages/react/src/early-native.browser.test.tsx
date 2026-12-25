/**
 * What Field and the groups take for a person's change in the server's HTML,
 * and what is the browser's or the page's own (#595).
 */

import { StrictMode, Suspense, use, useState } from 'react';
import type { ReactElement } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';
import { OwnerProvider } from './owner';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';

let root: Root | undefined;
let container: HTMLElement;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

async function hydrate(
  app: ReactElement,
  before: (page: HTMLElement) => unknown = () => undefined,
): Promise<HTMLElement> {
  root?.unmount();
  container = document.createElement('main');
  container.innerHTML = renderToString(app);
  document.body.replaceChildren(container);
  before(container);
  root = hydrateRoot(container, app);
  await wait();
  return container;
}

type Props = Parameters<typeof useField>[0] & object;
interface NativeProps {
  readonly field?: Props;
  readonly tag?: 'input' | 'textarea' | 'select';
  readonly own?: Record<string, unknown>;
}
function Native({ field, tag: Tag = 'input', own }: NativeProps) {
  const { parts } = useField(field ?? {});
  return (
    <div {...parts.root}>
      <label {...parts.label}>Native</label>
      <Tag {...parts.control} {...own} />
    </div>
  );
}
const control = () =>
  container.querySelector<HTMLInputElement>('[data-element="Control"]')!;
const GROUPS = [
  <optgroup key="off" label="Off" disabled>
    <option>a</option>
  </optgroup>,
  <optgroup key="on" label="On">
    <option>b</option>
  </optgroup>,
];

describe('nobody touched it', () => {
  it.each<[string, NativeProps, unknown]>([
    ['a range', { own: { type: 'range' } }, 30],
    ['a color', { own: { type: 'color' } }, '#aabbcc'],
    ['a list', { tag: 'select', own: { size: 3, children: GROUPS } }, 'b'],
    ['a select', { tag: 'select', own: { children: GROUPS } }, 'b'],
    ['a date', { own: { type: 'date' } }, '2026-12-25'],
    ['a number', { own: { type: 'number' } }, 7],
  ])('%s keeps the value of its owner', async (_name, props, value) => {
    const onValueChange = vi.fn();
    await hydrate(<Native {...props} field={{ value, onValueChange }} />);
    expect(control().value).toBe(String(value));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each<[string, NativeProps]>([
    ['a color', { own: { type: 'color', defaultValue: '#AABBCC' } }],
    [
      'a time with seconds',
      { own: { type: 'datetime-local', defaultValue: '2026-12-25T10:00:00' } },
    ],
    ['a range', { own: { type: 'range', max: 10, defaultValue: 40 } }],
    ['an email', { own: { type: 'email', defaultValue: ' a@b.c ' } }],
    ['a text of lines', { tag: 'textarea', own: { defaultValue: 'a\r\nb' } }],
    ['a list', { tag: 'select', own: { size: 3, children: GROUPS } }],
    ['a select', { tag: 'select', own: { children: GROUPS } }],
  ])(
    '%s whose default the browser cleans reports nothing',
    async (_n, props) => {
      const onValueChange = vi.fn();
      await hydrate(<Native {...props} field={{ onValueChange }} />);
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  it('an option that nobody can pick is no change', async () => {
    // WebKit starts with the first group's, a copy of the list does not.
    const onValueChange = vi.fn();
    await hydrate(
      <Native
        tag="select"
        field={{ onValueChange }}
        own={{ children: GROUPS }}
      />,
      (page) => (page.querySelector('select')!.value = 'a'),
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('no radio looks for one that was picked', async () => {
    const groups = [1, 2, 3].map((key) => <Plans key={key} defaultValue="a" />);
    const app = <>{groups}</>;
    container = document.createElement('main');
    container.innerHTML = renderToString(app);
    document.body.append(container);
    const looks = [Document, Element].map((type) =>
      vi.spyOn(type.prototype, 'querySelectorAll'),
    );
    root = hydrateRoot(container, app);
    await wait();
    const radios = looks
      .flatMap((spy) => spy.mock.calls)
      .filter(([selector]) => selector.includes('radio'));
    expect(radios).toEqual([]);
  });
});

describe('a person', () => {
  it('moves a range, and its owner takes it', async () => {
    const onValueChange = vi.fn();
    function Owned() {
      const [value, setValue] = useState<unknown>(30);
      return (
        <Native
          own={{ type: 'range' }}
          field={{
            value,
            onValueChange: (next: unknown) => {
              onValueChange(next);
              setValue(next);
            },
          }}
        />
      );
    }
    await hydrate(<Owned />, (page) => {
      page.querySelector('input')!.value = '35';
    });
    expect(control().value).toBe('35');
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['35']);
  });

  it('keeps the caret in a text that an owner holds: nothing writes it', async () => {
    // A write would end a composition too.
    const write = vi.spyOn(HTMLInputElement.prototype, 'value', 'set');
    function Owned() {
      const [value, setValue] = useState<unknown>('');
      return <Native field={{ value, onValueChange: setValue }} />;
    }
    await hydrate(<Owned />, (page) => {
      const input = page.querySelector('input')!;
      input.focus();
      input.setRangeText('hello', 0, 0, 'end');
      input.setSelectionRange(2, 2);
    });
    expect([control().value, control().selectionStart]).toEqual(['hello', 2]);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([
    ['nobody holds the value', undefined, true],
    ['its owner takes it', '', true],
    ['its owner refuses it', '', false],
    ['its owner holds another path', 'C:\\fakepath\\b.txt', false],
  ])('picks a file where %s', async (_name, start, isKept) => {
    const errors = vi.spyOn(console, 'error');
    const onError = vi.fn((event: Event) => event.preventDefault());
    addEventListener('error', onError);
    const onValueChange = vi.fn();
    function Picked() {
      const [value, setValue] = useState<unknown>(start);
      return (
        <Native
          own={{ type: 'file' }}
          field={{
            ...(start === undefined ? {} : { value }),
            onValueChange: (next: unknown) => {
              onValueChange(next);
              if (isKept) setValue(next);
            },
          }}
        />
      );
    }
    await hydrate(<Picked />, (page) => {
      const data = new DataTransfer();
      data.items.add(new File(['a'], 'a.txt'));
      page.querySelector('input')!.files = data.files;
    });
    removeEventListener('error', onError);
    expect(onValueChange.mock.calls).toMatchObject([['C:\\fakepath\\a.txt']]);
    // Only an owner that holds nothing can take a file away.
    expect(control().files).toHaveLength(isKept || start !== '' ? 1 : 0);
    expect(errors).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('picks an option of a control whose id is its own', async () => {
    const onValueChange = vi.fn();
    await hydrate(
      <Native
        tag="select"
        field={{ onValueChange }}
        own={{
          id: 'mine',
          children: [<option key="a">a</option>, <option key="b">b</option>],
        }}
      />,
      (page) => (page.querySelector('select')!.value = 'b'),
    );
    expect(onValueChange).toHaveBeenCalledOnce();
  });

  it('changes a field of a Form: it is touched and checked', async () => {
    let form!: FormHandle;
    const validate = vi.fn(() => 'No');
    function App() {
      form = useForm({ validationTrigger: 'change' });
      return (
        <OwnerProvider owner={form}>
          <form {...form.parts.root}>
            <Native
              tag="select"
              field={{ name: 'plan', validate }}
              own={{
                children: ['a', 'b'].map((key) => (
                  <option key={key}>{key}</option>
                )),
              }}
            />
            <Plans name="radio" defaultValue="a" validate={validate} />
            <Boxes name="boxes" validate={validate} />
          </form>
        </OwnerProvider>
      );
    }
    await hydrate(<App />, (page) => {
      page.querySelector('select')!.value = 'b';
      [...page.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
        .at(-1)!
        .click();
      page.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    });
    const state = form.instance.getState();
    expect(state.values).toEqual({ plan: 'b', radio: 'c', boxes: ['x'] });
    expect(validate).toHaveBeenCalledTimes(3);
    for (const name of ['plan', 'radio', 'boxes']) {
      expect(state.fields[name], name).toMatchObject({
        isTouched: true,
        errors: ['No'],
      });
    }
  });
});

it('a field with its own ids that mounts again reports nothing', async () => {
  const onValueChange = vi.fn();
  let again!: () => void;
  function App() {
    const [key, setKey] = useState(0);
    again = () => setKey(key + 1);
    return (
      <Native
        key={key}
        tag="select"
        field={{ controlId: 'country', onValueChange }}
        own={{
          children: [
            <option key="a">a</option>,
            // The page's own choice.
            <option
              key="b"
              ref={(each) => void (each && (each.selected = true))}
            >
              b
            </option>,
          ],
        }}
      />
    );
  }
  container = document.createElement('main');
  document.body.append(container);
  root = createRoot(container);
  root.render(<App />);
  await wait();
  again();
  await wait();
  expect(onValueChange).not.toHaveBeenCalled();
});

function Plan({ value }: { readonly value: string }) {
  const { parts } = useRadio({ value });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{value}</span>
    </label>
  );
}
function Plans(props: Parameters<typeof useRadioGroup>[0] & object) {
  const group = useRadioGroup(props);
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Plan</span>
        {['a', 'b', 'c'].map((value) => (
          <Plan key={value} value={value} />
        ))}
      </div>
    </OwnerProvider>
  );
}
function Box({ value, isParent }: { value?: string; isParent?: boolean }) {
  const { parts } = useCheckbox({ value, isParent });
  return (
    <label {...parts.root}>
      <input {...parts.input} />
      <span {...parts.label}>{value ?? 'All'}</span>
    </label>
  );
}
function Boxes({
  hasParent,
  ...props
}: Parameters<typeof useCheckboxGroup>[0] & { hasParent?: boolean }) {
  const group = useCheckboxGroup(props);
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root}>
        <span {...group.parts.label}>Boxes</span>
        {hasParent && <Box isParent />}
        {['x', 'y', 'z'].map((value) => (
          <Box key={value} value={value} />
        ))}
      </div>
    </OwnerProvider>
  );
}

it.each([false, true])(
  '"select all" and one of its boxes are one change (owned: %s)',
  async (isOwned) => {
    const onValueChange = vi.fn();
    function App() {
      const [value, setValue] = useState<readonly string[]>([]);
      return (
        <Boxes
          hasParent
          {...(isOwned ? { value } : {})}
          onValueChange={(next: readonly string[]) => {
            onValueChange(next);
            setValue(next);
          }}
        />
      );
    }
    await hydrate(
      <StrictMode>
        <App />
      </StrictMode>,
      (page) => {
        const [all, , y] = page.querySelectorAll('input');
        all!.click();
        y!.click();
      },
    );
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
      ['x', 'y', 'z'],
    ]);
    expect(
      [...container.querySelectorAll('input')].map((input) => input.checked),
    ).toEqual([true, true, true, true]);
  },
);

it('a radio of the page’s own inside a group doesn’t hide the group’s', async () => {
  const onValueChange = vi.fn();
  function App() {
    const group = useRadioGroup({ defaultValue: 'a', onValueChange });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>
          <Plan value="a" />
          <Plan value="b" />
          <input type="radio" name="own" />
          <Plan value="c" />
        </div>
      </OwnerProvider>
    );
  }
  await hydrate(<App />, (page) => {
    const [, , own, picked] = page.querySelectorAll('input');
    own!.click();
    picked!.click();
  });
  const radios = [...container.querySelectorAll('input')];
  expect(radios.map((radio) => radio.checked)).toEqual([
    false,
    false,
    true,
    true,
  ]);
  expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(['c']);
});

it('a radio picked early that starts late gives way to a newer choice', async () => {
  const onValueChange = vi.fn();
  let choose!: (value: string | null) => void;
  let load!: () => void;
  const loaded = new Promise<void>((resolve) => (load = resolve));
  let isServer = true;
  function Late() {
    if (!isServer) use(loaded);
    return <Plan value="c" />;
  }
  // The same elements, or React makes the late one anew on a render.
  const radiosOnce = (
    <>
      <Plan value="a" />
      <Plan value="b" />
      <Suspense>
        <Late />
      </Suspense>
    </>
  );
  function App() {
    const [value, setValue] = useState<string | null>('a');
    choose = setValue;
    const group = useRadioGroup({ value, onValueChange });
    return (
      <OwnerProvider owner={group}>
        <div {...group.parts.root}>{radiosOnce}</div>
      </OwnerProvider>
    );
  }
  await hydrate(<App />, (page) => {
    page.querySelectorAll('input')[2]!.click();
    isServer = false;
  });
  const radios = [...container.querySelectorAll('input')];
  choose('b');
  await wait();
  load();
  await wait(100);
  expect(onValueChange).not.toHaveBeenCalled();
  expect(radios.map((radio) => radio.checked)).toEqual([false, true, false]);
  expect(radios[2]!.isConnected).toBe(true);
});
