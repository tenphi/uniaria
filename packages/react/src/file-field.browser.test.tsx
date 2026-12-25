/**
 * FileField in React: its HTML before the page is interactive, what a choice
 * renders, and the docs' upload example.
 */

import { act, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { getFileKey } from '@uniaria/core/file-field';

import { useFileField, useFileFieldState } from './file-field';
import type { FileFieldHandle } from './file-field';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const file = (name: string) =>
  new File([name], name, { type: 'text/plain', lastModified: 1 });

let root: Root | undefined;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  vi.restoreAllMocks();
});

/** The files a person chooses in the dialog. */
async function choose(...files: readonly File[]): Promise<void> {
  const input = container.querySelector('input')!;
  const data = new DataTransfer();
  for (const each of files) data.items.add(each);
  input.files = data.files;
  await act(async () => {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

const part = (name: string) =>
  container.querySelector<HTMLElement>(`[data-element="${name}"]`)!;

const Control = ({ field }: { field: FileFieldHandle }) => (
  <>
    <label {...field.parts.label}>Attachments</label>
    <label {...field.parts.trigger}>
      Choose files
      <input {...field.parts.input} />
    </label>
    <span {...field.parts.value}>No file chosen</span>
  </>
);

let renders = 0;
function Plain({ onHandle }: { onHandle?: (field: FileFieldHandle) => void }) {
  renders++;
  const field = useFileField({
    name: 'files',
    allowsMultiple: true,
    accept: '.txt',
    isRequired: true,
  });
  onHandle?.(field);
  return (
    <div {...field.parts.root}>
      <Control field={field} />
      <button {...field.parts.clear}>Clear</button>
      <p {...field.parts.error}>
        <span {...field.parts.errorText} />
      </p>
    </div>
  );
}

it("the server's HTML works: the input lies over the trigger", async () => {
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');
  container.innerHTML = renderToString(<Plain />);
  const input = container.querySelector('input')!;
  const over = input.getBoundingClientRect();
  const under = part('Trigger').getBoundingClientRect();
  expect([over.x, over.y, over.width]).toEqual([under.x, under.y, under.width]);
  // Over an unstyled label of 20 pixels, WebKit makes it 21 high.
  expect(over.height - under.height).toBeGreaterThanOrEqual(0);
  expect(over.height - under.height).toBeLessThanOrEqual(1);
  expect(getComputedStyle(input).opacity).toBe('0');
  expect([input.type, input.name, input.accept]).toEqual([
    'file',
    'files',
    '.txt',
  ]);
  expect(input.multiple).toBe(true);
  expect(part('Value').textContent).toBe('No file chosen');
  expect(part('Clear').hidden).toBe(true);

  // Chosen before hydration.
  const data = new DataTransfer();
  data.items.add(file('a.txt'));
  input.files = data.files;
  await act(async () => {
    root = hydrateRoot(container, <Plain />);
  });
  expect(container.querySelector('input')).toBe(input);
  expect(part('Value').textContent).toBe('a.txt');
  expect(input.files!.length).toBe(1);
  expect(part('Clear').hidden).toBe(false);
  // Rendering again leaves UniAria's text.
  await act(async () => root!.render(<Plain />));
  expect(part('Value').textContent).toBe('a.txt');
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

it('a choice, a refusal and a removal render nothing', async () => {
  let field!: FileFieldHandle;
  root = createRoot(container);
  await act(async () =>
    root!.render(<Plain onHandle={(handle) => (field = handle)} />),
  );
  const before = renders;
  await choose(file('a.txt'), file('b.txt'));
  expect(part('Value').textContent).toBe('2 files');
  await choose(file('c.exe'));
  expect(part('ErrorText').textContent).toBe('"c.exe" is not an accepted type');
  await act(async () => field.actions.clear());
  expect(part('Value').textContent).toBe('No file chosen');
  expect(renders).toBe(before);
});

type Upload = 'uploading' | 'done' | 'failed';

/** The docs' example. */
function Uploads(props: { send(file: File): Promise<void> }) {
  renders++;
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const upload = async (file: File) => {
    const set = (state: Upload) =>
      setUploads((all) => ({ ...all, [getFileKey(file)]: state }));
    set('uploading');
    try {
      await props.send(file);
      set('done');
    } catch {
      set('failed');
    }
  };
  const field = useFileField({
    allowsMultiple: true,
    onFilesChange: (items) => {
      for (const { key, file } of items) {
        if (!(key in uploads)) void upload(file);
      }
    },
  });
  const files = useFileFieldState(field, (state) => state.value);
  return (
    <div {...field.parts.root}>
      <Control field={field} />
      <ul {...field.parts.list}>
        {files.map((file) => {
          const key = getFileKey(file);
          return (
            <li key={key} {...field.getItemProps('item', key)}>
              {file.name}: {uploads[key]}
              {uploads[key] === 'failed' && (
                <button type="button" onClick={() => upload(file)}>
                  Try again
                </button>
              )}
              <button {...field.getItemProps('remove', key)}>×</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

it('uploads each file once, and tries one again', async () => {
  const sent: string[] = [];
  const fails = new Set(['b.txt']);
  const send = async ({ name }: File) => {
    sent.push(name);
    await Promise.resolve();
    if (fails.has(name)) throw new Error('Offline');
  };
  root = createRoot(container);
  await act(async () => root!.render(<Uploads send={send} />));
  const rows = () =>
    [...container.querySelectorAll('li')].map((row) => row.textContent);

  await choose(file('a.txt'), file('b.txt'));
  expect(rows()).toEqual(['a.txt: done×', 'b.txt: failedTry again×']);
  await choose(file('c.txt'));
  expect(sent).toEqual(['a.txt', 'b.txt', 'c.txt']);

  fails.clear();
  const again = [...container.querySelectorAll('button')].find(
    ({ textContent }) => textContent === 'Try again',
  )!;
  await act(async () => again.click());
  expect(rows()).toEqual(['a.txt: done×', 'b.txt: done×', 'c.txt: done×']);

  const remove = container.querySelectorAll<HTMLElement>(
    '[data-element="Remove"]',
  )[1]!;
  expect(remove.getAttribute('aria-label')).toBe('Remove b.txt');
  await act(async () => remove.click());
  expect(rows()).toEqual(['a.txt: done×', 'c.txt: done×']);
  expect(document.activeElement?.getAttribute('aria-label')).toBe(
    'Remove c.txt',
  );
  expect(sent).toHaveLength(4);
});

it('an upload button keeps no file, and takes the same one again', async () => {
  const taken: string[] = [];
  function Avatar() {
    const field = useFileField({
      value: [],
      onValueChange: ([chosen]) => {
        if (chosen) taken.push(chosen.name);
      },
    });
    return (
      <div {...field.parts.root}>
        <Control field={field} />
      </div>
    );
  }
  root = createRoot(container);
  await act(async () => root!.render(<Avatar />));
  for (let times = 1; times <= 2; times++) {
    await choose(file('me.png'));
    expect(taken).toHaveLength(times);
    expect(container.querySelector('input')!.files!.length).toBe(0);
  }
});
