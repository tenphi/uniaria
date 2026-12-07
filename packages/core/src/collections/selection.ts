/**
 * A selection model over a list collection (public behaviors spec, issue
 * #92): what a press, Enter or Space on an item does, ranges from an anchor
 * with Shift, and select-all. Extracted from Listbox, which runs on it.
 *
 * - Single mode: an item replaces the value. With `allowsEmptySelection`
 *   given and true, the selected item deselects instead, as React Aria's
 *   single selection does; without it, it stays, as in Listbox.
 * - Multiple mode: an item toggles; a newly selected one goes last, as in
 *   React Aria. Toggling off leaves the anchor. With `allowsEmptySelection`
 *   false, the last selected item stays selected.
 * - A range selects from the anchor to the target and replaces the range
 *   last made from the same anchor; with no anchor yet, the item focused
 *   before is the anchor.
 *
 * DOM-free. It owns no value: it reads `value()` and asks `setValue()`, so
 * the value stays the component's bindable, controlled or not. `Change` is
 * whatever the component passes along with a change (`ChangeOptions`).
 */

import type { ListCollection } from './list';

export interface SelectionOptions<Change = unknown> {
  readonly collection: () => ListCollection<unknown>;
  readonly isMultiple: () => boolean;
  /** The selected keys now. */
  readonly value: () => readonly string[];
  /** Asks for new selected keys; called only when they differ. */
  setValue(next: readonly string[], change?: Change): void;
  /** Nothing changes while read-only. */
  readonly isReadOnly?: () => boolean;
  /** Nothing changes while disabled. */
  readonly isDisabled?: () => boolean;
  /**
   * Whether the user may deselect the last selected item (TagGroup spec,
   * Selection). Given and true, single mode deselects the selected item;
   * false keeps the last one selected in either mode. Left out, single
   * mode only replaces and multiple mode toggles freely.
   */
  readonly allowsEmptySelection?: () => boolean;
}

export interface Selection<Change = unknown> {
  isSelected(key: string): boolean;
  /**
   * A press, Enter or Space on an item: single mode selects it, multiple
   * mode toggles it. Returns whether it acted (an enabled item, not
   * read-only), so the component can report an action.
   */
  toggle(key: string, change?: Change): boolean;
  /**
   * Selects from the anchor to `target`, replacing the range last made from
   * the same anchor; `from`, the item focused before, is the anchor when
   * there is none yet. Multiple mode only.
   */
  extendTo(target: string, from: string | null, change?: Change): void;
  /** Adds every enabled item. Multiple mode only. */
  selectAll(change?: Change): void;
}

const isSame = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, index) => key === b[index]);

export function createSelection<Change = unknown>(
  options: SelectionOptions<Change>,
): Selection<Change> {
  const isReadOnly = () => options.isReadOnly?.() ?? false;
  const isDisabled = () => options.isDisabled?.() ?? false;
  // Where ranges start, and where the last one ended, so the next range
  // from the same anchor replaces it.
  let anchor: string | null = null;
  let rangeEnd: string | null = null;

  const setValue = (next: readonly string[], change?: Change) => {
    if (!isSame(next, options.value())) options.setValue(next, change);
  };

  return {
    isSelected: (key) => options.value().includes(key),
    toggle(key, change) {
      if (isDisabled() || isReadOnly()) return false;
      if (!options.collection().isEnabled(key)) return false;
      const current = options.value();
      const allowsEmpty = options.allowsEmptySelection?.();
      const isSelected = current.includes(key);
      const isLast = isSelected && current.length === 1;
      if (!options.isMultiple()) {
        if (isSelected && allowsEmpty === true) {
          setValue(
            current.filter((each) => each !== key),
            change,
          );
          return true;
        }
        setValue([key], change);
        anchor = rangeEnd = key;
      } else if (isSelected) {
        if (isLast && allowsEmpty === false) return true;
        // Toggling off leaves the anchor, as in React Aria.
        setValue(
          current.filter((each) => each !== key),
          change,
        );
      } else {
        setValue([...current, key], change);
        anchor = rangeEnd = key;
      }
      return true;
    },
    extendTo(target, from, change) {
      if (!options.isMultiple() || isReadOnly() || isDisabled()) return;
      const list = options.collection();
      const start = anchor ?? from ?? target;
      if (anchor === null) rangeEnd = null;
      const previous = new Set(
        rangeEnd === null ? [] : list.range(start, rangeEnd),
      );
      const next = options.value().filter((key) => !previous.has(key));
      const kept = new Set(next);
      for (const key of list.range(start, target)) {
        if (!kept.has(key)) next.push(key);
      }
      anchor = start;
      rangeEnd = target;
      setValue(next, change);
    },
    selectAll(change) {
      if (!options.isMultiple() || isReadOnly() || isDisabled()) return;
      const current = options.value();
      const has = new Set(current);
      setValue(
        [
          ...current,
          ...options
            .collection()
            .enabledKeys()
            .filter((key) => !has.has(key)),
        ],
        change,
      );
    },
  };
}
