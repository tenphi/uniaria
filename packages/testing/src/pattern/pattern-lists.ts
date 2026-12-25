/*
 * Portions adapted from UI SDK (packages/core/src/testing/pattern-lists.ts):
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
 * The composite patterns whose items sit in one list: listbox, tabs, radio
 * group, toolbar, tag group, tag field, menubar and tree view. Each checks its roles and states,
 * then drives its keys from the tab stop and puts focus back where it was.
 * Adapted from UI SDK's `pattern-lists.ts`.
 */

import {
  byId,
  checkedOf,
  describeElement,
  focusables,
  hasBoolean,
  ids,
  isDisabledElement,
  isReadOnly,
  isRtl,
  isUnreachable,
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
  enter,
  expectStep,
  returnTo,
} from './composite';
import type { Arrows, PatternContext } from './pattern-context';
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

const isSelected = (el: Element): boolean =>
  el.getAttribute('aria-selected') === 'true' ||
  el.getAttribute('aria-checked') === 'true';

const isChecked = (el: Element): boolean => checkedOf(el) === 'true';

function missing(context: PatternContext, roles: string, pattern: string) {
  context.problem(
    context.root,
    `has no element with role ${roles}, so it isn't a ${pattern}.`,
  );
}

/** Whether typing edits the element's text. */
const isEditable = (el: Element): boolean =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement &&
    !/^(button|checkbox|radio|submit|reset|range|color|file|image)$/.test(
      el.type,
    )) ||
  (el as HTMLElement).isContentEditable;

/**
 * Listbox: options with `aria-selected` or `aria-checked`, one tab stop,
 * focus entering on the selected option, arrows, Home and End, selection
 * and typeahead. A combobox's popup is checked by the combobox's keys
 * instead.
 */
export async function listbox(context: PatternContext): Promise<void> {
  const box = findWidget(context, ['listbox']);
  if (!box) return missing(context, 'listbox', 'listbox');
  context.watch(box);
  // A combobox's popup is reached from the combobox, which is the tab stop
  // and names it, and choosing an option there closes it.
  const owner = triggerOf(box);
  const isPopup = !!owner && roleOf(owner) === 'combobox';
  if (!isPopup) requireName(context, box, 'listbox');
  checkOwned(context, box, ['option'], 'listbox');
  const isMultiple = box.getAttribute('aria-multiselectable') === 'true';
  const options = withRole(box, ['option']);
  if (!options.length) {
    context.problem(
      box,
      "owns no option; a listbox's items have role option (APG listbox).",
    );
  }
  // Either state says an option is selected, in a single-select list too.
  for (const option of options) {
    if (
      !option.hasAttribute('aria-selected') &&
      !option.hasAttribute('aria-checked')
    ) {
      context.problem(
        option,
        `has no aria-selected or aria-checked; a selectable option says whether it's selected, "true" or "false" (APG listbox).`,
      );
    }
  }
  const selected = options.filter(isSelected);
  if (!isMultiple && selected.length > 1) {
    context.problem(
      box,
      `has ${selected.length} selected options without aria-multiselectable="true" (APG listbox).`,
    );
  }
  const composite: Composite = {
    container: box,
    items: () => withRole(box, ['option']),
    noun: 'option',
    source: 'listbox',
  };
  const arrows = arrowsFor(orientationOf(context, box), isRtl(box));
  checkTabStop(context, composite, !isPopup);
  if (options.length < 2) return;
  // Keys reach a combobox's list from the combobox, unless the list takes
  // focus itself.
  if (owner && isPopup && !focusables(box).length) {
    await context.focus(owner);
  } else {
    const landed = await enter(context, composite);
    if (!isPopup && landed && tabStops(box).length === 1) {
      checkFocusOnEntry(context, landed, options, selected, isMultiple);
    }
  }
  // A combobox's popup takes the combobox's keys (APG combobox): Home and
  // End may move the caret, and past an end, focus may go back to the
  // combobox.
  const start = await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    homeEnd: isPopup ? 'never' : 'always',
    shouldPassEnds: !isPopup,
  });
  const isFixed =
    box.getAttribute('aria-readonly') === 'true' || isDisabledElement(box);
  if (!isFixed && (isMultiple || !isPopup)) {
    await checkSpaceSelects(context, composite, arrows, isMultiple);
  }
  // Typing in an editable combobox types in it; in another, it moves to the
  // option whose name starts with what was typed (APG combobox).
  if (!isPopup) {
    await checkTypeahead(context, composite, arrows);
  } else if (owner && !isEditable(owner)) {
    await checkTypeahead(context, { ...composite, source: 'combobox' }, arrows);
  }
  await returnTo(context, composite, start, arrows);
}

