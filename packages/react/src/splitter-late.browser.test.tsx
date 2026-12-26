/** A Splitter whose owner answers after the drag has moved on (#671). */

import type { SplitterLayout } from '@uniaria/core/splitter';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { useSplitter } from './splitter';

const container = document.createElement('div');
container.style.width = '400px';
document.body.append(container);
const root = createRoot(container);
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

it('Escape takes back a layout that is still on its way', async () => {
  const answers: (() => void)[] = [];
  let commits = 0;
  function Split() {
    const [layout, setLayout] = useState<SplitterLayout | undefined>({
      a: 50,
      b: 50,
    });
    const split = useSplitter({
      panels: [{ key: 'a' }, { key: 'b' }],
      layout,
      onLayoutChange: (next) => answers.push(() => setLayout(next)),
      onLayoutCommit: () => commits++,
    });
    return (
      <div {...split.parts.root} style={{ position: 'relative', height: 40 }}>
        <div {...split.getItemProps('panel', 'a')} />
        <div {...split.getItemProps('handle', 'a')} style={{ width: 4 }} />
        <div {...split.getItemProps('panel', 'b')} />
        <i
          style={{
            position: 'absolute',
            left: 300,
            width: 2,
            height: 40,
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  }
  flushSync(() => root.render(<Split />));
  const handle = container.querySelector<HTMLElement>('[role="slider"]')!;
  await pointer.down(handle);
  await pointer.move(container.querySelector('i')!);
  // Before the first answer: it still shows where the drag began.
  await keyboard.press('Escape');
  await pointer.up();
  expect(answers.length).toBeGreaterThan(1);
  for (const answer of answers) flushSync(answer);
  expect(handle.getAttribute('aria-valuenow')).toBe('50');
  expect(commits).toBe(0);
});
