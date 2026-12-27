/** Temporary: where a key goes in Firefox after focus has come back to a text field. */
import { expect, test } from 'vitest';

import { keyboard } from './input';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('where the key goes', { timeout: 200_000 }, async () => {
  const outside = window.parent.document.body.appendChild(
    window.parent.document.createElement('button'),
  );
  const lines: string[] = [];
  for (const target of ['input', 'button', 'checkbox']) {
    for (const before of ['a', 'Shift', '']) {
      for (const key of ['Escape', 'b', 'ArrowDown']) {
        const count: Record<string, number> = {};
        const add = (what: string) => (count[what] = (count[what] ?? 0) + 1);
        for (let round = 0; round < 3; round += 1) {
          document.body.innerHTML = {
            input: '<input aria-label="Only" />',
            button: '<button>Only</button>',
            checkbox: '<input type="checkbox" aria-label="Only" />',
          }[target]!;
          const element = document.body.firstElementChild as HTMLInputElement;
          element.focus();
          if (before) await keyboard.press(before);
          outside.focus();
          await wait(100);
          const heard: string[] = [];
          const note = (event: Event) => {
            const where = event.currentTarget === window ? 'in' : 'OUT';
            const to = (event.target as Element).localName;
            heard.push(
              `${where}-${event.type}-${(event as KeyboardEvent).key}-${to}`,
            );
          };
          for (const view of [window, window.parent]) {
            view.addEventListener('keydown', note, true);
            view.addEventListener('keyup', note, true);
          }
          element.focus();
          await wait(200);
          add(
            `focus:${document.hasFocus()}/${document.activeElement?.localName}/${window.parent.document.activeElement?.localName}`,
          );
          await keyboard.press(key);
          await wait(50);
          add(heard.join('+') || 'NOTHING');
          for (const view of [window, window.parent]) {
            view.removeEventListener('keydown', note, true);
            view.removeEventListener('keyup', note, true);
          }
        }
        lines.push(`${target} [${before}] ${key}: ${JSON.stringify(count)}`);
      }
    }
  }
  outside.remove();
  console.warn(`PROBE-KEY\n${lines.join('\n')}`);
  expect(lines).toHaveLength(27);
});
