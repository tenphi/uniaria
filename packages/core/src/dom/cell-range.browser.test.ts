import { afterEach, describe, expect, it } from 'vitest';

import { createListCollection, gridMove } from '../collections';
import { bindable, createInstance, defineBehavior } from '../runtime';
import type { ChangeDetails } from '../runtime';
import { createBinder } from './binder';
import { cellRangeMessage, createCellRange } from './cell-range';
import type { CellRangeOptions, CellRangeValue } from './cell-range';
import { isRtl } from './locale';
import { createItemPress } from './press';
import { createRovingFocus } from './roving-focus';
import { mergeHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

// a b c d
// e f g h
// i j k l
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];

function mount(
  options: Partial<CellRangeOptions> & {
    dir?: 'ltr' | 'rtl';
    /** Another grid's cells and columns. */
    grid?: { keys: string[]; columns: number };
  } = {},
) {
  const { dir = 'ltr', grid = { keys: KEYS, columns: 4 }, ...rest } = options;
  /** The grid the range reads, which `relayout()` changes. */
  let layout = grid;
  const changes: { value: CellRangeValue | null; reason?: string }[] = [];
  const messages: string[] = [];
  const presses: string[] = [];
  const sheet = defineBehavior({
    name: 'sheet',
    parts: ['root'],
    itemParts: ['cell'],
    props: {
      range: bindable<CellRangeValue | null>(null, { attribute: false }),
    },
    setup(ctx) {
      const collection = () =>
        createListCollection(
          grid.keys.map((key) => ({ key })),
          {
            getKey: (item) => item.key,
            getTextValue: (item) => item.key,
            isDisabled: () => false,
            getChildren: () => undefined,
          },
        );
      const list = collection();
      const element = (key: string) =>
        ctx.itemElement('cell', key) as HTMLElement | null;
      const roving = createRovingFocus(ctx, {
        collection: () => list,
        element,
        move: (key, event) =>
          gridMove(layout, key, event, {
            isRtl: isRtl(ctx.element('root') as Element | null),
          }),
      });
      const press = createItemPress(ctx, {
        element,
        isDisabled: () => false,
        onPress: (key) => presses.push(key),
      });
      const range = createCellRange(ctx, {
        item: 'cell',
        layout: () => layout,
        active: () => roving.tabStop(),
        value: () => ctx.props.range.get(),
        onChange: (value, change) => {
          changes.push({ value, reason: change.reason });
          return ctx.props.range.set(value, change);
        },
        message: (shown) => {
          const text = cellRangeMessage(shown);
          messages.push(text);
          return '';
        },
        ...rest,
      });
      return { roving, press, range };
    },
    expose: ({ api }) => ({
      range: api.range.range()?.keys ?? [],
      active: api.roving.tabStop(),
    }),
    connect: ({ api }) => ({
      root: { attrs: { role: 'grid', ...api.range.rootProps().attrs } },
    }),
    connectItem: ({ api }, _part, key) => {
      const roving = api.roving.itemProps(key);
      const { attrs, on } = api.range.cellProps(
        key,
        mergeHandlers(api.press.handlers(key), roving.on ?? {}),
      );
      return { attrs: { ...roving.attrs, ...attrs, role: 'gridcell' }, on };
    },
  });
  const host = document.createElement('uni-sheet');
  const root = document.createElement('div');
  root.dir = dir;
  root.setAttribute(
    'style',
    `display: grid; grid-template-columns: repeat(${grid.columns}, 40px); grid-auto-rows: 30px`,
  );
  const cells = new Map<string, HTMLElement>();
  for (const key of grid.keys) {
    const cell = document.createElement('div');
    cell.id = `cell-${key}`;
    cell.textContent = key.toUpperCase();
    root.append(cell);
    cells.set(key, cell);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(sheet, { props: {} });
  const binder = createBinder(instance, { host });
  binder.attach('root', root);
  for (const [key, cell] of cells) binder.attachItem('cell', key, cell);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const selected = () =>
    grid.keys.filter(
      (key) => cells.get(key)!.getAttribute('aria-selected') === 'true',
    );
  /** Gives the range another layout, as cells come and go. */
  const relayout = (next: { keys: string[]; columns: number }) => {
    layout = next;
  };
  return {
    instance,
    root,
    cells,
    changes,
    messages,
    presses,
    selected,
    relayout,
  };
}

function key(target: Element, name: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function pointer(
  type: string,
  point: { x: number; y: number },
  init: PointerEventInit = {},
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 9,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: point.x,
    clientY: point.y,
    ...init,
  });
  on.dispatchEvent(event);
  return event;
}

const centerOf = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

const click = (target: Element) =>
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
  );

