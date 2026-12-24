/*
 * Portions adapted from UI SDK (packages/core/src/testing/pattern-popups.ts):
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
 * The patterns that open over the page: menu (with its menu button),
 * dialog, alert dialog and combobox. Each checks the open popup and its
 * trigger, drives its keys, and opens it again when a key closed it.
 * Adapted from UI SDK's `pattern-popups.ts`; a native `<dialog>` opened with
 * `showModal()` counts as modal here, since a real browser shows it so.
 */

import {
  byId,
  describeElement,
  ids,
  isDisabledElement,
  isRtl,
  roleOf,
  tabStops,
  withRole,
} from './aria';
import type { Composite } from './composite';
import {
  checkNavigation,
  checkTabStop,
  checkTypeahead,
  currentItem,
  expectStep,
  returnTo,
} from './composite';
import { settle } from './input';
import type { PatternContext } from './pattern-context';
import {
  arrowsFor,
  checkOwned,
  findWidget,
  isShown,
  orientationOf,
  popupOf,
  requireName,
  triggerOf,
} from './pattern-context';
import { MENU_ITEM_ROLES, ownItems } from './pattern-lists';

/**
 * Presses `key` on the trigger, and checks it opened the popup with focus
 * inside.
 */
async function reopen(
  context: PatternContext,
  trigger: Element,
  key: string,
  roles: readonly string[],
  source: string,
): Promise<Element | undefined> {
  if (context.active() !== trigger) return undefined;
  await context.press(key);
  const popup = popupOf(trigger, roles);
  if (!popup || !isShown(popup)) {
    context.problem(
      trigger,
      `${key} should open its ${roles[0]} (APG ${source}).`,
    );
    return undefined;
  }
  context.watch(popup);
  if (!popup.contains(context.active())) {
    context.problem(
      popup,
      `opened with ${key}, but focus stayed on ${describeElement(context.active())}; it moves into the ${roles[0]} (APG ${source}).`,
    );
  }
  return popup;
}

/** The longest exit animation waited for, in ms. */
const LONGEST_EXIT = 5000;

/**
 * Waits for the animations a popup closes with. It is still shown, and focus
 * still in it, until they end. One that never ends (a spinner) isn't an exit.
 */
async function exits(popup: Element): Promise<void> {
  const animations = (popup.getAnimations?.({ subtree: true }) ?? []).filter(
    ({ effect }) => Number.isFinite(effect?.getComputedTiming().endTime),
  );
  if (animations.length === 0) return;
  await Promise.race([
    Promise.allSettled(animations.map(({ finished }) => finished)),
    new Promise((resolve) => setTimeout(resolve, LONGEST_EXIT)),
  ]);
  await settle();
}

/**
 * Presses Escape, which closes the popup and returns focus to its trigger,
 * and returns whether the popup closed.
 */
async function hasClosedOnEscape(
  context: PatternContext,
  popup: Element,
  trigger: Element | undefined,
  source: string,
): Promise<boolean> {
  await context.press('Escape');
  // A popup rendered again on close is found by its id, in the root's tree.
  const now = (popup.id && byId(context.root, popup.id)) || popup;
  await exits(now);
  if (isShown(now)) {
    context.problem(popup, `Escape should close it (APG ${source}).`);
    return false;
  }
  const active = context.active();
  if (trigger && active !== trigger) {
    context.problem(
      trigger,
      `focus should return here when Escape closes ${describeElement(popup)}, but went to ${describeElement(active)} (APG ${source}).`,
    );
  }
  return true;
}

/** A field that types, and so drives a menu instead of opening it. */
const TEXT_FIELD =
  'input, textarea, [role=textbox], [role=searchbox], [contenteditable]';

/**
 * Menu: an open menu and its button, items with their states, arrows that
 * may wrap, Home and End where they don't, typeahead, Escape and Enter.
 *
 * A menu can be driven from a text field that controls it, as a command
 * palette's is (ARIA, `aria-activedescendant` on a textbox): the arrows move
 * the field's active descendant. The rest is the field's: typing filters,
 * Home and End move the caret, and the menu is no popup to close.
 */
