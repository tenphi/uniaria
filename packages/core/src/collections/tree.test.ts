import { describe, expect, it } from 'vitest';

import {
  createTreeCollection,
  toggleTreeChecked,
  treeCheckStates,
  treeKeyAction,
} from './tree';
import type {
  TreeCheckOptions,
  TreeCheckStrategy,
  TreeCollection,
  TreeKeyInput,
} from './tree';

interface File {
  key: string;
  isDisabled?: boolean;
  children?: File[];
}

// docs
//   guide
//     intro
//     setup
//   api        (children not loaded yet)
// src
//   index
// readme
const FILES: File[] = [
  {
    key: 'docs',
    children: [
      { key: 'guide', children: [{ key: 'intro' }, { key: 'setup' }] },
      { key: 'api', children: [] },
    ],
  },
  { key: 'src', children: [{ key: 'index' }] },
  { key: 'readme' },
];

function tree(files: File[] = FILES, disabledKeys: string[] = []) {
  return createTreeCollection(
    files,
    {
      getKey: (file) => file.key,
      getTextValue: (file) => file.key,
      isDisabled: (file) => file.isDisabled ?? false,
      getChildren: (file) => file.children,
    },
    disabledKeys,
  );
}

describe('createTreeCollection', () => {
  it('reads the default item shape without accessors, children in items', () => {
    const files = createTreeCollection([
      {
        key: 'docs',
        textValue: 'Docs',
        items: [{ key: 'guide' }, { key: 'api', isDisabled: true }],
      },
      { key: 'readme' },
    ]);
    expect(files.nodes.map((node) => node.key)).toEqual([
      'docs',
      'guide',
      'api',
      'readme',
    ]);
    expect(files.get('docs')).toMatchObject({
      textValue: 'Docs',
      isBranch: true,
    });
    expect(files.get('api')?.isDisabled).toBe(true);
    expect(files.visible(['docs']).enabledKeys()).toEqual([
      'docs',
      'guide',
      'readme',
    ]);
  });

  it('reads each node’s place in the tree', () => {
    const files = tree();
    expect(files.nodes.map((node) => node.key)).toEqual([
      'docs',
      'guide',
      'intro',
      'setup',
      'api',
      'src',
      'index',
      'readme',
    ]);
    expect(files.roots).toEqual(['docs', 'src', 'readme']);
    const setup = files.get('setup')!;
    expect(setup).toMatchObject({
      parent: 'guide',
      level: 3,
      posInSet: 2,
      setSize: 2,
      isBranch: false,
    });
    expect(files.get('docs')).toMatchObject({
      level: 1,
      posInSet: 1,
      setSize: 3,
      isBranch: true,
      children: ['guide', 'api'],
    });
    // An empty array is a branch whose children aren't loaded yet.
    expect(files.get('api')).toMatchObject({ isBranch: true, children: [] });
  });

  it('walks up and down the tree', () => {
    const files = tree();
    expect(files.ancestors('setup')).toEqual(['guide', 'docs']);
    expect(files.ancestors('docs')).toEqual([]);
    expect(files.descendants('docs')).toEqual([
      'guide',
      'intro',
      'setup',
      'api',
    ]);
    expect(files.branches()).toEqual(['docs', 'guide', 'api', 'src']);
  });

  it('flattens the open branches into rows', () => {
    const files = tree();
    expect(files.visible([]).keys).toEqual(['docs', 'src', 'readme']);
    expect(files.visible(['docs']).keys).toEqual([
      'docs',
      'guide',
      'api',
      'src',
      'readme',
    ]);
    // A branch inside a closed one stays hidden.
    expect(files.visible(['guide']).keys).toEqual(['docs', 'src', 'readme']);
    const rows = files.visible(['docs', 'guide']);
    expect(rows.keys).toEqual([
      'docs',
      'guide',
      'intro',
      'setup',
      'api',
      'src',
      'readme',
    ]);
    expect(rows.get('setup')!.item.level).toBe(3);
  });

  it('keeps disabled nodes, and the first of a repeated key', () => {
    const files = tree(
      [
        { key: 'a', children: [{ key: 'b' }, { key: 'a' }] },
        { key: 'b', isDisabled: true },
        { key: 'c' },
      ],
      ['c'],
    );
    expect(files.nodes.map((node) => node.key)).toEqual(['a', 'b', 'c']);
    expect(files.duplicates).toEqual(['a', 'b']);
    expect(files.get('a')).toMatchObject({ children: ['b'], setSize: 2 });
    expect(files.get('c')).toMatchObject({ isDisabled: true, posInSet: 2 });
    expect(files.visible(['a']).isEnabled('c')).toBe(false);
  });
});

