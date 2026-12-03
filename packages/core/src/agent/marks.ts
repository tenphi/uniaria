/**
 * The marks a page writes on its own elements for the agent bridge (agent
 * bridge spec, Marks): a change a person must make (`data-agent-confirm`),
 * a region agents stay out of (`data-agent-hidden`) and values that never
 * reach the model (`data-agent-secret`). Each covers its element and
 * everything inside it, across shadow roots. People see no difference: the
 * marks change no behavior, style or ARIA, and only the bridge reads them.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/observe/marks.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

/** `element.closest()`, continuing past a shadow root to its host. */
export function composedClosest(
  element: Element,
  selector: string,
): Element | null {
  for (let at: Element | null = element; at;) {
    const found = at.closest(selector);
    if (found) return found;
    const root = at.getRootNode() as Node & { host?: Element };
    at = root.host ?? null;
  }
  return null;
}

/** Whether `inner` is `outer` or inside it, across shadow roots. */
export function composedContains(outer: Element, inner: Element): boolean {
  for (let at: Node | null = inner; at;) {
    if (outer.contains(at)) return true;
    const root = at.getRootNode() as Node & { host?: Element };
    at = root.host ?? null;
  }
  return false;
}

/**
 * What `data-agent-confirm` says the elements do, every distinct text once,
 * cut short as a label would be, so approving one warning never approves
 * another unseen.
 */
export function confirmOf(elements: readonly Element[]): string | undefined {
  const texts = new Set<string>();
  for (const element of elements) {
    const text = composedClosest(element, '[data-agent-confirm]')?.getAttribute(
      'data-agent-confirm',
    );
    if (text != null) {
      texts.add(text.trim().slice(0, 200) || 'This needs a person.');
    }
  }
  return texts.size ? [...texts].join('; ') : undefined;
}

export const isOffLimits = (elements: readonly Element[]): boolean =>
  elements.some((element) => composedClosest(element, '[data-agent-hidden]'));

export const isMarkedSecret = (elements: readonly Element[]): boolean =>
  elements.some((element) => composedClosest(element, '[data-agent-secret]'));

/** A password, a one-time code or a card field, as browsers' tools treat them. */
const SECRET =
  /\b(password|current-password|new-password|one-time-code|cc-[a-z-]+)\b/i;

export const isSecretControl = (element: Element): boolean =>
  element.matches('input') &&
  SECRET.test(
    `${element.getAttribute('type')} ${element.getAttribute('autocomplete')}`,
  );

/** Not the page's text: what a field holds, and what `hidden` hides. */
export const UNREAD = 'input, select, textarea, [hidden]';
