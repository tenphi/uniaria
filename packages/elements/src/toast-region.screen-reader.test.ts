/**
 * What a real screen reader says as the last toast goes (nightly,
 * vitest.config.ts, `screen-readers`). NVDA reads the page again whenever
 * something in the top layer closes, as a dialog or a popover does
 * (docs/guide/accessibility.md). A toast goes on its own while the user is
 * elsewhere, so it must not set that off.
 */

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
    'the last toast goes without the page being read again',
    async ({ mount, create, screenReader }) => {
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
});

runConformance(elementsAdapter, [suite], {
  phase: REACHED,
  screenReader: true,
  exports: { createToastQueue },
});
