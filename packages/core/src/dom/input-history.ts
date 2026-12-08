/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/text/input-history.ts):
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
 * Earlier values with the arrow keys, as in a terminal or a chat box
 * (owner, 2026-12-08, #362): ArrowUp brings back the previous value,
 * ArrowDown the next, and ArrowDown past the newest brings back what was
 * being typed. UI SDK's `createInputHistory`; React Aria and Cube UI Kit
 * have none.
 *
 * - **Where the keys go.** In a text input, both arrows reach the earlier
 *   values. In a textarea, they move between lines first: a value comes
 *   back only from the first row going up and the last going down,
 *   counting the rows a long line wraps onto, and never while text is
 *   selected. `isAtEdge` decides for anything else, like a list of tokens.
 * - **Left alone:** keys with a modifier, an IME's, keys already handled,
 *   a read-only field, a field whose popup is open (`aria-expanded="true"`,
 *   or `data-open` on a textarea, which can't carry `aria-expanded`), and
 *   number, email and password inputs, whose arrows or selection are their
 *   own.
 * - **Edits stay.** A value brought back can be edited, and the edit stays
 *   while the arrows move on, until `entries` changes (a message sent) or
 *   `reset()`. The draft comes back past the newest value.
 * - **Keys follow the entries.** With `getEntryKey`, entries made again
 *   from the same messages keep the place and the edits, and a new entry
 *   doesn't move the one shown. Without it, any change starts over from the
 *   newest.
 * - **The caret** goes to the end of the value brought back.
 * - **Refusing.** `write` gets the change's details (reason `navigation`),
 *   for a bindable's `set()`. Cancelling them refuses the value: the place
 *   stays and the key is left to the field. A controlled value that
 *   arrives on the owner's next render isn't a refusal, as with
 *   `requestChange()`. An owner that keeps the old value instead, without
 *   cancelling, is noticed on the next key the field gets: the place goes
 *   back, so the arrows still find the edits and the draft where they were.
 *
 * It takes no setup context, as `createAutoScroll` doesn't: it renders
 * nothing, adds no listener and leaves nothing to clean up, so a component
 * outside a definition can use it too. Rows are measured on a hidden copy
 * of the textarea, laid out like it, only when the caret sits on the first
 * or last line of a wrapped textarea.
 */

import type { ChangeDetails } from '../runtime';
import { changeOf, requestChange } from './change';
import { isComposing } from './events';

/** A key's direction: ArrowUp is `'up'`, ArrowDown `'down'`. */
export type InputHistoryDirection = 'up' | 'down';

/** What `createInputHistory` takes. */
export interface InputHistoryOptions<T> {
  /** The earlier values, oldest first. */
  entries(): readonly T[] | undefined;
  /** The value the field shows now. */
  read(): T;
  /**
   * Shows a value, as if the user typed it. Pass `change` on to a
   * bindable's `set()`. Cancelling it refuses the value: `change.cancel()`
   * here, or the bindable's owner cancelling the details it got. Its
   * `event` is the key press.
   */
  write(value: T, change: ChangeDetails): void;
  /**
   * Whether the caret can't move any further in `direction`, so the arrow
   * reaches the earlier values. By default, anywhere in a text input, and
   * the first and last row of a textarea.
   */
  isAtEdge?(direction: InputHistoryDirection, event: KeyboardEvent): boolean;
  /**
   * A key for each value, like a message's id. With it, values are matched
   * by key: values made again from the same messages keep their place, and
   * so does the value shown when a new one arrives. Without it, values are
   * compared as they are, and any change starts over.
   */
  getEntryKey?(entry: T): string;
}

export interface InputHistory {
  /**
   * Handles ArrowUp and ArrowDown on the field, and returns whether it
   * brought back a value (its default is then prevented). Hand it every
   * key the field gets, since a key after a value brought back tells it
   * whether a controlled owner kept the old one. Run your own keys, like
   * Enter to send, when it returns `false`.
   */
  keydown(event: KeyboardEvent): boolean;
  /** Starts again from the newest value, and forgets edits and the draft. */
  reset(): void;
}

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Input types whose arrows and selection the history may take. */
const RECALLABLE_TYPES = new Set(['text', 'search', 'url', 'tel']);

function textFieldOf(event: KeyboardEvent): TextField | null {
  const target = event.target as Element | null;
  return target?.localName === 'input' || target?.localName === 'textarea'
    ? (target as TextField)
    : null;
}

/** The styles that decide where a textarea's text wraps. */
const LAYOUT_STYLES = [
  'direction',
  'font-family',
  'font-size',
  'font-size-adjust',
  'font-stretch',
  'font-style',
  'font-variant',
  'font-weight',
  'font-feature-settings',
  'font-kerning',
  'font-variation-settings',
  'letter-spacing',
  'line-height',
  'tab-size',
  'text-indent',
  'text-transform',
  'text-wrap',
  'white-space',
  'word-break',
  'word-spacing',
  'overflow-wrap',
  'hyphens',
] as const;

/**
 * Whether the caret at `caret` sits on the same row as `edge` (the start or
 * the end of the text), with no line break between them: the text is laid
 * out in a hidden copy of the field as wide as its text, and the rows of
 * the characters at both places compared. A range over the copy's text
 * measures them without inserting a marker, which would add a place to
 * wrap.
 */
function isOnEdgeRow(field: HTMLTextAreaElement, caret: number, edge: number) {
  const doc = field.ownerDocument;
  const view = doc.defaultView;
  if (!view || !doc.body || !field.isConnected) return true;
  const style = view.getComputedStyle(field);
  const mirror = doc.createElement('div');
  for (const name of LAYOUT_STYLES) {
    mirror.style.setProperty(name, style.getPropertyValue(name));
  }
  const width =
    field.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight);
  Object.assign(mirror.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    boxSizing: 'content-box',
    padding: '0',
    border: '0',
    margin: '0',
    width: `${Math.max(width, 0)}px`,
    height: 'auto',
    overflow: 'hidden',
  });
  const value = field.value;
  const text = doc.createTextNode(value);
  mirror.append(text);
  doc.body.append(mirror);
  try {
    const range = doc.createRange();
    // The row of the character the caret sits before, or after at the end
    // of a line, where nothing follows it on that row.
    const rowOf = (offset: number) => {
      const isAfter = offset >= value.length || value[offset] === '\n';
      const start = isAfter
        ? offset - (isLowSurrogate(value, offset - 1) ? 2 : 1)
        : offset;
      const end = isAfter
        ? offset
        : offset + (isHighSurrogate(value, offset) ? 2 : 1);
      if (start < 0) return null;
      range.setStart(text, start);
      range.setEnd(text, end);
      const rects = range.getClientRects();
      return (isAfter ? rects[rects.length - 1] : rects[0]) ?? null;
    };
    const at = rowOf(caret);
    const end = rowOf(edge === 0 ? 0 : value.length);
    if (!at || !end) return true;
    // Glyphs from fallback fonts sit a little higher or lower on their row,
    // so rows match by their middles, within half a row.
    const middle = (rect: DOMRect) => rect.top + rect.height / 2;
    return (
      Math.abs(middle(at) - middle(end)) < Math.min(at.height, end.height) / 2
    );
  } finally {
    mirror.remove();
  }
}