/**
 * The option that takes focus when a listbox does: the selected one, or in
 * a multi-select listbox the first selected, else the first option (APG
 * listbox). A disabled option may give it to the one after.
 */
function checkFocusOnEntry(
  context: PatternContext,
  landed: Element,
  options: readonly Element[],
  selected: readonly Element[],
  isMultiple: boolean,
): void {
  const [first] = selected;
  if (first) {
    if (landed === first || isDisabledElement(first)) return;
    context.problem(
      landed,
      `takes focus when the listbox does, but the ${isMultiple ? 'first selected' : 'selected'} option, ${describeElement(first)}, should (APG listbox).`,
    );
    return;
  }
  const allowed = options.slice(
    0,
    options.findIndex((option) => !isDisabledElement(option)) + 1,
  );
  if (!allowed.length || allowed.includes(landed)) return;
  context.problem(
    landed,
    `takes focus when the listbox does, but with no option selected, the first, ${describeElement(allowed.at(-1))}, should (APG listbox).`,
  );
}

/**
 * Space selects the focused option, or toggles it in a multi-select
 * listbox, when selection doesn't follow focus already. Puts the selection
 * back after.
 */
async function checkSpaceSelects(
  context: PatternContext,
  composite: Composite,
  arrows: Arrows,
  isMultiple: boolean,
): Promise<void> {
  const [before] = composite.items().filter(isSelected);
  let option = currentItem(context, composite);
  if (option && (isSelected(option) || isDisabledElement(option))) {
    await context.press(arrows.next);
    option = currentItem(context, composite);
  }
  if (!option || isSelected(option) || isDisabledElement(option)) return;
  await context.press('Space');
  if (!isSelected(option)) {
    context.problem(
      option,
      'Space should select the focused option (APG listbox).',
    );
    return;
  }
  if (isMultiple) {
    await context.press('Space');
  } else if (before) {
    await returnTo(context, composite, before, arrows);
    if (!isSelected(before)) await context.press('Space');
  }
}

/**
 * Tabs: tabs with `aria-selected`, linked to their panels, one tab stop,
 * wrapping arrows and activation.
 */
export async function tabs(context: PatternContext): Promise<void> {
  const list = findWidget(context, ['tablist']);
  if (!list) return missing(context, 'tablist', 'tabs');
  requireName(context, list, 'tabs');
  checkOwned(context, list, ['tab'], 'tabs');
  const all = withRole(list, ['tab']);
  if (!all.length) {
    context.problem(
      list,
      "owns no tab; a tablist's items have role tab (APG tabs).",
    );
  }
  for (const tab of all) {
    if (!hasBoolean(tab, 'aria-selected')) {
      context.problem(
        tab,
        `has no aria-selected; the active tab has aria-selected="true" and the others "false" (APG tabs).`,
      );
    }
  }
  const selected = all.filter(isSelected);
  if (selected.length > 1) {
    context.problem(
      list,
      `has ${selected.length} selected tabs; one tab is active (APG tabs).`,
    );
  }
  checkPanels(context, all);
  const composite: Composite = {
    container: list,
    items: () => withRole(list, ['tab']),
    noun: 'tab',
    source: 'tabs',
  };
  const arrows = arrowsFor(orientationOf(context, list), isRtl(list));
  checkTabStop(context, composite);
  const [stop] = tabStops(list);
  const [active] = selected;
  if (stop && active && !isDisabledElement(active) && stop !== active) {
    context.problem(
      stop,
      `takes Tab, but the active tab, ${describeElement(active)}, should (APG tabs).`,
    );
  }
  if (all.length < 2) return;
  const start = await enter(context, composite);
  await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    shouldWrap: true,
    homeEnd: 'always',
  });
  // Automatic tabs activate a tab when it takes focus; manual ones on Enter or
  // Space.
  for (const key of ['Enter', 'Space']) {
    const tab = await expectStep(context, composite, arrows.next, true, true);
    if (isSelected(tab) || isDisabledElement(tab)) continue;
    await context.press(key);
    if (!isSelected(tab)) {
      context.problem(
        tab,
        `${key} should activate the focused tab (APG tabs).`,
      );
    }
    checkPanels(context, composite.items());
  }
  await returnTo(context, composite, start, arrows);
  if (start && !isSelected(start)) await context.press('Enter');
}

