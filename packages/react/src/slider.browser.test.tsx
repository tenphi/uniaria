import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useSlider } from './slider';

const KEYS = ['0', '1', '2'];

/** A track to drag on: the thumbs on their positions, a mark at 90%. */
const LAYOUT = `
  .track { position: relative; width: 200px; height: 20px; margin: 40px; }
  .thumb, .mark {
    position: absolute;
    top: 0;
    width: 10px;
    height: 20px;
    translate: -50% 0;
  }
  .thumb { left: var(--slider-position); }
  .mark { left: 90%; }
`;

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
  document.head.querySelector('style[data-test]')?.remove();
});

/** Renders without StrictMode, to count renders exactly. */
function render(node: ReactNode): HTMLElement {
  const style = Object.assign(document.createElement('style'), {
    textContent: LAYOUT,
  });
  style.dataset.test = '';
  document.head.append(style);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(node));
  return container;
}

describe('Slider with three thumbs', () => {
  it('drags and steps a thumb without rendering again', async () => {
    let renders = 0;
    const commits: unknown[] = [];
    function Levels() {
      renders++;
      const levels = useSlider({
        defaultValue: [20, 50, 80],
        thumbLabels: ['Low', 'Medium', 'High'],
        onValueCommit: (value) => commits.push(value),
      });
      return (
        <div {...levels.parts.root}>
          <span {...levels.parts.label}>Levels</span>
          <output {...levels.parts.output} />
          <div className="track" {...levels.parts.track}>
            {KEYS.map((key) => (
              <div
                key={key}
                className="thumb"
                {...levels.getItemProps('indexedThumb', key)}
              >
                <input {...levels.getItemProps('indexedInput', key)} />
              </div>
            ))}
            <div className="mark" />
          </div>
        </div>
      );
    }
    const element = render(<Levels />);
    const thumbs = element.querySelectorAll<HTMLElement>('.thumb');
    const inputs = element.querySelectorAll('input');
    // The first paint, before the binder attaches: React renders each
    // input's value as its default.
    expect([...inputs].map((input) => input.value)).toEqual(['20', '50', '80']);
    expect(inputs[1]!.defaultValue).toBe('50');
    const group = element.querySelector<HTMLElement>('[data-uni="slider"]')!;
    renders = 0;

    await pointer.down(thumbs[1]!);
    await pointer.move(element.querySelector('.mark')!);
    // It stops at its neighbour.
    expect(group.style.getPropertyValue('--slider-position-1')).toBe('80%');
    expect(thumbs[1]!.hasAttribute('data-dragging')).toBe(true);
    await pointer.up();
    expect(commits).toEqual([[20, 80, 80]]);
    expect(element.querySelector('output')!.textContent).toBe('20 – 80 – 80');

    inputs[0]!.focus();
    await keyboard.press('ArrowRight');
    expect(inputs[0]!.value).toBe('21');
    expect(commits).toEqual([
      [20, 80, 80],
      [21, 80, 80],
    ]);
    expect(renders).toBe(0);
  });
});
