import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createTreeCollection, treeKeyAction } from '../collections';
import { createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { isRtl } from './locale';
import { createRovingFocus } from './roving-focus';

// A tree is roving focus over a tree collection's visible rows, with
// `treeKeyAction()` as its `move` (issue #115); this wires it up as the
// docs show.

interface File {
  key: string;
  children?: File[];
}

const FILES: File[] = [
  {
    key: 'docs',
    children: [
      { key: 'guide', children: [{ key: 'intro' }, { key: 'setup' }] },
      { key: 'api' },
    ],
  },
  { key: 'src', children: [{ key: 'index' }] },
  { key: 'readme' },
];

const fileTree = defineBehavior({
  name: 'file-tree',
  parts: ['root'],
  itemParts: ['item'],
  props: { items: prop<readonly File[]>([]) },
  setup(ctx) {
    const tree = ctx.memo(
      () => [ctx.props.items()] as const,
      (items) =>
        createTreeCollection(items, {
          getKey: (file) => file.key,
          getTextValue: (file) => file.key,
          getChildren: (file) => file.children,
        }),
    );
    const expanded = ctx.state<ReadonlySet<string>>(new Set());
    const rows = ctx.memo(
      () => [tree(), expanded.get()] as const,
      (files, open) => files.visible(open),
    );
    // Opening a branch shows and hides rows.
    ctx.watch(expanded.get, () => ctx.invalidateItems());
    const root = () => ctx.element('root') as Element | null;
    const setExpanded = (key: string, isOpen: boolean) => {
      const next = new Set(expanded.get());
      if (isOpen) next.add(key);
      else next.delete(key);
      expanded.set(next);
    };
    const roving = createRovingFocus(ctx, {
      collection: rows,
      element: (key) => ctx.itemElement('item', key) as HTMLElement | null,
      root,
      axis: () => 'vertical',
      move(key, event) {
        const action = treeKeyAction(tree(), key, event, {
          rows: rows(),
          isExpanded: (each) => expanded.get().has(each),
          isRtl: isRtl(root()),
        });
        if (action?.type === 'focus') return action.key;
        if (action?.type === 'expand') {
          for (const each of action.keys) setExpanded(each, true);
        }
        if (action?.type === 'collapse') setExpanded(action.key, false);
        return action === undefined ? undefined : key;
      },
      // A branch that closes around the focused row takes focus.
      fallback(lost) {
        const branch = tree()
          .ancestors(lost.key)
          .find((each) => rows().isEnabled(each));
        return branch
          ? (ctx.itemElement('item', branch) as HTMLElement | null)
          : undefined;
      },
    });
    return { roving, tree, rows, expanded, setExpanded };
  },
  expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
  connect: () => ({ root: { attrs: { role: 'tree' } } }),
  connectItem: ({ api }, _part, key) => {
    const node = api.tree().get(key)!;
    const props = api.roving.itemProps(key);
    return {
      ...props,
      attrs: {
        ...props.attrs,
        role: 'treeitem',
        hidden: api.rows().get(key) ? undefined : '',
        'aria-level': String(node.level),
        'aria-posinset': String(node.posInSet),
        'aria-setsize': String(node.setSize),
        'aria-expanded': node.isBranch
          ? String(api.expanded.get().has(key))
          : undefined,
      },
    };
  },
});

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function render(dir = 'ltr') {
  const instance = createInstance(fileTree, { props: { items: FILES } });
  const binder = createBinder(instance);
  const root = document.createElement('div');
  root.dir = dir;
  document.body.append(root);
  binder.attach('root', root);
  const rows = new Map<string, HTMLElement>();
  // Every node renders once, in depth-first order; closed ones are hidden.
  for (const node of instance.api.tree().nodes) {
    const row = document.createElement('div');
    row.textContent = node.key;
    root.append(row);
    binder.attachItem('item', node.key, row);
    rows.set(node.key, row);
    for (const type of ['focusin', 'focusout', 'keydown'] as const) {
      row.addEventListener(type, (event) => {
        const on = instance.connectItem('item', node.key).on as Record<
          string,
          (event: Event) => void
        >;
        on[type]?.(event);
      });
    }
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const focused = () => (document.activeElement as HTMLElement).textContent;
  const shown = () =>
    [...rows.values()]
      .filter((row) => !row.hidden)
      .map((row) => row.textContent);
  /** Removes a row and the rows under it, elements first, as React does. */
  const remove = (key: string) => {
    for (const each of [key, ...instance.api.tree().descendants(key)]) {
      rows.get(each)!.remove();
      binder.attachItem('item', each, null);
    }
    const without = (files: readonly File[]): File[] =>
      files
        .filter((file) => file.key !== key)
        .map((file) =>
          file.children ? { ...file, children: without(file.children) } : file,
        );
    instance.setProps({ items: without(FILES) });
    instance.sync();
  };
  return { instance, rows, focused, shown, remove };
}

describe('a tree on createTreeCollection and treeKeyAction', () => {
  it('shows the roots, with their level and place', () => {
    const { rows, shown } = render();
    expect(shown()).toEqual(['docs', 'src', 'readme']);
    const docs = rows.get('docs')!;
    expect(docs.getAttribute('aria-expanded')).toBe('false');
    expect(docs.getAttribute('aria-setsize')).toBe('3');
    expect(rows.get('setup')!.getAttribute('aria-level')).toBe('3');
    expect(rows.get('readme')!.hasAttribute('aria-expanded')).toBe(false);
  });

  it('opens, enters, leaves and closes branches from the keyboard', async () => {
    const { rows, focused, shown } = render();
    rows.get('docs')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('src');
    await userEvent.keyboard('{ArrowUp}{ArrowRight}');
    expect(focused()).toBe('docs');
    await vi.waitFor(() =>
      expect(shown()).toEqual(['docs', 'guide', 'api', 'src', 'readme']),
    );
    expect(rows.get('docs')!.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('guide');
    await userEvent.keyboard('{ArrowRight}');
    await vi.waitFor(() => expect(shown()).toContain('intro'));
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('intro');
    await userEvent.keyboard('{ArrowLeft}');
    expect(focused()).toBe('guide');
    await userEvent.keyboard('{ArrowLeft}');
    await vi.waitFor(() => expect(shown()).not.toContain('intro'));
    expect(focused()).toBe('guide');
    await userEvent.keyboard('{ArrowLeft}');
    expect(focused()).toBe('docs');
    await userEvent.keyboard('{End}');
    expect(focused()).toBe('readme');
  });

  it('opens every sibling branch with *', async () => {
    const { rows, shown } = render();
    rows.get('readme')!.focus();
    await userEvent.keyboard('*');
    await vi.waitFor(() =>
      expect(shown()).toEqual([
        'docs',
        'guide',
        'api',
        'src',
        'index',
        'readme',
      ]),
    );
  });

  it('focuses the branch that closes around the focused row', async () => {
    const { instance, rows, focused, shown } = render();
    instance.api.setExpanded('docs', true);
    instance.api.setExpanded('guide', true);
    await vi.waitFor(() => expect(shown()).toContain('intro'));
    rows.get('intro')!.focus();
    // As a click on the branch's own toggle would.
    instance.api.setExpanded('docs', false);
    await vi.waitFor(() => expect(focused()).toBe('docs'));
  });

  it('moves focus on as usual when the focused row is deleted', async () => {
    const { rows, focused, remove } = render();
    rows.get('src')!.focus();
    remove('src');
    await vi.waitFor(() => expect(focused()).toBe('readme'));
  });

  it('swaps Left and Right right to left', async () => {
    const { rows, shown } = render('rtl');
    rows.get('docs')!.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await vi.waitFor(() => expect(shown()).toContain('guide'));
  });
});
