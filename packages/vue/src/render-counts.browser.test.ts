/**
 * How many times components render, exactly, on a page of many (owner,
 * 2026-12-22): React's `render-counts.browser.test.tsx` has the whole list
 * and says how to read a count that changes. Vue renders once per tick, so
 * changes of one interaction can share a render, and the counts here are
 * never above React's.
 */

import type { AnyDefinition } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { calendar } from '@uniaria/core/calendar';
import { dateField } from '@uniaria/core/date-field';
import { timeField } from '@uniaria/core/time-field';
import { datePicker } from '@uniaria/core/date-picker';
import { combobox } from '@uniaria/core/combobox';
import { commandList } from '@uniaria/core/command-list';
import { commandPalette } from '@uniaria/core/command-palette';
import { disclosure } from '@uniaria/core/disclosure';
import { drawer } from '@uniaria/core/drawer';
import { meter } from '@uniaria/core/meter';
import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';
import { progress } from '@uniaria/core/progress';
import { rating } from '@uniaria/core/rating';
import { select } from '@uniaria/core/select';
import { textField } from '@uniaria/core/text-field';
import { createToastQueue, toastRegion } from '@uniaria/core/toast-region';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { App, VNodeChild } from 'vue';
import { createApp, defineComponent, h, mergeProps, nextTick, ref } from 'vue';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

const COUNT = 20;

const FRUITS = ['Apple', 'Banana', 'Cherry'].map((textValue) => ({
  key: textValue.toLowerCase(),
  textValue,
}));

type Parts = Record<string, Record<string, unknown>>;
type Item = (part: string, key: string) => Record<string, unknown>;
type Actions = Record<string, (value: number) => unknown>;

interface Case {
  readonly definition: AnyDefinition;
  readonly props?: object | ((index: number) => object);
  readonly render: (parts: Parts, item: Item) => VNodeChild;
  /** Each step, and the renders of the instance it acts on. */
  readonly steps: readonly (readonly [
    name: string,
    act: (root: HTMLElement, actions: Actions) => unknown,
    renders: number,
  ])[];
}

const options = (item: Item, part = 'option') =>
  FRUITS.map(({ key, textValue }) =>
    h('div', { key, ...item(part, key) }, textValue),
  );
const click = (selector: string) => (root: HTMLElement) =>
  pointer.click(root.querySelector(selector)!);
/** A rating's first star, beside its label. */
const STAR = '[data-element="Star"]:nth-of-type(2)';

const press = (key: string) => () => keyboard.press(key);
/**
 * A key no component acts on, which shows the focus the mouse hid. A step
 * of its own: a key that also acts would tell the component twice, first
 * through the page's input modality, and whether Vue renders in between
 * depends on how the browser is driven (Playwright's Firefox sends keys from
 * a script, so both changes land in one render).
 */
const showFocus = press('F2');

/**
 * A toast region shows its queue's toasts, so each instance has a queue of
 * its own. The markup is there from the start: only the counts matter.
 */
const toastQueues = Array.from({ length: COUNT }, () => createToastQueue());
const toastQueue = toastQueues[COUNT / 2]!;

/** December 10, 2026. */
const DAY = '[aria-label="Thursday, December 10, 2026"]';

/** The middle of the drawer's handle at rest, from the page's bottom left. */
const HANDLE = { x: 150, y: 290 };
/**
 * Moves the pressed mouse `y` px down from there, to a spot of its own: the
 * handle moves with the mouse.
 */
const dragBy = (y: number) => async () => {
  const spot = document.createElement('div');
  spot.style.cssText = `position: fixed; pointer-events: none; width: 2px;
    height: 2px; left: ${HANDLE.x - 1}px; bottom: ${HANDLE.y - y - 1}px`;
  document.body.append(spot);
  await pointer.move(spot);
  spot.remove();
};
/** Lets go once the mouse has rested, so it isn't a flick. */
const letGo = async () => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  await pointer.up();
};

