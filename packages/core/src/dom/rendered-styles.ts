/**
 * For the adapters: brings the styles an item's element was rendered with up
 * to date, before the binder gets the element (#601).
 *
 * A child that replaces its own root, or a Suspense that shows what it
 * waited for, renders the props its owner gave it, from before the last
 * changes. The definition would take such an old value for the consumer's
 * and leave it alone from then on: a panel that no longer follows its
 * handle.
 *
 * A value the element doesn't have as it was rendered is the consumer's, and
 * stays.
 */

import type { AnyDefinition, Instance, PartProps } from '../runtime';

const stylesOf = (props: PartProps) =>
  Object.entries({ ...props.yieldedStyle, ...props.style });

export function refreshStyles(
  instance: Instance<AnyDefinition>,
  part: string,
  key: string,
  element: Element | null,
  rendered: PartProps | undefined,
): void {
  if (!element || !(rendered?.style || rendered?.yieldedStyle)) return;
  const now = instance.connectItem(part as never, key);
  if (now === rendered) return;
  const next = new Map(stylesOf(now));
  const { style } = element as HTMLElement;
  for (const [name, old] of stylesOf(rendered)) {
    const value = next.get(name);
    if (!old || !value || value === old) continue;
    const probe = element.ownerDocument.createElement('div').style;
    probe.setProperty(name, old);
    if (probe.getPropertyValue(name) === style.getPropertyValue(name)) {
      style.setProperty(name, value);
    }
  }
}
