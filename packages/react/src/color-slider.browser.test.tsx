/**
 * ColorSlider in React where its conformance scenarios can't go: a color space
 * of your own, a picker elsewhere on the page, a cancelled change, an owner
 * that rounds, and what it warns about.
 */

import type { ColorTextSpace } from '@uniaria/core/colors';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { act } from 'react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useColorPicker } from './color-picker';
import type { ColorPickerHandle } from './color-picker';
import { useColorSlider } from './color-slider';
import { OwnerProvider } from './owner';

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});
const render = (node: ReactNode) => act(async () => root.render(node));

type Props = NonNullable<Parameters<typeof useColorSlider>[0]>;

function Slider(props: Props) {
  const slider = useColorSlider(props);
  return (
    <div {...slider.parts.root}>
      <div {...slider.parts.track} style={{ width: 200, height: 20 }}>
        <div
          {...slider.parts.thumb}
          style={{ position: 'relative', width: 20, height: 20 }}
        >
          <i
            data-near=""
            style={{ position: 'absolute', left: 9.4, width: 2, height: 2 }}
          />
          <input {...slider.parts.input} />
        </div>
      </div>
    </div>
  );
}

const input = () => container.querySelector('input')!;
const PURPLE = '#7a4dbf';

/** Hue, and how far from gray: two axes nobody else has. */
const own: ColorTextSpace = {
  name: 'own',
  channels: [
    { key: 'tone', label: 'Tone', min: 0, max: 100, step: 1 },
    { key: 'warmth', label: 'Warmth', min: 0, max: 100, step: 1 },
  ],
  toRgb: ([tone = 0, warmth = 0]) => [
    tone / 100,
    tone / 200,
    (tone * (100 - warmth)) / 10000,
  ],
  fromRgb: ([red, , blue]) => [red * 100, red ? (1 - blue / red) * 100 : 0],
  parse(text) {
    const match = /^own (\d+) (\d+)$/.exec(text);
    return (
      match && { channels: [Number(match[1]), Number(match[2])], alpha: 1 }
    );
  },
  format: (channels) => `own ${channels.map(Math.round).join(' ')}`,
};

it('moves a channel of a space of your own, and writes its text', async () => {
  const onValueChange = vi.fn();
  await render(
    <StrictMode>
      <Slider
        defaultValue="own 50 20"
        format={own}
        space={own}
        channel="warmth"
        onValueChange={onValueChange}
      />
    </StrictMode>,
  );
  expect(input().value).toBe('20');
  expect(input().getAttribute('aria-label')).toBe('Warmth');
  input().focus();
  await keyboard.press('ArrowRight');
  expect(onValueChange.mock.calls.map(([value]) => value as string)).toEqual([
    'own 50 21',
  ]);
});

it('edits the picker it is given, also outside of it, or none', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  function Page({ isApart = false }: { isApart?: boolean }) {
    const picker: ColorPickerHandle = useColorPicker({ defaultValue: PURPLE });
    return (
      <>
        <OwnerProvider owner={picker}>
          <div {...picker.parts.root}>
            <Slider picker={null} />
          </div>
        </OwnerProvider>
        {isApart ? null : <Slider picker={picker} />}
      </>
    );
  }
  await render(<Page />);
  const values = [...container.querySelectorAll('input')].map(
    ({ value }) => value,
  );
  expect(values).toEqual(['0', '264']);
  expect(warn).not.toHaveBeenCalled();
});

it('a cancelled change moves nothing, and the next step starts there', async () => {
  const asked: unknown[] = [];
  await render(
    <Slider
      defaultValue={PURPLE}
      channel="red"
      onValueChange={(value, details) => {
        asked.push(value);
        details.cancel();
      }}
      onValueCommit={(value) => asked.push(['commit', value])}
    />,
  );
  input().focus();
  await keyboard.press('ArrowRight');
  await keyboard.press('ArrowRight');
  expect(asked).toEqual(['#7b4dbf', '#7b4dbf']);
  expect(input().value).toBe('122');
});

it('an owner that writes the color in its own way keeps the thumb', async () => {
  const commits: unknown[] = [];
  function Page() {
    const [value, setValue] = useState<string | null>('#808080');
    return (
      <Slider
        value={value}
        channel="saturation"
        // It drops the hue, so gray would come back at red.
        onValueChange={(next) => setValue(next && next.toUpperCase())}
        onValueCommit={(next) => commits.push(next)}
      />
    );
  }
  await render(<Page />);
  input().focus();
  for (let step = 0; step < 3; step++) await keyboard.press('ArrowRight');
  expect(input().value).toBe('3');
  expect(commits).toHaveLength(3);
});

it('a press on the thumb changes nothing, though the hand shakes and it is between two steps', async () => {
  const onValueChange = vi.fn();
  // 59.7%, so a step beside it would be another color.
  await render(
    <Slider
      defaultValue={PURPLE}
      channel="saturation"
      onValueChange={onValueChange}
    />,
  );
  await pointer.down(container.querySelector('[data-element="Thumb"]')!);
  await pointer.move(container.querySelector('[data-near]')!);
  await pointer.up();
  expect(onValueChange).not.toHaveBeenCalled();
});

it('says what is wrong with its channel, its value and its place', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const heard = () => warn.mock.calls.map(([text]) => String(text));
  await render(
    <>
      <Slider channel="red" space="hsl" />
      <Slider channel="alpha" />
      <Slider value="purple" />
    </>,
  );
  expect(heard()).toHaveLength(3);
  expect(heard()[0]).toContain('no channel "red"');
  expect(heard()[1]).toContain('needs `hasAlpha`');
  expect(heard()[2]).toContain('"purple" is no color');
  warn.mockClear();
  function Page() {
    const picker = useColorPicker({ defaultValue: PURPLE });
    return (
      <OwnerProvider owner={picker}>
        <div {...picker.parts.root}>
          <Slider defaultValue="#ff0000" />
        </div>
      </OwnerProvider>
    );
  }
  await render(<Page />);
  expect(heard()).toHaveLength(1);
  expect(heard()[0]).toContain('inside a ColorPicker');
});