/**
 * The active tab names its tabpanel with `aria-controls`, and every panel a
 * tab names is a tabpanel labelled by that tab.
 */
function checkPanels(context: PatternContext, all: readonly Element[]) {
  for (const tab of all) {
    const panels = ids(tab, 'aria-controls')
      .map((id) => byId(tab, id))
      .filter((panel): panel is Element => !!panel);
    if (isSelected(tab) && !panels.length) {
      context.problem(
        tab,
        'is active but names no tabpanel with aria-controls (APG tabs).',
      );
    }
    for (const panel of panels) {
      if (roleOf(panel) !== 'tabpanel') {
        context.problem(
          tab,
          `aria-controls points at ${describeElement(panel)}, which isn't a tabpanel (APG tabs).`,
        );
        continue;
      }
      if (!tab.id || !ids(panel, 'aria-labelledby').includes(tab.id)) {
        context.problem(
          panel,
          `is labelled by its tab, ${describeElement(tab)}, with aria-labelledby (APG tabs).`,
        );
      }
    }
  }
}

/**
 * Radio group: radios with `aria-checked`, one tab stop on the checked radio,
 * or the first when none is, and arrows that move and check.
 */
export async function radioGroup(context: PatternContext): Promise<void> {
  const group = findWidget(context, ['radiogroup']);
  if (!group) return missing(context, 'radiogroup', 'radio group');
  requireName(context, group, 'radio group');
  // A plain button beside the radios that Tab skips, as a rating's to clear it.
  // That the keyboard has another way is the author's to see to.
  const isPlainButton = (el: Element) =>
    roleOf(el) === 'button' &&
    el.getAttribute('tabindex') === '-1' &&
    !el.closest('label, [role="radio"]') &&
    !['aria-haspopup', 'aria-pressed', 'aria-expanded'].some((name) =>
      el.hasAttribute(name),
    );
  checkOwned(context, group, ['radio'], 'radio group', isPlainButton);
  for (const button of withRole(group, ['button'])) {
    if (isPlainButton(button)) requireName(context, button, 'radio group');
  }
  const radios = withRole(group, ['radio']);
  if (!radios.length) {
    context.problem(
      group,
      "owns no radio; a radiogroup's items have role radio (APG radio group).",
    );
  }
  for (const radio of radios) {
    if (
      !(radio instanceof HTMLInputElement) &&
      !hasBoolean(radio, 'aria-checked')
    ) {
      context.problem(
        radio,
        `has no aria-checked; a radio says whether it's checked, "true" or "false" (APG radio group).`,
      );
    }
  }
  const checked = radios.filter(isChecked);
  if (checked.length > 1) {
    context.problem(
      group,
      `has ${checked.length} checked radios; one is checked at most (APG radio group).`,
    );
  }
  const composite: Composite = {
    container: group,
    items: () => withRole(group, ['radio']),
    noun: 'radio',
    source: 'radio group',
  };
  checkTabStop(context, composite);
  const [stop] = tabStops(group);
  const [firstChecked] = checked;
  if (
    stop &&
    firstChecked &&
    !isDisabledElement(firstChecked) &&
    stop !== firstChecked
  ) {
    context.problem(
      stop,
      `takes Tab, but the checked radio, ${describeElement(firstChecked)}, should (APG radio group).`,
    );
  }
  // With none checked, the first radio takes Tab, or after disabled ones,
  // the first that can.
  const firstEnabled = radios.findIndex((radio) => !isDisabledElement(radio));
  if (
    stop &&
    !firstChecked &&
    firstEnabled >= 0 &&
    !radios.slice(0, firstEnabled + 1).includes(stop)
  ) {
    context.problem(
      stop,
      `takes Tab, but with no radio checked, the first, ${describeElement(radios[firstEnabled])}, should (APG radio group).`,
    );
  }
  if (radios.length < 2) return;
  const start = await enter(context, composite);
  // A read-only group moves focus and keeps the radio it has checked.
  const isGroupReadOnly = isReadOnly(group);
  let held = firstChecked;
  const checkKept = (key: string, radio: Element) => {
    if (isChecked(radio) && radio !== firstChecked) {
      context.problem(
        radio,
        `${key} checked it, but the group's aria-readonly="true" says it can't change (ARIA: aria-readonly).`,
      );
    } else if (held && !isChecked(held)) {
      context.problem(
        held,
        `${key} unchecked it, but the group's aria-readonly="true" says it can't change (ARIA: aria-readonly).`,
      );
      held = undefined;
    }
  };
  // Space checks a focused radio that isn't checked, which can't be undone.
  if (start && !isChecked(start) && !isDisabledElement(start)) {
    await context.press('Space');
    if (isGroupReadOnly) {
      checkKept('Space', start);
    } else if (!isChecked(start)) {
      context.problem(
        start,
        'Space should check the focused radio (APG radio group).',
      );
    }
  }
  // Down and Right move forward, Up and Left back, with left and right swapped
  // right to left.
  const [forward, back] = isRtl(group)
    ? ['ArrowLeft', 'ArrowRight']
    : ['ArrowRight', 'ArrowLeft'];
  await checkNavigation(context, composite, {
    next: ['ArrowDown', forward],
    previous: ['ArrowUp', back],
    shouldWrap: true,
    homeEnd: 'never',
    onMove: (key, radio) => {
      if (isGroupReadOnly) {
        checkKept(key, radio);
      } else if (!isChecked(radio) && !isDisabledElement(radio)) {
        context.problem(
          radio,
          `${key} should check the radio it moves to (APG radio group).`,
        );
      }
    },
  });
  await returnTo(context, composite, start, {
    next: 'ArrowDown',
    previous: 'ArrowUp',
  });
}

