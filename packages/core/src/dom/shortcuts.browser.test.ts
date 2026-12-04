import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { isApple } from './platform';
import { ariaKeyshortcuts, matchesShortcut } from './shortcuts';

let input: HTMLInputElement | undefined;

afterEach(() => {
  input?.remove();
  input = undefined;
});

it('matches a real press of mod and a letter, by the event’s window', async () => {
  const modifier = isApple(window) ? 'Meta' : 'Control';
  input = document.createElement('input');
  input.setAttribute('aria-label', 'Shortcut');
  document.body.append(input);
  input.focus();
  const presses: KeyboardEvent[] = [];
  input.addEventListener('keydown', (event) => presses.push(event));
  await userEvent.keyboard(`{${modifier}>}k{/${modifier}}`);
  // The modifier's own keydown first, then the letter's.
  expect(presses.map((event) => event.key)).toEqual([modifier, 'k']);
  expect(presses.map((event) => matchesShortcut(event, 'mod+k'))).toEqual([
    false,
    true,
  ]);
  expect(ariaKeyshortcuts('mod+k')).toBe(`${modifier}+K`);
});
