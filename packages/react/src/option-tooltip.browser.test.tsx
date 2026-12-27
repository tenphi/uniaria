/**
 * A list's option tooltip (items spec, Option tooltips) stays open on the option
 * that the mouse rests on, or that has visible focus, whatever the mouse left
 * on its way there.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useListbox } from './listbox';
import { useTooltip } from './tooltip';

const CLOSE_DELAY = 300;

const FRUITS = ['Apple', 'Banana', 'Cherry'].map((textValue) => ({
  key: textValue.toLowerCase(),
  textValue,
}));

let root: Root;
let told: string[] = [];

beforeEach(() => {
  told = [];
  root = createRoot(document.body.appendChild(document.createElement('main')));
});

afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

function Fruit({ closeDelay = CLOSE_DELAY }: { closeDelay?: number }) {
  const full = useTooltip({
    relation: 'none',
    delay: 0,
    closeDelay,
    positionArea: 'right',
    onOpenChange: (isOpen, { reason }) =>
      told.push(`${isOpen ? 'open' : 'close'}:${reason}`),
  });
  const fruit = useListbox({ items: FRUITS, optionTooltip: full.instance });
  return (
    <>
      <div {...fruit.parts.root}>
        <span {...fruit.parts.label}>Fruit</span>
        <ul
          {...fruit.parts.list}
          style={{ display: 'grid', gap: 12, width: 100, padding: 0 }}
        >
          {FRUITS.map(({ key, textValue }) => (
            <li key={key} {...fruit.getItemProps('option', key)} data-t={key}>
              {textValue}
            </li>
          ))}
        </ul>
      </div>
      <div {...full.parts.root} data-t="tooltip">
        <span {...full.parts.text} />
      </div>
    </>
  );
}

const at = (name: string) =>
  document.querySelector<HTMLElement>(`[data-t="${name}"]`)!;
const shown = () =>
  at('tooltip').matches(':popover-open') ? at('tooltip').textContent : null;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The mouse goes from one to the other in one task, on any machine. */
function go(from: HTMLElement, to: HTMLElement): void {
  const send = (type: string, target: Element, relatedTarget: Element) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType: 'mouse',
        relatedTarget,
      }),
    );
  send('pointerout', from, to);
  send('pointerover', to, from);
}

async function openOnApple(closeDelay?: number): Promise<void> {
  flushSync(() => root.render(<Fruit closeDelay={closeDelay} />));
  await pointer.move(at('apple'));
  await expect.poll(shown).toBe('Apple');
}

it('stays on another option that the mouse goes to', async () => {
  await openOnApple();
  await pointer.move(at('cherry'));
  await expect.poll(shown).toBe('Cherry');
  await pause(CLOSE_DELAY + 100);
  expect([shown(), told]).toEqual(['Cherry', ['open:hover']]);
});

it.each([
  ['another option', 'banana', 'Banana'],
  ['the same option', 'apple', 'Apple'],
])('stays as the mouse crosses the space before %s', async (_, key, text) => {
  await openOnApple();
  const list = at('apple').parentElement!;
  go(at('apple'), list);
  go(list, at(key));
  await pause(CLOSE_DELAY + 100);
  expect([shown(), told]).toEqual([text, ['open:hover']]);
});

it('stays on the option that gets visible focus after the mouse left', async () => {
  await openOnApple(1000);
  go(at('apple'), document.body);
  await keyboard.press('Tab');
  await expect.poll(() => document.activeElement).toBe(at('apple'));
  await pause(1100);
  expect(shown()).toBe('Apple');
});

it('closes once the mouse has left the list', async () => {
  await openOnApple();
  go(at('apple'), at('banana'));
  go(at('banana'), document.body);
  await expect.poll(shown).toBe(null);
  expect(told).toEqual(['open:hover', 'close:hover']);
});