export async function menu(context: PatternContext): Promise<void> {
  const popup = findWidget(context, ['menu']);
  if (!popup || !isShown(popup)) {
    context.problem(
      context.root,
      'has no open menu; open it before checking the menu pattern.',
    );
    return;
  }
  context.watch(popup);
  const controller = triggerOf(popup);
  const field = controller?.matches(TEXT_FIELD) ? controller : undefined;
  const trigger = field ? undefined : controller;
  if (trigger) {
    context.watch(trigger);
    if (
      !['menu', 'true'].includes(trigger.getAttribute('aria-haspopup') ?? '')
    ) {
      context.problem(
        trigger,
        `opens a menu, so it has aria-haspopup="menu" or "true" (APG menu button).`,
      );
    }
    if (trigger.getAttribute('aria-expanded') !== 'true') {
      context.problem(
        trigger,
        `has aria-expanded="true" while its menu is open (APG menu button).`,
      );
    }
  }
  checkOwned(context, popup, MENU_ITEM_ROLES, 'menu');
  const items = ownItems(popup);
  if (!items.length) {
    context.problem(
      popup,
      "owns no menuitem; a menu's items have role menuitem (APG menu).",
    );
  }
  for (const item of items) {
    const role = roleOf(item);
    const states =
      role === 'menuitemcheckbox'
        ? ['true', 'false', 'mixed']
        : ['true', 'false'];
    if (
      role !== 'menuitem' &&
      !states.includes(item.getAttribute('aria-checked') ?? '')
    ) {
      context.problem(
        item,
        `has no aria-checked; a ${role} says whether it's checked (APG menu).`,
      );
    }
  }
  const composite: Composite = {
    container: popup,
    items: () => ownItems(popup),
    noun: 'item',
    source: 'menu',
  };
  // Tab leaves a menu, so its items need no tab stop, but never more than one.
  checkTabStop(context, composite, false);
  const active = context.active();
  if (
    !popup.contains(active) &&
    active !== field &&
    !active?.hasAttribute('aria-activedescendant')
  ) {
    context.problem(
      popup,
      `is open, but focus is on ${describeElement(active)}; opening a menu moves focus into it (APG menu button).`,
    );
    return;
  }
  if (!items.length) return;
  const arrows = arrowsFor(orientationOf(context, popup), isRtl(popup));
  // The field may name the item it highlights only after a while, so a screen
  // reader can say the field first: an arrow names one at once.
  if (field && !currentItem(context, composite)) {
    await context.press(arrows.next);
    if (!currentItem(context, composite)) {
      context.problem(
        field,
        `should name an item in aria-activedescendant after ${arrows.next}; it controls ${describeElement(popup)} (ARIA).`,
      );
      return;
    }
  }
  const start =
    currentItem(context, composite) ??
    (await expectStep(context, composite, arrows.next, true, undefined));
  await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    homeEnd: field ? 'never' : 'unless-wrapping',
  });
  if (!field) await checkTypeahead(context, composite, arrows);
  await returnTo(context, composite, start, arrows);
  if (field) return;
  const hasClosed = await hasClosedOnEscape(
    context,
    popup,
    trigger,
    'menu button',
  );
  if (!hasClosed || !trigger) return;
  if (trigger.getAttribute('aria-expanded') === 'true') {
    context.problem(
      trigger,
      `still has aria-expanded="true" after its menu closed (APG menu button).`,
    );
  }
  const reopened = await reopen(
    context,
    trigger,
    'Enter',
    ['menu'],
    'menu button',
  );
  if (reopened) await checkEnterActivates(context, reopened, trigger);
}

/**
 * Enter on a plain item activates it, which runs its action, and closes the
 * menu with focus back on the button. The menu opens again after.
 */
async function checkEnterActivates(
  context: PatternContext,
  popup: Element,
  trigger: Element,
): Promise<void> {
  const composite: Composite = {
    container: popup,
    items: () => ownItems(popup),
    noun: 'item',
    source: 'menu',
  };
  const item = composite
    .items()
    .find(
      (el) =>
        roleOf(el) === 'menuitem' &&
        !el.hasAttribute('aria-haspopup') &&
        !isDisabledElement(el),
    );
  if (!item) return;
  await returnTo(context, composite, item, {
    next: 'ArrowDown',
    previous: 'ArrowUp',
  });
  if (currentItem(context, composite) !== item) return;
  await context.press('Enter');
  if (isShown(popup)) {
    context.problem(
      item,
      'Enter should activate the item and close the menu (APG menu).',
    );
    return;
  }
  if (context.active() !== trigger) {
    context.problem(
      trigger,
      `focus should return here when an item's Enter closes the menu, but went to ${describeElement(context.active())} (APG menu button).`,
    );
  } else {
    await reopen(context, trigger, 'Enter', ['menu'], 'menu button');
  }
}

