/**
 * `<uni-file-field>` where its conformance scenarios can't go: files that are
 * in the input before the element starts or that the browser puts back, what
 * it reads from the markup, and styles and attributes of the page's own.
 */

import { getFileKey } from '@uniaria/core/file-field';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { comeBack } from '../../core/src/dom/restored.fixture';

import './field';
import './file-field';
import './form';
import type { UniFileFieldElement } from './file-field';

const field = (attributes = '', input = 'multiple', trigger = '') => `
  <uni-file-field ${attributes}>
    <div data-uni="file-field">
      <label data-element="Label">Attachments</label>
      <label data-element="Trigger" ${trigger}>
        Choose files
        <input data-element="Input" type="file" name="files" ${input} />
      </label>
      <span data-element="Value">No file chosen</span>
      <button data-element="Clear" hidden>Clear</button>
      <p data-element="Error" hidden><span data-element="ErrorText"></span></p>
    </div>
  </uni-file-field>`;

const file = (name: string) =>
  new File([name], name, { type: 'text/plain', lastModified: 1 });

function put(input: HTMLInputElement, ...files: readonly File[]): void {
  const data = new DataTransfer();
  for (const each of files) data.items.add(each);
  input.files = data.files;
}

interface Page {
  readonly host: UniFileFieldElement;
  readonly input: HTMLInputElement;
  /** `<event> <names>, <reason>`, in order. */
  readonly events: string[];
}

/** The page's markup, `before` run on it while it is not upgraded. */
function show(html: string, before?: (input: HTMLInputElement) => void): Page {
  document.body.innerHTML = '<div id="page"></div>';
  const page = document.getElementById('page')!;
  const events: string[] = [];
  page.addEventListener('valuechange', (event) => {
    const { detail, reason } = event as CustomEvent<File[]> & {
      reason: string;
    };
    events.push(`value ${detail.map(({ name }) => name).join()} ${reason}`);
  });
  page.addEventListener('filesreject', (event) => {
    const { detail } = event as CustomEvent<{ reason: string }[]>;
    events.push(`reject ${detail.map(({ reason }) => reason).join()}`);
  });
  const template = document.createElement('template');
  template.innerHTML = html;
  // Not upgraded in a template: the browser's own input.
  before?.(template.content.querySelector('input')!);
  page.append(template.content);
  const host = page.querySelector('uni-file-field')!;
  return { host, input: host.querySelector('input')!, events };
}

const names = (files: Iterable<File> | null | undefined) =>
  [...(files ?? [])].map(({ name }) => name);
const part = (host: HTMLElement, name: string) =>
  host.querySelector<HTMLElement>(`[data-element="${name}"]`)!;
const said = () =>
  [...document.querySelectorAll('[data-uni-live-announcer] [aria-live] > *')]
    .map((each) => each.textContent)
    .join();
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('files that are there first', () => {
  it('chosen before the element starts are a choice, and nothing is said', async () => {
    const { host, input, events } = show(field(), (native) =>
      put(native, file('a.txt'), file('b.txt')),
    );
    expect(names(host.value)).toEqual(['a.txt', 'b.txt']);
    expect(names(input.files)).toEqual(['a.txt', 'b.txt']);
    expect(part(host, 'Value').textContent).toBe('2 files');
    expect(events).toEqual(['value a.txt,b.txt input']);
    await wait(100);
    expect(said()).toBe('');
  });

  it('are checked, and what is refused shows, unsaid', async () => {
    const { host, input, events } = show(
      field('', 'multiple accept=".txt"'),
      (native) => put(native, file('a.txt'), file('b.exe')),
    );
    expect(names(host.value)).toEqual(['a.txt']);
    expect(names(input.files)).toEqual(['a.txt']);
    expect(events).toEqual(['value a.txt input', 'reject type']);
    expect(part(host, 'Error').hidden).toBe(false);
    expect(part(host, 'ErrorText').textContent).toBe(
      '"b.exe" is not an accepted type',
    );
    await wait(100);
    expect(said()).toBe('');
  });

  it('put back by the browser after the start are one too', async () => {
    const restore = comeBack();
    const { host, input, events } = show(field());
    await wait();
    await restore(() => put(input, file('a.txt')));
    expect(names(host.value)).toEqual(['a.txt']);
    expect(names(input.files)).toEqual(['a.txt']);
    expect(part(host, 'Value').textContent).toBe('a.txt');
    expect(events).toEqual(['value a.txt input']);
    await wait(100);
    expect(said()).toBe('');
  });

  it('put back are kept, whatever happens before they are read', async () => {
    const restore = comeBack();
    const { host, input, events } = show(field());
    await wait();
    await restore(
      () => put(input, file('a.txt')),
      () => {
        part(host, 'Trigger').dispatchEvent(
          new PointerEvent('pointerenter', { pointerType: 'mouse' }),
        );
        input.focus();
        host.isRequired = true;
        // As a write of the old value would.
        input.value = '';
      },
    );
    expect(names(host.value)).toEqual(['a.txt']);
    expect(names(input.files)).toEqual(['a.txt']);
    expect(events).toEqual(['value a.txt input']);
  });

  it('moving the element takes nothing twice', async () => {
    const { host, input, events } = show(field(), (native) =>
      put(native, file('a.txt')),
    );
    document.body.append(host);
    await wait();
    expect(names(host.value)).toEqual(['a.txt']);
    expect(names(input.files)).toEqual(['a.txt']);
    expect(events).toHaveLength(1);
  });
});

