import { defineBehavior, event, prop } from '@uniaria/core';
import { createAgent } from '@uniaria/core/agent';
import { afterEach, describe, expect, it } from 'vitest';

import { defineElement } from './define-element';

const forget = () => {
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
};

afterEach(() => {
  document.body.replaceChildren();
  forget();
});

/**
 * A button that clears, as an app might define one: it takes `clear` only
 * while it can, and tells the bridge so (`isShown`).
 */
const clearing = defineBehavior({
  name: 'test-clearing',
  parts: ['root'],
  props: { canClear: prop(false) },
  events: { clear: event<null>() },
  setup(ctx) {
    return {
      canClear: () => ctx.props.canClear(),
      clear: () => ctx.emit('clear', null),
    };
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  agent: {
    kind: 'clearing',
    actions: {
      clear: { run: (api) => api.clear(), isShown: (api) => api.canClear() },
      ping: { run: () => undefined },
    },
  },
});
defineElement(clearing);

function render(attributes: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-test-clearing ${attributes}>
      <div data-uni="test-clearing" role="group" aria-label="Filters"></div>
    </uni-test-clearing>`;
  document.body.append(container);
  return container.querySelector('uni-test-clearing')!;
}

const listed = () =>
  createAgent()
    .snapshot()
    .find((entry) => entry.component === 'clearing');

describe('an action a definition takes now', () => {
  it('is listed and run only while its isShown() says so', async () => {
    const host = render('');
    const cleared: unknown[] = [];
    host.addEventListener('clear', (each) => cleared.push(each));
    expect(listed()?.actions).toEqual(['ping']);
    const refused = await createAgent().act({
      steps: [{ ref: 'Filters', action: 'clear' }],
    });
    expect(refused.ok).toBe(false);
    expect(refused.error?.message).toContain('takes no clear now');
    expect(cleared).toEqual([]);

    host.setAttribute('can-clear', '');
    expect(listed()?.actions).toEqual(['clear', 'ping']);
    const result = await createAgent().act({
      steps: [{ ref: 'Filters', action: 'clear' }],
    });
    expect(result.error).toBeUndefined();
    expect(cleared).toHaveLength(1);
  });
});
