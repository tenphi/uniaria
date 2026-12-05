/**
 * Small event checks shared by interactions.
 */

import { navigationIntent } from '../collections';
import type { NavigationIntent } from '../collections';
import { isApple } from './platform';

/**
 * An IME composition is in progress, so the key belongs to the IME. Safari
 * dispatches the keydown that commits a composition after `compositionend`,
 * with `isComposing` false (WebKit 165004); its `keyCode` is 229 there, as
 * in every engine during composition.
 */
export function isComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

/**
 * What the modifiers held with a navigation key ask (`navigationIntent`),
 * reading whether the device is Apple's from the event's window: Shift
 * extends a selection, Ctrl (Alt on Apple devices) moves focus alone, and
 * `undefined` leaves the key to the page (Alt with Left goes back off
 * Apple devices, Command with an arrow on a Mac).
 */
export function navigationIntentOf(
  event: KeyboardEvent,
): NavigationIntent | undefined {
  const view =
    event.view ?? (event.target as Node | null)?.ownerDocument?.defaultView;
  return navigationIntent(event, { isApple: view ? isApple(view) : false });
}