describe('the markup', () => {
  it('gives the element `multiple` and `accept`', () => {
    const { host, input } = show(field('', 'multiple accept=".txt"'));
    expect([host.allowsMultiple, host.accept]).toEqual([true, '.txt']);
    expect([input.multiple, input.accept]).toEqual([true, '.txt']);
    const single = show(field('', ''));
    expect(single.host.allowsMultiple).toBe(false);
    expect(single.input.multiple).toBe(false);
  });

  it("gives way to the element's own", () => {
    const { host, input } = show(
      field('multiple accept="image/*" max-files="2" max-size="10"', ''),
    );
    expect([host.maxFiles, host.maxSize]).toEqual([2, 10]);
    expect([input.multiple, input.accept]).toEqual([true, 'image/*']);
  });

  it('hides the clear button before the start, and shows it for a file', () => {
    const { host } = show(field());
    expect(part(host, 'Clear').hidden).toBe(true);
    host.addFiles([file('a.txt')]);
    expect(part(host, 'Clear').hidden).toBe(false);
    host.clear();
    expect(part(host, 'Clear').hidden).toBe(true);
  });

  it("keeps the page's inline styles and `title`", async () => {
    const { host, input } = show(
      field(
        '',
        'multiple title="Pick some" style="opacity: 0.5"',
        'style="position: static"',
      ),
    );
    host.addFiles([file('a.txt')]);
    await wait();
    expect(input.title).toBe('Pick some');
    expect(input.style.opacity).toBe('0.5');
    expect(input.style.position).toBe('absolute');
    expect(part(host, 'Trigger').style.position).toBe('static');
  });

  it('lays the input over all of the trigger, past its own button', () => {
    const { host, input } = show(
      field('', 'multiple', 'style="display: inline-block; padding: 20px"'),
    );
    for (const direction of ['ltr', 'rtl']) {
      host.dir = direction;
      const over = input.getBoundingClientRect();
      const under = part(host, 'Trigger').getBoundingClientRect();
      expect([over.x, over.y, over.width, over.height]).toEqual([
        under.x,
        under.y,
        under.width,
        under.height,
      ]);
      expect(document.elementFromPoint(over.x + 3, over.y + 3)).toBe(input);
    }
  });
});

it('a trigger that is a button is a mistake that development tells', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  show(`
    <uni-file-field><div data-uni="file-field">
      <button data-element="Trigger">Choose</button>
      <input data-element="Input" type="file" />
    </div></uni-file-field>`);
  expect(warn.mock.calls.join()).toContain('<button>');
});

it('with `hidden` on the input and no trigger, its actions work', () => {
  const { host, input } = show(`
    <uni-file-field multiple><div data-uni="file-field">
      <input data-element="Input" type="file" name="files" hidden />
    </div></uni-file-field>`);
  const pressed = vi.fn((event: Event) => event.preventDefault());
  input.addEventListener('click', pressed);
  host.open();
  expect(pressed).toHaveBeenCalledOnce();
  host.addFiles([file('a.txt')]);
  expect(names(input.files)).toEqual(['a.txt']);
});

/** What a person does in the dialog. */
function choose(input: HTMLInputElement, ...files: readonly File[]): void {
  put(input, ...files);
  for (const type of ['input', 'change']) {
    input.dispatchEvent(new Event(type, { bubbles: true }));
  }
}

/** Errors that reach the window while `run` runs. */
async function errorsOf(run: () => unknown): Promise<string[]> {
  const errors: string[] = [];
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    errors.push((event.error as Error).message);
  };
  window.addEventListener('error', onError);
  try {
    await run();
    await wait(20);
  } finally {
    window.removeEventListener('error', onError);
  }
  return errors;
}

