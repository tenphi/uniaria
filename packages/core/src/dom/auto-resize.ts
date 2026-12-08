/*
 * Portions adapted from Cube UI Kit
 * (src/components/TextInput/use-auto-size-text-area.ts):
 * Copyright (c) 2024 Cube Dev, Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to
 * deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
 * sell copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
 */

/**
 * A `<textarea>` that grows and shrinks with its text (TextField spec,
 * Growing a textarea; owner, 2026-12-08, #362), as UI SDK's Textarea
 * `autoResize` does.
 *
 * - Where the browser has `field-sizing: content` (`./support.ts`), it is
 *   set inline and the browser does the rest.
 * - Elsewhere an off-screen copy of the textarea (a mirror, Cube UI Kit's)
 *   measures it: a hidden `<textarea>` at the end of the body, outside the
 *   consumer's tree, with the input's typography and content width and no
 *   box of its own, holding the text (or the placeholder while empty, as
 *   `field-sizing` does). Its `scrollHeight`, plus the input's padding and
 *   borders under `border-box`, is the input's inline `height`. Measuring
 *   the live textarea (`height: auto`, then `scrollHeight`) collapses it for
 *   a layout, which clamps the scroll of a container beside it (a chat
 *   transcript above a message box): Cube UI Kit's CUB-4042, unhidden in
 *   the browsers without `field-sizing`, which have no scroll anchoring
 *   either. It measures again after every change of the text on screen and
 *   when the textarea's width changes; at zero width (not laid out) it
 *   keeps its height until it gets one.
 * - CSS `min-height` and `max-height` bound both; past `max-height` the
 *   textarea scrolls.
 * - An inline value the consumer set wins (AGENTS.md): an inline
 *   `field-sizing` or `height` already there is left alone, and a `height`
 *   someone else writes later (dragging the resize handle) stops the
 *   measuring until it is turned off and on: turning it on again removes
 *   that height and measures. Turning it off removes what it wrote.
 */

import { supportsFieldSizing } from './support';
import type { InteractionContext } from './types';
import { partEffect } from './types';

export interface AutoResizeOptions {
  /** The part that may be a `<textarea>`; any other element is left alone. */
  readonly part: string;
  /** Whether the textarea grows now: the prop, read on every flush. */
  isEnabled(): boolean;
  /** The text on screen; the mirror measures again when it changes. */
  text(): string | null | undefined;
}

const FIELD_SIZING = 'field-sizing';

/** What decides where the text wraps and how tall a line is. */
const TYPOGRAPHY = [
  'direction',
  'font-family',
  'font-feature-settings',
  'font-kerning',
  'font-size',
  'font-stretch',
  'font-style',
  'font-variant',
  'font-variation-settings',
  'font-weight',
  'hyphens',
  'letter-spacing',
  'line-break',
  'line-height',
  'overflow-wrap',
  'tab-size',
  'text-indent',
  'text-transform',
  'white-space',
  'word-break',
  'word-spacing',
] as const;

/**
 * The mirror carries no box, so its `scrollHeight` is the text's height;
 * `height: 0` lets it report a shrink, since a textarea's `scrollHeight`
 * never drops below its own height. Fixed at the viewport's corner, it
 * adds nothing the page scrolls to, as one far off to the left would in a
 * right-to-left page.
 */
const MIRROR_STYLE = {
  position: 'fixed',
  top: '0',
  left: '0',
  'box-sizing': 'content-box',
  margin: '0',
  padding: '0',
  border: '0',
  height: '0',
  'min-height': '0',
  'max-height': 'none',
  overflow: 'hidden',
  resize: 'none',
  visibility: 'hidden',
  'pointer-events': 'none',
} as const;

function createMirror(document: Document): HTMLTextAreaElement {
  const mirror = document.createElement('textarea');
  mirror.setAttribute('aria-hidden', 'true');
  mirror.setAttribute('tabindex', '-1');
  mirror.readOnly = true;
  mirror.rows = 1;
  for (const [name, value] of Object.entries(MIRROR_STYLE)) {
    mirror.style.setProperty(name, value);
  }
  return mirror;
}

const px = (value: string): number => Number.parseFloat(value) || 0;

/**
 * The width the text wraps in: no borders, padding or classic scrollbar,
 * as the layout has it, so a scaled ancestor (a dialog that opens with
 * `scale()`) doesn't narrow it as the on-screen rect would. The computed
 * `width` keeps a fraction of a pixel that `clientWidth` rounds away, which
 * can move a word to the next line; with a classic scrollbar, which engines
 * count differently in the computed width, `clientWidth` leaves it out.
 */
