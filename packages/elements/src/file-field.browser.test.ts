/**
 * `<uni-file-field>` where its conformance scenarios can't go: files that are
 * in the input before the element starts or that the browser puts back, what
 * it reads from the markup, and styles and attributes of the page's own.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { comeBack } from '../../core/src/dom/restored.fixture';

import './file-field';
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
