import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick } from 'vue';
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

let app: App | undefined;
let container: HTMLElement | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
  document.head.querySelector('style[data-test]')?.remove();
});

describe('Slider with three thumbs', () => {
  it('drags and steps a thumb without rendering again', async () => {
    let renders = 0;
    const commits: unknown[] = [];
    const Levels = defineComponent(() => {
      const levels = useSlider({
        defaultValue: [20, 50, 80],
        thumbLabels: ['Low', 'Medium', 'High'],
        onValueCommit: (value) => commits.push(value),
      });
      return () => {
        renders++;
        return h('div', levels.parts.root, [
          h('span', levels.parts.label, 'Levels'),
          h('output', levels.parts.output),
          h('div', { class: 'track', ...levels.parts.track }, [
            ...KEYS.map((key) =>
              h(
                'div',
                {
                  key,
                  class: 'thumb',
                  ...levels.getItemProps('indexedThumb', key),
                },
                [h('input', levels.getItemProps('indexedInput', key))],
              ),
            ),
            h('div', { class: 'mark' }),
          ]),
        ]);
      };
    });
    const style = Object.assign(document.createElement('style'), {
      textContent: LAYOUT,
    });
    style.dataset.test = '';
    document.head.append(style);
    container = document.createElement('div');
    document.body.append(container);
    app = createApp({ render: () => h(Levels) });
    app.mount(container);
    await nextTick();
    const thumbs = container.querySelectorAll<HTMLElement>('.thumb');
    const inputs = container.querySelectorAll('input');
    // Vue renders each input's value once, as its default.
    expect(inputs[1]!.defaultValue).toBe('50');
    const group = container.querySelector<HTMLElement>('[data-uni="slider"]')!;
    renders = 0;

    await pointer.down(thumbs[1]!);
    await pointer.move(container.querySelector('.mark')!);
    // It stops at its neighbour.
    expect(group.style.getPropertyValue('--slider-position-1')).toBe('80%');
    expect(thumbs[1]!.hasAttribute('data-dragging')).toBe(true);
    await pointer.up();
    expect(commits).toEqual([[20, 80, 80]]);
    expect(container.querySelector('output')!.textContent).toBe('20 – 80 – 80');

    inputs[0]!.focus();
    await keyboard.press('ArrowRight');
    expect(inputs[0]!.value).toBe('21');
    expect(commits).toEqual([
      [20, 80, 80],
      [21, 80, 80],
    ]);
    await nextTick();
    expect(renders).toBe(0);
  });
});
