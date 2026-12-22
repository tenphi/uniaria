/*
 * Portions adapted from React Spectrum (usePress.ts):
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
 */

/**
 * Space and Enter for the press engine (`press-engine.ts`): a press starts
 * as the key goes down and activates as it comes up, unless the browser
 * acts on the key itself. `press.ts` describes the behavior.
 */

import { isAnchorLink, openLink } from './link';
import { isMac } from './platform';
import { isInside, isOwnEvent } from './press-engine';
import type { PressEngine } from './press-engine';
import type { DomSharedHandlers } from './types';
import { isVirtualClick } from './virtual-click';

export interface PressKeys {
  readonly handlers: Pick<DomSharedHandlers, 'keydown' | 'keyup'>;
  /**
   * The click is a nested control's own, or the one a key press that just
   * ran causes: neither presses.
   */
  takesClick(event: MouseEvent, target: HTMLElement): boolean;
  /** Swallows the native click a keyboard activation may still produce. */
  ignoreNextClick(): void;
  /** Stops waiting for the key it left to a nested control. */
  forget(): void;
}

function isMacElement(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  return view !== null && isMac(view);
}

function isLink(element: Element): boolean {
  const role = element.getAttribute('role');
  return (
    role === 'link' ||
    (!role && element.localName === 'a' && element.hasAttribute('href'))
  );
}

/** Enter and Space press buttons; links take only Enter, text fields neither. */
function isPressKey(event: KeyboardEvent, element: HTMLElement): boolean {
  if (event.key !== 'Enter' && event.key !== ' ') return false;
  if (element.localName === 'textarea' || element.isContentEditable) {
    return false;
  }
  if (element.localName === 'input') {
    const { type } = element as HTMLInputElement;
    const isTextField = !['button', 'submit', 'reset', 'image'].includes(type);
    if (isTextField) return false;
  }
  return !isLink(element) || event.key === 'Enter';
}

/**
 * Where a key or a click inside the part came from: `composedPath()[0]`,
 * which reaches into shadow roots, as `event.target` at the part doesn't.
 */
function originOf(event: Event): EventTarget | null {
  return event.composedPath?.()[0] ?? event.target;
}

/**
 * A native control inside `part`, not the part itself, that acts on Enter
 * or Space on its own: a link, a button, an `<input>` (a checkbox, a text
 * field), a `<select>`, a `<textarea>`, a `<summary>` or editable content.
 */
function isNestedControl(origin: EventTarget | null, part: Element): boolean {
  const element = origin as HTMLElement | null;
  if (!element || element === part || typeof element.localName !== 'string') {
    return false;
  }
  if (element.isContentEditable) return true;
  switch (element.localName) {
    case 'button':
    case 'input':
    case 'select':
    case 'textarea':
    case 'summary':
      return true;
    case 'a':
    case 'area':
      return element.hasAttribute('href');
    default:
      return false;
  }
}

/**
 * Where the browser's own activation does something UniAria can't do itself
 * (submit, reset, follow a link), keyboard events are left alone and the
 * native click that follows is ignored. Everywhere else the native activation
 * is prevented. An `<a href>` is a link here whatever its role.
 */
export function hasNativeActivation(element: HTMLElement): boolean {
  if (isLink(element) || isAnchorLink(element)) return true;
  if (element.localName !== 'button' && element.localName !== 'input') {
    return false;
  }
  return ['submit', 'reset', 'image'].includes(
    (element as HTMLButtonElement).type,
  );
}

/**
 * The browser acts on this key itself: Enter on a link, and either key on
 * a submit or reset button. Space on an `<a href>` whose role makes it
 * press only scrolls the page, so the part takes it.
 */
function isNativeActivationKey(
  event: KeyboardEvent,
  element: HTMLElement,
): boolean {
  if (isAnchorLink(element)) return event.key === 'Enter';
  return hasNativeActivation(element);
}

