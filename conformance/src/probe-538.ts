/** A probe for #538, never merged: why a menu stays open after Escape. */

import type { Mounted } from '@uniaria/testing';

import type { MenuProps, MenuState } from './menu/types';

const name = (node: unknown) => {
  const element = node as HTMLElement | null;
  if (!element?.localName) return String(node);
  return (
    element.localName +
    (element.dataset.element ? `[${element.dataset.element}]` : '') +
    (element.dataset.key ? `(${element.dataset.key})` : '')
  );
};

export function record(
  mounted: Mounted<MenuProps, MenuState>,
  start = performance.now(),
) {
  const log: string[] = [];
  const note = (text: string) =>
    log.push(`${Math.round(performance.now() - start)} ${text}`);
  const root = mounted.part('root');
  const trigger = mounted.part('trigger');
  const doc = root.ownerDocument;
  const view = doc.defaultView!;
  const onKey = (event: KeyboardEvent) =>
    note(
      `${event.type} ${event.key} on ${name(event.target)} phase=${event.eventPhase} prevented=${event.defaultPrevented} repeat=${event.repeat} composing=${event.isComposing} code=${event.keyCode} active=${name(doc.activeElement)}`,
    );
  for (const type of ['keydown', 'keyup'] as const) {
    view.addEventListener(type, onKey, true);
    view.addEventListener(type, onKey);
  }
  for (const type of ['focusin', 'focusout'] as const) {
    doc.addEventListener(
      type,
      (event) => note(`${type} ${name(event.target)}`),
      true,
    );
  }
  for (const type of ['blur', 'focus'] as const) {
    view.addEventListener(type, (event) => {
      if (event.target === view) note(`window ${type}`);
    });
  }
  doc.addEventListener('visibilitychange', () =>
    note(`visibility ${doc.visibilityState}`),
  );
  root.addEventListener('toggle', (event) =>
    note(`toggle ${(event as ToggleEvent).newState}`),
  );
  const observer = new MutationObserver((records) => {
    for (const { target, attributeName } of records) {
      const element = target as HTMLElement;
      note(
        `${name(element)} ${attributeName}=${element.getAttribute(attributeName!)}`,
      );
    }
  });
  for (const element of [root, trigger]) {
    observer.observe(element, {
      attributeFilter: [
        'aria-expanded',
        'data-open',
        'data-exiting',
        'data-entering',
        'popover',
      ],
    });
  }
  let frames = 0;
  let lastFrame = performance.now();
  let isOn = true;
  const frame = () => {
    const now = performance.now();
    if (now - lastFrame > 60)
      note(`frame after ${Math.round(now - lastFrame)}`);
    lastFrame = now;
    frames++;
    if (isOn) view.requestAnimationFrame(frame);
  };
  view.requestAnimationFrame(frame);
  let lastTick = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    if (now - lastTick > 60) note(`timer after ${Math.round(now - lastTick)}`);
    lastTick = now;
  }, 10);
  return {
    log,
    note,
    frames: () => frames,
    stop() {
      isOn = false;
      clearInterval(timer);
      observer.disconnect();
    },
  };
}
