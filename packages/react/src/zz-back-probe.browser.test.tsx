import { afterEach, it } from 'vitest';
import { server } from 'vitest/browser';
import { travel } from '../../core/src/dom/restored.fixture';

afterEach(() => document.body.replaceChildren());
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it.each([
  ['bare', 0, ''],
  ['bare, slow', 600, ''],
  [
    'form',
    0,
    '<form><input id="plain" name="plain" autocomplete="one-time-code"></form>',
  ],
  [
    'form, slow',
    600,
    '<form><input id="plain" name="plain" autocomplete="one-time-code"></form>',
  ],
])(
  'PROBE %s',
  async (name, pause, html) => {
    const log: string[] = [];
    for (let trip = 0; trip < 20; trip++) {
      const { page, frame, finishLoading } = await travel(
        html,
        async (first) => {
          await wait(pause);
          const plain = first.querySelector<HTMLInputElement>('#plain');
          if (plain) plain.value = '5678';
        },
      );
      await finishLoading();
      const read = () =>
        `${page.querySelector<HTMLInputElement>('#proof')!.value ? 1 : 0}${page.querySelector<HTMLInputElement>('#plain')?.value ? 1 : 0}`;
      let seen = read();
      const at = performance.now();
      while (seen[0] === '0' && performance.now() - at < 1500) {
        await wait(20);
        seen = read();
      }
      log.push(
        `${seen}@${Math.round(performance.now() - at)} ${(page.defaultView!.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type}`,
      );
      frame.remove();
    }
    throw new Error(`PROBE ${server.browser} ${name}: ${log.join(', ')}`);
  },
  120_000,
);
