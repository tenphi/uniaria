/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/lists/inline-edit.ts):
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
 * Inline editing (issue #121): a value edited where it shows, such as a tab's
 * title, a file's name in a list or a table's cell. UI SDK's
 * `createInlineEdit`, with Cube UI Kit's `InlineInput` polish; React Aria has
 * no inline edit (React Spectrum's editable cell opens a popover form).
 *
 * - **Start.** Enter or F2 on the value starts editing with its text
 *   selected; a double click does too, or a click (`startOn`). With
 *   `shouldStartOnType`, a printable key starts over with that character,
 *   as a spreadsheet does (UI SDK). Keys with Ctrl, Meta or Alt, an IME's,
 *   and keys already handled are left alone.
 * - **The input** is a part the definition renders only while editing. When
 *   it attaches, it gets the text and focus, with the text selected, or the
 *   caret after a typed character. An input that stays from one key to the
 *   next (an editor that moves between cells) is filled again.
 * - **End.** Enter saves (Shift+Enter in a textarea is a new line), Escape
 *   puts the text back, and focus leaving saves (`shouldCommitOnBlur`,
 *   else it puts the text back). Text is trimmed and empty text cancels,
 *   unless asked otherwise (UI Kit). Unchanged text ends without
 *   `onCommit` (UI SDK); `onCommit` returning `false` keeps editing. Focus
 *   lost while `onCommit` runs (it rendered without the input) saves
 *   nothing more. Starting another key ends this one first, and starts
 *   unless its save was refused.
 * - **Focus back.** After Enter, Escape or an action, focus goes back to
 *   where editing started, else to the focusable element around the input
 *   (the row), and only when focus was lost with the input: a definition
 *   that moved it on keeps its place (UI SDK, UI Kit). Leaving by focus
 *   moves nothing.
 * - **Focus taken right after an action.** A menu that closes after its
 *   "Rename" item starts editing gives focus back to its trigger; for half a
 *   second, before the input is typed in, the input takes focus back
 *   instead of saving (UI Kit).
 * - **The window losing focus** saves nothing: the input keeps focus.
 *
 * Escape's default is prevented, so a layer around skips it (UI SDK also
 * stops it; UniAria never stops propagation).
 */

import { isComposing } from './events';
import { isFocusable } from './focusable';
import type { DomHandlers, InteractionContext } from './types';
import { partEffect, partElement } from './types';

/** Why editing ended. */
export type InlineEditReason = 'enter' | 'blur' | 'escape' | 'empty' | 'action';

export interface InlineEditDetails {
  /** The key edited; `''` for a single value. */
  readonly key: string;
  readonly reason: InlineEditReason;
  /** The event that ended it, for `changeOf()`. */
  readonly event: Event | undefined;
}

export interface InlineEditOptions {
  /** The text field part, rendered only while editing. */
  readonly input: string;
  /** The text a key shows now: the input starts with it. */
  value(key: string): string;
  /**
   * Saves changed text and returns whether it went through: `false` keeps
   * editing, as for text that isn't valid. Not called for unchanged text.
   */
  onCommit(text: string, details: InlineEditDetails): boolean | void;
  /** Editing ended without saving. */
  onCancel?(details: InlineEditDetails): void;
  /** A key that can't be edited now; editing it ends, unsaved. */
  isDisabled?(key: string): boolean;
  /** What a pointer starts editing with; `'dblclick'`. */
  startOn?(): 'dblclick' | 'click' | 'none';
  /** A printable key on the value starts editing with it; `false`. */
  shouldStartOnType?(): boolean;
  /** Focus leaving the input saves; `true`. Otherwise it puts the text back. */
  shouldCommitOnBlur?(): boolean;
  /** Trim the text before saving; `true`. */
  shouldTrim?(): boolean;
  /** Empty text saves; `false`, so it cancels. */
  allowsEmpty?(): boolean;
}

export interface InlineEdit {
  /** The key being edited, `''` for a single value, or `null`. */
  editingKey(): string | null;
  /** Whether `key` is being edited, or any key without one. */
  isEditing(key?: string): boolean;
  /**
   * Starts editing `key` (`''` by default), saving another key being edited
   * first. `text` replaces the value, as typing does. Returns whether it
   * started.
   */
  start(key?: string, options?: { text?: string; event?: Event }): boolean;
  /** Saves what the input holds and stops; returns whether it saved. */
  commit(event?: Event): boolean;
  /** Stops without saving. */
  cancel(event?: Event): void;
  /**
   * `keydown`, `dblclick` and `click` for the part that shows `key`'s value
   * (`mergeHandlers()`). The same object for a key on every call.
   */
  displayHandlers(key?: string): DomHandlers;
  /** `keydown`, `input` and `focusout` for the input part. */
  readonly inputHandlers: DomHandlers;
}

/** How long after an action a lost focus goes back to the input (UI Kit). */
const GRACE_MS = 500;

type TextField = HTMLInputElement | HTMLTextAreaElement;

export function createInlineEdit(
  ctx: InteractionContext,
  options: InlineEditOptions,
): InlineEdit {
  const editing = ctx.state<string | null>(null);
  let startText = '';
  let isTyped = false;
  /** Focused when editing started from an event. */
  let origin: HTMLElement | null = null;
  /** The focusable element around the input. */
  let holder: HTMLElement | null = null;
  let graceUntil = 0;
  /** Counts the starts, so an input kept for the next key is filled again. */
  let session = 0;
  let prepared: { field: TextField; session: number } | null = null;
  /** `onCommit` is running: focus it moves away is part of that save. */
  let isSaving = false;

  const input = (): TextField | null => {
    const element = partElement(ctx, options.input);
    return element && 'value' in element ? (element as TextField) : null;
  };

  const finish = (shouldRefocus: boolean) => {
    const field = input();
    const targets = [origin, holder];
    origin = null;
    holder = null;
    graceUntil = 0;
    ctx.batch(() => editing.set(null));
    if (!shouldRefocus) return;
    // A microtask later, once a framework has rendered without the input.
    queueMicrotask(() => {
      const back = targets.find(
        (element) => element?.isConnected && isFocusable(element),
      );
      if (!back) return;
      const doc = back.ownerDocument;
      const active = doc.activeElement;
      const isLost =
        !active ||
        active === doc.body ||
        !active.isConnected ||
        active === field;
      if (isLost) back.focus();
    });
  };

  const cancelWith = (
    reason: InlineEditReason,
    event: Event | undefined,
    shouldRefocus: boolean,
  ) => {
    const key = editing.get();
    if (key === null) return;
    finish(shouldRefocus);
    ctx.batch(() => options.onCancel?.({ key, reason, event }));
  };

  const end = (
    reason: InlineEditReason,
    event: Event | undefined,
    shouldRefocus: boolean,
  ): boolean => {
    const key = editing.get();
    if (key === null) return false;
    const raw = input()?.value ?? startText;
    const text = (options.shouldTrim?.() ?? true) ? raw.trim() : raw;
    if (text === '' && !(options.allowsEmpty?.() ?? false)) {
      cancelWith('empty', event, shouldRefocus);
      return false;
    }
    if (text !== options.value(key)) {
      isSaving = true;
      let isSaved: boolean;
      try {
        isSaved = ctx.batch(
          () => options.onCommit(text, { key, reason, event }) !== false,
        );
      } finally {
        isSaving = false;
      }
      if (!isSaved) {
        if (shouldRefocus) input()?.focus();
        return false;
      }
    }
    finish(shouldRefocus);
    return true;
  };

  const start: InlineEdit['start'] = (key = '', { text, event } = {}) => {
    const current = editing.get();
    if (current === key || options.isDisabled?.(key)) return false;
    // Only a save refused keeps the other key editing; empty text ends it.
    if (current !== null) end('action', event, false);
    if (editing.get() !== null) return false;
    const target = event?.target as Node | null | undefined;
    const active = target?.ownerDocument?.activeElement;
    origin =
      active && active !== active.ownerDocument.body
        ? (active as HTMLElement)
        : null;
    startText = text ?? options.value(key);
    isTyped = text !== undefined;
    // An action may come from a menu that gives focus back as it closes.
    graceUntil = event ? 0 : Date.now() + GRACE_MS;
    session++;
    ctx.batch(() => editing.set(key));
    // One input kept from the key before (an editor that moves, or a switch
    // inside a batch) is filled again once the change has rendered.
    ctx.afterFlush(() => {
      const field = input();
      if (
        field &&
        field === prepared?.field &&
        prepared.session !== session &&
        editing.get() === key
      ) {
        prepare(field);
      }
    });
    return true;
  };

  const displayHandlers = new Map<string, DomHandlers>();
  const handlersFor = (key: string): DomHandlers => {
    const pointer = (type: 'dblclick' | 'click') => (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if ((options.startOn?.() ?? 'dblclick') !== type) return;
      if (editing.get() === null) start(key, { event });
    };
    const handlers: DomHandlers = {
      keydown: (event) => {
        if (editing.get() !== null || event.defaultPrevented) return;
        if (isComposing(event) || event.ctrlKey || event.metaKey) return;
        if (event.altKey) return;
        if (event.key === 'Enter' || event.key === 'F2') {
          if (start(key, { event })) event.preventDefault();
          return;
        }
        // One character, astral ones included; Space selects or presses.
        const isPrintable = [...event.key].length === 1 && event.key !== ' ';
        if (isPrintable && (options.shouldStartOnType?.() ?? false)) {
          if (start(key, { event, text: event.key })) event.preventDefault();
        }
      },
      dblclick: pointer('dblclick'),
      click: pointer('click'),
    };
    displayHandlers.set(key, handlers);
    return handlers;
  };

  const inputHandlers: DomHandlers = {
    keydown: (event) => {
      graceUntil = 0;
      if (event.defaultPrevented || isComposing(event)) return;
      const isTextarea = (event.target as Element).localName === 'textarea';
      if (event.key === 'Enter' && !(isTextarea && event.shiftKey)) {
        event.preventDefault();
        end('enter', event, true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        cancelWith('escape', event, true);
      }
    },
    input: () => {
      graceUntil = 0;
    },
    focusout: (event) => {
      const field = input();
      if (editing.get() === null || !field || event.target !== field) return;
      // `onCommit` rendering without the input: Chromium blurs it at once.
      if (isSaving) return;
      const doc = field.ownerDocument;
      // The window lost focus: the input keeps it.
      if (doc.activeElement === field) return;
      if (Date.now() < graceUntil) {
        doc.defaultView?.requestAnimationFrame(() => {
          if (editing.get() === null || input() !== field) return;
          field.focus();
          field.select();
        });
        return;
      }
      if (options.shouldCommitOnBlur?.() ?? true) end('blur', event, false);
      else cancelWith('blur', event, false);
    },
  };

  const prepare = (field: TextField) => {
    prepared = { field, session };
    holder = focusableAround(field);
    field.value = startText;
    field.focus();
    const end = field.value.length;
    if (isTyped) field.setSelectionRange(end, end);
    else field.select();
  };

  partEffect(
    ctx,
    options.input,
    (element) => {
      if ('value' in element) prepare(element as TextField);
    },
    () => editing.get() !== null,
  );

  ctx.watch(
    () => {
      const key = editing.get();
      return key !== null && (options.isDisabled?.(key) ?? false);
    },
    (isDisabled) => {
      if (isDisabled) cancelWith('action', undefined, true);
    },
  );
  // Stopping mid-edit puts the text back.
  ctx.effect(() => () => cancelWith('action', undefined, false));

  return {
    editingKey: () => editing.get(),
    isEditing: (key) =>
      key === undefined ? editing.get() !== null : editing.get() === key,
    start,
    commit: (event) => end('action', event, true),
    cancel: (event) => cancelWith('action', event, true),
    displayHandlers: (key = '') => displayHandlers.get(key) ?? handlersFor(key),
    inputHandlers,
  };
}

function focusableAround(element: HTMLElement): HTMLElement | null {
  for (let each = element.parentElement; each; each = each.parentElement) {
    if (isFocusable(each)) return each;
  }
  return null;
}
