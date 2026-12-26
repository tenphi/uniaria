/**
 * How many times components render, exactly (owner, 2026-12-22): a page of
 * the same component, where each instance either reads no state or reads all
 * of it. The conformance scenarios check that a component that reads no
 * state never renders for its own; this checks what only many instances
 * show: that one instance's change renders no other, and how often the one
 * that reads its state renders for it.
 *
 * A count that goes up is a regression, unless the component reports a new
 * state: read what changed before you change a number here. One that goes
 * down is an improvement: lower the number, so it stays.
 */

import type { AnyDefinition } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { calendar } from '@uniaria/core/calendar';
import { dateField } from '@uniaria/core/date-field';
import { timeField } from '@uniaria/core/time-field';
import { datePicker } from '@uniaria/core/date-picker';
import { checkbox } from '@uniaria/core/checkbox';
import { combobox } from '@uniaria/core/combobox';
import { commandList } from '@uniaria/core/command-list';
import { commandPalette } from '@uniaria/core/command-palette';
import { disclosure } from '@uniaria/core/disclosure';
import { drawer } from '@uniaria/core/drawer';
import { menu } from '@uniaria/core/menu';
import { meter } from '@uniaria/core/meter';
import { numberField } from '@uniaria/core/number-field';
import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';
import { popover } from '@uniaria/core/popover';
import { progress } from '@uniaria/core/progress';
import { colorSlider } from '@uniaria/core/color-slider';
import { rating } from '@uniaria/core/rating';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { tabs } from '@uniaria/core/tabs';
import { textField } from '@uniaria/core/text-field';
import { createToastQueue, toastRegion } from '@uniaria/core/toast-region';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** Enough that a change reaching every instance can't pass for one of its own. */
const COUNT = 20;

const FRUITS = ['Apple', 'Banana', 'Cherry'].map((textValue) => ({
  key: textValue.toLowerCase(),
  textValue,
}));

type Handle = BehaviorHandle<AnyDefinition>;
type Parts = Record<string, object>;
type Item = (part: string, key: string) => object;
type Actions = Record<string, (value: number) => unknown>;

interface Case {
  readonly definition: AnyDefinition;
  readonly props?: object | ((index: number) => object);
  readonly render: (parts: Parts, item: Item) => ReactNode;
  /** Each step, and the renders of the instance it acts on. */
  readonly steps: readonly (readonly [
    name: string,
    act: (root: HTMLElement, actions: Actions) => unknown,
    renders: number,
  ])[];
}

const options = (item: Item, part: string) =>
  FRUITS.map(({ key, textValue }) => (
    <div key={key} {...item(part, key)}>
      {textValue}
    </div>
  ));

const find = (root: HTMLElement, selector: string) =>
  root.querySelector<HTMLElement>(selector)!;
const click = (selector: string) => (root: HTMLElement) =>
  pointer.click(find(root, selector));