/**
 * Whether Tab and Shift+Tab leave the toolbar from its first and last stop,
 * as a focus manager makes them (React Aria's `useToolbar`, UniAria's
 * Toolbar): the controls keep their own tab order, and Tab moves past them
 * all, which is one tab stop as a person meets it.
 *
 * A stop on each side, there only while it checks, gives Tab somewhere to
 * go: with nothing after the toolbar, headless Firefox keeps focus on the
 * last control rather than move it out of the page.
 */
async function isTabLeaving(
  context: PatternContext,
  bar: Element,
  stops: readonly Element[],
): Promise<boolean> {
  const isOutside = () => !bar.contains(context.active());
  const before = context.doc.createElement('span');
  const after = context.doc.createElement('span');
  before.tabIndex = 0;
  after.tabIndex = 0;
  bar.before(before);
  bar.after(after);
  try {
    await context.focus(stops[0]!);
    await context.press('Tab', { canLeavePage: true });
    if (!isOutside()) return false;
    await context.focus(stops.at(-1)!);
    await context.press('Shift+Tab', { canLeavePage: true });
    return isOutside();
  } finally {
    before.remove();
    after.remove();
  }
}

/**
 * A separator between the controls runs across them: in a horizontal
 * toolbar it is vertical, which `aria-orientation` says, since a
 * separator is horizontal by default. A group of the toolbar with an
 * orientation of its own, like a toolbar inside another, sets the
 * direction of the separators in it.
 */
