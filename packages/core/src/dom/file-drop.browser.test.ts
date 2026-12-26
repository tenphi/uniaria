/**
 * `createFileDrop()` where FileField's scenarios can't go: a component of
 * one's own with places in it, several areas for the page, an element that
 * goes during a drag, and what is left once the last area has gone. No test
 * can drag a file from outside, so these send the events one sends.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import { createFileDrop, readPastedFiles } from './file-drop';
import type { FileDrop, FileDropDetails, FileDropOptions } from './file-drop';
import { createHostBinder } from './host-binder';

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Options = Partial<Omit<FileDropOptions, 'part'>>;

/** An area with a child `kid`, started in `parent`. */
function mount(options: Options = {}, parent: Node = document.body) {
  const drops: FileDropDetails[] = [];
  let drop!: FileDrop;
  const area = defineBehavior({
    name: 'area',
    parts: ['root'],
    props: {},
    setup(ctx) {
      drop = createFileDrop(ctx, {
        part: 'root',
        onDrop: (details) => drops.push(details),
        ...options,
      });
      return drop;
    },
    expose: () => ({}),
    connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
  });
  const host = document.createElement('uni-area');
  const element = document.createElement('div');
  element.innerHTML = '<p data-row="a">a</p><p data-row="b">b</p>';
  element.style.cssText = 'width: 100px; height: 100px';
  host.append(element);
  parent.appendChild(host);
  const instance = createInstance(area, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', element);
  instance.start();
  binder.start();
  const stop = () => {
    binder.stop();
    instance.stop();
  };
  stops.push(stop);
  return {
    element,
    drops,
    stop,
    row: (key: string) =>
      element.querySelector<HTMLElement>(`[data-row="${key}"]`)!,
    seen: () => [drop.isFileDragActive(), drop.isDropTarget(), drop.target()],
  };
}

const file = (name = 'a.txt') => new File(['a'], name);

function send(type: string, target: EventTarget, files = [file()]) {
  const event = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  const dataTransfer = {
    dropEffect: 'copy',
    effectAllowed: 'all',
    types: files.length > 0 ? ['Files'] : [],
    files,
    items: files.map((each) => ({
      kind: 'file',
      type: each.type,
      getAsFile: () => each,
    })),
  };
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  target.dispatchEvent(event);
  return { isTaken: event.defaultPrevented, effect: dataTransfer.dropEffect };
}

describe('places inside an area', () => {
  it('get the files, and one that takes none leaves them to the page', () => {
    const rowOf = (event: DragEvent) => {
      const key = (event.target as HTMLElement).dataset.row;
      return key === 'b' ? null : (key ?? '');
    };
    const page = mount({ scope: () => 'page' });
    const tree = mount({ getTarget: rowOf });
    send('dragenter', tree.row('a'));
    expect(tree.seen()).toEqual([true, true, 'a']);
    expect(page.seen()).toEqual([true, false, null]);
    send('dragenter', tree.row('b'));
    send('dragleave', tree.row('a'));
    expect(tree.seen()).toEqual([true, false, null]);
    expect(page.seen()).toEqual([true, true, null]);
    send('drop', tree.row('b'));
    expect(page.drops).toHaveLength(1);
    send('dragenter', tree.element);
    expect(tree.seen()).toEqual([true, true, null]);
    send('drop', tree.row('a'));
    expect(tree.drops.map(({ target }) => target)).toEqual(['a']);
    expect(tree.drops[0]!.files.map(({ name }) => name)).toEqual(['a.txt']);
  });
});

describe('several areas for the page', () => {
  it('the last one that can take files gets them', () => {
    let isDisabled = false;
    const first = mount({ scope: () => 'page' });
    const second = mount({
      scope: () => 'page',
      isDisabled: () => isDisabled,
    });
    send('dragenter', document.body);
    send('drop', document.body);
    expect([first.drops.length, second.drops.length]).toEqual([0, 1]);
    isDisabled = true;
    send('dragenter', document.body);
    send('drop', document.body);
    expect([first.drops.length, second.drops.length]).toEqual([1, 1]);
    second.element.style.display = 'none';
    first.element.style.display = 'none';
    isDisabled = false;
    send('dragenter', document.body);
    expect(send('dragover', document.body).effect).toBe('none');
  });
});

describe('a drag', () => {
  it('ends a second after its last element has left the page', () => {
    vi.useFakeTimers();
    const { row, seen } = mount();
    send('dragenter', row('a'));
    vi.advanceTimersByTime(5000);
    // Nothing comes while the mouse rests in some browsers.
    expect(seen()).toEqual([true, true, null]);
    row('a').remove();
    vi.advanceTimersByTime(500);
    send('dragover', row('b'));
    vi.advanceTimersByTime(900);
    expect(seen()[0]).toBe(true);
    vi.advanceTimersByTime(200);
    expect(seen()).toEqual([false, false, null]);
  });

  it('goes on inside a closed shadow root, which looks like its host', () => {
    const { element, seen } = mount();
    const closed = document.createElement('x-closed');
    closed.attachShadow({ mode: 'closed' });
    element.append(closed);
    send('dragenter', closed);
    send('dragenter', closed);
    send('dragleave', closed);
    expect(seen()[1]).toBe(true);
    send('dragleave', closed);
    expect(seen()).toEqual([false, false, null]);
  });

  it('is over after a drop, also one that the page stops on its way', async () => {
    const { row, seen, drops } = mount();
    const stop = (event: Event) => event.stopPropagation();
    row('a').addEventListener('drop', stop);
    row('a').addEventListener('dragover', stop);
    send('dragenter', row('a'));
    send('dragover', row('a'));
    // The page keeps it to itself, so nothing says that the area takes it.
    send('dragover', row('b'));
    expect(seen()[1]).toBe(true);
    send('drop', row('a'));
    await expect.poll(seen).toEqual([false, false, null]);
    expect(drops).toEqual([]);
  });

  it('is seen by an area that comes during it', () => {
    mount();
    send('dragenter', document.body);
    expect(mount().seen()).toEqual([true, false, null]);
  });

  it('reaches an area in a shadow root', () => {
    const host = document.createElement('x-open');
    document.body.append(host);
    const { row, drops } = mount({}, host.attachShadow({ mode: 'open' }));
    send('dragenter', row('a'));
    expect(send('dragover', row('a'))).toEqual({
      isTaken: true,
      effect: 'copy',
    });
    send('drop', row('a'));
    expect(drops).toHaveLength(1);
  });
});

it.each([
  [
    'that the page prevents',
    (picture: HTMLElement) => {
      picture.addEventListener('dragstart', (event) => event.preventDefault());
      send('dragstart', picture);
    },
  ],
  [
    'that only ends a press, as from a swiped Drawer',
    (picture: HTMLElement) => {
      picture.dispatchEvent(
        new Event('dragstart', { bubbles: true, cancelable: true }),
      );
    },
  ],
])('files are taken after a dragstart %s', (_name, startDrag) => {
  const { element, drops } = mount();
  const beside = document.createElement('p');
  document.body.append(beside);
  // No `dragend` follows either.
  startDrag(beside);
  send('dragenter', beside);
  // Guarded: the browser would open the file.
  expect(send('dragover', beside)).toEqual({ isTaken: true, effect: 'none' });
  send('dragenter', element);
  expect(send('dragover', element)).toEqual({ isTaken: true, effect: 'copy' });
  send('drop', element);
  expect(drops).toHaveLength(1);
});

it('listens to the start of a drag alone, and to nothing without an area', () => {
  const live = new Map<string, number>();
  const count = (by: number) => (type: string) =>
    live.set(type, (live.get(type) ?? 0) + by);
  for (const target of [window, document]) {
    const { addEventListener, removeEventListener } = target;
    vi.spyOn(target, 'addEventListener').mockImplementation(((
      ...args: Parameters<typeof addEventListener>
    ) => {
      count(1)(args[0]);
      const [type, , options] = args;
      if (typeof options === 'object') {
        options.signal?.addEventListener('abort', () => count(-1)(type));
      }
      addEventListener.apply(target, args);
    }) as never);
    vi.spyOn(target, 'removeEventListener').mockImplementation(((
      ...args: Parameters<typeof removeEventListener>
    ) => {
      count(-1)(args[0]);
      removeEventListener.apply(target, args);
    }) as never);
  }
  const drags = () =>
    Object.fromEntries(
      [...live].filter(([type, n]) => n !== 0 && /^drag|^drop/.test(type)),
    );
  // The binder's own, on the document, are the host's.
  const first = mount();
  const second = mount();
  first.stop();
  const idle = drags();
  expect(idle).toMatchObject({ dragstart: 1 });
  send('dragenter', second.element);
  expect(Object.keys(drags())).toContain('dragleave');
  send('dragleave', second.element);
  expect(drags()).toEqual(idle);
  send('dragenter', second.element);
  second.stop();
  expect(drags()).toEqual({});
  // The browser's again.
  expect(send('dragover', document.body).isTaken).toBe(false);
});

it('readPastedFiles() finds a file that is only among the items', () => {
  const event = new ClipboardEvent('paste');
  const picture = file('image.png');
  Object.defineProperty(event, 'clipboardData', {
    value: {
      files: [],
      items: [
        { kind: 'string', getAsFile: () => null },
        { kind: 'file', getAsFile: () => picture },
      ],
      getData: () => '',
    },
  });
  expect(readPastedFiles(event)).toEqual([picture]);
  expect(readPastedFiles(new ClipboardEvent('paste'))).toEqual([]);
});
