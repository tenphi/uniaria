/**
 * Clicks with no pointer behind them, shared by press, the modality tracker
 * and change details. A module of its own so the tracker needn't import
 * press.
 */

/**
 * A click with no pointer behind it: `element.click()`, or a screen reader
 * activating the element (React Aria's `isVirtualClick`).
 */
export function isVirtualClick(event: MouseEvent): boolean {
  const { mozInputSource } = event as MouseEvent & { mozInputSource?: number };
  if (mozInputSource === 0 && event.isTrusted) return true;
  return event.detail === 0 && !(event as PointerEvent).pointerType;
}