const CASES: Record<string, Case> = {
  button: {
    definition: button,
    render: (parts) => h('button', parts.root, 'Save'),
    steps: [
      ['hover', (root) => pointer.move(root.querySelector('button')!), 1],
      ['click', click('button'), 2],
      ['show focus', showFocus, 1],
      ['Space', press('Space'), 2],
    ],
  },
  'text-field': {
    definition: textField,
    render: (parts) =>
      h('div', parts.root, [
        h('label', parts.label, 'Name'),
        h('input', parts.input),
      ]),
    steps: [
      ['click', click('input'), 2],
      ['a character', press('a'), 1],
      ['another', press('b'), 1],
    ],
  },
  'one-time-code-field': {
    definition: oneTimeCodeField,
    props: { length: 3 },
    render: (parts, item) =>
      h('div', mergeProps(parts.root!, { style: 'width: 60px' }), [
        h('label', parts.label, 'Code'),
        h('div', parts.wrapper, [
          h('input', parts.input),
          // The input covers this box, and not the resting mouse.
          h(
            'div',
            { style: 'height: 20px' },
            ['0', '1', '2'].map((key) =>
              h('span', { key, ...item('slot', key) }),
            ),
          ),
        ]),
      ]),
    steps: [
      ['click', click('input'), 2],
      ['a character', press('1'), 1],
      ['another', press('2'), 1],
      ['ArrowLeft', press('ArrowLeft'), 0],
      ['the last one', press('3'), 1],
    ],
  },
  progress: {
    definition: progress,
    render: (parts) =>
      h('div', parts.root, [
        h('span', parts.label, 'Upload'),
        h('span', parts.valueText),
        h('div', parts.track, [h('div', parts.fill)]),
      ]),
    steps: [
      ['setValue', (_root, { setValue }) => setValue!(40), 1],
      ['the same value', (_root, { setValue }) => setValue!(40), 0],
      ['the last value', (_root, { setValue }) => setValue!(100), 1],
    ],
  },
  meter: {
    definition: meter,
    render: (parts) =>
      h('div', parts.root, [
        h('span', parts.label, 'Upload'),
        h('span', parts.valueText),
        h('div', parts.track, [h('div', parts.fill)]),
      ]),
    steps: [
      ['setValue', (_root, { setValue }) => setValue!(40), 1],
      ['the same value', (_root, { setValue }) => setValue!(40), 0],
      ['the last value', (_root, { setValue }) => setValue!(100), 1],
    ],
  },
  drawer: {
    definition: drawer,
    // It moves at once, so a step ends when its input does.
    props: { spring: null },
    render: (parts) =>
      h('div', [
        h('button', parts.trigger, 'Filters'),
        h(
          'dialog',
          mergeProps(parts.root!, {
            'aria-label': 'Filters',
            style: `position: fixed; inset: auto auto 0 0; margin: 0;
              box-sizing: border-box; width: 300px; height: 300px;
              border: 0; padding: 0`,
          }),
          [h('div', mergeProps(parts.handle!, { style: 'height: 20px' }))],
        ),
      ]),
    steps: [
      // It enters, then it has entered; Escape likewise.
      ['open', click('button'), 2],
      [
        'press the handle',
        (root) => pointer.down(root.querySelector('dialog > div')!),
        0,
      ],
      ['drag', dragBy(40), 1],
      // The sheet follows the mouse without a render.
      ['drag further', dragBy(80), 0],
      ['let go', letGo, 1],
      ['Escape', press('Escape'), 2],
    ],
  },
  rating: {
    definition: rating,
    render: (parts, item) =>
      h('div', parts.root, [
        h('span', parts.label, 'Quality'),
        ...['1', '2', '3', '4', '5'].map((star) =>
          h('span', { key: star, ...item('star', star) }, [
            '★',
            h('input', item('input', star)),
          ]),
        ),
        h('button', parts.clear, '×'),
      ]),
    steps: [
      ['hover a star', (root) => pointer.move(root.querySelector(STAR)!), 1],
      // Its focus, then its value.
      ['click it', click(STAR), 2],
      // A key would end the preview too.
      [
        'leave the stars',
        (root) => pointer.move(root.querySelector('[data-element="Label"]')!),
        1,
      ],
      ['show focus', showFocus, 1],
      ['ArrowRight', press('ArrowRight'), 1],
      ['Backspace', press('Backspace'), 1],
    ],
  },
  select: {
    definition: select,
    props: { items: FRUITS },
    render: (parts, item) =>
      h('div', parts.root, [
        h('span', parts.label, 'Fruit'),
        h('button', parts.trigger, [h('span', parts.value)]),
        h('div', parts.popover, [h('div', parts.list, options(item))]),
      ]),
    steps: [
      ['open', click('button'), 1],
      ['show focus', showFocus, 1],
      ['ArrowDown', press('ArrowDown'), 1],
      // It closes, then its exit has ended.
      ['Enter', press('Enter'), 2],
    ],
  },
  combobox: {
    definition: combobox,
    props: { items: FRUITS },
    render: (parts, item) =>
      h('div', parts.root, [
        h('label', parts.label, 'Fruit'),
        h('input', parts.input),
        h('div', parts.popover, [h('div', parts.list, options(item))]),
      ]),
    steps: [
      ['click', click('input'), 1],
      ['a character', press('b'), 1],
      ['ArrowDown', press('ArrowDown'), 1],
      // It closes, then its exit has ended.
      ['Enter', press('Enter'), 2],
    ],
  },
  'command-palette': {
    definition: commandPalette,
    props: { items: FRUITS },
    render: (parts, item) =>
      h('div', [
        h('button', parts.trigger, 'Search'),
        h('dialog', { ...parts.root, 'aria-label': 'Fruit' }, [
          h('input', parts.input),
          h('div', parts.list, options(item, 'item')),
        ]),
      ]),
    steps: [
      ['open', click('button'), 1],
      ['a character', press('b'), 1],
      // It closes, then starts over.
      ['Enter', press('Enter'), 2],
    ],
  },
  'command-list': {
    definition: commandList,
    props: { items: FRUITS },
    render: (parts, item) =>
      h('div', parts.root, [
        h('label', parts.label, 'Fruit'),
        h('input', parts.input),
        h('div', parts.list, options(item, 'item')),
      ]),
    steps: [
      ['click', click('input'), 1],
      // On an empty field Escape only shows the focus. In a text field F2
      // doesn't, and a key that also acts would tell the component twice.
      ['show focus', press('Escape'), 1],
      ['a character', press('b'), 1],
      ['ArrowDown', press('ArrowDown'), 0],
      ['Escape', press('Escape'), 1],
      ['ArrowDown again', press('ArrowDown'), 1],
      ['Enter', press('Enter'), 0],
    ],
  },
  disclosure: {
    definition: disclosure,
    render: (parts) =>
      h('div', parts.root, [
        h('button', parts.trigger, 'More'),
        h('div', parts.panel, 'Details'),
      ]),
    steps: [
      ['expand', click('button'), 2],
      ['collapse', press('Enter'), 2],
    ],
  },
  'date-field': {
    definition: dateField,
    props: { defaultValue: '2026-12-23', locale: 'en-US' },
    render: (parts, item) =>
      h('div', parts.root, [
        h('span', parts.label, 'Due date'),
        h(
          'div',
          parts.wrapper,
          ['0', '1', '2'].map((key) => h('input', item('segment', key))),
        ),
      ]),
    steps: [
      ['hover', (root) => pointer.move(root.querySelector('input')!), 0],
      ['click', click('input'), 1],
      ['ArrowUp', press('ArrowUp'), 1],
      ['a digit of two', press('1'), 1],
      ['the second, and on to the day', press('2'), 1],
      ['ArrowRight', press('ArrowRight'), 0],
    ],
  },
  'time-field': {
    definition: timeField,
    props: { defaultValue: '11:30', locale: 'en-US' },
    render: (parts, item) =>
      h('div', parts.root, [
        h('span', parts.label, 'Starts at'),
        h(
          'div',
          parts.wrapper,
          ['0', '1', '2'].map((key) => h('input', item('segment', key))),
        ),
      ]),
    steps: [
      ['hover', (root) => pointer.move(root.querySelector('input')!), 0],
      ['click', click('input'), 1],
      ['ArrowUp', press('ArrowUp'), 1],
      ['a digit of two', press('1'), 1],
      ['the second, and on to the minute', press('2'), 1],
      ['ArrowRight', press('ArrowRight'), 0],
    ],
  },
  'date-picker': {
    definition: datePicker,
    props: {
      defaultValue: '2026-12-15',
      today: '2026-12-23',
      locale: 'en-US',
    },
    render: (parts, item) =>
      h('div', parts.root, [
        h('div', parts.wrapper, [
          h(
            'span',
            parts.startInput,
            ['0', '1', '2'].map((key) => h('input', item('segment', key))),
          ),
          h('button', parts.trigger, '▾'),
        ]),
        h('div', parts.popover, [
          h('table', parts.calendar, [
            h('tbody', [
              h(
                'tr',
                Array.from({ length: 42 }, (_, index) =>
                  h('td', item('day', String(index))),
                ),
              ),
            ]),
          ]),
        ]),
      ]),
    steps: [
      ['hover', (root) => pointer.move(root.querySelector('button')!), 0],
      ['open', click('button'), 2],
      ['ArrowRight', press('ArrowRight'), 0],
      // It closes, then its exit has ended.
      ['pick, which closes it', press('Enter'), 2],
    ],
  },
  calendar: {
    definition: calendar,
    props: { today: '2026-12-23', locale: 'en-US' },
    render: (parts, item) =>
      h('div', { ...parts.root, 'aria-label': 'Departure' }, [
        h('button', parts.next, '›'),
        h('table', item('grid', '0'), [
          h(
            'tbody',
            Array.from({ length: 6 }, (_, week) =>
              h(
                'tr',
                item('week', String(week)),
                Array.from({ length: 7 }, (_, at) =>
                  h('td', item('day', String(week * 7 + at)), [
                    h('span', item('dayNumber', String(week * 7 + at))),
                  ]),
                ),
              ),
            ),
          ),
        ]),
      ]),
    steps: [
      ['hover a day', (root) => pointer.move(root.querySelector(DAY)!), 0],
      ['pick it', click(DAY), 1],
      ['ArrowRight', press('ArrowRight'), 0],
      ['another month', press('PageDown'), 1],
      ['Next', click('button'), 1],
    ],
  },
  'toast-region': {
    definition: toastRegion,
    props: (index) => ({ queue: toastQueues[index] }),
    render: (parts, item) =>
      h('div', parts.root, [
        h('div', item('toast', 'saved'), [
          h('span', item('toastTitle', 'saved'), 'Saved'),
          h('button', item('toastClose', 'saved'), '×'),
        ]),
      ]),
    steps: [
      [
        'a toast',
        async () => {
          toastQueue.add({ id: 'saved', title: 'Saved', duration: null });
        },
        1,
      ],
      ['hover', (root) => pointer.move(root.querySelector('span')!), 1],
      [
        'close it',
        async (root) => {
          await click('button')(root);
          // The pointer counts again two frames after the toast has gone.
          await settle();
          await settle();
        },
        1,
      ],
    ],
  },
};

