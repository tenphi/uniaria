/*
 * Portions adapted from UI SDK (packages/core/src/testing/pattern-controls.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * The patterns built from single controls: disclosure, accordion, switch,
 * checkbox and slider. Each checks every control in the root, then presses
 * its keys and presses them again to put the state back. Adapted from UI
 * SDK's `pattern-controls.ts`.
 */

import {
  accessibleName,
  byId,
  checkedOf,
  hasBoolean,
  ids,
  isDisabledElement,
  isGone,
  isReadOnly,
  isRtl,
  isUndisplayed,
  roleOf,
  withRole,
} from './aria';
import type { PatternContext } from './pattern-context';
import { orientationOf, requireName } from './pattern-context';

/** Every element in the root, itself included, with one of `roles`. */
const controls = (
  context: PatternContext,
  roles: readonly string[],
): Element[] =>
  [context.root, ...withRole(context.root, roles)].filter(
    (el) => roles.includes(roleOf(el)) && !isGone(el),
  );

interface ToggleOptions {
  /** The state a problem names, like `aria-checked`. */
  readonly name: string;
  readonly source: string;
  /**
   * Presses that bring the state back, for a state with more than two values.
   */
  readonly cycle?: number;
}

/**
 * Presses `key` on `el` and checks its state changed, then presses it until
 * the state is back, up to `cycle` presses. A read-only control keeps its
 * state instead.
 */
async function checkToggles(
  context: PatternContext,
  el: Element,
  key: string,
  state: () => string,
  { name, source, cycle = 2 }: ToggleOptions,
): Promise<void> {
  await context.focus(el);
  const before = state();
  await context.press(key);
  if (isReadOnly(el)) {
    if (state() !== before) {
      context.problem(
        el,
        `${key} changed ${name} from "${before}", but aria-readonly="true" says it can't change (ARIA: aria-readonly).`,
      );
    }
    return;
  }
  if (state() === before) {
    context.problem(
      el,
      `${key} should change ${name} from "${before}" (APG ${source}).`,
    );
    return;
  }
  for (let press = 1; press < cycle && state() !== before; press++) {
    await context.press(key);
  }
  // The APG leaves it to the page whether Space gives a checkbox its mixed
  // state back.
  if (state() !== before && before !== 'mixed') {
    context.problem(
      el,
      `${key} again should change ${name} back to "${before}" (APG ${source}).`,
    );
  }
}

/**
 * Disclosure: named buttons with `aria-expanded`, which Enter and Space toggle.
 */
export async function disclosure(context: PatternContext): Promise<void> {
  // A button styles hide, like a menu toggle only small screens show, is
  // out of reach.
  const known = new Map<Element, boolean>();
  const buttons = [
    context.root,
    ...context.root.querySelectorAll('[aria-expanded]'),
  ].filter(
    (el) =>
      el.hasAttribute('aria-expanded') &&
      !isGone(el) &&
      !isUndisplayed(el, known),
  );
  if (!buttons.length) {
    context.problem(
      context.root,
      "has no button with aria-expanded, so it isn't a disclosure (APG disclosure).",
    );
    return;
  }
  for (const button of buttons) {
    if (roleOf(button) !== 'button') {
      context.problem(
        button,
        "shows and hides content, so it's a button (APG disclosure).",
      );
    }
    requireName(context, button, 'disclosure');
    if (!hasBoolean(button, 'aria-expanded')) {
      context.problem(
        button,
        `has aria-expanded "${button.getAttribute('aria-expanded')}"; it's "true" or "false" (APG disclosure).`,
      );
    }
  }
  const button = buttons.find((el) => !isDisabledElement(el));
  if (!button) return;
  const expanded = () => button.getAttribute('aria-expanded') ?? '';
  for (const key of ['Enter', 'Space']) {
    await checkToggles(context, button, key, expanded, {
      name: 'aria-expanded',
      source: 'disclosure',
    });
  }
}

/**
 * Accordion: header buttons in headings, with `aria-expanded` and
 * `aria-controls`, which Enter and Space toggle.
 */