/** Gives an engine's press its keys. Call it in `setup()`. */
export function createPressKeys(engine: PressEngine): PressKeys {
  const { element, isDisabled } = engine.options;
  let shouldIgnoreClick = false;
  /**
   * A control inside the part whose Enter or Space was left to it, until
   * just after that key comes up: the click its activation causes is the
   * control's. Firefox gives the click Enter causes on a link a `detail`
   * of 1, so `isVirtualClick` misses it.
   */
  let controlKey: EventTarget | null = null;
  let forgetControlKey: (() => void) | undefined;

  const leaveToControl = (control: EventTarget, key: string, doc: Document) => {
    forgetControlKey?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== key) return;
      doc.removeEventListener('keyup', onKeyUp, true);
      // Space clicks in the keyup's default action, after its listeners.
      timer = setTimeout(forget);
    };
    const forget = () => {
      clearTimeout(timer);
      doc.removeEventListener('keyup', onKeyUp, true);
      if (forgetControlKey !== forget) return;
      controlKey = null;
      forgetControlKey = undefined;
    };
    doc.addEventListener('keyup', onKeyUp, true);
    controlKey = control;
    forgetControlKey = forget;
  };

  const ignoreNextClick = () => {
    shouldIgnoreClick = true;
    setTimeout(() => {
      shouldIgnoreClick = false;
    }, 0);
  };

  /** The key of the active press coming up, heard on the document. */
  const onKeyUp = (event: KeyboardEvent) => {
    const active = engine.active();
    if (active?.pointerType !== 'keyboard') return;
    const target = engine.targetOf(active);
    // macOS sends no keyup for other keys while Meta is held (Chromium
    // 1393524, WebKit 55291, Mozilla 1299553): releasing Meta stands in for
    // them, as in React Aria.
    if (event.key === 'Meta' && active.metaKeyDown) {
      target.dispatchEvent(new KeyboardEvent('keyup', active.metaKeyDown));
      return;
    }
    if (event.key !== active.pressKey) return;
    if (!hasNativeActivation(target)) event.preventDefault();
    const isOnTarget = isInside(event, target);
    if (isOnTarget) ignoreNextClick();
    engine.finish(isOnTarget, event);
    // The browser follows a link on Enter alone, as its keydown; another
    // key a role made a press key opens it here, through its own click,
    // which `ignoreNextClick` keeps from pressing again.
    if (isOnTarget && event.key !== 'Enter' && isAnchorLink(target)) {
      openLink(target, event);
    }
  };

  const keys: PressKeys = {
    ignoreNextClick,
    forget: () => forgetControlKey?.(),
    takesClick(event, target) {
      // A control inside the part activated by its own Enter or Space, or
      // a screen reader: the click is the control's, so the part doesn't
      // press and the link still follows, even in a disabled part.
      const origin = originOf(event);
      if (
        !engine.active() &&
        isNestedControl(origin, target) &&
        (origin === controlKey || isVirtualClick(event))
      ) {
        return true;
      }
      // The click a keyboard press that just ran causes (Space on a submit
      // button, a link Space opens) is that press's, even if the press made
      // the part disabled or pending (Button spec, Pending).
      if (!shouldIgnoreClick) return false;
      shouldIgnoreClick = false;
      return true;
    },
    handlers: {
      keydown(event, key = '') {
        const target = element(key);
        if (!target || !isOwnEvent(event, target)) return;
        // A link, checkbox or field inside the part takes its own keys.
        const origin = originOf(event);
        if (isNestedControl(origin, target)) {
          if (origin && (event.key === 'Enter' || event.key === ' ')) {
            leaveToControl(origin, event.key, target.ownerDocument);
          }
          return;
        }
        if (!isPressKey(event, target)) return;
        if (engine.hold?.takesKey(event)) return;
        if (isDisabled(key)) {
          event.preventDefault();
          return;
        }
        // Control+Enter opens the context menu on a Mac: React Aria leaves
        // its default alone too.
        const isContextMenuKey =
          event.key === 'Enter' && event.ctrlKey && isMacElement(target);
        if (!isNativeActivationKey(event, target) && !isContextMenuKey) {
          event.preventDefault();
        }
        if (event.repeat || engine.active()) return;
        engine.begin(
          {
            key,
            target,
            pointerType: 'keyboard',
            pressKey: event.key,
            ...(event.metaKey && isMacElement(target)
              ? { metaKeyDown: event }
              : {}),
          },
          event,
        );
        engine.listen(target.ownerDocument, 'keyup', onKeyUp, true);
      },
      keyup(event, key = '') {
        const target = element(key);
        if (!target || !isDisabled(key) || !isOwnEvent(event, target)) return;
        if (isNestedControl(originOf(event), target)) return;
        // The key of a press that just ran, which made the part disabled or
        // pending: its activation (Space's click) is still that press's.
        if (shouldIgnoreClick) return;
        if (isPressKey(event, target)) event.preventDefault();
      },
    },
  };
  engine.keys = keys;
  return keys;
}
