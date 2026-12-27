/**
 * What ColorSlider and ColorArea commit when the app answers late, or with a
 * color of its own: the same as Slider and `createArea` do (#671).
 */

import { parseColor } from '@uniaria/core/colors';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useColorArea } from './color-area';
import { useColorPicker } from './color-picker';
import { useColorSlider } from './color-slider';
import { OwnerProvider } from './owner';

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

interface SliderProps extends AppProps {
  readonly channel?: string;
  readonly format?: 'hsl';
}
function Red({ channel = 'red', format, ...app }: SliderProps) {
  const { parts } = useColorSlider({
    ...useApp(app),
    channel,
    ...(format && { format }),
  });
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

/** What a phone's screen reader does with a swipe. */
const swipe = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

it('an answer in another format is the answer, though it is rounded', async () => {
  // 50.5% is asked for, and `rgb(255 3 3)` reads as 50.6%.
  show(
    <Red
      first="#ff0000"
      isLate
      channel="lightness"
      format="hsl"
      answer={(value) => {
        const [red, green, blue] = parseColor(value!)!.rgb.map((each) =>
          Math.round(each * 255),
        );
        return `rgb(${red} ${green} ${blue})`;
      }}
    />,
  );
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp'] as const) {
    await keyboard.down(key);
  }
  await keyboard.up('ArrowUp');
  await answer();
  expect(commits).toHaveLength(1);
  expect(commits[0]).toBe('rgb(255 15 15)');
});

it('a swipe on one axis leaves what was asked for on the other', async () => {
  show(<Area first="#ff0000" isLate />);
  const [x, y] = container.querySelectorAll('input');
  swipe(x!, '50');
  swipe(y!, '50');
  // Saturation 50 and brightness 50, not saturation 100 again.
  expect(asked).toEqual(['#ff8080', '#804040']);
  swipe(x!, '100');
  // The axis shows it already, and it is still asked for.
  expect(asked[2]).toBe('#800000');
});

it('an arrow key steps on from the last color, though an end shows', async () => {
  show(<Red first="#ff0000" isLate />);
  await pointer.down(container.querySelector('[data-element="Track"]')!);
  await pointer.up();
  const before = Number.parseInt(asked[0]!.slice(1, 3), 16);
  container.querySelector('input')!.focus();
  // The thumb is still at 255.
  await keyboard.press('ArrowLeft');
  await keyboard.press('ArrowRight');
  const reds = asked.map((each) => Number.parseInt(each!.slice(1, 3), 16));
  expect(reds.slice(0, 2)).toEqual([before, before - 1]);
  expect(reds).not.toContain(255);
});

describe('in a picker, after a form’s reset (#716)', () => {
  function PickerSlider() {
    const { parts } = useColorSlider({ channel: 'red' });
    return (
      <div {...parts.track}>
        <input {...parts.input} />
      </div>
    );
  }
  function PickerArea() {
    const { parts } = useColorArea();
    return (
      <div {...parts.root} style={{ width: 100, height: 100 }}>
        <div {...parts.thumb}>
          <input {...parts.xInput} />
          <input {...parts.yInput} />
        </div>
      </div>
    );
  }
  function Picker({ isArea }: { readonly isArea: boolean }) {
    const picker = useColorPicker(useApp({ first: '#804040', isLate: true }));
    return (
      <form>
        <OwnerProvider owner={picker}>
          <div {...picker.parts.root}>
            {isArea ? <PickerArea /> : <PickerSlider />}
            <input {...picker.parts.hiddenInput} />
          </div>
        </OwnerProvider>
      </form>
    );
  }

  it.each([
    ['slider', 'End', true],
    ['slider', 'End', false],
    ['area', 'Home', true],
    ['area', 'Home', false],
  ])(
    'its %s commits %s again, an app that is late: %s',
    async (piece, key, isLate) => {
      show(<Picker isArea={piece === 'area'} />);
      await keyboard.press(key);
      await answer();
      const [first] = commits;
      expect(commits).toHaveLength(1);
      container.querySelector('form')!.reset();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(asked.at(-1)).toBe('#804040');
      if (!isLate) await answer();
      await keyboard.press(key);
      await answer();
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(asked.at(-1)).toBe(first);
      expect(commits).toEqual([first, first]);
    },
  );
});