export async function accordion(context: PatternContext): Promise<void> {
  const buttons = withRole(context.root, ['button']).filter((el) =>
    el.hasAttribute('aria-expanded'),
  );
  if (!buttons.length) {
    context.problem(
      context.root,
      "has no header button with aria-expanded, so it isn't an accordion (APG accordion).",
    );
    return;
  }
  for (const button of buttons) {
    requireName(context, button, 'accordion');
    const heading = button.closest('h1, h2, h3, h4, h5, h6, [role=heading]');
    if (!heading || !context.root.contains(heading)) {
      context.problem(
        button,
        'sits in no heading; each header button is wrapped in an element with role heading (APG accordion).',
      );
    } else if (
      heading.getAttribute('role') === 'heading' &&
      !heading.hasAttribute('aria-level')
    ) {
      context.problem(
        heading,
        'is a heading without aria-level (APG accordion).',
      );
    }
    if (!hasBoolean(button, 'aria-expanded')) {
      context.problem(
        button,
        `has aria-expanded "${button.getAttribute('aria-expanded')}"; it's "true" or "false" (APG accordion).`,
      );
    }
    if (button.getAttribute('aria-expanded') !== 'true') continue;
    const [panelId] = ids(button, 'aria-controls');
    const panel = panelId ? byId(button, panelId) : null;
    if (!panel) {
      context.problem(
        button,
        'is expanded but names no panel with aria-controls (APG accordion).',
      );
    } else if (
      roleOf(panel) === 'region' &&
      !ids(panel, 'aria-labelledby').length
    ) {
      context.problem(
        panel,
        "is a region without aria-labelledby; it's labelled by its header button (APG accordion).",
      );
    }
  }
  // A collapsed header, whose Enter can always expand it.
  const button =
    buttons.find(
      (el) =>
        el.getAttribute('aria-expanded') === 'false' && !isDisabledElement(el),
    ) ?? buttons.find((el) => !isDisabledElement(el));
  if (!button) return;
  for (const key of ['Enter', 'Space']) {
    await checkAccordionKey(context, buttons, button, key);
  }
}

/**
 * Presses `key` on a header button and checks it toggled. Then puts every
 * header back as it was, which a single-panel accordion may have changed
 * too.
 */
async function checkAccordionKey(
  context: PatternContext,
  buttons: readonly Element[],
  button: Element,
  key: string,
): Promise<void> {
  const before = buttons.map((el) => el.getAttribute('aria-expanded'));
  await context.focus(button);
  await context.press(key);
  if (
    button.getAttribute('aria-expanded') === before[buttons.indexOf(button)]
  ) {
    context.problem(
      button,
      `${key} should toggle its panel, aria-expanded (APG accordion).`,
    );
  }
  for (const [index, el] of buttons.entries()) {
    if (
      el.getAttribute('aria-expanded') === before[index] ||
      isDisabledElement(el)
    ) {
      continue;
    }
    await context.focus(el);
    await context.press('Enter');
  }
}

/** Switch: a name and `aria-checked` "true" or "false", which Space toggles. */
export async function switchPattern(context: PatternContext): Promise<void> {
  const switches = controls(context, ['switch']);
  if (!switches.length) {
    context.problem(
      context.root,
      "has no element with role switch, so it isn't a switch (APG switch).",
    );
    return;
  }
  for (const control of switches) {
    requireName(context, control, 'switch');
    if (!['true', 'false'].includes(checkedOf(control))) {
      context.problem(
        control,
        `has no aria-checked; a switch is on, "true", or off, "false" (APG switch).`,
      );
    }
  }
  for (const control of switches.filter((el) => !isDisabledElement(el))) {
    await checkToggles(context, control, 'Space', () => checkedOf(control), {
      name: 'aria-checked',
      source: 'switch',
    });
  }
}

/**
 * Checkbox: a name and `aria-checked` "true", "false" or "mixed", which Space
 * toggles.
 */
export async function checkbox(context: PatternContext): Promise<void> {
  const boxes = controls(context, ['checkbox']);
  if (!boxes.length) {
    context.problem(
      context.root,
      "has no element with role checkbox, so it isn't a checkbox (APG checkbox).",
    );
    return;
  }
  for (const box of boxes) {
    requireName(context, box, 'checkbox');
    if (!['true', 'false', 'mixed'].includes(checkedOf(box))) {
      context.problem(
        box,
        `has no aria-checked; a checkbox is "true", "false" or "mixed" (APG checkbox).`,
      );
    }
  }
  // A mixed checkbox may come back to mixed in three presses, as in the APG's
  // example.
  for (const box of boxes.filter((el) => !isDisabledElement(el))) {
    await checkToggles(context, box, 'Space', () => checkedOf(box), {
      name: 'aria-checked',
      source: 'checkbox',
      cycle: 3,
    });
  }
}

/**
 * Slider: a name and `aria-valuenow`, arrows that raise and lower it, and Home
 * and End to its bounds.
 */
export async function slider(context: PatternContext): Promise<void> {
  const sliders = controls(context, ['slider']);
  if (!sliders.length) {
    context.problem(
      context.root,
      "has no element with role slider, so it isn't a slider (APG slider).",
    );
    return;
  }
  for (const thumb of sliders) {
    if (!accessibleName(thumb)) {
      context.problem(
        thumb,
        'has no accessible name; each slider thumb has its own aria-label or aria-labelledby (APG slider).',
      );
    }
    if (
      !(thumb instanceof HTMLInputElement) &&
      !thumb.hasAttribute('aria-valuenow')
    ) {
      context.problem(
        thumb,
        'has no aria-valuenow, the value a screen reader reads (APG slider).',
      );
    }
    orientationOf(context, thumb);
  }
  for (const thumb of sliders.filter((el) => !isDisabledElement(el))) {
    await checkSliderKeys(context, thumb);
  }
}

