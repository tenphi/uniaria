import { afterEach, describe, expect, it } from 'vitest';

import { createSpring } from '../motion';
import { createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createItemPress } from './press';
import { createSwipeActions } from './swipe-actions';
import type {
  SwipeActions,
  SwipeActionsOptions,
  SwipeOpen,
  SwipeSide,
} from './swipe-actions';
import type { DomHandlers } from './types';
import { mergeHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

interface MountOptions {
  readonly options?: Partial<SwipeActionsOptions>;
  readonly dir?: 'ltr' | 'rtl';
  /** The sides each row has actions on; both by default. */
  readonly sides?: readonly SwipeSide[];
  readonly handlers?: (key: string) => DomHandlers;
  /** Rows pressed with `createItemPress`, as in a list that opens a message. */
  readonly hasPress?: boolean;
}

/**
 * Two 300 px rows. Each has a 60 px Archive at its start and two 60 px
 * buttons, Mute and Delete, at its end.
 */
function mount({
  options = {},
  dir = 'ltr',
  sides = ['start', 'end'],
  handlers,
  hasPress = false,
}: MountOptions = {}) {
  const changes: { open: SwipeOpen | null; change: ChangeOptions }[] = [];
  const presses: string[] = [];
  const inbox = defineBehavior({
    name: 'inbox',
    parts: ['root'],
    itemParts: ['row', 'content', 'startActions', 'endActions'],
    props: {},
    setup(ctx) {
      const press = hasPress
        ? createItemPress(ctx, {
            part: 'row',
            onPress: (each) => presses.push(each),
          })
        : null;
      const swipe = createSwipeActions(ctx, {
        row: 'row',
        content: 'content',
        startActions: 'startActions',
        endActions: 'endActions',
        onOpenChange: (open, change) => changes.push({ open, change }),
        ...options,
      });
      return { ...swipe, press };
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) => {
      if (part === 'row') {
        return api.rowProps(
          key,
          mergeHandlers(api.press?.handlers ?? {}, handlers?.(key) ?? {}),
        );
      }
      if (part === 'content') return api.contentProps(key);
      return api.actionsProps(key, part === 'startActions' ? 'start' : 'end');
    },
  });
  const host = document.createElement('uni-inbox');
  const root = document.createElement('div');
  root.dir = dir;
  root.setAttribute('style', 'width: 300px');
  const rows = new Map<
    string,
    {
      row: HTMLElement;
      content: HTMLElement;
      start: HTMLElement;
      end: HTMLElement;
    }
  >();
  for (const key of ['a', 'b']) {
    const row = document.createElement('div');
    row.tabIndex = 0;
    row.setAttribute(
      'style',
      'position: relative; overflow: hidden; height: 40px',
    );
    const side = (name: SwipeSide, labels: string[]) => {
      const box = document.createElement('div');
      box.setAttribute(
        'style',
        `position: absolute; top: 0; bottom: 0; display: flex; inset-inline-${name}: 0`,
      );
      for (const label of sides.includes(name) ? labels : []) {
        const button = document.createElement('button');
        button.tabIndex = -1;
        button.textContent = label;
        button.setAttribute('style', 'width: 60px; padding: 0; border: 0');
        box.append(button);
      }
      return box;
    };
    const start = side('start', ['Archive']);
    const end = side('end', ['Mute', 'Delete']);
    const content = document.createElement('div');
    content.textContent = `Message ${key.toUpperCase()}`;
    content.setAttribute(
      'style',
      'position: relative; z-index: 1; height: 40px; background: white; translate: var(--swipe-x, 0px)',
    );
    row.append(start, end, content);
    root.append(row);
    rows.set(key, { row, content, start, end });
  }
  const outside = document.createElement('button');
  outside.textContent = 'Outside';
  host.append(root);
  document.body.append(host, outside);
  const instance = createInstance(inbox, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [key, parts] of rows) {
    binder.attachItem('row', key, parts.row);
    binder.attachItem('content', key, parts.content);
    binder.attachItem('startActions', key, parts.start);
    binder.attachItem('endActions', key, parts.end);
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const api = instance.api as unknown as SwipeActions;
  const x = (key: string) =>
    rows.get(key)!.content.style.getPropertyValue('--swipe-x');
  return { api, rows, changes, presses, outside, x, instance };
}

/**
 * Dispatches a pointer event; with `timeStamp`, the event carries that time
 * instead of when it was made, so the velocity tracker reads the test's
 * clock.
 */
function pointer(
  type: string,
  point: { x: number; y: number },
  on: EventTarget = document,
  init: PointerEventInit = {},
  timeStamp?: number,
) {
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType: 'touch',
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
  if (timeStamp !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  }
  on.dispatchEvent(event);
  return event;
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

const centerOf = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/**
 * Presses `element` and moves by each offset in turn, `gap` ms apart by
 * the clock the velocity tracker reads (the events' own `timeStamp`), so
 * a test sets how fast the pointer goes. The events carry that clock's
 * time, not when they were made: a busy runner's timers fire late, and a
 * move 40 ms late reads as the pointer stopping, so a flick read as none.
 */
async function swipe(
  element: Element,
  offsets: readonly [number, number][],
  { gap = 16, restBeforeRelease = 0 } = {},
) {
  const start = centerOf(element);
  let time = performance.now();
  pointer('pointerdown', start, element, {}, time);
  let last = start;
  for (const [dx, dy] of offsets) {
    await wait(gap);
    time += gap;
    last = { x: start.x + dx, y: start.y + dy };
    pointer('pointermove', last, document, {}, time);
  }
  if (restBeforeRelease) {
    await wait(restBeforeRelease);
    time += restBeforeRelease;
  }
  return {
    release: () => pointer('pointerup', last, element, {}, time),
    escape: () => key(element, 'Escape'),
  };
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** Slow steps to `to`, so a release reads no flick. */
const slowly = (to: number, dy = 0): [number, number][] =>
  Array.from({ length: 8 }, (_, index) => [
    Math.round((to * (index + 1)) / 8),
    dy,
  ]);

describe('createSwipeActions with a pointer', () => {
  it('follows the pointer through --swipe-x and stays open past half the actions', async () => {
    const { rows, x, api, changes } = mount();
    const { row, content } = rows.get('a')!;
    const gesture = await swipe(row, slowly(-80), { restBeforeRelease: 60 });
    expect(x('a')).toBe('-80px');
    expect(content.getAttribute('data-swipe')).toBe('end');
    expect(content.hasAttribute('data-swiping')).toBe(true);
    expect(api.draft()).toMatchObject({ key: 'a', x: -80, side: 'end' });
    gesture.release();
    // The end actions are 120 px wide: past half, they stay open.
    expect(x('a')).toBe('-120px');
    expect(content.hasAttribute('data-swiping')).toBe(false);
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    expect(rows.get('a')!.end.hasAttribute('inert')).toBe(false);
    expect(rows.get('a')!.start.hasAttribute('inert')).toBe(true);
    expect(changes).toEqual([
      {
        open: { key: 'a', side: 'end' },
        change: expect.objectContaining({ reason: 'drag', source: 'touch' }),
      },
    ]);
  });

  it('closes again for a release short of half the actions', async () => {
    const { rows, x, api, changes } = mount();
    const gesture = await swipe(rows.get('a')!.row, slowly(-50), {
      restBeforeRelease: 60,
    });
    gesture.release();
    expect(x('a')).toBe('');
    expect(api.open()).toBe(null);
    expect(changes).toEqual([]);
  });

  it('opens a start side by swiping toward the end', async () => {
    const { rows, x, api } = mount();
    const gesture = await swipe(rows.get('a')!.row, slowly(40), {
      restBeforeRelease: 60,
    });
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'start' });
    expect(x('a')).toBe('60px');
  });

  it('opens on a flick even short of half, and a flick back closes it', async () => {
    const { rows, api } = mount();
    const { row } = rows.get('a')!;
    // 30 px in 32 ms: about 1 px/ms.
    let gesture = await swipe(
      row,
      [
        [-10, 0],
        [-20, 0],
        [-30, 0],
      ],
      { gap: 10 },
    );
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    gesture = await swipe(
      row,
      [
        [10, 0],
        [20, 0],
        [30, 0],
      ],
      { gap: 10 },
    );
    gesture.release();
    expect(api.open()).toBe(null);
  });

  it('stays a scroll when the press moves up or down first', async () => {
    const { rows, x, api } = mount();
    const gesture = await swipe(rows.get('a')!.row, [
      [2, 9],
      [-60, 12],
    ]);
    expect(x('a')).toBe('');
    gesture.release();
    expect(api.open()).toBe(null);
  });

  it('resists past its actions, and past a side without actions', async () => {
    const { rows, x } = mount({ sides: ['end'] });
    let gesture = await swipe(rows.get('a')!.row, slowly(-200));
    const shown = -Number.parseFloat(x('a'));
    expect(shown).toBeGreaterThan(120);
    expect(shown).toBeLessThan(200);
    gesture.release();
    gesture = await swipe(rows.get('b')!.row, slowly(80));
    const stretch = Number.parseFloat(x('b'));
    expect(stretch).toBeGreaterThan(0);
    expect(stretch).toBeLessThan(80);
    gesture.release();
    expect(x('b')).toBe('');
  });

  it('runs the full swipe past fullSwipe() of the row, and shows data-full first', async () => {
    const runs: [string, SwipeSide][] = [];
    const { rows, api, x, changes } = mount({
      options: {
        onFullSwipe: (key, side) => {
          runs.push([key, side]);
        },
        fullSwipe: () => 0.5,
      },
    });
    const { row, content } = rows.get('a')!;
    let gesture = await swipe(row, slowly(-140));
    expect(content.hasAttribute('data-full')).toBe(false);
    gesture.release();
    expect(runs).toEqual([]);
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    // From open at -120, 40 px more passes 150 px, half of the row.
    gesture = await swipe(row, slowly(-40));
    expect(x('a')).toBe('-160px');
    expect(content.hasAttribute('data-full')).toBe(true);
    gesture.release();
    expect(runs).toEqual([['a', 'end']]);
    expect(api.open()).toBe(null);
    expect(changes.map(({ open }) => open)).toEqual([
      { key: 'a', side: 'end' },
      null,
    ]);
  });

  it('settles as a shorter swipe when onFullSwipe refuses', async () => {
    const { rows, api } = mount({
      options: { onFullSwipe: () => false, fullSwipe: () => 0.5 },
    });
    const gesture = await swipe(rows.get('a')!.row, slowly(-200), {
      restBeforeRelease: 60,
    });
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
  });

  it('puts the row back as it was on Escape', async () => {
    const { rows, api, x, changes } = mount();
    const { row } = rows.get('a')!;
    api.show('a', 'end');
    const gesture = await swipe(row, slowly(100));
    expect(x('a')).toBe('-20px');
    gesture.escape();
    expect(x('a')).toBe('-120px');
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    expect(changes).toHaveLength(1);
  });

  it('keeps one row open at a time, and closes it on a press outside or a tap on it', async () => {
    const clicks: string[] = [];
    const { rows, api, outside, changes } = mount({
      handlers: (key) => ({ click: () => clicks.push(key) }),
    });
    api.show('a', 'end');
    let gesture = await swipe(rows.get('b')!.row, slowly(40), {
      restBeforeRelease: 60,
    });
    gesture.release();
    expect(api.open()).toEqual({ key: 'b', side: 'start' });
    pointer('pointerdown', centerOf(outside), outside);
    expect(api.open()).toBe(null);
    expect(changes.at(-1)!.change.reason).toBe('outside');
    api.show('a', 'start');
    // A tap on the open row's content closes it, and only that.
    const { content } = rows.get('a')!;
    pointer('pointerdown', centerOf(content), content);
    pointer('pointerup', centerOf(content), content);
    content.click();
    expect(api.open()).toBe(null);
    expect(changes.at(-1)!.change.reason).toBe('press');
    expect(clicks).toEqual([]);
    content.click();
    expect(clicks).toEqual(['a']);
    gesture = await swipe(rows.get('a')!.row, slowly(-80), {
      restBeforeRelease: 60,
    });
    gesture.release();
    // A press on an open action is a press on it.
    const mute = rows.get('a')!.end.querySelector('button')!;
    pointer('pointerdown', centerOf(mute), mute);
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    expect(api.draft()).toBe(null);
  });

  it('ends a row press without pressing when a swipe starts', async () => {
    const { rows, api, presses } = mount({ hasPress: true });
    const { content } = rows.get('a')!;
    const mouse = { pointerType: 'mouse' };
    const click = () =>
      content.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      );
    const start = centerOf(content);
    // A press that doesn't move still presses.
    pointer('pointerdown', start, content, mouse);
    pointer('pointerup', start, content, mouse);
    click();
    expect(presses).toEqual(['a']);
    pointer('pointerdown', start, content, mouse);
    for (const dx of [-20, -40, -60, -80]) {
      await wait(16);
      pointer('pointermove', { x: start.x + dx, y: start.y }, document, mouse);
    }
    await wait(60);
    pointer('pointerup', { x: start.x - 80, y: start.y }, content, mouse);
    click();
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    expect(presses).toEqual(['a']);
  });

  it('closes an open row on a tap without pressing it', async () => {
    const { rows, api, presses } = mount({ hasPress: true });
    const { content } = rows.get('a')!;
    const touch = { pointerType: 'touch' };
    api.show('a', 'end');
    const start = centerOf(content);
    pointer('pointerdown', start, content, touch);
    pointer('pointerup', start, content, touch);
    content.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
    );
    expect(api.open()).toBe(null);
    // The press waited for its click; it must not click by itself later.
    await wait(150);
    expect(presses).toEqual([]);
  });

  it('keeps swiping the first finger’s row when a second touches another', async () => {
    const { rows, x, api } = mount();
    const a = rows.get('a')!.row;
    const b = rows.get('b')!.row;
    const start = centerOf(a);
    pointer('pointerdown', start, a, { pointerId: 1 });
    pointer('pointerdown', centerOf(b), b, { pointerId: 2, isPrimary: false });
    let last = start;
    for (const [dx] of slowly(-80)) {
      await wait(16);
      last = { x: start.x + dx, y: start.y };
      pointer('pointermove', last, document, { pointerId: 1 });
    }
    expect(api.draft()).toMatchObject({ key: 'a', x: -80 });
    expect(x('b')).toBe('');
    await wait(60);
    pointer('pointerup', last, a, { pointerId: 1 });
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
  });

  it('ignores a disabled row, and closes one disabled during a swipe', async () => {
    let isDisabled = (key: string): boolean => key === 'b';
    const { rows, api, x } = mount({
      options: { isDisabled: (key) => isDisabled(key) },
    });
    let gesture = await swipe(rows.get('b')!.row, slowly(-80));
    expect(x('b')).toBe('');
    gesture.release();
    expect(api.show('b', 'end')).toBe(false);
    gesture = await swipe(rows.get('a')!.row, slowly(-80), {
      restBeforeRelease: 60,
    });
    isDisabled = () => true;
    gesture.release();
    expect(api.open()).toBe(null);
  });

  it('swipes the other way in a right-to-left row', async () => {
    const { rows, api, x } = mount({ dir: 'rtl' });
    // Start actions sit on the right: a swipe to the left shows them.
    const gesture = await swipe(rows.get('a')!.row, slowly(-40), {
      restBeforeRelease: 60,
    });
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'start' });
    expect(x('a')).toBe('-60px');
  });
});