const isHighSurrogate = (text: string, index: number) => {
  const code = text.charCodeAt(index);
  return code >= 0xd800 && code <= 0xdbff;
};

const isLowSurrogate = (text: string, index: number) => {
  const code = text.charCodeAt(index);
  return code >= 0xdc00 && code <= 0xdfff;
};

/** Whether the caret can't go further in a text field. */
function isAtTextEdge(
  direction: InputHistoryDirection,
  event: KeyboardEvent,
): boolean {
  const field = textFieldOf(event);
  if (!field) return true;
  if (field.localName === 'input') return RECALLABLE_TYPES.has(field.type);
  const { value } = field;
  const caret = field.selectionStart ?? 0;
  if (caret !== field.selectionEnd) return false;
  const edge = direction === 'up' ? 0 : value.length;
  if (caret === edge) return true;
  const between =
    direction === 'up' ? value.slice(0, caret) : value.slice(caret);
  if (between.includes('\n')) return false;
  return isOnEdgeRow(field as HTMLTextAreaElement, caret, edge);
}

const isSameEntries = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length &&
  a.every((entry, index) => Object.is(entry, b[index]));

/**
 * Steps through earlier values with the arrow keys. Create it in `setup()`
 * and hand it the field's `keydown`:
 *
 * ```ts
 * const history = createInputHistory({
 *   entries: () => ctx.props.history(),
 *   read: () => ctx.props.value.get(),
 *   write: (text, change) => ctx.props.value.set(text, change),
 * });
 * // connect(): input: { on: { keydown: (event) => api.history.keydown(event) } }
 * ```
 */