/**
 * The lowest or highest value a native range input takes, the one Home or
 * End gives it: its min or max, brought onto its step, as the browser
 * brings any value it is given.
 */
function endOf(input: HTMLInputElement, isHighest = false): number {
  const probe = input.cloneNode() as HTMLInputElement;
  probe.value = String(isHighest ? Number.MAX_VALUE : -Number.MAX_VALUE);
  return Number(probe.value);
}

/**
 * Whether the page runs in WebKit, as Safari and every browser on iOS do:
 * its user agent names AppleWebKit without Chrome, which Chromium's names
 * (Chrome on iOS calls itself CriOS).
 */
const isWebKit = (): boolean =>
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome\//.test(navigator.userAgent);

async function checkSliderKeys(
  context: PatternContext,
  thumb: Element,
): Promise<void> {
  const input = thumb instanceof HTMLInputElement ? thumb : undefined;
  const value = () =>
    Number(thumb.getAttribute('aria-valuenow') ?? input?.value);
  const min = () =>
    Number(thumb.getAttribute('aria-valuemin') ?? (input ? endOf(input) : 0));
  const max = () =>
    Number(
      thumb.getAttribute('aria-valuemax') ?? (input ? endOf(input, true) : 100),
    );
  const isVertical = orientationOf(context, thumb) === 'vertical';
  // WebKit's native range input doesn't swap its arrows right to left:
  // Right raises the value and Left lowers it, though its thumb moves the
  // other way (WebKit 26.6). Its Right and Left aren't checked there.
  const isAcrossUnchecked =
    !isVertical && !!input && isRtl(thumb) && isWebKit();
  const [increase, decrease] =
    isVertical || isAcrossUnchecked
      ? ['ArrowUp', 'ArrowDown']
      : isRtl(thumb)
        ? ['ArrowLeft', 'ArrowRight']
        : ['ArrowRight', 'ArrowLeft'];
  const expectChange = async (key: string, shouldRaise: boolean) => {
    const before = value();
    await context.press(key);
    const after = value();
    if (shouldRaise ? after > before : after < before) return;
    context.problem(
      thumb,
      `${key} should ${shouldRaise ? 'raise' : 'lower'} the value from ${before}, but it's ${after} (APG slider).`,
    );
  };
  await context.focus(thumb);
  const start = value();
  if (isReadOnly(thumb)) {
    const key = start >= max() ? decrease : increase;
    await context.press(key);
    if (value() !== start) {
      context.problem(
        thumb,
        `${key} changed the value from ${start} to ${value()}, but aria-readonly="true" says it can't change (ARIA: aria-readonly).`,
      );
    }
    return;
  }
  // Up raises in either orientation. At the maximum, each pair lowers first.
  const pairs =
    isVertical || isAcrossUnchecked
      ? [[increase, decrease] as const]
      : [['ArrowUp', 'ArrowDown'] as const, [increase, decrease] as const];
  for (const [up, down] of pairs) {
    const isAtMax = value() >= max();
    await expectChange(isAtMax ? down : up, !isAtMax);
    await expectChange(isAtMax ? up : down, isAtMax);
  }
  await context.press('End');
  if (value() !== max()) {
    context.problem(
      thumb,
      `End should set the value to its maximum, ${max()}, but it's ${value()} (APG slider).`,
    );
  }
  await context.press('Home');
  if (value() !== min()) {
    context.problem(
      thumb,
      `Home should set the value to its minimum, ${min()}, but it's ${value()} (APG slider).`,
    );
  }
  // Back to where it started, from the nearer end, a page at a time, then a
  // step at a time.
  if (max() - start < start - min()) await context.press('End');
  await pressToward(
    context,
    value,
    start,
    value() < start ? 'PageUp' : 'PageDown',
  );
  await pressToward(
    context,
    value,
    start,
    value() < start ? increase : decrease,
  );
}

/**
 * Presses `key` while it moves the value toward `target`, as many times as
 * the first press's move fits in the distance.
 */
async function pressToward(
  context: PatternContext,
  value: () => number,
  target: number,
  key: string,
): Promise<void> {
  const isBelow = value() < target;
  const distance = Math.abs(target - value());
  let presses = 1;
  for (let press = 0; press < presses && value() !== target; press++) {
    const before = value();
    await context.press(key);
    const moved = isBelow ? value() - before : before - value();
    if (moved <= 0) return;
    // Fractional steps can divide to just under a whole number, like 0.3 / 0.1.
    if (!press) presses = Math.floor(distance / moved + 1e-9);
  }
}