describe('treeKeyAction', () => {
  const files = tree();
  const press = (key: string, modifiers: Partial<TreeKeyInput> = {}) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...modifiers,
  });
  const act = (
    from: string,
    key: string,
    expanded: string[] = [],
    {
      isRtl = false,
      isApple = false,
      modifiers = {} as Partial<TreeKeyInput>,
    } = {},
  ) =>
    treeKeyAction(files, from, press(key, modifiers), {
      rows: files.visible(expanded),
      isExpanded: (each) => expanded.includes(each),
      isRtl,
      isApple,
    });

  it('moves between rows with Up, Down, Home and End', () => {
    expect(act('docs', 'ArrowDown')).toEqual({ type: 'focus', key: 'src' });
    expect(act('docs', 'ArrowDown', ['docs'])).toEqual({
      type: 'focus',
      key: 'guide',
    });
    expect(act('src', 'ArrowUp', ['docs'])).toEqual({
      type: 'focus',
      key: 'api',
    });
    expect(act('src', 'Home')).toEqual({ type: 'focus', key: 'docs' });
    expect(act('docs', 'End')).toEqual({ type: 'focus', key: 'readme' });
    expect(act('docs', 'ArrowUp')).toBeNull();
    expect(act('readme', 'ArrowDown')).toBeNull();
  });

  it('opens a branch with Right, then enters it', () => {
    expect(act('docs', 'ArrowRight')).toEqual({
      type: 'expand',
      keys: ['docs'],
    });
    expect(act('docs', 'ArrowRight', ['docs'])).toEqual({
      type: 'focus',
      key: 'guide',
    });
    expect(act('readme', 'ArrowRight')).toBeNull();
    // A branch not loaded yet opens; open and empty, it has nowhere to go.
    expect(act('api', 'ArrowRight', ['docs'])).toEqual({
      type: 'expand',
      keys: ['api'],
    });
    expect(act('api', 'ArrowRight', ['docs', 'api'])).toBeNull();
  });

  it('closes a branch with Left, else goes to the parent', () => {
    expect(act('guide', 'ArrowLeft', ['docs', 'guide'])).toEqual({
      type: 'collapse',
      key: 'guide',
    });
    expect(act('intro', 'ArrowLeft', ['docs', 'guide'])).toEqual({
      type: 'focus',
      key: 'guide',
    });
    expect(act('guide', 'ArrowLeft', ['docs'])).toEqual({
      type: 'focus',
      key: 'docs',
    });
    expect(act('docs', 'ArrowLeft')).toBeNull();
  });

  it('swaps Left and Right right to left', () => {
    expect(act('docs', 'ArrowLeft', [], { isRtl: true })).toEqual({
      type: 'expand',
      keys: ['docs'],
    });
    expect(
      act('intro', 'ArrowRight', ['docs', 'guide'], { isRtl: true }),
    ).toEqual({
      type: 'focus',
      key: 'guide',
    });
  });

  it('opens every closed sibling branch with *', () => {
    expect(act('readme', '*', [], { modifiers: { shiftKey: true } })).toEqual({
      type: 'expand',
      keys: ['docs', 'src'],
    });
    expect(act('guide', '*', ['docs'])).toEqual({
      type: 'expand',
      keys: ['guide', 'api'],
    });
    expect(act('readme', '*', ['docs', 'src'])).toBeNull();
  });

  it('skips disabled rows', () => {
    const locked = tree(FILES, ['src', 'guide']);
    const rows = locked.visible(['docs', 'guide']);
    const isExpanded = (key: string) => ['docs', 'guide'].includes(key);
    expect(
      treeKeyAction(locked, 'api', press('ArrowDown'), { rows, isExpanded }),
    ).toEqual({ type: 'focus', key: 'readme' });
    // The first child is disabled, so Right enters at the next one.
    expect(
      treeKeyAction(locked, 'docs', press('ArrowRight'), { rows, isExpanded }),
    ).toEqual({ type: 'focus', key: 'api' });
    // The parent is disabled, so Left has nowhere to go.
    expect(
      treeKeyAction(locked, 'intro', press('ArrowLeft'), { rows, isExpanded }),
    ).toBeNull();
  });

  it('keeps disabled rows in the order when they can take focus', () => {
    const locked = tree(FILES, ['src', 'guide']);
    const rows = locked.visible(['docs', 'guide']);
    const options = {
      rows,
      isExpanded: (key: string) => ['docs', 'guide'].includes(key),
      isFocusableWhenDisabled: true,
    };
    expect(treeKeyAction(locked, 'api', press('ArrowDown'), options)).toEqual({
      type: 'focus',
      key: 'src',
    });
    expect(treeKeyAction(locked, 'docs', press('ArrowRight'), options)).toEqual(
      { type: 'focus', key: 'guide' },
    );
    expect(treeKeyAction(locked, 'intro', press('ArrowLeft'), options)).toEqual(
      { type: 'focus', key: 'guide' },
    );
    expect(treeKeyAction(locked, 'readme', press('Home'), options)).toEqual({
      type: 'focus',
      key: 'docs',
    });
  });

  it('leaves disabled branches closed with *, unless they take focus', () => {
    const locked = tree(FILES, ['src']);
    const rows = locked.visible([]);
    const isExpanded = () => false;
    expect(
      treeKeyAction(locked, 'readme', press('*'), { rows, isExpanded }),
    ).toEqual({ type: 'expand', keys: ['docs'] });
    expect(
      treeKeyAction(locked, 'readme', press('*'), {
        rows,
        isExpanded,
        isFocusableWhenDisabled: true,
      }),
    ).toEqual({ type: 'expand', keys: ['docs', 'src'] });
  });

  it('leaves other keys alone', () => {
    expect(act('docs', 'Enter')).toBeUndefined();
    expect(act('docs', ' ')).toBeUndefined();
    expect(act('docs', 'a')).toBeUndefined();
    expect(
      act('docs', 'ArrowDown', [], { modifiers: { altKey: true } }),
    ).toBeUndefined();
    expect(
      act('docs', 'ArrowDown', [], { modifiers: { metaKey: true } }),
    ).toBeUndefined();
    expect(act('docs', '*', [], { modifiers: { ctrlKey: true } })).toBe(
      undefined,
    );
  });

  it('toggles a branch with Enter when asked', () => {
    const toggle = (from: string, expanded: string[] = [], modifiers = {}) =>
      treeKeyAction(files, from, press('Enter', modifiers), {
        rows: files.visible(expanded),
        isExpanded: (each) => expanded.includes(each),
        shouldToggleOnEnter: true,
      });
    expect(toggle('docs')).toEqual({ type: 'expand', keys: ['docs'] });
    expect(toggle('docs', ['docs'])).toEqual({ type: 'collapse', key: 'docs' });
    // A leaf's Enter is its own, and so is Enter with a modifier.
    expect(toggle('readme')).toBeUndefined();
    expect(toggle('docs', [], { ctrlKey: true })).toBeUndefined();
    // Without the option, Enter is left alone.
    expect(act('docs', 'Enter')).toBeUndefined();
  });

  it('acts on Shift and Ctrl as on the plain key', () => {
    const down = { type: 'focus', key: 'src' };
    expect(
      act('docs', 'ArrowDown', [], { modifiers: { shiftKey: true } }),
    ).toEqual(down);
    expect(
      act('docs', 'ArrowDown', [], { modifiers: { ctrlKey: true } }),
    ).toEqual(down);
    expect(
      act('docs', 'ArrowRight', [], { modifiers: { shiftKey: true } }),
    ).toEqual({ type: 'expand', keys: ['docs'] });
    expect(
      act('docs', 'ArrowDown', [], {
        isApple: true,
        modifiers: { altKey: true },
      }),
    ).toEqual(down);
    expect(
      act('docs', 'ArrowDown', [], {
        isApple: true,
        modifiers: { ctrlKey: true },
      }),
    ).toBeUndefined();
  });
});