/** Items for the files and the refusals, each with its button. */
function listing(host: UniFileFieldElement, isLate = false): HTMLElement {
  const list = document.createElement('ul');
  list.dataset.element = 'List';
  part(host, 'Value').after(list);
  const render = () => {
    const { value, rejections } = host.instance.getState();
    const keys = [
      ...value.map(getFileKey),
      ...rejections.map(({ key }) => key),
    ];
    for (const row of [...list.children]) {
      if (!keys.includes((row as HTMLElement).dataset.key!)) row.remove();
    }
    for (const key of keys) {
      if (list.querySelector(`li[data-key="${key}"]`)) continue;
      list.insertAdjacentHTML(
        'beforeend',
        `<li data-element="Item" data-key="${key}"><button
          data-element="Remove" data-key="${key}">×</button></li>`,
      );
    }
  };
  // As a framework that renders in a task of its own.
  host.instance.subscribe(() => (isLate ? setTimeout(render) : render()));
  render();
  return list;
}

describe('a check that throws', () => {
  it('keeps the files there were, and is told once', async () => {
    const { host, input, events } = show(field('', ''));
    choose(input, file('ok.png'));
    events.length = 0;
    host.validateFile = () => {
      throw new Error('Offline');
    };
    const errors = await errorsOf(() => choose(input, file('bad.png')));
    expect(names(host.value)).toEqual(['ok.png']);
    expect(names(input.files)).toEqual(['ok.png']);
    expect(events).toEqual([]);
    expect(errors).toEqual(['Offline']);
  });
});

describe('in a Form', () => {
  const form = (inner: string, tag = 'uni-form') =>
    `<${tag}><form data-uni="form" action="about:blank" target="sink">${inner}<button type="submit">Send</button></form></${tag}><iframe name="sink"></iframe>`;
  type FormHost = HTMLElement & {
    defaultValues: Readonly<Record<string, unknown>>;
    submit(): Promise<unknown>;
    instance: { getState(): { values: Record<string, unknown> } };
  };

  it.each(['before', 'after'])(
    'a file chosen %s the field starts is kept, though the form comes last',
    async (when) => {
      const tag = `x-form-${when}-${crypto.randomUUID()}`;
      const early = (native: HTMLInputElement) =>
        when === 'before' && put(native, file('a.txt'));
      const { input } = show(form(field('', ''), tag), early);
      await wait();
      if (when === 'after') choose(input, file('a.txt'));
      customElements.define(
        tag,
        class extends customElements.get('uni-form')! {},
      );
      await wait();
      const host = document.querySelector<FormHost>(tag)!;
      const held = host.instance.getState().values.files as File;
      expect(names([held])).toEqual(['a.txt']);
      expect(names(input.files)).toEqual(['a.txt']);
    },
  );

  it.each([
    ['an address', 'https://example.com/a.png'],
    ['a draft read from JSON', {}],
    ['a list with one', [{}, 'a.png']],
  ])('%s is no file, and is left out', async (_name, value) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errors = await errorsOf(async () => {
      const { host, input } = show(
        form(field('', 'multiple')),
        () => undefined,
      );
      document.querySelector<FormHost>('uni-form')!.defaultValues = {
        files: value,
      };
      await wait();
      expect(names(host.value)).toEqual([]);
      choose(input, file('b.png'));
      expect(names(host.value)).toEqual(['b.png']);
    });
    expect(errors).toEqual([]);
    expect(warn.mock.calls.join()).toContain('no File');
  });

  it('a refusal stands in front of an error, until there is another', async () => {
    const { host, input } = show(form(field('is-required', 'accept=".txt"')));
    const owner = document.querySelector<FormHost>('uni-form')!;
    host.isRequired = true;
    await owner.submit();
    const text = () => part(host, 'ErrorText').textContent;
    await expect.poll(text).not.toBe('');
    const required = text();
    choose(input, file('q.exe'));
    expect(text()).toBe('"q.exe" is not an accepted type');
    await expect.poll(said).toContain('q.exe');
    await owner.submit();
    await expect.poll(text).toBe(required);
  });

  it('a native post has the files of a field in a shadow root', async () => {
    document.body.innerHTML = form('<x-host></x-host>');
    const shadow = document
      .querySelector('x-host')!
      .attachShadow({ mode: 'open' });
    shadow.innerHTML = field('', 'multiple');
    await wait();
    choose(shadow.querySelector('input')!, file('a.txt'), file('b.txt'));
    const native = document.querySelector('form')!;
    const posted: File[] = [];
    native.parentElement!.addEventListener('formdata', ({ formData }) => {
      posted.push(...(formData.getAll('files') as File[]));
    });
    native.querySelector('button')!.click();
    await expect.poll(() => names(posted)).toEqual(['a.txt', 'b.txt']);
  });

  it('a Field around a plain file input shows no error of the browser', async () => {
    document.body.innerHTML = form(`<uni-field name="plain">
      <div data-uni="field"><label data-element="Label">Plain</label>
      <input data-element="Control" type="file" />
      <p data-element="Error"><span data-element="ErrorText"></span></p>
      </div></uni-field>`);
    await wait();
    const input = document.querySelector<HTMLInputElement>('input')!;
    const errors = await errorsOf(async () => {
      choose(input, file('a.txt'));
      await document.querySelector<FormHost>('uni-form')!.submit();
    });
    expect(errors).toEqual([]);
    expect(
      document.querySelector('[data-element="ErrorText"]')!.textContent,
    ).toBe('');
    expect(names(input.files)).toEqual(['a.txt']);
  });
});

