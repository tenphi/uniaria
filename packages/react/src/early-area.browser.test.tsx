/**
 * A color area that a person moves in the server's HTML, before React hydrates
 * it (#728): the change stays, and is told once, as Slider's is (#518).
 */

import type { AreaValue } from '@uniaria/core/dom';
import { releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { bindable, defineBehavior, event } from '@uniaria/core';
import { createArea } from '@uniaria/core/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useColorArea } from './color-area';
import { useColorPicker } from './color-picker';
import { OwnerProvider } from './owner';
import { useBehavior } from './use-behavior';

let root: Root | undefined;
const told = vi.fn<(value: unknown) => void>();
const saved = vi.fn<(value: unknown) => void>();
const all = (mock: typeof told) => mock.mock.calls.map(([value]) => value);

beforeEach(() => {
  told.mockClear();
  saved.mockClear();
});
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

type Moves = readonly (number | null)[];

/** Renders on the "server", moves the inputs without an event, hydrates. */
async function hydrate(app: ReactElement, moves: Moves) {
  const page = document.createElement('main');
  page.innerHTML = renderToString(app);
  document.body.append(page);
  const inputs = [
    ...page.querySelectorAll<HTMLInputElement>('input[type="range"]'),
  ];
  moves.forEach((to, at) => {
    if (to !== null) inputs[at]!.value = String(to);
  });
  root = hydrateRoot(page, app, { onRecoverableError: () => undefined });
  await new Promise((resolve) => setTimeout(resolve, 60));
  return inputs.map((input) => Number(input.value));
}

type Props = Parameters<typeof useColorArea>[0];
function Area(props: NonNullable<Props>) {
  const { parts } = useColorArea(props);
  return (
    <div {...parts.root}>
      <div {...parts.thumb}>
        <input {...parts.xInput} />
        <input {...parts.yInput} />
      </div>
    </div>
  );
}
const calls = { onValueChange: told, onValueCommit: saved };

// #7a4dbf is 60% and 75%.
const MOVES = [
  ['the saturation', [70, null], [70, 75]],
  ['the brightness', [null, 40], [60, 40]],
  ['both', [70, 40], [70, 40]],
] as const;

describe.each([
  ['', (app: ReactElement) => app],
  [' in Strict Mode', (app: ReactElement) => <StrictMode>{app}</StrictMode>],
])('a color area%s', (_, wrap) => {
  it.each(MOVES)('keeps %s, and tells it once', async (_what, moves, shown) => {
    const app = <Area defaultValue="#7a4dbf" {...calls} />;
    expect(await hydrate(wrap(app), moves)).toEqual(shown);
    expect(told).toHaveBeenCalledTimes(1);
    expect(all(saved)).toEqual(all(told));
  });

  it.each(['#7a4dbf', '#000000', '#ffffff', undefined])(
    'tells nothing of %s that nobody moved',
    async (color) => {
      const app = <Area {...(color && { defaultValue: color })} {...calls} />;
      await hydrate(wrap(app), []);
      expect([all(told), all(saved)]).toEqual([[], []]);
    },
  );
});

it.each(MOVES)('its owner takes %s', async (_what, moves, shown) => {
  function Owned() {
    const [value, setValue] = useState<string | null>('#7a4dbf');
    return (
      <Area
        value={value}
        onValueChange={(next) => {
          told(next);
          setValue(next as string);
        }}
      />
    );
  }
  expect(await hydrate(<Owned />, moves)).toEqual(shown);
  expect(told).toHaveBeenCalledTimes(1);
});

it('goes back where its owner refuses', async () => {
  const app = <Area value="#7a4dbf" {...calls} />;
  expect(await hydrate(app, [70, 40])).toEqual([60, 75]);
  expect(told).toHaveBeenCalledTimes(1);
  expect(all(saved)).toEqual([]);
});

it('two areas of one state object both keep theirs', async () => {
  function Two() {
    const [value, setValue] = useState({ a: '#7a4dbf', b: '#7a4dbf' });
    const set = (key: string) => (next: unknown) =>
      setValue({ ...value, [key]: next });
    return (
      <>
        <Area value={value.a} onValueChange={set('a')} />
        <Area value={value.b} onValueChange={set('b')} />
      </>
    );
  }
  expect(await hydrate(<Two />, [70, 40, null, 30])).toEqual([70, 40, 60, 30]);
});

it.each([{ isDisabled: true }, { isReadOnly: true }])(
  'takes nothing with %o',
  async (props) => {
    const app = <Area defaultValue="#7a4dbf" {...props} {...calls} />;
    expect(await hydrate(app, [70, 40])).toEqual([60, 75]);
    expect(told).not.toHaveBeenCalled();
  },
);

it.each(MOVES)('in a picker, it keeps %s', async (_what, moves, shown) => {
  function Picker() {
    const picker = useColorPicker({ defaultValue: '#7a4dbf', ...calls });
    return (
      <OwnerProvider owner={picker}>
        <div {...picker.parts.root}>
          <Area />
        </div>
      </OwnerProvider>
    );
  }
  expect(await hydrate(<Picker />, moves)).toEqual(shown);
  expect(told).toHaveBeenCalledTimes(1);
  expect(all(saved)).toEqual(all(told));
});

const pad = defineBehavior({
  name: 'pad',
  parts: ['root', 'thumb', 'xInput', 'yInput'],
  props: { value: bindable<AreaValue>({ x: 0.3, y: 0.7 }) },
  events: { valueCommit: event<AreaValue>() },
  setup: (ctx) =>
    createArea(ctx, {
      area: 'root',
      xInput: 'xInput',
      yInput: 'yInput',
      value: ctx.props.value.get,
      onChange: (value, change) => ctx.props.value.set(value, change),
      onCommit: (value) => ctx.emit('valueCommit', value),
    }),
  connect: ({ api }) => ({
    root: api.areaProps(),
    thumb: api.thumbProps(),
    xInput: api.inputProps('x'),
    yInput: api.inputProps('y'),
  }),
});

it.each([
  [[0.8, null], { x: 0.8, y: 0.7 }],
  [[null, 0.4], { x: 0.3, y: 0.4 }],
  [[0.8, 0.4], { x: 0.8, y: 0.4 }],
  // The ends that the native Home and End go to.
  [[0, null], { x: 0, y: 0.7 }],
  [[null, 1], { x: 0.3, y: 1 }],
  [[1, 1], { x: 1, y: 1 }],
  [[], undefined],
])('an area of your own moved to %o', async (moves, value) => {
  function Pad() {
    const { parts } = useBehavior(pad, {
      onValueChange: told,
      onValueCommit: saved,
    });
    return (
      <div {...parts.root}>
        <div {...parts.thumb}>
          <input {...parts.xInput} />
          <input {...parts.yInput} />
        </div>
      </div>
    );
  }
  const shown = await hydrate(<Pad />, moves);
  const { x, y } = value ?? { x: 0.3, y: 0.7 };
  expect(shown).toEqual([x, y]);
  expect(all(told)).toEqual(value ? [value] : []);
  expect(all(saved)).toEqual(value ? [value] : []);
});