const apps: App[] = [];

beforeEach(async () => {
  // Away from the page, so it hovers nothing as it mounts under the pointer.
  const corner = document.createElement('div');
  corner.style.cssText =
    'position: fixed; right: 0; bottom: 0; width: 8px; height: 8px';
  document.body.append(corner);
  await pointer.move(corner);
  corner.remove();
});

afterEach(async () => {
  await releaseInput();
  for (const app of apps.splice(0)) app.unmount();
  document.body.replaceChildren();
});

/** Two frames and a task, after Vue's own tick. */
const settle = async () => {
  await nextTick();
  await new Promise((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setTimeout(resolve)),
    ),
  );
};

/** A page of `COUNT` instances, and how often each has rendered. */
function mountPage({ definition, props, render }: Case, isReading: boolean) {
  const renders = Array.from({ length: COUNT }, () => 0);
  /** The actions of the instance the steps act on. */
  let actions: Actions = {};
  const version = ref(0);
  const Instance = defineComponent({
    props: { index: { type: Number, required: true }, version: Number },
    setup(own) {
      const handle = useBehavior(definition, {
        ...(typeof props === 'function' ? props(own.index) : props),
      }) as BehaviorHandle<AnyDefinition>;
      if (own.index === COUNT / 2) actions = handle.actions as Actions;
      const state = isReading
        ? useBehaviorState(handle, (current) => current)
        : undefined;
      return () => {
        renders[own.index]!++;
        // Read, as a template would: that is what follows them.
        void own.version;
        void state?.value;
        return render(handle.parts as Parts, handle.getItemProps as Item);
      };
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({
    render: () =>
      renders.map((_, index) =>
        h('div', { key: index }, [
          h(Instance, { index, version: version.value }),
        ]),
      ),
  });
  apps.push(app);
  app.mount(container);
  return {
    update: () => version.value++,
    renders,
    target: container.children[COUNT / 2] as HTMLElement,
    actions,
  };
}

/** The renders of `renders[COUNT / 2]` since `before`, and of all others. */
function since(before: readonly number[], renders: readonly number[]) {
  const added = renders.map((count, index) => count - before[index]!);
  const [own] = added.splice(COUNT / 2, 1);
  return { own, others: added.reduce((sum, count) => sum + count, 0) };
}

describe.each(Object.entries(CASES))('%s', (_name, each) => {
  it('renders each instance once as the page mounts and once as it updates', async () => {
    for (const isReading of [false, true]) {
      const page = mountPage(each, isReading);
      await settle();
      expect(new Set(page.renders)).toEqual(new Set([1]));
      page.update();
      await settle();
      expect(new Set(page.renders)).toEqual(new Set([2]));
    }
  });

  it('renders nothing for its own state when it reads none', async () => {
    const page = mountPage(each, false);
    for (const [, act] of each.steps) {
      await act(page.target, page.actions);
      await settle();
    }
    expect(new Set(page.renders)).toEqual(new Set([1]));
  });

  it('renders only the instance that changed when it reads its state, as often as listed', async () => {
    const page = mountPage(each, true);
    await settle();
    const counted: Record<string, unknown> = {};
    for (const [name, act] of each.steps) {
      const before = [...page.renders];
      await act(page.target, page.actions);
      await settle();
      counted[name] = since(before, page.renders);
    }
    expect(counted).toEqual(
      Object.fromEntries(
        each.steps.map(([name, , own]) => [name, { own, others: 0 }]),
      ),
    );
  });
});