it('focus stays in the field when a file and its refusals go', async () => {
  const { host, input } = show(field('', 'multiple accept=".txt"'));
  const list = listing(host, true);
  choose(input, file('a.txt'), file('b.exe'));
  await wait(10);
  const [first] = list.querySelectorAll('button');
  expect(list.children).toHaveLength(2);
  await wait();
  first!.focus();
  first!.click();
  expect(names(host.value)).toEqual([]);
  await wait(10);
  expect(list.children).toHaveLength(0);
  expect(document.activeElement).toBe(input);
});

it('a locale the browser does not know as it is written is fine', async () => {
  const { host, input } = show(field('locale="en_US" max-size="1500"'));
  const errors = await errorsOf(() =>
    choose(input, new File(['x'.repeat(2000)], 'a.txt')),
  );
  expect(errors).toEqual([]);
  expect(part(host, 'ErrorText').textContent).toBe(
    '"a.txt" is larger than 1.5 kB',
  );
});

describe('an owner', () => {
  const copy = (each: File) =>
    new File([each], each.name, {
      type: each.type,
      lastModified: each.lastModified,
    });
  const owned = (answer: (files: readonly File[]) => readonly File[]) => {
    const page = show(field());
    page.host.value = [];
    page.host.addEventListener('valuechange', (event) => {
      page.host.value = answer((event as CustomEvent<File[]>).detail);
    });
    return page;
  };

  it('that sorts the files is no reason for silence', async () => {
    const { host, input } = owned((files) =>
      files.toSorted((a, b) => a.name.localeCompare(b.name)),
    );
    choose(input, file('b.txt'), file('a.txt'));
    expect(names(host.value)).toEqual(['a.txt', 'b.txt']);
    await expect.poll(said).toBe('Added b.txt, a.txt');
  });

  it('that makes new objects of them neither', async () => {
    const { host, input } = owned((files) => files.map(copy));
    listing(host);
    choose(input, file('a.txt'), file('b.txt'));
    await expect.poll(said).toBe('Added a.txt, b.txt');
    const remove = host.querySelector<HTMLElement>('[data-element="Remove"]')!;
    remove.focus();
    remove.click();
    await expect.poll(said).toContain('Removed a.txt');
    expect(host.contains(document.activeElement)).toBe(true);
  });

  it('that answers late takes no focus from where a person went', async () => {
    const { host, input } = show(field());
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    host.value = [file('a.txt'), file('b.txt')];
    listing(host);
    await wait();
    host.addEventListener('valuechange', (event) => {
      setTimeout(() => {
        host.value = (event as CustomEvent<File[]>).detail;
      }, 30);
    });
    const press = (each: HTMLElement) => {
      each.focus();
      each.click();
    };
    press(host.querySelector<HTMLElement>('[data-element="Remove"]')!);
    elsewhere.focus();
    await expect.poll(() => names(host.value)).toEqual(['b.txt']);
    expect(document.activeElement).toBe(elsewhere);
    press(part(host, 'Clear'));
    elsewhere.focus();
    await expect.poll(() => names(host.value)).toEqual([]);
    expect(document.activeElement).toBe(elsewhere);
    // Nobody went anywhere: to the input.
    host.value = [file('c.txt')];
    await wait();
    press(part(host, 'Clear'));
    await expect.poll(() => document.activeElement).toBe(input);
  });
});

it('where the input cannot be written, a choice is told once', () => {
  const { host, input, events } = show(field('', 'accept=".txt"'));
  const data = new DataTransfer();
  data.items.add(file('a.exe'));
  vi.stubGlobal('DataTransfer', undefined);
  try {
    input.files = data.files;
    for (const type of ['input', 'change']) {
      input.dispatchEvent(new Event(type, { bubbles: true }));
    }
    expect(events).toEqual(['reject type']);
    host.value = [];
    events.length = 0;
    host.accept = undefined;
    for (const type of ['input', 'change']) {
      input.dispatchEvent(new Event(type, { bubbles: true }));
    }
    expect(events).toEqual(['value a.exe input']);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('tells when the input gains and loses focus', () => {
  const { host, input } = show(field());
  const focus: unknown[] = [];
  host.addEventListener('focuschange', (event) =>
    focus.push((event as CustomEvent).detail),
  );
  input.focus();
  input.blur();
  expect(focus).toEqual([true, false]);
});
