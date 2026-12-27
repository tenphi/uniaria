/** Temporary: where Escape goes after focus has left a dialog and come back. */
import { expect, test } from 'vitest';

import { settle } from '../pattern/input';
import { keyboard as fixed } from './input';
import { keyboard as old } from './zz-input-old';

const ROUNDS = 12;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const busy = (ms: number) => {
  const start = performance.now();
  while (performance.now() - start < ms);
};

test('where Escape goes', { timeout: 280_000 }, async () => {
  const around = window.parent.document;
  const outside = around.body.appendChild(around.createElement('button'));
  const lines: string[] = [];
  for (const [name, keyboard] of Object.entries({ old, fixed })) {
    for (const way of ['tab', 'button']) {
      for (const load of ['none', 'after', 'before', 'frames']) {
        const count: Record<string, number> = {};
        const add = (what: string) => (count[what] = (count[what] ?? 0) + 1);
        for (let round = 0; round < ROUNDS; round += 1) {
          document.body.innerHTML = `<div><button type="button">Delete file…</button>
            <dialog aria-label="Delete file"><button type="button">Cancel</button><button type="button">Delete</button></dialog></div>`;
          const dialog = document.querySelector('dialog')!;
          document.querySelector('button')!.focus();
          dialog.showModal();
          const first = document.activeElement as HTMLElement;
          let tabs = 0;
          if (way === 'tab') {
            while (tabs < 3 && dialog.contains(document.activeElement)) {
              if (!document.hasFocus()) break;
              await keyboard.press('Tab');
              await settle();
              tabs += 1;
            }
          } else {
            await keyboard.press('Shift');
            outside.focus();
            await wait(60);
          }
          add(`left:${document.hasFocus() ? 'no' : 'yes'}`);
          const heard: string[] = [];
          const inside = (event: KeyboardEvent) =>
            heard.push(`in-${event.key}`);
          const out = (event: KeyboardEvent) => heard.push(`OUT-${event.key}`);
          window.addEventListener('keydown', inside, true);
          window.parent.addEventListener('keydown', out, true);
          let isLoaded = load === 'frames';
          const frame = () => {
            if (!isLoaded) return;
            busy(50);
            requestAnimationFrame(frame);
          };
          if (isLoaded) requestAnimationFrame(frame);
          first.focus();
          add(`hasFocus:${document.hasFocus()}`);
          if (load === 'before') busy(100);
          const press = keyboard.press('Escape');
          if (load === 'after') setTimeout(() => busy(150));
          await press;
          await settle();
          const isOpen = dialog.open;
          await wait(150);
          isLoaded = false;
          add(heard.join('+') || 'nothing');
          add(isOpen ? (dialog.open ? 'STAYS' : 'LATE') : 'closed');
          window.removeEventListener('keydown', inside, true);
          window.parent.removeEventListener('keydown', out, true);
          if (dialog.open) dialog.close();
        }
        lines.push(`${name} ${way} ${load}: ${JSON.stringify(count)}`);
      }
    }
  }
  outside.remove();
  console.warn(`PROBE-KEY\n${lines.join('\n')}`);
  expect(lines).toHaveLength(16);
});
