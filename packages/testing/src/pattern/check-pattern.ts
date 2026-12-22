/*
 * Portions adapted from UI SDK (packages/core/src/testing/check-pattern.ts):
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
 * `checkPattern(root, pattern)`: checks a rendered widget against its
 * WAI-ARIA Authoring Practices pattern, the way a keyboard and screen reader
 * user would meet it. Roles, states and references first, then the
 * pattern's keys, pressed with real input from the focused element. Every
 * problem is collected and thrown in one error. Adapted from UI SDK's
 * `checkPattern`, with real Playwright keys in place of synthetic events, so
 * it runs in Vitest browser mode with `uniCommands` registered.
 */

import type { PatternContext } from './pattern-context';
import { STOPPED, createContext } from './pattern-context';
import {
  accordion,
  checkbox,
  disclosure,
  slider,
  switchPattern,
} from './pattern-controls';
import {
  listbox,
  menubar,
  radioGroup,
  tabs,
  tagField,
  tagGroup,
  toolbar,
  tree,
} from './pattern-lists';
import { alertdialog, combobox, dialog, menu } from './pattern-popups';
import { toastRegion } from './pattern-toasts';

/**
 * A WAI-ARIA Authoring Practices pattern, by its APG name, or `tag-group`,
 * the grid pattern as a tag group's rows of tags, `tag-field`, a text input
 * that adds tags to one, or `toast-region`, which the APG has no pattern for.
 */
export type Pattern =
  | 'listbox'
  | 'menu'
  | 'menubar'
  | 'tabs'
  | 'tag-group'
  | 'tag-field'
  | 'radio-group'
  | 'toolbar'
  | 'tree'
  | 'dialog'
  | 'alertdialog'
  | 'disclosure'
  | 'accordion'
  | 'combobox'
  | 'slider'
  | 'switch'
  | 'checkbox'
  | 'toast-region';

const CHECKS: Readonly<
  Record<Pattern, (context: PatternContext) => Promise<void>>
> = {
  listbox,
  menu,
  menubar,
  tabs,
  'tag-group': tagGroup,
  'tag-field': tagField,
  'radio-group': radioGroup,
  toolbar,
  tree,
  dialog,
  alertdialog,
  disclosure,
  accordion,
  combobox,
  slider,
  switch: switchPattern,
  checkbox,
  'toast-region': toastRegion,
};

/**
 * Checks a rendered widget against its WAI-ARIA pattern, and throws one
 * error that lists every problem, each with its element and rule, or
 * resolves when there are none. `root` is the widget's element or one
 * around it, in the page or inside a shadow root, where focus and ids are
 * read in its tree; a popup's trigger finds a popup rendered elsewhere.
 * Open a menu or a dialog, and show a toast, before checking it.
 *
 * It checks roles, required states, names and id references, one tab stop
 * per composite, then presses the pattern's keys with real input from the
 * focused element: arrows (by `aria-orientation`, swapped right to left),
 * Home and End, typeahead, Escape, Enter and Space. After every key, focus
 * must not fall to the body or land in `aria-hidden` or `inert` content. It
 * puts focus and state back where it can; a menu check presses Enter on an
 * item, which runs its action.
 *
 * It holds widgets to more than the APG's letter in three places: Home and
 * End are required in a listbox, tabs and a toolbar, where the APG makes
 * them optional; typeahead is required in a listbox, a menu and a tree,
 * where the APG recommends it or makes it optional, since every UniAria
 * component with a list of items has it; and Space selects the focused
 * option in a listbox whose selection doesn't follow focus, or toggles it
 * in a multi-select one, where the APG names no key for a single-select
 * list and allows Control+Space in a multi-select one.
 *
 * Runs in Vitest browser mode, with `uniCommands` from
 * `@uniaria/testing/commands` registered, as `keyboard` needs.
 *
 * @example
 * await checkPattern(document.querySelector('[role="tablist"]')!, 'tabs');
 */
export async function checkPattern(
  root: Element,
  pattern: Pattern,
): Promise<void> {
  const check = (CHECKS as Partial<typeof CHECKS>)[pattern];
  if (!check) {
    throw new Error(
      `checkPattern doesn't support "${pattern}" yet. It supports ${Object.keys(CHECKS).join(', ')}.`,
    );
  }
  const context = createContext(root);
  context.checkReferences();
  try {
    await check(context);
  } catch (error) {
    if (error !== STOPPED) throw error;
  }
  const problems = [...context.problems];
  if (!problems.length) return;
  const count = `${problems.length} problem${problems.length === 1 ? '' : 's'}`;
  throw new Error(
    `checkPattern found ${count} with the ${pattern} pattern:\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
  );
}