const isInert = (el: Element): boolean => !!el.closest('[inert]');

/**
 * The page, or a part of it: inert, or something to read or use, unlike a
 * backdrop or a focus guard.
 */
const isPage = (el: Element): boolean =>
  !el.matches('script, style, template') &&
  (isInert(el) || !!el.textContent?.trim() || tabStops(el).length > 0);

/**
 * Whether the page behind a dialog is inert: its trigger, or without one,
 * all the content beside it, or beside the nearest element around it that
 * has content beside it, like the page beside a dialog's container.
 */
function isPageBehindInert(popup: Element): boolean {
  const trigger = triggerOf(popup);
  if (trigger) return isInert(trigger);
  for (let node = popup; node.parentElement; node = node.parentElement) {
    const page = [...node.parentElement.children].filter(
      (el) => el !== node && isPage(el),
    );
    if (page.length) return page.every(isInert);
  }
  return false;
}

/**
 * A native `<dialog>` opened with `showModal()`: the browser makes the page
 * behind it inert without an attribute, and tells assistive technology it
 * is modal, so it needs no `aria-modal`.
 */
const isNativeModal = (el: Element): boolean =>
  el instanceof HTMLDialogElement && el.matches(':modal');

/**
 * Dialog and alert dialog: a name, focus inside, and Escape. A modal one,
 * one that makes the page behind it inert, also keeps Tab inside and needs
 * `aria-modal="true"`, as the APG's modal dialog has. One that only keeps
 * Tab inside leaves the page usable, so it has no `aria-modal`. A non-modal
 * one, like a popover with role dialog, lets Tab move on.
 */
async function modal(
  context: PatternContext,
  role: 'dialog' | 'alertdialog',
): Promise<void> {
  const source = role === 'dialog' ? 'dialog (modal)' : 'alert dialog';
  const popup = findWidget(context, [role]);
  if (!popup || !isShown(popup)) {
    context.problem(
      context.root,
      `has no open ${role}; open it before checking the ${source} pattern.`,
    );
    return;
  }
  context.watch(popup);
  requireName(context, popup, source);
  if (role === 'alertdialog' && !ids(popup, 'aria-describedby').length) {
    context.problem(
      popup,
      'has no aria-describedby; an alert dialog points it at its message (APG alert dialog).',
    );
  }
  const isInside = () => popup.contains(context.active());
  if (!isInside()) {
    context.problem(
      popup,
      `is open, but focus is on ${describeElement(context.active())}; opening a dialog moves focus into it (APG ${source}).`,
    );
    return;
  }
  // A modal dialog keeps Tab and Shift+Tab inside, past the last stop and
  // the first; a non-modal one lets Tab move on, out of the page too when
  // nothing follows it, and focus comes back for Escape.
  const first = context.active() as HTMLElement | null;
  const isNative = isNativeModal(popup);
  const isPageInert = isNative || isPageBehindInert(popup);
  const stops = tabStops(popup).length;
  let isTrapped = true;
  for (const key of ['Tab', 'Shift+Tab']) {
    const from = context.active();
    let hasMoved = false;
    for (let press = 0; press <= stops && isTrapped; press++) {
      await context.press(key, { canLeavePage: true });
      if (!isInside()) isTrapped = false;
      if (context.active() !== from) hasMoved = true;
    }
    if (isTrapped && !hasMoved && stops > 1) {
      context.problem(
        popup,
        `${key} keeps focus on ${describeElement(from)}; it moves through the dialog's ${stops} tab stops, wrapping at the ends (APG ${source}).`,
      );
    }
  }
  const isModal = isPageInert || popup.getAttribute('aria-modal') === 'true';
  if (isModal && !isTrapped) {
    const where = context.doc.hasFocus()
      ? `to ${describeElement(context.active())}`
      : 'out of the page';
    context.problem(
      popup,
      `is modal, but Tab moved focus out of it, ${where}; it wraps inside (APG ${source}).`,
    );
  }
  if (isModal && popup.getAttribute('aria-modal') !== 'true' && !isNative) {
    context.problem(
      popup,
      `is modal but has no aria-modal="true", which tells screen readers the page behind it is inert (APG ${source}).`,
    );
  }
  if (!isInside()) first?.focus();
  const trigger = triggerOf(popup);
  const hasClosed = await hasClosedOnEscape(context, popup, trigger, source);
  if (hasClosed && trigger) {
    await reopen(context, trigger, 'Enter', [role], source);
  }
}

