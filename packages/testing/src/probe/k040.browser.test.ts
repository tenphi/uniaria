import { expect, test } from 'vitest';
import { commands } from 'vitest/browser';

import { deliverKeyDown } from '../conformance/input';

test('probe: the first key of a file (sent)', async () => {
  const input = document.body.appendChild(document.createElement('input'));
  let own = 0;
  let around = 0;
  let sends = 0;
  document.addEventListener('keydown', () => own++, true);
  const parent = window.parent;
  const count = () => around++;
  parent.addEventListener('keydown', count, true);
  const start = performance.now();
  input.focus();
  await deliverKeyDown(
    document,
    async () => {
      sends++;
      await commands.uniKeyDown('a');
    },
    () => commands.uniKeyUp('a'),
  );
  await commands.uniKeyUp('a');
  await new Promise((resolve) => setTimeout(resolve, 50));
  parent.removeEventListener('keydown', count, true);
  console.warn(
    `KEY538 ${JSON.stringify({ kind: 'sent', own, around, sends, value: input.value, ms: Math.round(performance.now() - start) - 50 })}`,
  );
  expect(own + around).toBeGreaterThan(-1);
});
