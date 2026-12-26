/**
 * The closing phase of a popup, for every component that opens one (#643): an
 * exit animation that no scenario outwaits, ended by the scenario itself, so a
 * busy machine changes nothing.
 */

import { h } from '@uniaria/testing';
import type { TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

/** How long a phase lasts that a scenario ends itself, in ms. */
export const HOLD = 60_000;

/** A stylesheet that animates what `selector` finds, for `HOLD`. */
export function heldExit(selector: string): TemplateNode {
  return h(
    'style',
    null,
    `@keyframes uni-conformance-held { to { opacity: 0.5 } }
     ${selector} { animation: uni-conformance-held ${HOLD}ms linear }`,
  );
}

/** A stylesheet that animates the popup while it exits. */
export const HELD_EXIT = heldExit(':popover-open[data-exiting]');

/**
 * Ends the animations and transitions an element plays, once they run. A reply
 * to a real click or key can come a second late, so a phase that a scenario
 * looks at after one is longer than any reply (`HOLD`), and ends here.
 */
export async function endAnimations(element: Element): Promise<void> {
  await expect.poll(() => element.getAnimations().length).toBeGreaterThan(0);
  for (const animation of element.getAnimations()) animation.finish();
}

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
  await endAnimations(popup);
  await expect
    .poll(now)
    .toEqual({ isOpen: false, isExiting: false, isShown: false });
}
