import { createAgent } from '@uniaria/core/agent';
import { afterEach, expect, it } from 'vitest';

import './tag-group';
import type { UniTagGroupElement } from './tag-group';

afterEach(() => {
  document.body.replaceChildren();
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
});

function render(attributes: string): UniTagGroupElement {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-tag-group ${attributes}>
      <div data-uni="tag-group">
        <span data-element="Label">Fruit</span>
        <div data-element="List">
          <div data-element="Tag" data-key="apple">
            <div data-element="TagCell" data-key="apple">Apple</div>
          </div>
          <div data-element="Tag" data-key="banana">
            <div data-element="TagCell" data-key="banana">Banana</div>
          </div>
        </div>
      </div>
    </uni-tag-group>`;
  document.body.append(container);
  return container.querySelector('uni-tag-group')!;
}

const listed = () =>
  createAgent()
    .snapshot()
    .find((entry) => entry.component === 'tag-group');

// React Aria's `clearSelection` keeps a selection that can't be empty.
it("offers an agent no clear, and refuses an empty setValue, while the selection can't be empty", async () => {
  const host = render(
    'selection-mode="multiple" allows-empty-selection="false"',
  );
  host.defaultValue = ['apple'];
  const changes: unknown[] = [];
  host.addEventListener('valuechange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  expect(listed()).toMatchObject({ value: ['apple'], actions: ['setValue'] });

  const cleared = await createAgent().act({
    steps: [{ ref: 'Fruit', action: 'clear' }],
  });
  expect(cleared.ok).toBe(false);
  expect(cleared.error?.message).toContain('takes no clear now');

  const emptied = await createAgent().act({
    steps: [{ ref: 'Fruit', action: 'setValue', args: [[]] }],
  });
  expect(emptied.ok).toBe(false);
  expect(emptied.error?.message).toContain("didn't take");
  expect(host.instance.getState().value).toEqual(['apple']);
  expect(changes).toEqual([]);

  // Another selection takes.
  const set = await createAgent().act({
    steps: [{ ref: 'Fruit', action: 'setValue', args: [['Banana']] }],
  });
  expect(set.error).toBeUndefined();
  expect(host.instance.getState().value).toEqual(['banana']);
});
