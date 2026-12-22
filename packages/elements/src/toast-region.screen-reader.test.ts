/**
 * What a real screen reader says of a page's first and last toast (nightly,
 * vitest.config.ts, `screen-readers`).
 *
 * - **The first** must be read, though nothing was announced on the page
 *   before. Each run starts without UniAria's live regions, as a new page
 *   does: with those of the run before, a retry passed where a user hears
 *   nothing.
 * - **A message with no region on the page** must be read as well, though its
 *   live regions are then only as old as the message.
 * - **The last** must go quietly. NVDA reads the page again whenever
 *   something in the top layer closes, as a dialog or a popover does
 *   (docs/guide/accessibility.md), and a toast goes on its own while the
 *   user is elsewhere.
 */

import { announce, destroyAnnouncer } from '@uniaria/core/dom';
import { createToastQueue } from '@uniaria/core/toast-region';
import type { ToastQueue } from '@uniaria/core/toast-region';
import { defineConformance, h, rows } from '@uniaria/testing';
import { runConformance } from '@uniaria/testing/browser';
import { expect } from 'vitest';

import './toast-region';
import { elementsAdapter } from './conformance-adapter';
import { REACHED } from './conformance-run';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const suite = defineConformance<
  { readonly queue: ToastQueue },
  { readonly isEmpty: boolean }
>('toast-region', ({ scenario }) => {
  scenario(
    'the first toast on a page is read, and the last goes without the page being read again',
    async ({ mount, create, screenReader }) => {
      destroyAnnouncer();
      const queue = create<ToastQueue>('createToastQueue');
      const mounted = await mount({
        template: [
          h('h2', null, 'Quarterly report'),
          h('input', { id: 'field', 'aria-label': 'Field' }),
          h('p', null, 'Sales went up'),
          h(
            'div',
            { part: 'root' },
            rows(({ toasts }) =>
              toasts.map((toast) =>
                h(
                  'div',
                  { part: 'toast', 'data-key': toast.id },
                  h(
                    'strong',
                    { part: 'toastTitle', 'data-key': toast.id },
                    String(toast.title),
                  ),
                ),
              ),
            ),
          ),
        ],
        props: { queue },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#field')!,
      );
      const id = queue.add({ title: 'Saved', duration: null });
      let spoken = '';
      await expect
        .poll(async () => (spoken += await screenReader.spoken()), {
          timeout: 10_000,
        })
        .toMatch(/Saved/);
      // Let it finish, so what follows was set off by the toast going.
      await wait(2000);
      await screenReader.spoken();

      queue.close(id);
      await expect.poll(() => mounted.state().isEmpty).toBe(true);
      await wait(4000);
      expect(await screenReader.spoken()).not.toMatch(
        /Quarterly report|Sales went up/,
      );
    },
    { needs: ['screenReader'] },
  );

  scenario(
    'a message whose live regions are made with it is read',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          h('input', { id: 'field', 'aria-label': 'Field' }),
          h('div', { part: 'root' }),
        ],
        props: { queue: createToastQueue() },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#field')!,
      );
      destroyAnnouncer();
      announce('Link copied', { politeness: 'polite' });
      let spoken = '';
      await expect
        .poll(async () => (spoken += await screenReader.spoken()), {
          timeout: 10_000,
        })
        .toMatch(/Link copied/);
    },
    { needs: ['screenReader'] },
  );
});

runConformance(elementsAdapter, [suite], {
  phase: REACHED,
  screenReader: true,
  exports: { createToastQueue },
});
