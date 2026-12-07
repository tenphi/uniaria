import { describe, expect, it, vi } from 'vitest';

import { createListCollection } from './list';
import { createSelection } from './selection';

interface Item {
  key: string;
  isDisabled?: boolean;
}

const items: Item[] = [
  { key: 'a' },
  { key: 'b' },
  { key: 'c', isDisabled: true },
  { key: 'd' },
  { key: 'e' },
];

function setup(
  options: {
    isMultiple?: boolean;
    isReadOnly?: boolean;
    allowsEmptySelection?: boolean;
  } = {},
) {
  let value: readonly string[] = [];
  const setValue = vi.fn((next: readonly string[]) => {
    value = next;
  });
  const collection = createListCollection(items, {
    getKey: (item) => item.key,
    getTextValue: (item) => item.key,
    isDisabled: (item) => item.isDisabled ?? false,
    getChildren: () => undefined,
  });
  const selection = createSelection({
    collection: () => collection,
    isMultiple: () => options.isMultiple ?? false,
    value: () => value,
    setValue,
    isReadOnly: () => options.isReadOnly ?? false,
    ...('allowsEmptySelection' in options
      ? { allowsEmptySelection: () => options.allowsEmptySelection! }
      : {}),
  });
  return { selection, setValue, value: () => value };
}

describe('createSelection', () => {
  it('replaces the value in single mode', () => {
    const { selection, value } = setup();
    expect(selection.toggle('a')).toBe(true);
    selection.toggle('b');
    expect(value()).toEqual(['b']);
    expect(selection.isSelected('b')).toBe(true);
  });

  it('toggles in multiple mode, a new key last', () => {
    const { selection, value } = setup({ isMultiple: true });
    selection.toggle('d');
    selection.toggle('a');
    expect(value()).toEqual(['d', 'a']);
    selection.toggle('d');
    expect(value()).toEqual(['a']);
  });

  it('deselects in single mode only while empty selection is allowed', () => {
    const { selection, value, setValue } = setup();
    selection.toggle('a');
    expect(selection.toggle('a')).toBe(true);
    expect(value()).toEqual(['a']);

    const allowing = setup({ allowsEmptySelection: true });
    allowing.selection.toggle('a');
    expect(allowing.selection.toggle('a')).toBe(true);
    expect(allowing.value()).toEqual([]);
    allowing.selection.toggle('b');
    allowing.selection.toggle('a');
    expect(allowing.value()).toEqual(['a']);

    const keeping = setup({ allowsEmptySelection: false });
    keeping.selection.toggle('a');
    expect(keeping.selection.toggle('a')).toBe(true);
    expect(keeping.value()).toEqual(['a']);
    expect(keeping.setValue).toHaveBeenCalledTimes(1);
    expect(setValue).toHaveBeenCalledTimes(1);
  });

  it('keeps the last selected item in multiple mode while empty selection is not allowed', () => {
    const { selection, value, setValue } = setup({
      isMultiple: true,
      allowsEmptySelection: false,
    });
    selection.toggle('a');
    selection.toggle('b');
    selection.toggle('a');
    expect(value()).toEqual(['b']);
    expect(selection.toggle('b')).toBe(true);
    expect(value()).toEqual(['b']);
    expect(setValue).toHaveBeenCalledTimes(3);

    const allowing = setup({ isMultiple: true, allowsEmptySelection: true });
    allowing.selection.toggle('a');
    allowing.selection.toggle('a');
    expect(allowing.value()).toEqual([]);
  });

  it('extends a range from the anchor, replacing the last one', () => {
    const { selection, value } = setup({ isMultiple: true });
    selection.toggle('a');
    selection.extendTo('d', 'a');
    // The disabled item stays out.
    expect(value()).toEqual(['a', 'b', 'd']);
    selection.extendTo('b', 'd');
    expect(value()).toEqual(['a', 'b']);
  });

  it('takes the item focused before as the anchor when there is none', () => {
    const { selection, value } = setup({ isMultiple: true });
    selection.extendTo('e', 'd');
    expect(value()).toEqual(['d', 'e']);
  });

  it('selects every enabled item', () => {
    const { selection, value } = setup({ isMultiple: true });
    selection.toggle('b');
    selection.selectAll();
    expect(value()).toEqual(['b', 'a', 'd', 'e']);
  });

  it('selects all only in multiple mode', () => {
    const { selection, setValue } = setup();
    selection.toggle('a');
    selection.selectAll();
    selection.extendTo('e', 'a');
    expect(setValue).toHaveBeenCalledOnce();
    expect(setValue).toHaveBeenCalledWith(['a'], undefined);
  });

  it('changes nothing for a disabled item or while read-only', () => {
    const disabled = setup();
    expect(disabled.selection.toggle('c')).toBe(false);
    expect(disabled.setValue).not.toHaveBeenCalled();
    const readOnly = setup({ isMultiple: true, isReadOnly: true });
    expect(readOnly.selection.toggle('a')).toBe(false);
    readOnly.selection.selectAll();
    readOnly.selection.extendTo('d', 'a');
    expect(readOnly.setValue).not.toHaveBeenCalled();
  });

  it('asks for a value only when it differs, passing the change on', () => {
    const { selection, setValue } = setup();
    const change = { reason: 'option' };
    selection.toggle('a', change);
    selection.toggle('a', change);
    expect(setValue).toHaveBeenCalledOnce();
    expect(setValue).toHaveBeenCalledWith(['a'], change);
  });
});
