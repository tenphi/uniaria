/**
 * A page that somebody came back to, for the tests of `restored.ts`: this
 * document says that it is loading again after Back, until its values are put
 * back as Chromium does, right after `DOMContentLoaded`, with no event.
 */

import { vi } from 'vitest';

const KEY = Symbol.for('@uniaria/restored');

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call it before the fields start. The function it returns ends the parsing,
 * `write` puts the values back, and `meanwhile` runs before UniAria reads them.
 * The page's `load` never comes, as with a slow image on it.
 */
export function comeBack(
  type: 'back_forward' | 'navigate' = 'back_forward',
): (write: () => void, meanwhile?: () => void) => Promise<void> {
  // What an earlier test's page left.
  delete (window as unknown as Record<symbol, unknown>)[KEY];
  const loading = vi
    .spyOn(document, 'readyState', 'get')
    .mockReturnValue('loading');
  const entries = performance.getEntriesByType.bind(performance);
  const navigation = vi
    .spyOn(performance, 'getEntriesByType')
    .mockImplementation((name) =>
      name === 'navigation'
        ? [
            {
              type,
              domContentLoadedEventStart: 0,
              loadEventEnd: 0,
            } as unknown as PerformanceEntry,
          ]
        : entries(name),
    );
  return async (write, meanwhile) => {
    loading.mockReturnValue('interactive');
    window.dispatchEvent(new Event('DOMContentLoaded'));
    write();
    meanwhile?.();
    await wait(50);
    // On a busy machine that timer can come before UniAria's nested ones:
    // later ones can't.
    for (let times = 0; times < 4; times++) await wait(0);
    loading.mockRestore();
    navigation.mockRestore();
  };
}

/**
 * A real Back in an iframe. Every visit gets `html`, and its `load` waits for
 * a frame that is still being written, as for a slow image. `leave` runs on
 * the first visit once the page is ready; the result is the second one's
 * document, which hasn't loaded yet, and what lets it.
 */
export async function goBackTo(
  html: string,
  leave: (page: Document) => void | Promise<void>,
): Promise<{ page: Document; finishLoading: () => Promise<void> }> {
  const holder = window as { holdLoad?: (page: Document) => void };
  let release: () => void = () => undefined;
  let ready: (page: Document) => void = () => undefined;
  holder.holdLoad = (page) => {
    const slow = page.createElement('iframe');
    page.body.append(slow);
    const inner = slow.contentDocument!;
    inner.open();
    release = () => inner.close();
    page.addEventListener('DOMContentLoaded', () => ready(page));
  };
  const address = (text: string) =>
    URL.createObjectURL(new Blob([text], { type: 'text/html' }));
  const frame = document.createElement('iframe');
  const loaded = () =>
    new Promise<void>((resolve) =>
      frame.addEventListener('load', () => resolve(), { once: true }),
    );
  const visit = async (go: () => void) => {
    const parsed = new Promise<Document>((resolve) => (ready = resolve));
    go();
    const page = await parsed;
    await wait(50);
    return page;
  };
  const first = await visit(() => {
    frame.src = address(
      `<!doctype html><body><script>parent.holdLoad(document)</script>${html}`,
    );
    document.body.append(frame);
  });
  let load = loaded();
  release();
  await load;
  await leave(first);
  load = loaded();
  frame.contentWindow!.location.href = address('<!doctype html><p>Next</p>');
  await load;
  await wait(50);
  const page = await visit(() => frame.contentWindow!.history.back());
  return {
    page,
    async finishLoading() {
      const end = loaded();
      release();
      await end;
      await wait(50);
      delete holder.holdLoad;
    },
  };
}
