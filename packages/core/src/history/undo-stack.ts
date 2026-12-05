/**
 * An undo stack for any state (issue #112): a board's columns, a drawing, a
 * form the consumer writes. Record the state after each edit; `undo()` and
 * `redo()` return the state to show. Edits of one `group` that come within
 * `groupDelay` of each other join one entry, like a run of typing or a
 * drag's steps. DOM-free, and pure apart from the clock, which callers can
 * pass in.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/kernel/undo-stack.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

export interface UndoStackOptions {
  /** How many entries are kept, besides the first state. 100 by default. */
  readonly limit?: number;
  /** Milliseconds of pause after which an edit of a group starts a new entry. 500 by default. */
  readonly groupDelay?: number;
}

export interface UndoStack<State> {
  /**
   * Records the state after an edit. Edits of the same `group`, like
   * `"insert"` or `"delete"`, join the last entry while they come within
   * `groupDelay` of each other; without a group, the edit is its own entry.
   * An edit after `undo()` drops the entries it replaces.
   */
  record(state: State, options?: { group?: string; time?: number }): void;
  /** Ends the open group, so the next edit starts an entry, like after a caret jump. */
  seal(): void;
  /** Steps back and returns the state to show, or `undefined` at the first entry. */
  undo(): State | undefined;
  /** Steps forward again and returns the state to show, or `undefined` at the last entry. */
  redo(): State | undefined;
  canUndo(): boolean;
  canRedo(): boolean;
  /** Rewrites every entry, like a renamed tag changing everywhere without an entry of its own. */
  map(update: (state: State) => State): void;
  /** Starts over from `state`, like after a controlled value from outside. */
  reset(state: State): void;
}

/**
 * Creates an undo stack that starts at `initial`. `options` can be a
 * function, read on every edit, so a limit or delay set later applies.
 *
 * ```ts
 * const stack = createUndoStack(columns);
 * stack.record(next); // after each change
 * if (matchesShortcut(event, 'mod+z')) show(stack.undo() ?? columns);
 * ```
 */
export function createUndoStack<State>(
  initial: State,
  options: UndoStackOptions | (() => UndoStackOptions | undefined) = {},
): UndoStack<State> {
  const settings = () =>
    (typeof options === 'function' ? options() : options) ?? {};
  let entries: State[] = [initial];
  let index = 0;
  // The group and time of the last edit, while its entry can take more.
  let open: { group: string; time: number } | null = null;

  return {
    record(state, { group, time = Date.now() } = {}) {
      const { limit = 100, groupDelay = 500 } = settings();
      entries = entries.slice(0, index + 1);
      const isJoining =
        group !== undefined &&
        open?.group === group &&
        time - open.time < groupDelay;
      if (isJoining) {
        entries[index] = state;
      } else {
        entries.push(state);
        if (entries.length > Math.max(1, limit) + 1) entries.shift();
        index = entries.length - 1;
      }
      open = group === undefined ? null : { group, time };
    },
    seal() {
      open = null;
    },
    undo() {
      open = null;
      if (index === 0) return undefined;
      index -= 1;
      return entries[index];
    },
    redo() {
      open = null;
      if (index === entries.length - 1) return undefined;
      index += 1;
      return entries[index];
    },
    canUndo: () => index > 0,
    canRedo: () => index < entries.length - 1,
    map(update) {
      entries = entries.map(update);
    },
    reset(state) {
      entries = [state];
      index = 0;
      open = null;
    },
  };
}