export function createInputHistory<T>(
  options: InputHistoryOptions<T>,
): InputHistory {
  const isAtEdge = options.isAtEdge ?? isAtTextEdge;
  let seen: readonly T[] = [];
  /** The index shown, where `seen.length` is the draft. */
  let at = 0;
  /** Edits to values brought back, and the draft, by index. */
  const edits = new Map<number, T>();
  /**
   * A write whose value hadn't arrived when `write()` returned, as a
   * controlled one's doesn't until its owner renders: the place it left,
   * and the value shown before it.
   */
  let pending: { from: number; before: T; value: T } | null = null;

  function startOver(entries: readonly T[]) {
    seen = [...entries];
    at = seen.length;
    edits.clear();
    pending = null;
  }

  /**
   * Goes back to the place a write left when its owner kept the value
   * shown before it, without cancelling. The owner has rendered by the
   * next key press, typing included, so the field still showing the old
   * value then means the write changed nothing, and the place mustn't
   * either.
   */
  function settle() {
    if (!pending) return;
    const { from, before, value } = pending;
    pending = null;
    const shown = options.read();
    if (Object.is(shown, before) && !Object.is(shown, value)) at = from;
  }

  /** Keeps the value shown, and the edits, on their entries' keys. */
  function follow(entries: readonly T[], keyOf: (entry: T) => string) {
    const shown = at < seen.length ? keyOf(seen[at] as T) : undefined;
    const edited = new Map<string, T>();
    for (const [index, value] of edits) {
      if (index < seen.length) edited.set(keyOf(seen[index] as T), value);
    }
    const hasDraft = edits.has(seen.length);
    const draft = edits.get(seen.length);
    seen = [...entries];
    edits.clear();
    seen.forEach((entry, index) => {
      const key = keyOf(entry);
      if (edited.has(key)) edits.set(index, edited.get(key) as T);
    });
    if (hasDraft) edits.set(seen.length, draft as T);
    const index =
      shown === undefined
        ? -1
        : seen.findIndex((entry) => keyOf(entry) === shown);
    at = index === -1 ? seen.length : index;
  }

  function step(by: -1 | 1, event: KeyboardEvent) {
    const entries = options.entries() ?? [];
    if (!isSameEntries(entries, seen)) {
      if (options.getEntryKey) follow(entries, options.getEntryKey);
      else startOver(entries);
    }
    const next = at + by;
    if (next < 0 || next > seen.length) return false;
    const before = options.read();
    edits.set(at, before);
    const value = edits.has(next) ? (edits.get(next) as T) : (seen[next] as T);
    const isTaken = requestChange(changeOf('navigation', event), (change) =>
      options.write(value, change),
    );
    if (!isTaken) return false;
    if (!Object.is(options.read(), value)) {
      pending = { from: at, before, value };
    }
    at = next;
    // Writing a different value puts the caret at its end; this covers the
    // same text, and a field the value reached already.
    const field = textFieldOf(event);
    try {
      field?.setSelectionRange(field.value.length, field.value.length);
    } catch {
      // Email and number inputs have no selection; `isAtEdge` let one in.
    }
    return true;
  }

  return {
    keydown(event) {
      settle();
      const direction: InputHistoryDirection | null =
        event.key === 'ArrowUp'
          ? 'up'
          : event.key === 'ArrowDown'
            ? 'down'
            : null;
      const target = event.target as Element | null;
      if (
        !direction ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isComposing(event) ||
        (target as TextField | null)?.readOnly === true ||
        target?.getAttribute?.('aria-expanded') === 'true' ||
        target?.hasAttribute?.('data-open') === true ||
        !isAtEdge(direction, event)
      ) {
        return false;
      }
      if (!step(direction === 'up' ? -1 : 1, event)) return false;
      event.preventDefault();
      return true;
    },
    reset() {
      startOver(options.entries() ?? []);
    },
  };
}