describe('tree checkboxes', () => {
  const files = tree();
  const states = (value: string[], strategy?: TreeCheckStrategy) => {
    const state = treeCheckStates(files, value, strategy);
    return Object.fromEntries(
      files.nodes.map((node) => [node.key, state(node.key)]),
    );
  };

  it('checks a branch when every leaf under it is, mixed when some are', () => {
    expect(states(['intro'])).toMatchObject({
      intro: 'checked',
      setup: 'unchecked',
      guide: 'mixed',
      docs: 'mixed',
      src: 'unchecked',
    });
    expect(states(['intro', 'setup', 'api'])).toMatchObject({
      guide: 'checked',
      docs: 'checked',
    });
  });

  it('reads a branch in the value as every leaf under it', () => {
    expect(states(['guide'])).toMatchObject({
      intro: 'checked',
      setup: 'checked',
      guide: 'checked',
      docs: 'mixed',
    });
  });

  it('writes the value as each strategy names it', () => {
    const toggle = (
      value: string[],
      key: string,
      strategy: TreeCheckStrategy,
    ) => toggleTreeChecked(files, value, key, strategy);
    expect(toggle([], 'guide', 'leaf')).toEqual(['intro', 'setup']);
    expect(toggle([], 'guide', 'branch')).toEqual(['guide', 'intro', 'setup']);
    expect(toggle([], 'guide', 'trunk')).toEqual(['guide']);
    expect(toggle(['guide'], 'api', 'trunk')).toEqual(['docs']);
    expect(toggle([], 'guide', 'independent')).toEqual(['guide']);
  });

  it('unchecks a fully checked branch, and checks a mixed one', () => {
    expect(toggleTreeChecked(files, ['intro', 'setup'], 'guide')).toEqual([]);
    expect(toggleTreeChecked(files, ['intro'], 'guide')).toEqual([
      'intro',
      'setup',
    ]);
    expect(toggleTreeChecked(files, ['intro'], 'intro')).toEqual([]);
  });

  /** Each node's checkbox in `on` for a value, with these options. */
  const statesIn = (
    on: TreeCollection<File>,
    value: string[],
    options?: TreeCheckStrategy | TreeCheckOptions,
  ) => {
    const state = treeCheckStates(on, value, options);
    return Object.fromEntries(
      on.nodes.map((node) => [node.key, state(node.key)]),
    );
  };

  it('never changes a disabled node, and looks through one', () => {
    const locked = tree(FILES, ['setup', 'src']);
    expect(toggleTreeChecked(locked, [], 'guide')).toEqual(['intro']);
    // Only `setup` is left, and it can't change, so the branch unchecks.
    expect(toggleTreeChecked(locked, ['intro'], 'guide')).toEqual([]);
    expect(toggleTreeChecked(locked, [], 'src')).toEqual([]);
    // A row under a disabled branch still changes, as in UI Kit.
    expect(toggleTreeChecked(locked, [], 'index')).toEqual(['index']);
    expect(toggleTreeChecked(locked, [], 'docs')).toEqual(['intro', 'api']);
    expect(toggleTreeChecked(locked, ['x'], 'missing')).toEqual(['x']);
    // A cascade goes on under a disabled branch.
    const guideLocked = tree(FILES, ['guide']);
    expect(toggleTreeChecked(guideLocked, [], 'docs')).toEqual([
      'intro',
      'setup',
      'api',
    ]);
    expect(statesIn(guideLocked, ['intro', 'setup'])).toMatchObject({
      guide: 'checked',
      docs: 'mixed',
    });
  });

  it('checks a branch when every usable leaf under it is', () => {
    const locked = tree(FILES, ['setup']);
    expect(statesIn(locked, ['intro'])).toMatchObject({
      setup: 'unchecked',
      guide: 'checked',
      docs: 'mixed',
    });
    expect(statesIn(locked, ['intro', 'api'])).toMatchObject({
      docs: 'checked',
    });
    // A checked leaf that can't change still makes its branch mixed.
    expect(statesIn(locked, ['setup'])).toMatchObject({
      setup: 'checked',
      guide: 'mixed',
    });
    // A folder in the value stands for its usable leaves only.
    expect(statesIn(locked, ['guide'])).toMatchObject({
      intro: 'checked',
      setup: 'unchecked',
      guide: 'checked',
    });
    // With no usable leaf, a branch follows all of them.
    const allLocked = tree(FILES, ['index']);
    expect(statesIn(allLocked, [])).toMatchObject({ src: 'unchecked' });
    expect(statesIn(allLocked, ['index'])).toMatchObject({ src: 'checked' });
    expect(statesIn(allLocked, ['src'])).toMatchObject({ index: 'checked' });
    expect(toggleTreeChecked(allLocked, [], 'src')).toEqual([]);
  });

  it('takes the nodes that can change from checkable(), apart from disabled ones', () => {
    const checkable = (key: string) => key !== 'setup';
    expect(toggleTreeChecked(files, [], 'docs', { checkable })).toEqual([
      'intro',
      'api',
    ]);
    expect(toggleTreeChecked(files, [], 'setup', { checkable })).toEqual([]);
    expect(statesIn(files, ['intro', 'api'], { checkable })).toMatchObject({
      guide: 'checked',
      docs: 'checked',
    });
    // A branch that can't change is looked through, like a disabled one.
    const noGuide = { checkable: (key: string) => key !== 'guide' };
    expect(toggleTreeChecked(files, [], 'guide', noGuide)).toEqual([]);
    expect(toggleTreeChecked(files, [], 'docs', noGuide)).toEqual([
      'intro',
      'setup',
      'api',
    ]);
    expect(
      toggleTreeChecked(files, [], 'docs', { strategy: 'trunk', checkable }),
    ).toEqual(['docs']);
  });

  it('lists a checked leaf that can’t change beside its trunk', () => {
    const locked = tree(FILES, ['setup']);
    const trunk = toggleTreeChecked(locked, ['setup'], 'intro', 'trunk');
    expect(trunk).toEqual(['guide', 'setup']);
    expect(statesIn(locked, trunk)).toMatchObject({
      intro: 'checked',
      setup: 'checked',
      guide: 'checked',
    });
    expect(
      toggleTreeChecked(locked, [], 'guide', { strategy: 'trunk' }),
    ).toEqual(['guide']);
    expect(toggleTreeChecked(locked, ['setup'], 'intro', 'branch')).toEqual([
      'guide',
      'intro',
      'setup',
    ]);
  });

  it('keeps keys the tree doesn’t hold', () => {
    // `lazy` was checked under a branch whose children aren't loaded now.
    for (const strategy of ['leaf', 'branch', 'trunk'] as const) {
      expect(
        toggleTreeChecked(files, ['lazy', 'intro'], 'setup', strategy),
      ).toEqual(
        strategy === 'leaf'
          ? ['lazy', 'intro', 'setup']
          : strategy === 'branch'
            ? ['lazy', 'guide', 'intro', 'setup']
            : ['lazy', 'guide'],
      );
    }
    expect(toggleTreeChecked(files, ['lazy', 'intro'], 'intro')).toEqual([
      'lazy',
    ]);
  });

  it('keeps each node on its own when independent', () => {
    expect(states(['guide'], 'independent')).toMatchObject({
      guide: 'checked',
      intro: 'unchecked',
      docs: 'unchecked',
    });
    expect(toggleTreeChecked(files, ['guide'], 'guide', 'independent')).toEqual(
      [],
    );
  });
});
