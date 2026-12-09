/*
 * Portions adapted from React Spectrum (react-aria/src/utils/openLink.tsx):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 *
 * Portions adapted from UI SDK (packages/core/src/foundation/platform/button.ts):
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
 * Link opening (owner, 2026-12-07, #266), as React Aria's `openLink`: a
 * browser follows an `<a href>` on Enter alone, so a link whose role says
 * otherwise (`role="button"`, a menu item) and that a key other than Enter
 * activates opens through the anchor's own click. The browser then follows
 * it as it would a click: its `target`, `download` and `rel`, a modifier
 * key's new tab or window, and a listener's `preventDefault()` (a client
 * router) all apply. Enter is left to the browser, which follows the link
 * with the modifiers held.
 *
 * `opensElsewhere` (owner, 2026-12-08, #362; the Tabs spec, Links) tells
 * whether a press on a link leaves the page as it is, as UI SDK's rule of
 * the same name does: a modifier key (a new tab or window, a download), a
 * `download` attribute, or a `target` other than `_self`. A link that
 * selects something (a link tab) selects nothing then.
 */

import { isIOS, isMac } from './platform';

/** The modifier keys a link opens with: a new tab, a window, a download. */
export interface LinkModifiers {
  readonly metaKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
}

/** An `<a>` or an `<area>` with an `href`: what a browser follows. */
export function isAnchorLink(element: Element): boolean {
  return (
    (element.localName === 'a' || element.localName === 'area') &&
    element.hasAttribute('href')
  );
}

/**
 * Whether a press on `link` with `modifiers` held opens it elsewhere,
 * leaving this page as it is: `false` for anything but an `<a href>` or an
 * `<area href>`.
 */
export function opensElsewhere(
  modifiers: LinkModifiers,
  link: Element,
): boolean {
  if (!isAnchorLink(link)) return false;
  const target = link.getAttribute('target');
  return (
    modifiers.metaKey === true ||
    modifiers.ctrlKey === true ||
    modifiers.shiftKey === true ||
    modifiers.altKey === true ||
    link.hasAttribute('download') ||
    (target !== null && target !== '' && target.toLowerCase() !== '_self')
  );
}

/** Safari on a Mac, whose synthetic clicks lose their modifier keys. */
function isMacSafari(view: Window): boolean {
  const { userAgent } = view.navigator;
  return (
    isMac(view) &&
    !isIOS(view) &&
    /AppleWebKit/i.test(userAgent) &&
    !/Chrome/i.test(userAgent)
  );
}

/**
 * Opens `link`, an `<a href>`, as a click on it would, with `modifiers`
 * held: pass the key event that activated it. A click handler of the
 * link's own hears the click (`detail` 1, so not a virtual click), and its
 * `preventDefault()` keeps the link from opening. WebKit on a Mac ignores
 * the modifiers of a synthetic click, so there, with a modifier held, the
 * link gets the keydown WebKit opens a link on instead, as in React Aria.
 */
export function openLink(link: Element, modifiers: LinkModifiers = {}): void {
  const {
    metaKey = false,
    ctrlKey = false,
    altKey = false,
    shiftKey = false,
  } = modifiers;
  const view = link.ownerDocument.defaultView;
  const hasModifier = metaKey || ctrlKey || altKey || shiftKey;
  const event =
    hasModifier && view && isMacSafari(view)
      ? new KeyboardEvent('keydown', {
          keyIdentifier: 'Enter',
          metaKey,
          ctrlKey,
          altKey,
          shiftKey,
        } as KeyboardEventInit)
      : new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          composed: true,
          detail: 1,
          metaKey,
          ctrlKey,
          altKey,
          shiftKey,
        });
  link.dispatchEvent(event);
}