describe('createCellRange with the keyboard', () => {
  it('grows a range from the active cell with Shift and the arrows', () => {
    const { instance, root, cells, changes, messages, selected } = mount();
    expect(root.getAttribute('aria-multiselectable')).toBe('true');
    const f = cells.get('f')!;
    f.focus();
    expect(f.getAttribute('aria-selected')).toBe('false');
    expect(key(f, 'ArrowRight', { shiftKey: true }).defaultPrevented).toBe(
      true,
    );
    key(f, 'ArrowDown', { shiftKey: true });
    expect(selected()).toEqual(['f', 'g', 'j', 'k']);
    expect(document.activeElement).toBe(f);
    expect(instance.getState().active).toBe('f');
    expect(f.getAttribute('data-range-edge')).toBe('top left');
    expect(cells.get('k')!.getAttribute('data-range-edge')).toBe(
      'right bottom',
    );
    expect(cells.get('f')!.hasAttribute('data-selected')).toBe(true);
    expect(changes.at(-1)).toEqual({
      value: { anchor: 'f', end: 'k' },
      reason: 'navigation',
    });
    expect(messages).toEqual([
      '1 row by 2 columns selected',
      '2 rows by 2 columns selected',
    ]);
    // Back to the active cell alone.
    key(f, 'ArrowUp', { shiftKey: true });
    key(f, 'ArrowLeft', { shiftKey: true });
    expect(selected()).toEqual([]);
    expect(changes.at(-1)!.value).toBe(null);
    expect(messages.at(-1)).toBe('1 cell selected');
  });

  it('reaches the edges with Control, and the row ends with Home and End', () => {
    const { cells, selected } = mount();
    const f = cells.get('f')!;
    f.focus();
    key(f, 'ArrowRight', { shiftKey: true, ctrlKey: true });
    expect(selected()).toEqual(['f', 'g', 'h']);
    key(f, 'Home', { shiftKey: true });
    expect(selected()).toEqual(['e', 'f']);
    key(f, 'End', { shiftKey: true, ctrlKey: true });
    expect(selected()).toEqual(['f', 'g', 'h', 'j', 'k', 'l']);
    key(f, 'Home', { shiftKey: true, ctrlKey: true });
    expect(selected()).toEqual(['a', 'b', 'e', 'f']);
  });

  it('takes rows, columns and every cell', () => {
    const { cells, selected } = mount();
    const f = cells.get('f')!;
    f.focus();
    key(f, ' ', { shiftKey: true });
    expect(selected()).toEqual(['e', 'f', 'g', 'h']);
    key(f, 'Escape');
    key(f, ' ', { ctrlKey: true });
    expect(selected()).toEqual(['b', 'f', 'j']);
    key(f, 'a', { metaKey: true });
    expect(selected()).toEqual(KEYS);
  });

  it('drops the range with Escape, and leaves Escape alone without one', () => {
    const { cells, selected } = mount();
    const f = cells.get('f')!;
    f.focus();
    expect(key(f, 'Escape').defaultPrevented).toBe(false);
    key(f, 'ArrowDown', { shiftKey: true });
    expect(key(f, 'Escape').defaultPrevented).toBe(true);
    expect(selected()).toEqual([]);
  });

  it('drops the range when the arrows move the active cell', () => {
    const { instance, cells, changes, selected } = mount();
    const f = cells.get('f')!;
    f.focus();
    key(f, 'ArrowDown', { shiftKey: true });
    expect(selected()).toEqual(['f', 'j']);
    key(f, 'ArrowRight');
    expect(document.activeElement).toBe(cells.get('g'));
    expect(instance.getState().active).toBe('g');
    expect(selected()).toEqual([]);
    expect(changes.at(-1)).toEqual({ value: null, reason: 'navigation' });
  });

  it('grows the other way right to left', () => {
    const { cells, selected } = mount({ dir: 'rtl' });
    const f = cells.get('f')!;
    f.focus();
    key(f, 'ArrowLeft', { shiftKey: true });
    expect(selected()).toEqual(['f', 'g']);
  });

  it('leaves keys in a control inside a cell to it', () => {
    const { cells, selected } = mount();
    const f = cells.get('f')!;
    const input = document.createElement('input');
    f.append(input);
    input.focus();
    expect(key(input, 'ArrowRight', { shiftKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(selected()).toEqual([]);
  });
});

describe('createCellRange with a pointer', () => {
  it('stretches the range from the active cell with Shift and a press', () => {
    const { cells, selected, presses, changes } = mount();
    const b = cells.get('b')!;
    b.focus();
    const k = cells.get('k')!;
    const down = pointer('pointerdown', centerOf(k), { shiftKey: true }, k);
    expect(down.defaultPrevented).toBe(true);
    pointer('pointerup', centerOf(k), { shiftKey: true }, k);
    click(k);
    expect(selected()).toEqual(['b', 'c', 'f', 'g', 'j', 'k']);
    expect(document.activeElement).toBe(b);
    expect(changes.at(-1)!.reason).toBe('press');
    expect(presses).toEqual([]);
  });

  it('paints a range with a drag, without pressing the first cell', () => {
    const { cells, selected, presses, changes, instance } = mount();
    const a = cells.get('a')!;
    pointer('pointerdown', centerOf(a), {}, a);
    expect(document.activeElement).toBe(a);
    pointer('pointermove', centerOf(cells.get('b')!));
    expect(instance.api.range.isPainting()).toBe(true);
    expect(selected()).toEqual(['a', 'b']);
    pointer('pointermove', centerOf(cells.get('g')!));
    expect(selected()).toEqual(['a', 'b', 'c', 'e', 'f', 'g']);
    expect(changes.at(-1)!.reason).toBe('drag');
    pointer('pointerup', centerOf(cells.get('g')!), {}, cells.get('g')!);
    click(cells.get('g')!);
    expect(instance.api.range.isPainting()).toBe(false);
    expect(presses).toEqual([]);
    expect(selected()).toEqual(['a', 'b', 'c', 'e', 'f', 'g']);
  });

  it('drops the range on a press, which still presses', () => {
    const { cells, selected, presses } = mount();
    const f = cells.get('f')!;
    f.focus();
    key(f, 'ArrowDown', { shiftKey: true });
    const c = cells.get('c')!;
    pointer('pointerdown', centerOf(c), {}, c);
    pointer('pointerup', centerOf(c), {}, c);
    click(c);
    expect(selected()).toEqual([]);
    expect(presses).toEqual(['c']);
  });

  it('paints nothing with touch', () => {
    const { cells, selected } = mount();
    const a = cells.get('a')!;
    pointer('pointerdown', centerOf(a), { pointerType: 'touch' }, a);
    pointer('pointermove', centerOf(cells.get('g')!), { pointerType: 'touch' });
    pointer('pointerup', centerOf(cells.get('g')!), { pointerType: 'touch' });
    expect(selected()).toEqual([]);
  });
});

describe('createCellRange actions', () => {
  it('selects rows, columns, every cell and a range from code', () => {
    const { instance, selected, changes } = mount();
    const range = instance.api.range;
    expect(range.selectRows(1, 2)).toBe(true);
    expect(selected()).toEqual(['e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']);
    expect(changes.at(-1)!.reason).toBe('action');
    expect(range.selectColumns(3)).toBe(true);
    expect(selected()).toEqual(['d', 'h', 'l']);
    expect(range.selectAll()).toBe(true);
    expect(selected()).toEqual(KEYS);
    expect(range.select({ anchor: 'b', end: 'g' })).toBe(true);
    expect(range.select({ anchor: 'b', end: 'g' })).toBe(false);
    expect(range.select({ anchor: 'b', end: 'zz' })).toBe(false);
    expect(range.includes('c')).toBe(true);
    expect(range.includes('d')).toBe(false);
    expect(range.select(null)).toBe(true);
    expect(selected()).toEqual([]);
  });

  it('reads the range, or the active cell, as tab-separated text', () => {
    const { instance, cells } = mount();
    const range = instance.api.range;
    const read = (each: string) => (each === 'f' ? 'a\tb' : each.toUpperCase());
    cells.get('g')!.focus();
    expect(range.text(read)).toBe('G');
    range.select({ anchor: 'b', end: 'g' });
    expect(range.text(read)).toBe('B\tC\n"a\tb"\tG');
  });

  it('says ranges in English', () => {
    expect(cellRangeMessage({ top: 1, left: 1, bottom: 1, right: 1 })).toBe(
      '1 cell selected',
    );
    expect(cellRangeMessage({ top: 0, left: 0, bottom: 2, right: 0 })).toBe(
      '3 rows by 1 column selected',
    );
  });

  it('changes nothing while disabled', () => {
    const { instance, cells, selected } = mount({ isDisabled: () => true });
    const f = cells.get('f')!;
    f.focus();
    key(f, 'ArrowDown', { shiftKey: true });
    expect(selected()).toEqual([]);
    expect(instance.api.range.selectAll()).toBe(false);
  });

  it('reports the change details to a controlled range', () => {
    const seen: ChangeDetails[] = [];
    const { instance, cells } = mount();
    instance.setProps({
      range: { anchor: 'a', end: 'a' },
      onRangeChange: (_value, details) => seen.push(details),
    });
    instance.sync();
    const a = cells.get('a')!;
    a.focus();
    key(a, 'ArrowRight', { shiftKey: true });
    // Controlled and not updated: the range stays.
    expect(instance.getState().range).toEqual(['a']);
    expect(seen.at(-1)).toMatchObject({
      reason: 'navigation',
      source: 'keyboard',
    });
  });
});

// a b c
// d e f
// g h
const SHORT = { keys: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], columns: 3 };

describe('createCellRange in a grid whose last row is short', () => {
  it('grows along the short row without jumping to the row above', () => {
    const { cells, selected } = mount({ grid: SHORT });
    const g = cells.get('g')!;
    g.focus();
    key(g, 'ArrowRight', { shiftKey: true });
    expect(selected()).toEqual(['g', 'h']);
    // h ends the row: there is no further to go.
    expect(key(g, 'ArrowRight', { shiftKey: true }).defaultPrevented).toBe(
      true,
    );
    expect(selected()).toEqual(['g', 'h']);
    key(g, 'Escape');
    key(g, 'End', { shiftKey: true });
    expect(selected()).toEqual(['g', 'h']);
    key(g, 'Escape');
    key(g, 'ArrowRight', { shiftKey: true, ctrlKey: true });
    expect(selected()).toEqual(['g', 'h']);
  });

  it('takes the short row alone with Shift+Space and selectRows()', () => {
    const { instance, cells, selected } = mount({ grid: SHORT });
    const h = cells.get('h')!;
    h.focus();
    key(h, ' ', { shiftKey: true });
    expect(selected()).toEqual(['g', 'h']);
    key(h, 'Escape');
    expect(instance.api.range.selectRows(2)).toBe(true);
    expect(selected()).toEqual(['g', 'h']);
  });

  it('holds the short row in every cell, whole rows and whole columns', () => {
    const { instance, cells, selected } = mount({ grid: SHORT });
    const range = instance.api.range;
    const e = cells.get('e')!;
    e.focus();
    key(e, 'a', { ctrlKey: true });
    expect(selected()).toEqual(SHORT.keys);
    expect(range.selectRows(1, 2)).toBe(true);
    expect(selected()).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect(range.selectColumns(0, 2)).toBe(true);
    expect(selected()).toEqual(SHORT.keys);
    expect(range.selectColumns(1)).toBe(true);
    expect(selected()).toEqual(['b', 'e', 'h']);
    // The short row has no cell in the last column.
    expect(range.selectColumns(2)).toBe(true);
    expect(selected()).toEqual(['c', 'f']);
    key(e, 'Escape');
    key(e, ' ', { ctrlKey: true });
    expect(selected()).toEqual(['b', 'e', 'h']);
  });

  it('outlines the cells beside its missing cells', () => {
    const { instance, cells } = mount({ grid: SHORT });
    instance.api.range.select({ anchor: 'f', end: 'g' });
    // Nothing is below f or right of h.
    expect(cells.get('f')!.getAttribute('data-range-edge')).toBe(
      'top right bottom',
    );
    expect(cells.get('h')!.getAttribute('data-range-edge')).toBe(
      'right bottom',
    );
    expect(cells.get('e')!.getAttribute('data-range-edge')).toBe('top');
  });
});

describe('createCellRange when cells go', () => {
  // The first row goes, with the range's corners in it.
  const LATER = { keys: KEYS.slice(4), columns: 4 };

  it('grows from the active cell once the range has lost a corner', () => {
    const { instance, cells, selected, relayout } = mount();
    const g = cells.get('g')!;
    g.focus();
    instance.api.range.select({ anchor: 'b', end: 'c' });
    relayout(LATER);
    expect(instance.api.range.range()).toBe(null);
    key(g, 'ArrowRight', { shiftKey: true });
    expect(selected()).toEqual(['g', 'h']);
  });

  it('stretches from the active cell with Shift and a press', () => {
    const { instance, cells, selected, relayout } = mount();
    const g = cells.get('g')!;
    g.focus();
    instance.api.range.select({ anchor: 'b', end: 'c' });
    relayout(LATER);
    const k = cells.get('k')!;
    pointer('pointerdown', centerOf(k), { shiftKey: true }, k);
    pointer('pointerup', centerOf(k), { shiftKey: true }, k);
    expect(selected()).toEqual(['g', 'k']);
  });

  it('leaves Escape alone, since no range is left', () => {
    const { instance, cells, relayout } = mount();
    const g = cells.get('g')!;
    g.focus();
    instance.api.range.select({ anchor: 'b', end: 'c' });
    relayout(LATER);
    expect(key(g, 'Escape').defaultPrevented).toBe(false);
  });

  it('copies the active cell once the range has lost a corner', () => {
    const { instance, cells, relayout } = mount();
    cells.get('g')!.focus();
    instance.api.range.select({ anchor: 'b', end: 'c' });
    relayout(LATER);
    expect(instance.api.range.text((each) => each.toUpperCase())).toBe('G');
  });
});
