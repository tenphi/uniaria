import { createAgent } from '@uniaria/core/agent';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSelect } from './select';
import { useSwitch } from './switch';

let root: Root | undefined;
let container: HTMLElement | undefined;

function render(node: ReactNode): HTMLElement {
  if (!root) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  }
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container!;
}

/** Forgets the components earlier tests left, which the bridge remembers. */
const forget = () => {
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
};

afterEach(() => {
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
  forget();
});

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

describe('the agent bridge on a React page', () => {
  it('drives the components, re-rendering nothing a person would not', async () => {
    let renders = 0;
    const onSelectedChange = vi.fn();
    function Settings() {
      renders++;
      const wifi = useSwitch({ onSelectedChange });
      const fruit = useSelect({ items: FRUIT });
      return (
        <>
          <label {...wifi.parts.root}>
            <input {...wifi.parts.input} />
            <span {...wifi.parts.label}>Wi-Fi</span>
          </label>
          <div {...fruit.parts.root}>
            <span {...fruit.parts.label}>Fruit</span>
            <button {...fruit.parts.trigger}>
              <span {...fruit.parts.value} />
            </button>
            <div {...fruit.parts.popover}>
              <div {...fruit.parts.list}>
                {FRUIT.map(({ key, textValue }) => (
                  <div key={key} {...fruit.getItemProps('option', key)}>
                    {textValue}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      );
    }
    const page = render(<Settings />);
    const agent = createAgent();
    expect(
      agent.snapshot().map(({ component, label }) => [component, label]),
    ).toEqual([
      ['switch', 'Wi-Fi'],
      ['select', 'Fruit'],
    ]);
    const before = renders;
    const result = await agent.act({
      steps: [
        { ref: 'Wi-Fi', action: 'setChecked', args: [true] },
        { ref: 'Fruit', action: 'setValue', args: ['Banana'] },
      ],
    });
    expect(result.ok).toBe(true);
    // Uncontrolled values go to the DOM, never through a render.
    expect(renders).toBe(before);
    expect(page.querySelector('input')!.checked).toBe(true);
    expect(onSelectedChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ source: 'agent' }),
    );
    expect(Object.values(result.values)).toEqual([true, 'banana']);
  });
});
