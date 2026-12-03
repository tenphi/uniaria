/**
 * The page registry (agent bridge spec, Runtime changes 2): every started
 * instance with a part element, so the agent bridge lists the components on
 * the page without walking the DOM for widgets. The DOM binder adds an
 * instance when it starts with an element, or when its first element
 * attaches while started, and removes it when it stops: one `Set` write,
 * with no listener and no render.
 *
 * It lives on `globalThis` under `Symbol.for('@uniaria/agents/v1')`, as the
 * layer stack does, so every copy of UniAria on the page shares one, and a
 * bridge created late still sees what started before it.
 */

import type { Instance } from '../runtime';

const KEY = Symbol.for('@uniaria/agents/v1');

interface Holder {
  [KEY]?: Set<Instance>;
}

/** The instances on the page now, in the order they started. */
export function pageInstances(): Set<Instance> {
  const holder = globalThis as Holder;
  return (holder[KEY] ??= new Set());
}