function contentWidth(
  textarea: HTMLTextAreaElement,
  style: CSSStyleDeclaration,
): number {
  const borders = px(style.borderLeftWidth) + px(style.borderRightWidth);
  const padding = px(style.paddingLeft) + px(style.paddingRight);
  const hasScrollbar =
    textarea.offsetWidth - textarea.clientWidth - borders >= 2;
  const width = hasScrollbar
    ? textarea.clientWidth - padding
    : px(style.width) -
      (style.boxSizing === 'border-box' ? borders + padding : 0);
  return Math.max(0, width);
}

/** Grows a `<textarea>` part with its text while `isEnabled()` holds. */
export function createAutoResize(
  ctx: InteractionContext,
  options: AutoResizeOptions,
): void {
  // The mirror's measure, while one measures.
  let fit: (() => void) | undefined;
  // A height someone else wrote while it grew the textarea, left there when
  // it stopped: turning it on again measures over it.
  let overridden: { element: Element; height: string } | undefined;
  // The binder has written the text by the time the flush is over.
  ctx.watch(options.text, () => ctx.afterFlush(() => fit?.()));

  partEffect(
    ctx,
    options.part,
    (element) => {
      if (element.localName !== 'textarea') return;
      const textarea = element as HTMLTextAreaElement;
      const { style } = textarea;
      const view = textarea.ownerDocument.defaultView;
      if (!view) return;
      const left = overridden;
      overridden = undefined;
      if (left?.element === textarea && style.height === left.height) {
        style.removeProperty('height');
      }
      if (style.getPropertyValue(FIELD_SIZING) !== '' || style.height !== '') {
        return;
      }
      /**
       * Remembers a height someone else wrote, other than `own`, when it is
       * turned off; stopping and starting again (a remount) keeps that
       * height, as any inline height the consumer set.
       */
      const keepOverride = (own: string) => {
        if (options.isEnabled()) return;
        if (style.height !== '' && style.height !== own) {
          overridden = { element: textarea, height: style.height };
        }
      };
      if (supportsFieldSizing(view)) {
        style.setProperty(FIELD_SIZING, 'content');
        return () => {
          keepOverride('');
          if (style.getPropertyValue(FIELD_SIZING) === 'content') {
            style.removeProperty(FIELD_SIZING);
          }
        };
      }
      return mirrorFit(textarea, view, keepOverride, (next) => {
        fit = next;
      });
    },
    options.isEnabled,
  );
}

/**
 * Sizes `textarea` from a mirror until it is cleaned up, or until someone
 * else writes its height. `setFit` receives the measure, for a change of
 * text, and `undefined` once it stops; `keepOverride` hears, at clean-up,
 * the height it last wrote, so a height that isn't it is remembered.
 */
function mirrorFit(
  textarea: HTMLTextAreaElement,
  view: Window & typeof globalThis,
  keepOverride: (own: string) => void,
  setFit: (fit: (() => void) | undefined) => void,
): () => void {
  const { style } = textarea;
  const document = textarea.ownerDocument;
  let mirror: HTMLTextAreaElement | undefined;
  // The height this wrote last; any other is someone else's.
  let written = '';
  let width = -1;
  let observer: ResizeObserver | undefined;
  let isStopped = false;

  const stop = () => {
    isStopped = true;
    setFit(undefined);
    observer?.disconnect();
    observer = undefined;
    mirror?.remove();
    mirror = undefined;
  };
  const fit = () => {
    if (style.height !== written) return stop();
    const computed = view.getComputedStyle(textarea);
    const available = contentWidth(textarea, computed);
    // Wrapping at no width puts every character on a line of its own.
    if (available === 0) return;
    if (!mirror) {
      mirror = createMirror(document);
      document.body.append(mirror);
    }
    for (const name of TYPOGRAPHY) {
      mirror.style.setProperty(name, computed.getPropertyValue(name));
    }
    mirror.style.width = `${available}px`;
    // Hyphenation follows the language.
    mirror.lang = textarea.closest('[lang]')?.getAttribute('lang') ?? '';
    mirror.value = textarea.value || textarea.placeholder;
    // `height` holds the padding and borders under `border-box` only.
    const box =
      computed.boxSizing === 'border-box'
        ? px(computed.paddingTop) +
          px(computed.paddingBottom) +
          px(computed.borderTopWidth) +
          px(computed.borderBottomWidth)
        : 0;
    const next = `${mirror.scrollHeight + box}px`;
    // Writing the same height would wake the observer for nothing.
    if (style.height !== next) style.height = next;
    written = style.height;
  };

  setFit(fit);
  fit();
  // A web font that loads after the first measure changes how the text
  // wraps; `loadingdone` isn't Baseline, `ready` is.
  void document.fonts?.ready.then(() => {
    if (!isStopped) fit();
  });
  if (view.ResizeObserver) {
    observer = new view.ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry || entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      fit();
    });
    observer.observe(textarea);
  }
  return () => {
    const isOwn = written !== '' && style.height === written;
    keepOverride(written);
    stop();
    if (isOwn) style.removeProperty('height');
  };
}
