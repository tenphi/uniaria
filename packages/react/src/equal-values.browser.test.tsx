/**
 * An owner that stores less than a person points at: a color as text, a place
 * in whole percents. Many places are one value then, and the owner hears of it
 * once, as every bindable's does, also after a change that waited for its
 * answer (#646).
 */

import { bindable, defineBehavior } from '@uniaria/core';
import { createArea } from '@uniaria/core/dom';
import { slider } from '@uniaria/core/slider';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useBehavior } from './index';

let root: Root;
let container: HTMLElement;
const asked: string[] = [];

beforeEach(() => {
  asked.length = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

/** A place such as "60% 50%", kept in whole percents. */
const focalPoint = defineBehavior({
  name: 'focal-point',
  parts: ['root', 'thumb', 'xInput', 'yInput'],
  props: { value: bindable('50% 50%') },
  setup(ctx) {
    const axis = () => ({ min: 0, max: 100, step: 0.1 });
    return createArea(ctx, {
      area: 'root',
      xInput: 'xInput',
      yInput: 'yInput',
      value() {
        const [x = 0, y = 0] = ctx.props.value.get().split(' ').map(parseFloat);
        return { x, y };
      },
      onChange: ({ x, y }, change) =>
        void ctx.props.value.set(`${Math.round(x)}% ${Math.round(y)}%`, change),
      x: axis,
      y: axis,
    });
  },
  connect: ({ api }) => ({
    root: api.areaProps(),
    thumb: api.thumbProps(),
    xInput: api.inputProps('x'),
    yInput: api.inputProps('y'),
  }),
});

/** A gray: the red, green and blue of its slider's number, and black below 5. */
const grays = defineBehavior({
  name: 'grays',
  parts: ['root', 'track', 'thumb', 'input'],
  props: { value: bindable('gray 0') },
  setup(ctx) {
    return ctx.use(
      slider,
      () => ({
        value: Number(ctx.props.value.get().slice(5)),
        onValueChange: (next: unknown, details: { cancel(): void }) => {
          const gray = Number(next) < 50 ? 0 : Number(next);
          ctx.props.value.set(`gray ${gray}`, details);
        },
      }),
      {
        parts: {
          root: 'root',
          track: 'track',
          thumb: 'thumb',
          input: 'input',
          label: null,
          output: null,
          fill: null,
          endThumb: null,
          endInput: null,
          description: null,
          error: null,
          errorText: null,
        },
      },
    );
  },
  connect({ api }) {
    const { root: own, track, thumb, input } = api.connect();
    return { root: own, track, thumb, input };
  },
});

const show = (node: ReactNode) => flushSync(() => root.render(node));
const marks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((at) => (
  <i
    key={at}
    data-at={at}
    style={{
      position: 'absolute',
      left: 100 + at,
      top: 50,
      width: 1,
      height: 1,
      pointerEvents: 'none',
    }}
  />
));
const mark = (at: number) => container.querySelector(`[data-at="${at}"]`)!;

it('a place in whole percents is reported once', async () => {
  function Focal() {
    const [value, setValue] = useState('50% 50%');
    const { parts } = useBehavior(focalPoint, {
      value,
      onValueChange(next: string) {
        asked.push(next);
        // Before the next move, on a busy machine too.
        flushSync(() => setValue(next));
      },
    });
    return (
      <div {...parts.root}>
        <div {...parts.thumb}>
          <input {...parts.xInput} aria-label="X" />
          <input {...parts.yInput} aria-label="Y" />
        </div>
        {marks}
      </div>
    );
  }
  show(
    <div style={{ width: 1000 }}>
      <Focal />
    </div>,
  );
  // Not in the props: the area writes styles of its own.
  Object.assign(container.querySelector<HTMLElement>('[data-uni]')!.style, {
    position: 'relative',
    height: '100px',
  });
  await pointer.down(mark(0));
  // A pixel is a tenth of a percent.
  for (let at = 1; at < 10; at++) await pointer.move(mark(at));
  await pointer.up();
  const again = asked.filter((each, index) => each === asked[index - 1]);
  expect(again).toEqual([]);
  expect(asked.length).toBeLessThanOrEqual(2);
});

it('a slider whose owner holds one value for many places', async () => {
  function Grays() {
    const [value, setValue] = useState('gray 60');
    const { parts } = useBehavior(grays, {
      value,
      onValueChange(next: string) {
        asked.push(next);
        setValue(next);
      },
    });
    return (
      <div {...parts.root}>
        <div {...parts.track}>
          <div {...parts.thumb}>
            <input {...parts.input} aria-label="Gray" />
          </div>
        </div>
      </div>
    );
  }
  show(<Grays />);
  const input = container.querySelector('input')!;
  input.focus();
  await keyboard.press('Home');
  // Black already, wherever it goes from there.
  for (let time = 0; time < 4; time++) await keyboard.press('ArrowRight');
  await keyboard.press('Home');
  expect(asked).toEqual(['gray 0']);
  await keyboard.press('End');
  expect(asked).toEqual(['gray 0', 'gray 100']);
});
