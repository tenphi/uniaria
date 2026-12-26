/**
 * A page that somebody came back to, for the tests of `restored.ts`: this
 * document says that it is loading again after Back, until its values are put
 * back as Chromium does, right after `DOMContentLoaded`, with no event.
 */

import { vi } from 'vitest';
import { server } from 'vitest/browser';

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

/** Fails with what it waited for, not with the test's own time limit. */
function within<T>(what: string, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Waited 5 s for ${what}.`)),
      5000,
    );
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/**
 * A real Back in an iframe. Every visit gets `html`. `leave` runs on the first
 * one once the page is ready; the result is the second one's document, and
 * what lets it load.
 *
 * Only in Chromium, `load` waits for a frame that is still being written, as
 * for a slow image: there the values come back between the two. In the other
 * engines they are there before the first script, or never, and in Firefox a
 * wait never ends with such a frame (seen on CI, #585).
 *
 * Now and then WebKit puts nothing back. An input of the fixture's own tells,
 * and then the whole trip is made again in a new frame, `leave` included.
 */
export async function goBackTo(
  html: string,
  leave: (page: Document) => void | Promise<void>,
): Promise<Trip> {
  for (let trips = 0; trips < TRIPS; trips++) {
    const trip = await travel(html, leave);
    const isBack = await isRestored(trip.page);
    const { plain } = trip.page.forms[0]?.elements as unknown as {
      plain?: HTMLInputElement;
    };
    PROBE.push(
      `${Number(isBack)}${plain ? Number(plain.value !== '') : '-'}@${Math.round(performance.now())} vis=${document.visibilityState} focus=${document.hasFocus()} len=${history.length} n=${[...trip.page.querySelectorAll('input')].map((each) => each.value).join('/')}`,
    );
    if (isBack) return trip;
    await trip.finishLoading();
    trip.frame.remove();
  }
  throw new Error(
    `The browser put no value back in ${TRIPS} trips back to the page.`,
  );
}

const TRIPS = 5;
export const PROBE: string[] = [];
const PROOF = 'put back';
const proofIn = (page: Document) =>
  page.querySelector<HTMLInputElement>('#proof')!;

/** Whether the browser has put the fixture's own value back. */
async function isRestored(page: Document): Promise<boolean> {
  for (let waits = 0; waits < 20; waits++) {
    if (proofIn(page).value === PROOF) return true;
    await wait(10);
  }
  return false;
}

interface Trip {
  readonly page: Document;
  readonly frame: HTMLIFrameElement;
  finishLoading(): Promise<void>;
}

/** One visit, a page after it, and the way back. */
export async function travel(
  html: string,
  leave: (page: Document) => void | Promise<void>,
): Promise<Trip> {
  const canHold = server.browser === 'chromium';
  const holder = window as { holdLoad?: (page: Document) => void };
  let release: () => void = () => undefined;
  holder.holdLoad = (page) => {
    if (!canHold) return;
    const slow = page.createElement('iframe');
    page.body.append(slow);
    const inner = slow.contentDocument!;
    inner.open();
    release = () => inner.close();
  };
  const address = (text: string) =>
    URL.createObjectURL(new Blob([text], { type: 'text/html' }));
  const frame = document.createElement('iframe');
  const loaded = (what: string) =>
    within(
      `the load of ${what}`,
      new Promise<void>((resolve) =>
        frame.addEventListener('load', () => resolve(), { once: true }),
      ),
    );
  /** The page once it is ready, and what lets it load. */
  const visit = async (what: string, go: () => void) => {
    const load = loaded(what);
    // A hold that fails is told by the wait for `load` alone.
    load.catch(() => undefined);
    const before = frame.contentDocument;
    go();
    if (!canHold) await load;
    else {
      await within(
        `${what} to be parsed`,
        (async () => {
          for (;;) {
            const page = frame.contentDocument;
            if (page !== before && page?.readyState === 'interactive') return;
            await wait(5);
          }
        })(),
      );
    }
    await wait(50);
    return {
      page: frame.contentDocument!,
      async finishLoading() {
        release();
        await load;
        await wait(50);
      },
    };
  };
  const first = await visit('the first visit', () => {
    frame.src = address(
      `<!doctype html><body><script>parent.holdLoad(document)</script>${html}` +
        '<input id="proof" name="proof" />',
    );
    document.body.append(frame);
  });
  await first.finishLoading();
  proofIn(first.page).value = PROOF;
  await leave(first.page);
  const next = loaded('the next page');
  frame.contentWindow!.location.href = address('<!doctype html><p>Next</p>');
  await next;
  await wait(50);
  const back = await visit('the page after Back', () =>
    frame.contentWindow!.history.back(),
  );
  return {
    frame,
    page: back.page,
    async finishLoading() {
      await back.finishLoading();
      delete holder.holdLoad;
    },
  };
}