function checkSeparators(context: PatternContext, bar: Element): void {
  const separators = [
    ...withRole(bar, ['separator']),
    ...[...bar.querySelectorAll('hr:not([role])')].filter(
      (el) => !isUnreachable(el),
    ),
  ];
  for (const separator of separators) {
    // A focusable separator is a splitter's handle, a widget of its own.
    if (separator.hasAttribute('tabindex')) continue;
    const holder = separator.parentElement?.closest(
      '[role="toolbar"], [role="group"][aria-orientation]',
    );
    if (!holder || !bar.contains(holder)) continue;
    const along =
      holder.getAttribute('aria-orientation') === 'vertical'
        ? 'vertical'
        : 'horizontal';
    const runs =
      separator.getAttribute('aria-orientation') === 'vertical'
        ? 'vertical'
        : 'horizontal';
    if (runs !== along) continue;
    const across = along === 'vertical' ? 'horizontal' : 'vertical';
    context.problem(
      separator,
      `is ${runs} in a ${along} ${roleOf(holder)}; a separator between its controls runs across them, aria-orientation="${across}" (ARIA: aria-orientation).`,
    );
  }
}

/**
 * Toolbar: a name, one tab stop, arrows along its orientation, Home and
 * End, and separators across it.
 */
export async function toolbar(context: PatternContext): Promise<void> {
  const bar = findWidget(context, ['toolbar']);
  if (!bar) return missing(context, 'toolbar', 'toolbar');
  requireName(context, bar, 'toolbar');
  checkSeparators(context, bar);
  const composite: Composite = {
    container: bar,
    items: () => focusables(bar).filter((el) => !isUnreachable(el)),
    noun: 'control',
    source: 'toolbar',
  };
  const arrows = arrowsFor(orientationOf(context, bar), isRtl(bar));
  const stops = tabStops(bar);
  if (stops.length < 2 || !(await isTabLeaving(context, bar, stops))) {
    checkTabStop(context, composite);
  }
  const items = composite.items();
  // Arrows edit text in a text field, so the toolbar's own arrows can't be
  // checked past one.
  if (items.length < 2 || items.some(isEditable)) return;
  const start = await enter(context, composite);
  await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    homeEnd: 'always',
  });
  await returnTo(context, composite, start, arrows);
}

/**
 * Tag group: a grid whose rows are tags, as React Aria's TagGroup and
 * UniAria's (TagGroup spec). The APG has no tag group; it is the grid
 * pattern laid out as a wrapping row. The grid is named, every row is named
 * and holds a gridcell, and every button shown in it, a tag's remove
 * button, is named. One tab stop, and every arrow, Home and End move
 * between tags, as the tags wrap onto lines.
 */
export async function tagGroup(context: PatternContext): Promise<void> {
  const grid = findWidget(context, ['grid']);
  if (!grid) return missing(context, 'grid', 'tag group');
  context.watch(grid);
  requireName(context, grid, 'grid');
  checkOwned(context, grid, ['gridcell', 'button'], 'grid');
  const rows = withRole(grid, ['row']);
  if (!rows.length) {
    context.problem(
      grid,
      "owns no row; a tag group's tags have role row (APG grid).",
    );
  }
  for (const row of rows) {
    requireName(context, row, 'grid');
    if (!withRole(row, ['gridcell']).length) {
      context.problem(
        row,
        "holds no gridcell; a row's content is in its cells, which ARIA requires (APG grid).",
      );
    }
  }
  for (const button of withRole(grid, ['button'])) {
    requireName(context, button, 'grid');
  }
  const composite: Composite = {
    container: grid,
    items: () => withRole(grid, ['row']),
    noun: 'tag',
    source: 'grid',
  };
  checkTabStop(context, composite);
  if (rows.length < 2) return;
  const arrows = arrowsFor('horizontal', isRtl(grid));
  const start = await enter(context, composite);
  await checkNavigation(context, composite, {
    next: [arrows.next, 'ArrowDown'],
    previous: [arrows.previous, 'ArrowUp'],
    homeEnd: 'always',
  });
  await returnTo(context, composite, start, arrows);
}