/** Dialog (modal): see `modal`. */
export const dialog = (context: PatternContext): Promise<void> =>
  modal(context, 'dialog');

/**
 * Alert dialog: a modal dialog that also points `aria-describedby` at its
 * message.
 */
export const alertdialog = (context: PatternContext): Promise<void> =>
  modal(context, 'alertdialog');

/**
 * Combobox: a name and `aria-expanded`, Down opening its popup, Down and Up
 * moving the active option, and Escape.
 */
export async function combobox(context: PatternContext): Promise<void> {
  const box = findWidget(context, ['combobox']);
  if (!box) {
    context.problem(
      context.root,
      "has no element with role combobox, so it isn't a combobox.",
    );
    return;
  }
  requireName(context, box, 'combobox');
  const isExpanded = () => box.getAttribute('aria-expanded') === 'true';
  if (!['true', 'false'].includes(box.getAttribute('aria-expanded') ?? '')) {
    context.problem(
      box,
      `has no aria-expanded; a combobox says whether its popup is open, "true" or "false" (APG combobox).`,
    );
  }
  if (!tabStops(box).includes(box)) {
    context.problem(
      box,
      "isn't a tab stop; a combobox takes Tab (APG combobox).",
    );
  }
  const wasOpen = isExpanded();
  await context.focus(box);
  if (!isExpanded()) await context.press('ArrowDown');
  if (!isExpanded()) {
    context.problem(
      box,
      'ArrowDown should open its popup, with aria-expanded="true" (APG combobox).',
    );
    return;
  }
  const popup = popupOf(box, ['listbox', 'grid', 'tree', 'dialog']);
  if (!popup || !isShown(popup)) {
    context.problem(
      box,
      'is expanded, but its aria-controls names no open listbox, grid, tree or dialog (APG combobox).',
    );
    return;
  }
  context.watch(popup);
  const kind = roleOf(popup);
  // A combobox's popup is a listbox unless aria-haspopup says otherwise (ARIA:
  // combobox).
  if (kind !== 'listbox' && box.getAttribute('aria-haspopup') !== kind) {
    context.problem(
      box,
      `controls a ${kind}, so it has aria-haspopup="${kind}"; only a listbox popup goes without it (APG combobox).`,
    );
  }
  if (kind === 'listbox') await checkActiveOption(context, box, popup);
  await context.press('Escape');
  if (isExpanded()) {
    context.problem(box, 'Escape should close its popup (APG combobox).');
  }
  if (context.active() !== box) {
    context.problem(
      box,
      `focus stays here when Escape closes the popup, but went to ${describeElement(context.active())} (APG combobox).`,
    );
  }
  if (wasOpen && !isExpanded()) await context.press('ArrowDown');
}

/**
 * With a listbox popup, DOM focus stays on the combobox while Down and Up
 * move the active option, which `aria-activedescendant` names.
 */
async function checkActiveOption(
  context: PatternContext,
  box: Element,
  popup: Element,
): Promise<void> {
  const composite: Composite = {
    container: popup,
    items: () => withRole(popup, ['option']),
    noun: 'option',
    source: 'combobox',
  };
  if (!composite.items().length) return;
  const isFocusKept = (key: string) => {
    if (context.active() !== box) {
      context.problem(
        box,
        `${key} moved DOM focus to ${describeElement(context.active())}; it stays on the combobox, with aria-activedescendant naming the option (APG combobox).`,
      );
    }
    return context.active() === box;
  };
  if (!currentItem(context, composite)) {
    await context.press('ArrowDown');
    if (!isFocusKept('ArrowDown')) return;
  }
  if (!currentItem(context, composite)) {
    context.problem(
      box,
      'ArrowDown should make an option active, with aria-activedescendant (APG combobox).',
    );
    return;
  }
  await expectStep(context, composite, 'ArrowDown', true, undefined);
  if (!isFocusKept('ArrowDown')) return;
  await expectStep(context, composite, 'ArrowUp', false, undefined);
  isFocusKept('ArrowUp');
}
