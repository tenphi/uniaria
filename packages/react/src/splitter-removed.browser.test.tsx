/** Panels and handles that a render takes away while one is dragged (#630). */

import type { SplitterLayout } from '@uniaria/core/splitter';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { Fragment, StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mergeProps } from './merge-props';
import { useSplitter } from './splitter';

let root: Root;
let container: HTMLElement;
const errors: string[] = [];
const onError = (event: ErrorEvent) => {
  errors.push(event.message);
  event.preventDefault();
};

beforeEach(() => {
  errors.length = 0;
  window.addEventListener('error', onError);
  container = document.createElement('div');
  container.style.width = '600px';
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  window.removeEventListener('error', onError);
  root.unmount();
  container.remove();
});

const KEYS = ['a', 'b', 'c'];
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const find = (key: string) =>
  container.querySelector<HTMLElement>(`[aria-label="${key}"]`)!;

/** Moves the pointer to a point of the page. */
async function moveTo(x: number, y: number) {
  const spot = document.createElement('i');
  spot.style.cssText = `position: fixed; left: ${x - 1}px; top: ${y - 1}px;
    width: 2px; height: 2px; pointer-events: none`;
  document.body.append(spot);
  await pointer.move(spot);
  spot.remove();
}

interface SplitProps {
  readonly keys: readonly string[];
  readonly hidden?: string;
  readonly isControlled: boolean;
  readonly commits: SplitterLayout[];
}

function Split({ keys, hidden, isControlled, commits }: SplitProps) {
  const [layout, setLayout] = useState<SplitterLayout>();
  const split = useSplitter({
    panels: keys.map((key) => ({ key })),
    ...(isControlled ? { layout, onLayoutChange: setLayout } : {}),
    onLayoutCommit: (next) => commits.push(next),
  });
  return (
    <div {...split.parts.root}>
      {keys.map((key, index) => (
        <Fragment key={key}>
          <div {...split.getItemProps('panel', key)} data-panel="">
            <i style={{ display: 'block', height: 50 }} />
          </div>
          {index < keys.length - 1 && key !== hidden && (
            <div
              {...mergeProps(split.getItemProps('handle', key), {
                'aria-label': key,
                style: { flex: 'none', width: 4 },
              })}
            />
          )}
        </Fragment>
      ))}
    </div>
  );
}

describe.each([
  ['uncontrolled', false],
  ['controlled', true],
])('%s', (_name, isControlled) => {
  async function drag(key: string, next: Partial<SplitProps> | null) {
    const commits: SplitterLayout[] = [];
    const render = (props: Partial<SplitProps>) =>
      flushSync(() =>
        root.render(
          <StrictMode>
            <Split {...{ keys: KEYS, isControlled, commits, ...props }} />
          </StrictMode>,
        ),
      );
    render({});
    await settle();
    const { left, top } = find(key).getBoundingClientRect();
    await pointer.down(find(key));
    await moveTo(left + 12, top + 25);
    await settle();
    expect(find(key).hasAttribute('data-dragging')).toBe(true);
    if (next) render(next);
    else flushSync(() => root.render(null));
    await settle();
    for (const by of [30, 60]) {
      await moveTo(left + by, top + 25);
    }
    await moveTo(300, 300);
    await pointer.up();
    await settle();
    expect(errors).toEqual([]);
    expect(container.querySelector('[data-dragging]')).toBeNull();
    expect(getComputedStyle(document.body).cursor).toBe('auto');
    expect(commits).toHaveLength(1);
    return commits[0]!;
  }
  const widths = () =>
    [...container.querySelectorAll<HTMLElement>('[data-panel]')].map(
      (panel) => panel.offsetWidth,
    );

  it.each([
    [['a'], 'a'],
    [['b'], 'b'],
    [['a'], 'b'],
    [['b', 'c'], 'a'],
    [['c'], 'b'],
  ])('panels %o go away, dragging %s', async (gone, key) => {
    const keys = KEYS.filter((each) => !gone.includes(each));
    const commit = await drag(key, { keys });
    expect(widths()).toHaveLength(keys.length);
    expect(widths().reduce((one, other) => one + other)).toBeCloseTo(600, -1);
    expect(
      Object.values(commit).reduce((one, other) => one + other),
    ).toBeCloseTo(100);
  });

  it('the handle goes away', async () => {
    const commit = await drag('a', { hidden: 'a' });
    expect(widths()[0]).toBeCloseTo(commit['a']! * 5.96, 0);
  });

  it('the splitter goes away', async () => {
    await drag('b', null);
    expect(container.childElementCount).toBe(0);
  });
});
