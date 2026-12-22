/**
 * The toast region pattern. The APG has none, so this one checks what makes
 * a stack of toasts usable: a landmark with a name to find it by, and in it
 * toasts and buttons that each say which toast they belong to, and that the
 * keyboard reaches.
 */

import { accessibleName, isGone, roleOf, withRole } from './aria';
import type { PatternContext } from './pattern-context';

/** What a toast may be: a named group, or React Aria's alert dialog. */
const TOAST_ROLES = ['group', 'alertdialog'];

export async function toastRegion(context: PatternContext): Promise<void> {
  const { root } = context;
  const region = [root, ...withRole(root, ['region'])].find(
    (el) => roleOf(el) === 'region' && !isGone(el),
  );
  if (!region) {
    context.problem(
      root,
      "has no region role, so it isn't a toast region. Show a toast before you check it: an empty region is no landmark.",
    );
    return;
  }
  if (!accessibleName(region)) {
    context.problem(
      region,
      'has no accessible name; give it aria-label, so a person finds it among the landmarks (APG landmark regions).',
    );
  }
  const toasts = withRole(region, TOAST_ROLES).filter((el) => !isGone(el));
  if (!toasts.length) {
    context.problem(
      region,
      `has no toast: each one takes focus, so it has a role with a name (${TOAST_ROLES.join(' or ')}).`,
    );
  }
  for (const toast of toasts) {
    if (!accessibleName(toast)) {
      context.problem(
        toast,
        'has no accessible name; point aria-labelledby at its title.',
      );
    }
    for (const button of withRole(toast, ['button', 'link'])) {
      if (isGone(button) || accessibleName(button)) continue;
      context.problem(
        button,
        'has no accessible name; a close button says what it closes, as "Dismiss Saved".',
      );
    }
  }
  for (const toast of toasts) await context.focus(toast);
}
