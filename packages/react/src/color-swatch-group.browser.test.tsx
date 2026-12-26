/**
 * ColorSwatchGroup in React where its conformance scenarios can't go: a swatch
 * picked before the page is interactive, and what it warns about.
 */

import { act } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useColorSwatchGroup } from './color-swatch-group';

let root: Root | undefined;
let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  container.remove();
  vi.restoreAllMocks();
});

type Props = NonNullable<Parameters<typeof useColorSwatchGroup>[0]>;

function Swatches({ keys, ...props }: Props & { keys: readonly string[] }) {
  const group = useColorSwatchGroup({
    items: keys.map((key) => ({ key })),
    ...props,
  });
  return (
    <div {...group.parts.root}>
      <span {...group.parts.label}>Accent color</span>
      {keys.map((key) => (
        <span key={key} {...group.getItemProps('swatch', key)}>
          <input {...group.getItemProps('input', key)} />
        </span>
      ))}
    </div>
  );
}

const radio = (index: number) => container.querySelectorAll('input')[index]!;

it('a swatch picked in the server’s page is reported once', async () => {
  const asked: unknown[] = [];
  const page = (
    <Swatches
      keys={['#ff0000', '#00ff00']}
      name="accent"
      defaultValue="#ff0000"
      onValueChange={(value) => asked.push(value)}
      onValueCommit={(value) => asked.push(['commit', value])}
    />
  );
  container.innerHTML = renderToString(page);
  expect(radio(1).getAttribute('aria-label')).toContain('green');
  expect(radio(1).style.position).toBe('absolute');
  radio(1).checked = true;
  await act(async () => {
    root = hydrateRoot(container, page);
  });
  expect(asked).toEqual(['#00ff00', ['commit', '#00ff00']]);
  expect([radio(0).checked, radio(1).checked]).toEqual([false, true]);
});

it('says when a swatch is no color, or there twice', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await act(async () => {
    root = createRoot(container);
    root.render(<Swatches keys={['red', '#ff0000', '#f00']} />);
  });
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]![0]).toContain('"red" is no color');
  expect(warn.mock.calls[0]![0]).toContain(
    '"#f00" is the color "#ff0000" again',
  );
  expect(radio(0).disabled).toBe(true);
});

it('a swatch disabled while it has focus leaves Tab the others', async () => {
  const keys = ['#ff0000', '#00ff00', '#0000ff'];
  const show = (disabledKeys: readonly string[]) =>
    act(async () =>
      root!.render(<Swatches keys={keys} disabledKeys={disabledKeys} />),
    );
  const stops = () => keys.map((_, index) => radio(index).tabIndex);
  root = createRoot(container);
  await show([]);
  await act(async () => radio(0).focus());
  expect(stops()).toEqual([0, -1, -1]);
  await show(['#ff0000']);
  expect(stops().slice(1)).toEqual([0, 0]);
});
