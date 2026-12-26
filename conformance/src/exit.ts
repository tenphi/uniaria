/**
 * The closing phase of a popup, for every component that opens one (#643): an
 * exit animation that no scenario outwaits, ended by the scenario itself, so a
 * busy machine changes nothing.
 */

import { h } from '@uniaria/testing';
import type { TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

/** A stylesheet that animates the popup while it exits. */
export const HELD_EXIT: TemplateNode = h(
  'style',
  null,
  `@keyframes uni-conformance-held { to { opacity: 0.5 } }
   :popover-open[data-exiting] { animation: uni-conformance-held 60s linear }`,
);

interface Closing {
  state(): { readonly isOpen: boolean; readonly isExiting: boolean };
  call(action: string): Promise<unknown>;
}

/**
 * Opens and closes a popup rendered with `HELD_EXIT`: `isExiting` is true and
 * the popup shown until the animation ends, and neither from then on.
 */
export async function expectExitInState(
  mounted: Closing,
  popup: HTMLElement,
): Promise<void> {
  const isShown = () => popup.matches(':popover-open');
  const now = () => {
    const { isOpen, isExiting } = mounted.state();
    return { isOpen, isExiting, isShown: isShown() };
  };
  await mounted.call('open');
  await expect
    .poll(now)
    .toEqual({ isOpen: true, isExiting: false, isShown: true });
  await mounted.call('close');
  await expect.poll(() => popup.getAnimations().length).toBeGreaterThan(0);
  expect(now()).toEqual({ isOpen: false, isExiting: true, isShown: true });
  for (const animation of popup.getAnimations()) animation.finish();
  await expect
    .poll(now)
    .toEqual({ isOpen: false, isExiting: false, isShown: false });
}
