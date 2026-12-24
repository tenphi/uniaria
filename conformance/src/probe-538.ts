/** A probe for #538, never merged: when a panel closes, and when click() returns. */

export function recordCollapse(trigger: HTMLElement, panel: HTMLElement) {
  const start = performance.now();
  const at = () => Math.round(performance.now() - start);
  const log: Record<string, unknown> = { ends: [] as number[] };
  const once = (key: string) => {
    log[key] ??= at();
  };
  const onPointer = (event: Event) => once(event.type);
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    window.addEventListener(type, onPointer, true);
  }
  const observer = new MutationObserver(() => {
    if (panel.hasAttribute('data-exiting')) once('exiting');
    else if (log['exiting'] !== undefined) once('exited');
    if (panel.hasAttribute('hidden')) once('hidden');
  });
  observer.observe(panel, {
    attributeFilter: ['data-exiting', 'hidden', 'style'],
  });
  for (const type of ['transitionrun', 'transitionstart', 'transitionend']) {
    panel.addEventListener(type, () => once(type));
  }
  let last = performance.now();
  let longest = 0;
  let isOn = true;
  const frame = () => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    if (isOn) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return {
    returned() {
      log['returned'] = at();
      log['isExitingThen'] = panel.hasAttribute('data-exiting');
    },
    print(where: string) {
      isOn = false;
      observer.disconnect();
      for (const type of ['pointerdown', 'pointerup', 'click']) {
        window.removeEventListener(type, onPointer, true);
      }
      delete log['ends'];
      console.warn(
        `COLLAPSE538 ${where} ${JSON.stringify({ ...log, trigger: trigger.getAttribute('aria-expanded'), longestFrame: Math.round(longest) })}`,
      );
    },
  };
}