describe('createSwipeActions with the keyboard', () => {
  it('opens a side with an arrow, moves through its actions, and closes toward the content', async () => {
    const { rows, api, changes } = mount();
    const { row, end } = rows.get('a')!;
    const [mute, remove] = [...end.querySelectorAll('button')];
    row.focus();
    expect(key(row, 'ArrowLeft').defaultPrevented).toBe(true);
    await wait(0);
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    expect(changes.at(-1)!.change).toMatchObject({
      reason: 'navigation',
      source: 'keyboard',
    });
    expect(document.activeElement).toBe(mute);
    key(mute!, 'ArrowRight');
    expect(document.activeElement).toBe(remove);
    // Away from the content, at the last action: stays.
    key(remove!, 'ArrowRight');
    expect(document.activeElement).toBe(remove);
    key(remove!, 'ArrowLeft');
    key(mute!, 'ArrowLeft');
    await wait(0);
    expect(api.open()).toBe(null);
    expect(document.activeElement).toBe(row);
  });

  it('closes on Escape and puts focus back on the row', async () => {
    const { rows, api, changes } = mount();
    const { row, start } = rows.get('a')!;
    row.focus();
    key(row, 'ArrowRight');
    await wait(0);
    expect(document.activeElement).toBe(start.querySelector('button'));
    key(document.activeElement!, 'Escape');
    await wait(0);
    expect(api.open()).toBe(null);
    expect(changes.at(-1)!.change.reason).toBe('escape');
    expect(document.activeElement).toBe(row);
  });

  it('passes on keys with modifiers, toward a side without actions, and on a disabled row', () => {
    const passed: string[] = [];
    const { rows, api } = mount({
      sides: ['end'],
      options: { isDisabled: (key) => key === 'b' },
      handlers: (key) => ({
        keydown: (event) =>
          passed.push(`${key} ${(event as KeyboardEvent).key}`),
      }),
    });
    const a = rows.get('a')!.row;
    expect(key(a, 'ArrowLeft', { shiftKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(key(a, 'ArrowRight').defaultPrevented).toBe(false);
    expect(key(rows.get('b')!.row, 'ArrowLeft').defaultPrevented).toBe(false);
    expect(key(a, 'Escape').defaultPrevented).toBe(false);
    expect(api.open()).toBe(null);
    expect(passed).toEqual([
      'a ArrowLeft',
      'a ArrowRight',
      'b ArrowLeft',
      'a Escape',
    ]);
  });

  it('swaps the arrows right to left', async () => {
    const { rows, api } = mount({ dir: 'rtl' });
    const { row } = rows.get('a')!;
    row.focus();
    key(row, 'ArrowLeft');
    await wait(0);
    expect(api.open()).toEqual({ key: 'a', side: 'start' });
  });
});

describe('createSwipeActions from code', () => {
  it('opens and closes with show() and close(), focusing on request', async () => {
    const { rows, api, x, changes } = mount();
    expect(api.close()).toBe(false);
    expect(api.show('a', 'end', { shouldFocus: true })).toBe(true);
    await wait(0);
    expect(x('a')).toBe('-120px');
    expect(document.activeElement).toBe(
      rows.get('a')!.end.querySelector('button'),
    );
    expect(api.offset('a')).toBe(-120);
    expect(api.show('b', 'start')).toBe(true);
    expect(x('a')).toBe('');
    expect(api.close({ shouldFocus: true })).toBe(true);
    await wait(0);
    expect(document.activeElement).toBe(rows.get('b')!.row);
    expect(changes.map(({ change }) => change.reason)).toEqual([
      'action',
      'action',
      'action',
    ]);
  });

  it('refuses a side without actions', () => {
    const { api } = mount({ sides: ['end'] });
    expect(api.show('a', 'start')).toBe(false);
    expect(api.open()).toBe(null);
  });

  it('gives rows touch-action: pan-y, unless they have their own', () => {
    const { rows } = mount();
    expect(rows.get('a')!.row.style.touchAction).toBe('pan-y');
  });
});

describe('createSwipeActions with a spring', () => {
  const spring: SwipeActionsOptions['spring'] = (content) =>
    createSpring(content, { response: 0.4, dampingRatio: 0.9 });

  /** The row's one animation, held at `time`, and where the row shows. */
  const hold = (content: Element, time: number) => {
    const [animation, ...others] = content.getAnimations();
    expect(others).toEqual([]);
    animation!.pause();
    animation!.currentTime = time;
    return parseFloat(getComputedStyle(content).translate) || 0;
  };

  it('settles from where it was let go, at the speed it had', async () => {
    const { rows, x, api } = mount({ options: { spring } });
    const { row, content } = rows.get('a')!;
    // A flick back toward the start: the row closes, but goes on first.
    const gesture = await swipe(row, [
      [-20, 0],
      [-40, 0],
      [-60, 0],
    ]);
    gesture.release();
    expect(api.open()).toEqual({ key: 'a', side: 'end' });
    // The actions show at once; only the row's place takes its time.
    expect(x('a')).toBe('-120px');
    expect(content.hasAttribute('data-swiping')).toBe(false);
    expect(Math.round(hold(content, 0))).toBe(-60);
    // 1.25 px/ms: a spring from standstill would have moved half as far.
    expect(hold(content, 16)).toBeLessThan(-77);
  });

  it('leaves the row to --swipe-x once it is there', async () => {
    const { rows, x } = mount({ options: { spring } });
    const { row, content } = rows.get('a')!;
    const gesture = await swipe(row, slowly(-80), { restBeforeRelease: 60 });
    gesture.release();
    content.getAnimations()[0]!.finish();
    // Its own inline style is back, which places it by `--swipe-x`.
    await expect
      .poll(() => content.style.translate)
      .toBe('var(--swipe-x, 0px)');
    expect(content.getAnimations()).toEqual([]);
    expect(x('a')).toBe('-120px');
    expect(getComputedStyle(content).translate).toBe('-120px');
  });

  it('is caught on its way, where it shows', async () => {
    const { rows, api } = mount({ options: { spring } });
    const { row, content } = rows.get('a')!;
    (await swipe(row, slowly(-80), { restBeforeRelease: 60 })).release();
    const shown = hold(content, 60);
    expect(shown).toBeLessThan(-81);
    expect(shown).toBeGreaterThan(-119);
    const start = centerOf(row);
    pointer('pointerdown', start, row);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    expect(api.draft()!.x).toBeCloseTo(shown + 10, 0);
    expect(content.getAnimations()).toEqual([]);
    expect(parseFloat(getComputedStyle(content).translate)).toBeCloseTo(
      shown + 10,
      0,
    );
    pointer('pointerup', { x: start.x + 10, y: start.y }, row);
  });

  it('plays the keyboard, the row before and a cancelled swipe too', async () => {
    const { rows, api, changes } = mount({ options: { spring } });
    const [a, b] = [rows.get('a')!, rows.get('b')!];
    a.row.focus();
    key(a.row, 'ArrowLeft');
    // Focus doesn't wait for the row.
    expect(document.activeElement?.textContent).toBe('Mute');
    expect(hold(a.content, 0)).toBe(0);
    a.content.getAnimations()[0]!.finish();
    await expect.poll(() => a.content.getAnimations()).toEqual([]);

    api.show('b', 'end');
    expect(hold(a.content, 0)).toBe(-120);
    expect(hold(b.content, 0)).toBe(0);
    b.content.getAnimations()[0]!.finish();
    await expect.poll(() => b.content.getAnimations()).toEqual([]);

    changes.length = 0;
    const gesture = await swipe(b.row, slowly(30), { restBeforeRelease: 60 });
    gesture.escape();
    expect(api.open()).toEqual({ key: 'b', side: 'end' });
    expect(changes).toEqual([]);
    expect(Math.round(hold(b.content, 0))).toBe(-90);
  });

  it('leaves no animation behind when the instance stops', async () => {
    const { rows, instance } = mount({ options: { spring } });
    const { row, content } = rows.get('a')!;
    (await swipe(row, slowly(-80), { restBeforeRelease: 60 })).release();
    expect(content.getAnimations()).toHaveLength(1);
    instance.stop();
    expect(content.getAnimations()).toEqual([]);
    expect(content.style.translate).toBe('var(--swipe-x, 0px)');
  });

  it('starts none when the instance stops in the middle of a swipe', async () => {
    const { rows, instance } = mount({ options: { spring } });
    const { row, content } = rows.get('a')!;
    await swipe(row, slowly(-80));
    instance.stop();
    await wait(20);
    expect(content.getAnimations()).toEqual([]);
  });
});