const press = (key: string) => () => keyboard.press(key);
/**
 * A key no component acts on, which shows the focus the mouse hid. A step
 * of its own: a key that also acts would tell the component twice, first
 * through the page's input modality, and whether React renders in between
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

/** A rating's first star, beside its label. */
const STAR = '[data-element="Star"]:nth-of-type(2)';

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
    render: (parts) => <button {...parts.root}>Save</button>,
    steps: [
      ['hover', (root) => pointer.move(find(root, 'button')), 1],
      ['click', click('button'), 2],
      ['show focus', showFocus, 1],
      ['Space', press('Space'), 2],
    ],
  },
  checkbox: {
    definition: checkbox,
    render: (parts) => (
      <label {...parts.root}>
        <input {...parts.input} type="checkbox" />
        <span {...parts.label}>Email</span>
      </label>
    ),
    steps: [
      ['click', click('input'), 3],
      ['Space', press('Space'), 2],
    ],
  },
  'text-field': {
    definition: textField,
    render: (parts) => (
      <div {...parts.root}>
        <label {...parts.label}>Name</label>
        <input {...parts.input} />
      </div>
    ),
    steps: [
      ['click', click('input'), 2],
      ['a character', press('a'), 1],
      ['another', press('b'), 1],
    ],
  },
  'number-field': {
    definition: numberField,
    props: { defaultValue: 1 },
    render: (parts) => (
      <div {...parts.root}>
        <label {...parts.label}>Amount</label>
        <input {...parts.input} />
      </div>
    ),
    steps: [
      ['click', click('input'), 2],
      ['ArrowUp', press('ArrowUp'), 1],
    ],
  },
  select: {
    definition: select,
    props: { items: FRUITS },
    render: (parts, item) => (
      <div {...parts.root}>
        <span {...parts.label}>Fruit</span>
        <button {...parts.trigger}>
          <span {...parts.value} />
        </button>
        <div {...parts.popover}>
          <div {...parts.list}>{options(item, 'option')}</div>
        </div>
      </div>
    ),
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
    render: (parts, item) => (
      <div {...parts.root}>
        <label {...parts.label}>Fruit</label>
        <input {...parts.input} />
        <div {...parts.popover}>
          <div {...parts.list}>{options(item, 'option')}</div>
        </div>
      </div>
    ),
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
    render: (parts, item) => (
      <>
        <button {...parts.trigger}>Search</button>
        <dialog {...parts.root} aria-label="Fruit">
          <input {...parts.input} />
          <div {...parts.list}>{options(item, 'item')}</div>
        </dialog>
      </>
    ),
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
    render: (parts, item) => (
      <div {...parts.root}>
        <label {...parts.label}>Fruit</label>
        <input {...parts.input} />
        <div {...parts.list}>{options(item, 'item')}</div>
      </div>
    ),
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
  menu: {
    definition: menu,
    props: { items: FRUITS },
    render: (parts, item) => (
      <>
        <button {...parts.trigger}>Fruits</button>
        <div {...parts.root}>
          <div {...parts.list}>{options(item, 'item')}</div>
        </div>
      </>
    ),
    steps: [
      ['open', click('button'), 1],
      ['ArrowDown', press('ArrowDown'), 1],
      ['Escape', press('Escape'), 3],
    ],
  },
  popover: {
    definition: popover,
    render: (parts) => (
      <>
        <button {...parts.trigger}>Filters</button>
        <div {...parts.root} aria-label="Filters">
          <button>Apply</button>
        </div>
      </>
    ),
    steps: [
      ['open', click('button'), 2],
      ['Escape', press('Escape'), 2],
    ],
  },
  disclosure: {
    definition: disclosure,
    render: (parts) => (
      <div {...parts.root}>
        <button {...parts.trigger}>More</button>
        <div {...parts.panel}>Details</div>
      </div>
    ),
    steps: [
      ['expand', click('button'), 2],
      ['collapse', press('Enter'), 2],
    ],
  },
  tabs: {
    definition: tabs,
    props: { items: FRUITS },
    render: (parts, item) => (
      <div {...parts.root}>
        <div {...parts.list} aria-label="Fruits">
          {FRUITS.map(({ key, textValue }) => (
            <button key={key} {...item('tab', key)}>
              {textValue}
            </button>
          ))}
        </div>
        {FRUITS.map(({ key, textValue }) => (
          <div key={key} {...item('panel', key)}>
            {textValue}
          </div>
        ))}
      </div>
    ),
    steps: [
      ['click', click('button + button'), 2],
      ['show focus', showFocus, 1],
      ['ArrowRight', press('ArrowRight'), 1],
    ],
  },
  'one-time-code-field': {
    definition: oneTimeCodeField,
    props: { length: 3 },
    render: (parts, item) => (
      <div {...parts.root} style={{ width: 60 }}>
        <label {...parts.label}>Code</label>
        <div {...parts.wrapper}>
          <input {...parts.input} />
          {/* The input covers this box, and not the resting mouse. */}
          <div style={{ height: 20 }}>
            {['0', '1', '2'].map((key) => (
              <span key={key} {...item('slot', key)} />
            ))}
          </div>
        </div>
      </div>
    ),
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
    render: (parts) => (
      <div {...parts.root}>
        <span {...parts.label}>Upload</span>
        <span {...parts.valueText} />
        <div {...parts.track}>
          <div {...parts.fill} />
        </div>
      </div>
    ),
    steps: [
      ['setValue', (_root, { setValue }) => setValue!(40), 1],
      ['the same value', (_root, { setValue }) => setValue!(40), 0],
      ['the last value', (_root, { setValue }) => setValue!(100), 1],
    ],
  },
  meter: {
    definition: meter,
    render: (parts) => (
      <div {...parts.root}>
        <span {...parts.label}>Upload</span>
        <span {...parts.valueText} />
        <div {...parts.track}>
          <div {...parts.fill} />
        </div>
      </div>
    ),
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
    render: (parts) => (
      <>
        <button {...parts.trigger}>Filters</button>
        <dialog
          {...parts.root}
          aria-label="Filters"
          style={{
            position: 'fixed',
            inset: 'auto auto 0 0',
            boxSizing: 'border-box',
            width: 300,
            height: 300,
            margin: 0,
            border: 0,
            padding: 0,
          }}
        >
          <div {...parts.handle} style={{ height: 20 }} />
        </dialog>
      </>
    ),
    steps: [
      // It enters, then it has entered; Escape likewise.
      ['open', click('button'), 2],
      [
        'press the handle',
        (root) => pointer.down(find(root, 'dialog > div')),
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
    render: (parts, item) => (
      <div {...parts.root}>
        <span {...parts.label}>Quality</span>
        {['1', '2', '3', '4', '5'].map((star) => (
          <span key={star} {...item('star', star)}>
            ★<input {...item('input', star)} />
          </span>
        ))}
        <button {...parts.clear}>×</button>
      </div>
    ),
    steps: [
      ['hover a star', (root) => pointer.move(find(root, STAR)), 1],
      // Its focus, then its value.
      ['click it', click(STAR), 2],
      // A key would end the preview too.
      [
        'leave the stars',
        (root) => pointer.move(find(root, '[data-element="Label"]')),
        1,
      ],
      ['show focus', showFocus, 1],
      ['ArrowRight', press('ArrowRight'), 1],
      ['Backspace', press('Backspace'), 1],
    ],
  },
  slider: {
    definition: slider,
    props: { defaultValue: 50 },
    render: (parts) => (
      <div {...parts.root}>
        <span {...parts.label}>Price</span>
        <div {...parts.track} style={{ width: 200, height: 20 }}>
          <div {...parts.thumb}>
            <input {...parts.input} />
          </div>
        </div>
      </div>
    ),
    steps: [
      ['click the track', click('[data-element="Track"]'), 2],
      ['ArrowRight', press('ArrowRight'), 2],
    ],
  },
  'color-slider': {
    definition: colorSlider,
    props: { defaultValue: '#7a4dbf' },
    render: (parts) => (
      <div {...parts.root}>
        <span {...parts.label}>Hue</span>
        <div {...parts.track} style={{ width: 200, height: 20 }}>
          <div {...parts.thumb}>
            <input {...parts.input} />
          </div>
        </div>
      </div>
    ),
    steps: [
      ['click the track', click('[data-element="Track"]'), 2],
      ['ArrowRight', press('ArrowRight'), 2],
    ],
  },
  'date-field': {
    definition: dateField,
    props: { defaultValue: '2026-12-23', locale: 'en-US' },
    render: (parts, item) => (
      <div {...parts.root}>
        <span {...parts.label}>Due date</span>
        <div {...parts.wrapper}>
          {['0', '1', '2'].map((key) => (
            <input key={key} {...item('segment', key)} />
          ))}
        </div>
      </div>
    ),
    steps: [
      ['hover', (root) => pointer.move(find(root, 'input')), 0],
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
    render: (parts, item) => (
      <div {...parts.root}>
        <span {...parts.label}>Starts at</span>
        <div {...parts.wrapper}>
          {['0', '1', '2'].map((key) => (
            <input key={key} {...item('segment', key)} />
          ))}
        </div>
      </div>
    ),
    steps: [
      ['hover', (root) => pointer.move(find(root, 'input')), 0],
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
    render: (parts, item) => (
      <div {...parts.root}>
        <div {...parts.wrapper}>
          <span {...parts.startInput}>
            {['0', '1', '2'].map((key) => (
              <input key={key} {...item('segment', key)} />
            ))}
          </span>
          <button {...parts.trigger}>▾</button>
        </div>
        <div {...parts.popover}>
          <table {...parts.calendar}>
            <tbody>
              <tr>
                {Array.from({ length: 42 }, (_, index) => (
                  <td key={index} {...item('day', String(index))} />
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ),
    steps: [
      ['hover', (root) => pointer.move(find(root, 'button')), 0],
      ['open', click('button'), 2],
      ['ArrowRight', press('ArrowRight'), 0],
      // It closes, then its exit has ended.
      ['pick, which closes it', press('Enter'), 2],
    ],
  },
  calendar: {
    definition: calendar,
    props: { today: '2026-12-23', locale: 'en-US' },
    render: (parts, item) => (
      <div {...parts.root} aria-label="Departure">
        <button {...parts.next}>›</button>
        <table {...item('grid', '0')}>
          <tbody>
            {Array.from({ length: 6 }, (_, week) => (
              <tr key={week} {...item('week', String(week))}>
                {Array.from({ length: 7 }, (_, at) => (
                  <td key={at} {...item('day', String(week * 7 + at))}>
                    <span {...item('dayNumber', String(week * 7 + at))} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
    steps: [
      ['hover a day', (root) => pointer.move(find(root, DAY)), 0],
      ['pick it', click(DAY), 1],
      ['ArrowRight', press('ArrowRight'), 0],
      ['another month', press('PageDown'), 1],
      ['Next', click('button'), 1],
    ],
  },
  'toast-region': {
    definition: toastRegion,
    props: (index) => ({ queue: toastQueues[index] }),
    render: (parts, item) => (
      <div {...parts.root}>
        <div {...item('toast', 'saved')}>
          <span {...item('toastTitle', 'saved')}>Saved</span>
          <button {...item('toastClose', 'saved')}>×</button>
        </div>
      </div>
    ),
    steps: [
      [
        'a toast',
        async () => {
          toastQueue.add({ id: 'saved', title: 'Saved', duration: null });
        },
        1,
      ],
      ['hover', (root) => pointer.move(find(root, 'span')), 1],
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

const roots: Root[] = [];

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
  for (const root of roots.splice(0)) root.unmount();
  document.body.replaceChildren();
});

/** Two frames and a task: React renders hover updates after the event. */
const settle = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setTimeout(resolve)),
    ),
  );

/** A page of `COUNT` instances, and how often each has rendered. */
function mountPage({ definition, props, render }: Case, isReading: boolean) {
  const renders = Array.from({ length: COUNT }, () => 0);
  /** The actions of the instance the steps act on. */
  let actions: Actions = {};
  const propsOf = (index: number) =>
    typeof props === 'function' ? props(index) : (props ?? {});
  const view = (handle: Handle, index: number) => {
    if (index === COUNT / 2) actions = handle.actions as Actions;
    return render(handle.parts as Parts, handle.getItemProps as Item);
  };
  function Reading({ index }: { readonly index: number }) {
    renders[index]!++;
    const handle = useBehavior(definition, propsOf(index)) as Handle;
    useBehaviorState(handle, (state) => state);
    return view(handle, index);
  }
  function Silent({ index }: { readonly index: number }) {
    renders[index]!++;
    return view(useBehavior(definition, propsOf(index)) as Handle, index);
  }
  const Instance = isReading ? Reading : Silent;
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  const update = () =>
    flushSync(() =>
      root.render(
        renders.map((_, index) => (
          <div key={index}>
            <Instance index={index} />
          </div>
        )),
      ),
    );
  update();
  return {
    update,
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