/** The roles of an input a tag field types in, besides a native one. */
const TEXT_ROLES: readonly string[] = ['textbox', 'searchbox', 'combobox'];

/** The text typed in an editable element. */
const textOf = (el: Element): string =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
    ? el.value
    : (el.textContent ?? '');

/**
 * Tag field: a text input that adds what's typed as tags, as UniAria's
 * TagField. The APG has no pattern for the two together: the input is a
 * text field, or a combobox with suggestions, and the tags are a tag
 * group's grid. The input is named; the tag list is named, and no grid is
 * shown while it holds no tag, since a grid owns rows (ARIA); every tag is
 * named and holds a gridcell, and every button in it is named; the tags
 * are one tab stop; and Backspace in the empty input moves focus to the
 * last tag that can be removed, without removing it. The arrows between
 * tags are the `tag-group` pattern's, which checks the same root.
 */
export async function tagField(context: PatternContext): Promise<void> {
  const { root } = context;
  const input = [root, ...root.querySelectorAll('*')].find(
    (el) =>
      (isEditable(el) || TEXT_ROLES.includes(roleOf(el))) &&
      isShown(el) &&
      !isUnreachable(el),
  );
  if (!input) return missing(context, 'textbox or combobox', 'tag field');
  requireName(context, input, 'combobox');
  // Hidden while empty, so it is looked for among hidden elements too. An
  // empty one may be no grid at all, as TagGroup's empty list is a group.
  const grid = [root, ...root.querySelectorAll('[role="grid"]')].find(
    (el) => roleOf(el) === 'grid',
  );
  if (!grid) {
    if (!withRole(root, ['row']).length) return;
    return missing(context, 'grid', 'tag field');
  }
  requireName(context, grid, 'grid');
  if (!isShown(grid)) return;
  checkOwned(context, grid, ['gridcell', 'button'], 'grid');
  const rows = withRole(grid, ['row']);
  if (!rows.length) {
    return context.problem(
      grid,
      "is shown with no tag; hide the tag list while it's empty, since a grid owns at least one row (ARIA).",
    );
  }
  for (const row of rows) {
    requireName(context, row, 'grid');
    if (!withRole(row, ['gridcell']).length) {
      context.problem(
        row,
        "holds no gridcell; a row's content is in its cells, which ARIA requires (APG grid).",
      );
    }
  }
  for (const button of withRole(grid, ['button'])) {
    requireName(context, button, 'grid');
  }
  const composite: Composite = {
    container: grid,
    items: () => withRole(grid, ['row']),
    noun: 'tag',
    source: 'grid',
  };
  checkTabStop(context, composite);
  // Backspace reaches a tag it could remove; text typed takes it, and a
  // field that can't change leaves it to the browser.
  const target = rows.filter((row) => !isDisabledElement(row)).at(-1);
  if (
    !target ||
    textOf(input) ||
    isDisabledElement(input) ||
    input.matches(':read-only') ||
    isReadOnly(input) ||
    isReadOnly(grid)
  ) {
    return;
  }
  await context.focus(input);
  await context.press('Backspace');
  const now = currentItem(context, composite);
  if (now !== target) {
    const active = context.active();
    const outcome = now
      ? `focus went to ${describeElement(now)}`
      : active === input
        ? 'focus stayed'
        : `focus went to ${describeElement(active)}`;
    context.problem(
      input,
      `Backspace in the empty input should move focus to the last tag that can be removed, ${describeElement(target)}, but ${outcome}; it reaches the tags without Shift+Tab.`,
    );
  } else if (withRole(grid, ['row']).length !== rows.length) {
    context.problem(
      input,
      "Backspace in the empty input removed a tag; it only moves focus to the last one, so a held Backspace doesn't remove every tag.",
    );
  }
  await context.focus(input);
}

