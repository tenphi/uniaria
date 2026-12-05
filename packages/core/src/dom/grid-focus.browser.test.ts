import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createListCollection, gridMove } from '../collections';
import { createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { isRtl } from './locale';
import { createRovingFocus } from './roving-focus';
import { spatialMove } from './spatial';

// Grid and spatial focus are `move` functions for roving focus (issue
// #114); these wire them up as the docs show.

interface Swatch {
  key: string;
  isDisabled?: boolean;
}

const defineSwatches = (mode: 'grid' | 'spatial') =>
  defineBehavior({
    name: 'swatches',
    parts: ['root'],
    itemParts: ['item'],
    props: { items: prop<readonly Swatch[]>([]) },
    setup(ctx) {
      const collection = ctx.memo(
        () => [ctx.props.items()] as const,
        (items) =>
          createListCollection(items, {
            getKey: (item) => item.key,
            getTextValue: (item) => item.key,
            isDisabled: (item) => item.isDisabled ?? false,
            getChildren: () => undefined,
          }),
      );
      const root = () => ctx.element('root') as Element | null;
      const element = (key: string) =>
        ctx.itemElement('item', key) as HTMLElement | null;
      const roving = createRovingFocus(ctx, {
        collection,
        element,
        root,
        move:
          mode === 'grid'
            ? (key, event) =>
                gridMove(
                  {
                    keys: collection().keys,
                    columns: 3,
                    isDisabled: (each) => !collection().isEnabled(each),
                  },
                  key,
                  event,
                  { isRtl: isRtl(root()), pageRows: 2 },
                )
            : spatialMove({
                keys: () =>
                  collection().keys.filter((each) =>
                    collection().isEnabled(each),
                  ),
                element,
              }),
      });
      return { roving };
    },
    expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
    connect: () => ({ root: { attrs: { role: 'grid' } } }),
    connectItem: ({ api }, _part, key) => api.roving.itemProps(key),
  });

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** Swatches placed at `boxes` (left, top), 40 × 30 each. */
function render(
  mode: 'grid' | 'spatial',
  swatches: readonly Swatch[],
  boxes: Readonly<Record<string, readonly [number, number]>>,
  dir = 'ltr',
) {
  const instance = createInstance(defineSwatches(mode), {
    props: { items: swatches },
  });
  const binder = createBinder(instance);
  const root = document.createElement('div');
  root.dir = dir;
  root.style.cssText = 'position: relative; width: 300px; height: 200px';
  document.body.append(root);
  binder.attach('root', root);
  const buttons = new Map<string, HTMLButtonElement>();
  for (const { key } of swatches) {
    const button = document.createElement('button');
    button.textContent = key;
    const [left, top] = boxes[key]!;
    button.style.cssText = `position: absolute; left: ${left}px; top: ${top}px; width: 40px; height: 30px; padding: 0`;
    root.append(button);
    binder.attachItem('item', key, button);
    buttons.set(key, button);
    for (const type of ['focusin', 'focusout', 'keydown'] as const) {
      button.addEventListener(type, (event) => {
        const on = instance.connectItem('item', key).on as Record<
          string,
          (event: Event) => void
        >;
        on[type]?.(event);
      });
    }
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const focused = () => (document.activeElement as HTMLElement).textContent;
  return { buttons, focused };
}

/** Whether the next keydown's default was prevented. */
function watchKeydown() {
  let isPrevented: boolean | undefined;
  const listener = (event: KeyboardEvent) => {
    isPrevented = event.defaultPrevented;
  };
  document.addEventListener('keydown', listener);
  stops.push(() => document.removeEventListener('keydown', listener));
  return () => isPrevented;
}

describe('grid focus with gridMove', () => {
  // a b c
  // d e f
  // g h
  const SWATCHES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((key) => ({
    key,
  }));
  const BOXES = Object.fromEntries(
    SWATCHES.map(({ key }, index) => [
      key,
      [(index % 3) * 50, Math.floor(index / 3) * 40] as const,
    ]),
  );

  it('moves by row and column, keeping one tab stop', async () => {
    const { buttons, focused } = render('grid', SWATCHES, BOXES);
    buttons.get('a')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('d');
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('e');
    await userEvent.keyboard('{End}');
    expect(focused()).toBe('f');
    await userEvent.keyboard('{Control>}{Home}{/Control}');
    expect(focused()).toBe('a');
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe('g');
    await userEvent.keyboard('{Control>}{End}{/Control}');
    expect(focused()).toBe('h');
    await vi.waitFor(() => {
      expect(
        [...buttons.values()].filter(
          (button) => button.getAttribute('tabindex') === '0',
        ),
      ).toEqual([buttons.get('h')]);
    });
  });

  it('skips a disabled cell', async () => {
    const swatches = SWATCHES.map((swatch) =>
      swatch.key === 'e' ? { ...swatch, isDisabled: true } : swatch,
    );
    const { buttons, focused } = render('grid', swatches, BOXES);
    buttons.get('d')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('f');
    buttons.get('b')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('h');
  });

  it('swaps Left and Right right to left', async () => {
    const { buttons, focused } = render('grid', SWATCHES, BOXES, 'rtl');
    buttons.get('a')!.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(focused()).toBe('b');
  });

  it('keeps an arrow at the edge from scrolling the page', async () => {
    const { buttons, focused } = render('grid', SWATCHES, BOXES);
    const isPrevented = watchKeydown();
    buttons.get('c')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('c');
    expect(isPrevented()).toBe(true);
  });
});

describe('spatial focus with spatialMove', () => {
  // Rows that wrap at different widths:
  //   a   b   c
  //   d     e
  const SWATCHES = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key }));
  const BOXES = {
    a: [0, 0],
    b: [60, 0],
    c: [120, 0],
    d: [0, 40],
    e: [80, 40],
  } as const;

  it('moves to the nearest item on screen', async () => {
    const { buttons, focused } = render('spatial', SWATCHES, BOXES);
    buttons.get('c')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('e');
    await userEvent.keyboard('{ArrowUp}');
    expect(focused()).toBe('b');
    await userEvent.keyboard('{ArrowLeft}');
    expect(focused()).toBe('a');
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('d');
    await userEvent.keyboard('{End}');
    expect(focused()).toBe('e');
    await userEvent.keyboard('{Home}');
    expect(focused()).toBe('a');
  });

  it('stays, without scrolling, when nothing lies that way', async () => {
    const { buttons, focused } = render('spatial', SWATCHES, BOXES);
    const isPrevented = watchKeydown();
    buttons.get('c')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('c');
    expect(isPrevented()).toBe(true);
  });

  it('moves with Shift as with the plain arrow', async () => {
    const { buttons, focused } = render('spatial', SWATCHES, BOXES);
    buttons.get('c')!.focus();
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(focused()).toBe('e');
  });

  it('keeps arrows physical right to left', async () => {
    const { buttons, focused } = render('spatial', SWATCHES, BOXES, 'rtl');
    buttons.get('a')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('b');
  });

  it('skips disabled items', async () => {
    const swatches = SWATCHES.map((swatch) =>
      swatch.key === 'b' ? { ...swatch, isDisabled: true } : swatch,
    );
    const { buttons, focused } = render('spatial', swatches, BOXES);
    buttons.get('a')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('c');
  });
});
