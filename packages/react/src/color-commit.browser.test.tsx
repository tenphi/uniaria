/**
 * What ColorSlider and ColorArea commit when the app answers late, or with a
 * color of its own: the same as Slider and `createArea` do (#671).
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useColorArea } from './color-area';
import { useColorSlider } from './color-slider';

type Value = string | null;

let root: Root;
let container: HTMLElement;
let asked: Value[];
let commits: Value[];
/** What the app still has to say, the oldest first. */
let answers: (() => void)[];
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  asked = [];
  commits = [];
  answers = [];
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

interface AppProps {
  readonly first: string;
  readonly isLate?: boolean;
  readonly answer?: (value: Value) => Value;
}
const useApp = ({ first, isLate, answer = (value) => value }: AppProps) => {
  const [value, setValue] = useState<Value>(first);
  return {
    value,
    onValueChange(next: Value) {
      asked.push(next);
      if (isLate) answers.push(() => setValue(answer(next)));
      else setValue(answer(next));
    },
    onValueCommit: (next: Value) => void commits.push(next),
  };
};

function Red(props: AppProps) {
  const { parts } = useColorSlider({ ...useApp(props), channel: 'red' });
  return (
    <div {...parts.root}>
      <div
        {...parts.track}
        style={{ position: 'relative', width: 200, height: 20 }}
      >
        <div
          {...parts.thumb}
          style={{
            position: 'absolute',
            left: 'calc(var(--slider-position) - 5px)',
            width: 10,
            height: 20,
          }}
        >
          <input {...parts.input} />
        </div>
      </div>
    </div>
  );
}

function Area(props: AppProps) {
  const { parts } = useColorArea(useApp(props));
  return (
    <div {...parts.root} style={{ width: 100, height: 100 }}>
      <div {...parts.thumb}>
        <input {...parts.xInput} />
        <input {...parts.yInput} />
      </div>
    </div>
  );
}

const show = (node: React.ReactNode) => {
  flushSync(() => root.render(node));
  container.querySelector('input')!.focus();
};
const wait = () => new Promise((resolve) => setTimeout(resolve));
/** The app answers until `left` changes wait. */
const answer = async (left = 0) => {
  while (answers.length > left) {
    flushSync(answers.shift()!);
    await wait();
  }
};
const thumb = () => container.querySelector('[data-element="Thumb"]')!;

it('an app that limits the color commits what it shows, once', async () => {
  show(<Red first="#000000" answer={() => '#800000'} />);
  await keyboard.press('End');
  expect(asked).toEqual(['#ff0000']);
  expect(commits).toEqual(['#800000']);
  await keyboard.press('End');
  expect(commits).toEqual(['#800000']);
});

it('so it is for an area', async () => {
  show(<Area first="#ffffff" answer={() => '#eeeeee'} />);
  await keyboard.press('ArrowDown');
  expect(asked).toHaveLength(1);
  expect(commits).toEqual(['#eeeeee']);
});

it('a late answer is committed, also after a press that asks for nothing', async () => {
  show(<Red first="#000000" isLate />);
  await keyboard.press('End');
  await pointer.down(thumb());
  await pointer.up();
  expect(asked).toEqual(['#ff0000']);
  expect(commits).toEqual([]);
  await answer();
  expect(commits).toEqual(['#ff0000']);
});

it('a held key commits what it reached, then its last color', async () => {
  show(<Red first="#000000" isLate />);
  await keyboard.down('ArrowRight');
  await answer();
  await keyboard.down('ArrowRight');
  await keyboard.up('ArrowRight');
  expect(commits).toEqual(['#010000']);
  await answer();
  expect(commits).toEqual(['#010000', '#020000']);
});

it('a color of the app’s own, set late, commits nothing', async () => {
  show(<Red first="#000000" isLate answer={() => '#00ff00'} />);
  await keyboard.press('End');
  await answer();
  expect(commits).toEqual([]);
});

it('Escape goes back to a color on its way, which is committed then', async () => {
  show(<Red first="#000000" isLate />);
  await keyboard.press('End');
  await pointer.down(container.querySelector('[data-element="Track"]')!);
  expect(asked).toHaveLength(2);
  await keyboard.press('Escape');
  await pointer.up();
  expect(asked[2]).toBe('#ff0000');
  await answer();
  expect(commits).toEqual(['#ff0000']);
});