export const MENU_ITEM_ROLES: readonly string[] = [
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
];

/**
 * The items a menu or menubar owns, leaving out those of the menus inside it.
 */
export const ownItems = (container: Element): Element[] =>
  withRole(container, MENU_ITEM_ROLES).filter(
    (item) =>
      item.parentElement?.closest('[role="menu"], [role="menubar"]') ===
      container,
  );

/**
 * Menubar: a name, one tab stop, arrows that may wrap, Home and End where
 * they don't, and the arrow across it opening an item's menu.
 */
export async function menubar(context: PatternContext): Promise<void> {
  const bar = findWidget(context, ['menubar']);
  if (!bar) return missing(context, 'menubar', 'menubar');
  requireName(context, bar, 'menubar');
  checkOwned(context, bar, MENU_ITEM_ROLES, 'menubar');
  const items = ownItems(bar);
  if (!items.length) {
    context.problem(
      bar,
      "owns no menuitem; a menubar's items have role menuitem (APG menubar).",
    );
  }
  for (const item of items) {
    if (
      item.hasAttribute('aria-haspopup') &&
      !hasBoolean(item, 'aria-expanded')
    ) {
      context.problem(
        item,
        `opens a menu but has no aria-expanded, "true" or "false" (APG menubar).`,
      );
    }
  }
  const composite: Composite = {
    container: bar,
    items: () => ownItems(bar),
    noun: 'item',
    source: 'menubar',
  };
  const orientation = orientationOf(context, bar);
  const arrows = arrowsFor(orientation, isRtl(bar));
  checkTabStop(context, composite);
  if (items.length < 2) return;
  const start = await enter(context, composite);
  await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    homeEnd: 'unless-wrapping',
  });
  const opener = composite
    .items()
    .find(
      (item) => item.hasAttribute('aria-haspopup') && !isDisabledElement(item),
    );
  if (opener) {
    await returnTo(context, composite, opener, arrows);
    // A vertical menubar swaps the arrows, so the one across it opens a menu
    // (APG menubar, note 5).
    const opens =
      orientation === 'vertical'
        ? arrowsFor('horizontal', isRtl(bar)).next
        : 'ArrowDown';
    await checkSubmenu(context, opener, opens);
  }
  await returnTo(context, composite, start, arrows);
}

/**
 * The menu a menubar item opens: the one its `aria-controls` names, else
 * the one right after it or inside it, as in the APG's menubar, whose
 * items name none.
 */
function submenuOf(item: Element): Element | undefined {
  const next = item.nextElementSibling;
  return (
    popupOf(item, ['menu']) ??
    (next && roleOf(next) === 'menu' ? next : undefined) ??
    withRole(item, ['menu'])[0]
  );
}

/**
 * The arrow across a menubar opens an item's menu with focus inside;
 * Escape closes it with focus back on the item.
 */
async function checkSubmenu(
  context: PatternContext,
  item: Element,
  key: string,
): Promise<void> {
  if (context.active() !== item) return;
  await context.press(key);
  const menu = submenuOf(item);
  if (
    !menu ||
    !isShown(menu) ||
    item.getAttribute('aria-expanded') !== 'true'
  ) {
    context.problem(
      item,
      `${key} should open its menu, with aria-expanded="true" (APG menubar).`,
    );
    return;
  }
  context.watch(menu);
  if (!menu.contains(context.active())) {
    context.problem(
      menu,
      `opened, but focus stayed on ${describeElement(context.active())}; it moves into the menu (APG menubar).`,
    );
  }
  await context.press('Escape');
  if (isShown(menu)) {
    context.problem(menu, 'Escape should close it (APG menubar).');
  } else if (context.active() !== item) {
    context.problem(
      item,
      `Escape closed its menu, but focus went to ${describeElement(context.active())}, not back to it (APG menubar).`,
    );
  }
}

/**
 * Tree view: treeitems with `aria-expanded` on branches, one tab stop, arrows,
 * Home and End, branches and typeahead.
 */
export async function tree(context: PatternContext): Promise<void> {
  const box = findWidget(context, ['tree']);
  if (!box) return missing(context, 'tree', 'tree view');
  requireName(context, box, 'tree view');
  checkOwned(context, box, ['treeitem'], 'tree view');
  const items = withRole(box, ['treeitem'], { isDisplayedOnly: false });
  if (!items.length) {
    context.problem(
      box,
      "owns no treeitem; a tree's items have role treeitem (APG tree view).",
    );
  }
  for (const item of items) {
    const group = withRole(item, ['group'], { isDisplayedOnly: false }).find(
      (el) => el.parentElement?.closest('[role="treeitem"]') === item,
    );
    if (
      (group || item.hasAttribute('aria-owns')) &&
      !hasBoolean(item, 'aria-expanded')
    ) {
      context.problem(
        item,
        `has child items but no aria-expanded, "true" or "false" (APG tree view).`,
      );
    }
  }
  const composite: Composite = {
    container: box,
    items: () => withRole(box, ['treeitem']),
    noun: 'item',
    source: 'tree view',
  };
  orientationOf(context, box);
  checkTabStop(context, composite);
  if (!items.length) return;
  const start = await enter(context, composite);
  const arrows = { next: 'ArrowDown', previous: 'ArrowUp' };
  await checkNavigation(context, composite, {
    next: [arrows.next],
    previous: [arrows.previous],
    homeEnd: 'always',
  });
  await checkBranch(context, composite, isRtl(box));
  await checkTypeahead(context, composite, arrows);
  await returnTo(context, composite, start, arrows);
}

/**
 * On the first branch: Right expands it, Right again moves to its first
 * child, Left moves back to it, and Left collapses it. Right to left swaps
 * them. Leaves the branch as it was.
 */
async function checkBranch(
  context: PatternContext,
  composite: Composite,
  isRightToLeft: boolean,
): Promise<void> {
  const [open, close] = isRightToLeft
    ? ['ArrowLeft', 'ArrowRight']
    : ['ArrowRight', 'ArrowLeft'];
  const branch = composite
    .items()
    .find(
      (item) => item.hasAttribute('aria-expanded') && !isDisabledElement(item),
    );
  if (!branch) return;
  await returnTo(context, composite, branch, {
    next: 'ArrowDown',
    previous: 'ArrowUp',
  });
  if (currentItem(context, composite) !== branch) return;
  const isExpanded = () => branch.getAttribute('aria-expanded') === 'true';
  const wasExpanded = isExpanded();
  if (!wasExpanded) {
    await context.press(open);
    if (!isExpanded()) {
      context.problem(
        branch,
        `${open} should expand a closed branch (APG tree view).`,
      );
    } else if (currentItem(context, composite) !== branch) {
      context.problem(
        branch,
        `${open} should expand the branch and keep focus on it (APG tree view).`,
      );
    }
  }
  if (isExpanded()) {
    const all = composite.items();
    const next = all[all.indexOf(branch) + 1];
    const level = Number(branch.getAttribute('aria-level'));
    const isChild =
      !!next &&
      (branch.contains(next) ||
        (!!level && Number(next.getAttribute('aria-level')) === level + 1));
    if (isChild) {
      await context.press(open);
      if (currentItem(context, composite) !== next) {
        context.problem(
          branch,
          `${open} on an open branch should move focus to its first child, ${describeElement(next)} (APG tree view).`,
        );
      } else {
        await context.press(close);
        if (currentItem(context, composite) !== branch) {
          context.problem(
            next,
            `${close} on a child should move focus to its parent, ${describeElement(branch)} (APG tree view).`,
          );
        }
      }
    }
  }
  if (currentItem(context, composite) !== branch) return;
  await context.press(close);
  if (isExpanded()) {
    context.problem(
      branch,
      `${close} should collapse an open branch (APG tree view).`,
    );
  } else if (wasExpanded) {
    await context.press(open);
  }
}
