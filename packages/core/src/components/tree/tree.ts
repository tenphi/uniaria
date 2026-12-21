/**
 * Tree, from the approved Tree spec (`./spec.md`), all three steps: a
 * `role="tree"` of flat `treeitem` rows that carry their level, the rows
 * under a closed branch `hidden` (Resolved questions 2), with expansion,
 * selection or checkboxes, actions, links, the current row and loading
 * rows; virtualization (Resolved questions 9); and reordering (Resolved
 * questions 11).
 *
 * - The rows are a tree collection (`createTreeCollection`); the rows on
 *   screen are its `visible()` rows for the open branches, which roving
 *   focus moves through (vertical, no wrapping, typeahead, the page keys,
 *   disabled rows included: Resolved questions 7). Its `move` is
 *   `treeKeyAction`, which opens and closes branches with Right, Left and
 *   `*`, and its `fallback` sends focus, or the tab stop, to the branch
 *   that closed around the row.
 * - A press, Enter or Space runs a row (Pressing a row): a link opens, a
 *   row with a checkbox checks (`toggleTreeChecked`), otherwise a row
 *   selects by `selectionMode` and a branch opens or closes with
 *   `shouldExpandOnPress`; then `action`. The toggle part only opens and
 *   closes, the checkbox part only checks.
 * - Selection runs on `createSelection` over the rows on screen, links and
 *   disabled rows left out, so ranges skip them (Selection).
 * - A link is an `<a href role="treeitem">`: Enter stays native, a press
 *   clicks it natively, Space clicks it with the modifiers held
 *   (`openLink`), as Menu's links (Links).
 * - With a `virtualizer` (Listbox's props, `../listbox/virtualization.md`),
 *   only `renderedKeys` render: the rows on screen in and near the
 *   scroller's view, and the pinned ones (the focused row, the tab stop and
 *   the branches around them, a row being pressed), positioned by
 *   `createVirtualizer` through the binder. Roving focus reads the layout
 *   (`layout`), so the keys reach rows that aren't rendered: the target
 *   becomes the tab stop, which pins it, is scrolled to by its position,
 *   and takes focus once its element attaches; the page keys measure by
 *   the layout.
 * - With `allowsReordering`, `createTreeReorder` moves a row and the rows
 *   under it (Reordering). Enter and Space press a row, so Alt+Enter picks
 *   it up and drops it, as React Aria's key for a drag where Enter acts; a
 *   mouse or pen drags it, a copy following the pointer. While it moves,
 *   the tree shows the draft: `tree` nests its rows by level, so the rows
 *   on screen, `renderedKeys` and every row's level and place follow it. A
 *   row goes to the top level or into an open branch only, so the keys
 *   never take it, and focus, off screen. The drop asks for the new rows
 *   with `treeReorder`, once; the tree reads its rows from `items` again.
 *
 * Item props are cached per key, so every change a row shows that isn't a
 * prop's is reported with `ctx.invalidateItems()`.
 *
 * A disabled `<fieldset>` around the tree disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362): every row,
 * with no tab stop, and nothing opens or reports from a press or a key.
 */

import {
  createListCollection,
  createSelection,
  createTreeCollection,
  defaultAccessors,
  toggleTreeChecked,
  treeCheckStates,
  treeKeyAction,
} from '../../collections';
import type {
  DefaultItem,
  ListCollection,
  TreeCheckOptions,
  TreeCheckState,
  TreeCheckStrategy,
  TreeCollection,
  TreeRow,
} from '../../collections';
import {
  changeOf,
  createFieldsetDisabled,
  createFocusWithin,
  createItemPress,
  createRovingFocus,
  createTreeReorder,
  createVirtualizer,
  holdsFocusable,
  isApple,
  isComposing,
  isDevelopmentMode,
  isRtl,
  mergeHandlers,
  modalityTrackerFor,
  openLink,
  partEffect,
  partElement,
  treeReorderMessage,
  warn,
} from '../../dom';
import type {
  DomHandlers,
  DomPartProps,
  PressEvent,
  RovingLayout,
  TreeReorderMessage,
  TreeReorderMove,
} from '../../dom';
import { isAnchorLink } from '../../dom/link';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { listValue, toKeys } from '../agent';
import { keysOf } from '../listbox/keys';
import { virtualProps } from '../listbox/virtual-list';

export type TreeSelectionMode = 'none' | 'single' | 'multiple';

export type { TreeCheckStrategy };

/** `renderedKeysChange`'s detail: the rows to render (Virtualization). */
export interface TreeRenderedKeys {
  readonly keys: readonly string[];
}

export type { TreeReorderMessage, TreeRow };

/**
 * `treeReorder`'s detail (Reordering): where the row went, its new parent
 * (`null` at the top level) and its place among the parent's children from
 * 0, and every row in the new order with its level.
 */
export interface TreeReorderDetail extends TreeReorderMove {
  readonly rows: readonly TreeRow[];
}

/** The item shape the accessors read by default: a list's, and these. */
interface DefaultTreeItem extends DefaultItem {
  readonly href?: string;
  readonly isCheckable?: boolean;
}

const defaultGetHref = (item: never): string | undefined =>
  (item as DefaultTreeItem).href;
const defaultIsItemCheckable = (item: never): boolean =>
  (item as DefaultTreeItem).isCheckable !== false;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** Keys present in one list and not the other. */
function difference(
  a: readonly string[],
  b: readonly string[],
): readonly string[] {
  const inA = new Set(a);
  const inB = new Set(b);
  return [
    ...a.filter((key) => !inB.has(key)),
    ...b.filter((key) => !inA.has(key)),
  ];
}

const isSame = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, index) => key === b[index]);

export const tree = defineBehavior({
  name: 'tree',
  parts: ['root', 'empty', 'scroller'],
  // The scroller goes around the root, which holds every row and is as
  // long as all of them while virtualized, as Listbox's list is.
  outsideParts: ['scroller'],
  itemParts: [
    'item',
    'itemLabel',
    'itemDescription',
    'itemExtras',
    'itemToggle',
    'itemCheckbox',
  ],
  props: {
    // The element reads its rows from the markup while the consumer sets
    // none: flat rows that nest by `data-level` (Resolved questions 13),
    // and a link's `data-href`, since UniAria writes `href` itself.
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'item',
          level: 'data-level',
          fields: { 'data-href': { field: 'href', type: 'text' } },
        },
      },
    }),
    getKey: prop<(item: never) => string>(defaultAccessors.getKey, {
      attribute: false,
    }),
    getTextValue: prop<(item: never) => string>(defaultAccessors.getTextValue, {
      attribute: false,
    }),
    getChildren: prop<(item: never) => readonly unknown[] | undefined>(
      defaultAccessors.getChildren,
      { attribute: false },
    ),
    isItemDisabled: prop<(item: never) => boolean>(
      defaultAccessors.isDisabled,
      { attribute: false },
    ),
    disabledKeys: prop<readonly string[]>([], { type: 'json' }),
    getHref: prop<(item: never) => string | undefined>(defaultGetHref, {
      attribute: false,
    }),
    selectionMode: prop<TreeSelectionMode>('none'),
    isCheckable: prop(false),
    checkStrategy: prop<TreeCheckStrategy>('leaf'),
    isItemCheckable: prop<(item: never) => boolean>(defaultIsItemCheckable, {
      attribute: false,
    }),
    value: bindable<readonly string[]>([], { attribute: false }),
    expandedKeys: bindable<readonly string[]>([], { type: 'json' }),
    shouldExpandOnPress: prop(true),
    currentKey: prop<string | null>(null, { type: 'string' }),
    loadingKeys: prop<readonly string[]>([], { type: 'json' }),
    isDisabled: prop(false),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    // Virtualization (step 2): Listbox's props, on the rows on screen.
    ...virtualProps,
    // Reordering (step 3): opt in, as TagGroup's `allowsRemoving`.
    allowsReordering: prop(false),
    maxLevel: prop<number | undefined>(undefined, { type: 'number' }),
    reorderAnnouncement: prop<(message: TreeReorderMessage) => string>(
      treeReorderMessage,
      { attribute: false },
    ),
  },
  events: {
    action: event<string>(),
    renderedKeysChange: event<TreeRenderedKeys>(),
    treeReorder: event<TreeReorderDetail>({ hasDetails: true }),
  },
  actions: ['expand', 'collapse', 'expandAll', 'collapseAll'],
  setup(ctx) {
    const { props } = ctx;

    // Built once per items; the accessors are read with them.
    const dataOf = ctx.memo(
      () => [props.items(), props.disabledKeys()] as const,
      (items, disabledKeys): TreeCollection<unknown> => {
        const collection = createTreeCollection<unknown>(
          items,
          {
            getKey: props.getKey() as (item: unknown) => string,
            getTextValue: props.getTextValue() as (item: unknown) => string,
            isDisabled: props.isItemDisabled() as (item: unknown) => boolean,
            getChildren: props.getChildren() as (
              item: unknown,
            ) => readonly unknown[] | undefined,
          },
          disabledKeys,
        );
        if (isDevelopmentMode) {
          if (collection.duplicates.length > 0) {
            warn(
              `tree: keys ${collection.duplicates.map((key) => `"${key}"`).join(', ')} ` +
                'appear more than once; only the first of each is a row.',
            );
          }
          const silent = collection.nodes.filter((node) => !node.textValue);
          if (silent.length > 0) {
            warn(
              `tree: rows ${silent.map(({ key }) => `"${key}"`).join(', ')} ` +
                'have no textValue, so typeahead never finds them.',
            );
          }
        }
        return collection;
      },
    );

    const expandedKeys = () => keysOf(props.expandedKeys.get());
    const expanded = ctx.memo(
      () => [expandedKeys()] as const,
      (keys): ReadonlySet<string> => new Set(keys),
    );
    const isExpanded = (key: string) => expanded().has(key);

    // Every row with its level, for reordering: the same array per items.
    const dataRows = ctx.memo(
      () => [dataOf()] as const,
      (collection): readonly TreeRow[] =>
        collection.nodes.map((node) => ({ key: node.key, level: node.level })),
    );
    /**
     * The tree as it shows: the items', or while a row moves (Reordering)
     * the draft's, nested by its levels. Its rows keep their text and
     * whether they are disabled; a row that held children holds them still.
     */
    const rowsOf = ctx.memo(
      () => [dataOf(), dataRows(), reorder.rows()] as const,
      (data, committed, draft): TreeCollection<unknown> => {
        if (draft === committed) return data;
        interface Nested {
          readonly key: string;
          children: Nested[] | undefined;
        }
        const roots: Nested[] = [];
        const path: Nested[] = [];
        for (const { key, level } of draft) {
          const node: Nested = {
            key,
            children: data.get(key)?.isBranch ? [] : undefined,
          };
          const parent = path[level - 2];
          if (parent) (parent.children ??= []).push(node);
          else roots.push(node);
          path.length = level - 1;
          path.push(node);
        }
        return createTreeCollection<Nested>(roots, {
          getKey: (node) => node.key,
          getTextValue: (node) => data.get(node.key)?.textValue ?? '',
          isDisabled: (node) => data.get(node.key)?.isDisabled ?? false,
          getChildren: (node) => node.children,
        }) as TreeCollection<unknown>;
      },
    );
    /** The rows on screen: the roots and the children of open branches. */
    const rows = ctx.memo(
      () => [rowsOf(), expanded()] as const,
      (collection, open) => collection.visible(open),
    );

    // Links (Links): a row with an `href`.
    const hrefs = ctx.memo(
      () => [dataOf(), props.getHref()] as const,
      (collection, getHref) => {
        const read = getHref as (item: unknown) => string | undefined;
        const map = new Map<string, string>();
        for (const node of collection.nodes) {
          const href = read(node.item);
          if (href !== undefined) map.set(node.key, href);
        }
        return map;
      },
    );
    const isLink = (key: string) => hrefs().has(key);

    // Checkboxes (Checkboxes): every row the accessor allows, links aside.
    const checkboxes = ctx.memo(
      () => [dataOf(), hrefs(), props.isItemCheckable()] as const,
      (collection, links, isItemCheckable): ReadonlySet<string> => {
        const read = isItemCheckable as (item: unknown) => boolean;
        return new Set(
          collection.nodes
            .filter((node) => !links.has(node.key) && read(node.item))
            .map((node) => node.key),
        );
      },
    );
    const hasCheckbox = (key: string) =>
      props.isCheckable() && checkboxes().has(key);
    const checkOptions = (): TreeCheckOptions => {
      const boxes = checkboxes();
      return {
        strategy: props.checkStrategy(),
        checkable: (key) => boxes.has(key),
      };
    };

    const value = () => keysOf(props.value.get());
    const selected = ctx.memo(
      () => [value()] as const,
      (keys): ReadonlySet<string> => new Set(keys),
    );
    const checkStates = ctx.memo(
      () => [dataOf(), value(), props.checkStrategy(), checkboxes()] as const,
      (collection, keys, strategy, boxes) =>
        treeCheckStates(collection, keys, {
          strategy,
          checkable: (key) => boxes.has(key),
        }),
    );
    const checkStateOf = (key: string): TreeCheckState | undefined =>
      hasCheckbox(key) ? checkStates()(key) : undefined;

    // Checkboxes replace selection (Resolved questions 5).
    const selectionMode = (): TreeSelectionMode =>
      props.isCheckable() ? 'none' : props.selectionMode();
    const isSelecting = () => selectionMode() !== 'none';
    const isMultiple = () => selectionMode() === 'multiple';

    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset).
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const isEnabled = (key: string) =>
      !isDisabled() && dataOf().get(key)?.isDisabled === false;
    const itemElement = (key: string) =>
      ctx.itemElement('item', key) as HTMLElement | null;
    const rootElement = () => partElement(ctx, 'root');
    const isAppleView = (view: Window | null | undefined) =>
      view ? isApple(view) : false;

    // Reordering (step 3): `createTreeReorder` over every row with its
    // level. Alt+Enter picks a row up (React Aria's key where Enter acts),
    // since Enter and Space press it; a mouse or pen drags it, with a copy
    // following the pointer. A row goes to the top level or into an open
    // branch only, so it never leaves the screen, and the tree asks for
    // the new order with `treeReorder`.
    const reorder = createTreeReorder(ctx, {
      item: 'item',
      rows: dataRows,
      onTreeReorder: (rows, change, move) =>
        ctx.emit('treeReorder', { ...move, rows }, change),
      maxLevel: () => props.maxLevel(),
      accepts: (_key, parent) =>
        parent === null ||
        (dataOf().get(parent)?.isBranch === true && isExpanded(parent)),
      isDisabled: (key) => !props.allowsReordering() || !isEnabled(key),
      grabKeys: () => [],
      label: (key) => dataOf().get(key)?.textValue,
      message: (message) => props.reorderAnnouncement()(message),
      hasPreview: () => true,
    });
    // A move shows every row at its draft place and level.
    ctx.watch(rowsOf, () => ctx.invalidateItems());

    // Expansion (Expansion): every change is a request through the bindable.
    const setExpandedKeys = (
      next: readonly string[],
      change: ChangeOptions,
    ): boolean => {
      if (isSame(next, expandedKeys())) return false;
      props.expandedKeys.set(next, change);
      return true;
    };
    const open = (keys: readonly string[], change: ChangeOptions) => {
      const current = expandedKeys();
      const added = keys.filter(
        (key, index) => !current.includes(key) && keys.indexOf(key) === index,
      );
      return (
        added.length > 0 && setExpandedKeys([...current, ...added], change)
      );
    };
    const close = (keys: readonly string[], change: ChangeOptions) => {
      const closing = new Set(keys);
      return setExpandedKeys(
        expandedKeys().filter((key) => !closing.has(key)),
        change,
      );
    };
    const toggleExpanded = (key: string, change: ChangeOptions) =>
      isExpanded(key) ? close([key], change) : open([key], change);

    // Selection (Selection): over the rows on screen, links and disabled
    // rows left out, so ranges skip them.
    const selectable = ctx.memo(
      () => [rows(), hrefs()] as const,
      (visible, links): ListCollection<unknown> =>
        createListCollection(
          visible.options.map((option) => option.item),
          {
            isDisabled: (node) => node.isDisabled || links.has(node.key),
          },
        ),
    );
    const selection = createSelection<ChangeOptions>({
      collection: selectable,
      isMultiple,
      value,
      setValue: (next, change) => props.value.set(next, change),
      isDisabled,
    });

    const setChecked = (next: readonly string[], change: ChangeOptions) => {
      if (!isSame(next, value())) props.value.set(next, change);
    };

    /**
     * A press, Enter or Space on a row (Pressing a row): a check, else a
     * selection, then a branch opens or closes, then `action`. A link opens
     * on its own, and a disabled row does nothing.
     */
    const activate = (key: string, activation?: unknown): boolean => {
      if (!isEnabled(key) || isLink(key)) return false;
      const element = itemElement(key);
      const isCheckbox = hasCheckbox(key);
      if (isCheckbox) {
        setChecked(
          toggleTreeChecked(dataOf(), value(), key, checkOptions()),
          changeOf('press', activation, element),
        );
      } else if (isSelecting()) {
        selection.toggle(key, changeOf('option', activation, element));
      }
      if (
        !isCheckbox &&
        rowsOf().get(key)?.isBranch &&
        props.shouldExpandOnPress()
      ) {
        toggleExpanded(key, changeOf('trigger', activation, element));
      }
      ctx.emit('action', key);
      return true;
    };

    // Tab enters at the current row on screen, else the first selected or
    // checked one, else the first row, each only if enabled (Keyboard).
    const initialKey = (): string | null => {
      const visible = rows();
      const current = props.currentKey();
      if (current !== null && visible.isEnabled(current)) return current;
      const isMarked = props.isCheckable()
        ? (key: string) => checkStateOf(key) === 'checked'
        : isSelecting()
          ? (key: string) => !isLink(key) && selected().has(key)
          : () => false;
      return (
        visible.keys.find((key) => visible.isEnabled(key) && isMarked(key)) ??
        null
      );
    };

    /** The row a key acted on, for the range a move with Shift extends. */
    let moveFrom: string | null = null;

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    const roving = createRovingFocus(ctx, {
      collection: rows,
      part: 'item',
      axis: () => 'vertical',
      isWrapping: () => false,
      initialKey,
      isFocusableWhenDisabled: () => true,
      allowsTypeahead: () => true,
      allowsPageKeys: () => true,
      // Virtualized, the keys reach rows that aren't rendered.
      layout: () => layout(),
      // Right, Left and `*` open and close branches; the arrows, Home and
      // End move over the rows on screen (Keyboard).
      move(key, keyEvent) {
        if (isDisabled()) return undefined;
        const root = rootElement();
        const action = treeKeyAction(rowsOf(), key, keyEvent, {
          rows: rows(),
          isExpanded,
          isRtl: isRtl(root ?? itemElement(key)),
          isFocusableWhenDisabled: true,
          isApple: isAppleView(keyEvent.view),
        });
        if (action === undefined) return undefined;
        if (action === null) return key;
        if (action.type === 'focus') return action.key;
        const change = changeOf('navigation', keyEvent, itemElement(key));
        if (action.type === 'expand') open(action.keys, change);
        else close([action.key], change);
        return key;
      },
      // Shift extends the selection to where focus lands; Home and End
      // only with Ctrl (⌘ on Apple platforms), as Listbox's (Selection).
      onMove(key, keyEvent, intent) {
        if (!intent.isExtending || !isMultiple()) return;
        if (keyEvent.key === 'Home' || keyEvent.key === 'End') {
          const isMod = isAppleView(keyEvent.view)
            ? keyEvent.metaKey
            : keyEvent.ctrlKey;
          if (!isMod) return;
        }
        selection.extendTo(
          key,
          moveFrom,
          changeOf('navigation', keyEvent, itemElement(key)),
        );
      },
      // A branch that closes around the row focus or the tab stop was on
      // takes it (Focus); a row that went away leaves it to the rule.
      fallback(lost) {
        const visible = rows();
        const branch = rowsOf()
          .ancestors(lost.key)
          .find((key) => visible.get(key) !== undefined);
        return branch ? itemElement(branch) : undefined;
      },
    });

    // The row focused last, the anchor of a Shift+click with none yet,
    // and whose branches stay rendered while virtualized.
    const lastFocused = ctx.state<string | null>(null);
    ctx.watch(roving.focusedKey, (key) => {
      if (key !== null) lastFocused.set(key);
    });

    /** Keys a row takes before roving focus does (Keyboard, Links). */
    const onItemKeyDown = (key: string, keyEvent: KeyboardEvent) => {
      moveFrom = key;
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      if (isDisabled()) return;
      const isMod = isAppleView(keyEvent.view)
        ? keyEvent.metaKey
        : keyEvent.ctrlKey;
      if (
        (keyEvent.key === 'a' || keyEvent.key === 'A') &&
        isMod &&
        !keyEvent.altKey &&
        !keyEvent.shiftKey &&
        isMultiple()
      ) {
        keyEvent.preventDefault();
        selection.selectAll(changeOf('navigation', keyEvent, itemElement(key)));
        return;
      }
      const isEnter = keyEvent.key === 'Enter';
      if (!isEnter && keyEvent.key !== ' ') return;
      // Space while a query is in progress joins it (typeahead).
      if (!isEnter && roving.isSearching(keyEvent.timeStamp)) return;
      const isLinkRow = isLink(key);
      // The browser follows a link on Enter, its modifiers held.
      if (isEnter && isLinkRow) return;
      if (keyEvent.ctrlKey || keyEvent.altKey || keyEvent.metaKey) return;
      keyEvent.preventDefault();
      if (keyEvent.repeat || !isEnabled(key)) return;
      const element = itemElement(key);
      if (isLinkRow) {
        // Space opens a link through its own click, with the modifiers
        // held; that click is a virtual one, which the row's press ignores.
        if (element && isAnchorLink(element)) openLink(element, keyEvent);
        return;
      }
      if (!isEnter && keyEvent.shiftKey && isMultiple()) {
        selection.extendTo(key, key, changeOf('option', keyEvent, element));
        ctx.emit('action', key);
        return;
      }
      activate(key, keyEvent);
    };

    /** The row focused before a pointer press moved focus. */
    let focusBeforePress: string | null = null;

    const press = createItemPress(ctx, {
      element: itemElement,
      isDisabled: (key) => !isEnabled(key),
      onPress(key, pressEvent: PressEvent) {
        // A link follows its own click (Links).
        if (isLink(key)) return;
        if (pressEvent.shiftKey && isMultiple()) {
          selection.extendTo(
            key,
            focusBeforePress,
            changeOf('option', pressEvent, itemElement(key)),
          );
          ctx.emit('action', key);
          return;
        }
        activate(key, pressEvent);
      },
    });

    /** Focuses a row, as a press on its toggle or checkbox does (Focus). */
    const focusRow = (key: string) => {
      const element = itemElement(key);
      if (!element || isDisabled()) return;
      if (element.ownerDocument.activeElement !== element) {
        element.focus({ preventScroll: true });
      }
    };

    const toggleElement = (key: string) =>
      ctx.itemElement('itemToggle', key) as HTMLElement | null;
    const checkboxElement = (key: string) =>
      ctx.itemElement('itemCheckbox', key) as HTMLElement | null;

    // The toggle part opens and closes its branch, a disabled one too, and
    // nothing else (Pressing a row).
    const togglePress = createItemPress(ctx, {
      element: toggleElement,
      isDisabled: (key) => isDisabled() || rowsOf().get(key)?.isBranch !== true,
      onPress(key, pressEvent: PressEvent) {
        focusRow(key);
        toggleExpanded(
          key,
          changeOf('trigger', pressEvent, toggleElement(key)),
        );
      },
    });

    // The checkbox part checks its row only, with no action.
    const checkboxPress = createItemPress(ctx, {
      element: checkboxElement,
      isDisabled: (key) => !isEnabled(key) || !hasCheckbox(key),
      onPress(key, pressEvent: PressEvent) {
        focusRow(key);
        setChecked(
          toggleTreeChecked(dataOf(), value(), key, checkOptions()),
          changeOf('press', pressEvent, checkboxElement(key)),
        );
      },
    });

    // Virtualization (step 2): the rows on screen in and near the view, and
    // the pins. Pinned: the focused row and the tab stop, which a key's
    // target becomes before it renders; the branches around them and the
    // row focused last, where focus goes when a branch closes around it
    // (Focus) or Left moves it; and a row being pressed, or its toggle or
    // checkbox, so the press ends on its element.
    const pins = (): readonly (string | null)[] => {
      const collection = rowsOf();
      const focused = [
        roving.focusedKey(),
        roving.tabStop(),
        lastFocused.get(),
      ];
      return [
        ...focused,
        ...focused.flatMap((key) =>
          key === null ? [] : collection.ancestors(key),
        ),
        press.pressedKey(),
        togglePress.pressedKey(),
        checkboxPress.pressedKey(),
      ];
    };
    const virtual = createVirtualizer(ctx, {
      name: 'tree',
      virtualizer: props.virtualizer,
      scroller: 'scroller',
      list: 'root',
      items: 'item',
      keys: () => rows().keys,
      itemSize: props.itemSize,
      shouldMeasureItems: props.shouldMeasureItems,
      overscan: props.overscan,
      keep: pins,
      initialItemCount: props.initialItemCount,
    });
    ctx.watch(virtual.renderedKeys, (keys) => {
      ctx.emit('renderedKeysChange', { keys });
    });

    /** Where the rows sit while virtualized, for roving focus. */
    const layout = (): RovingLayout | undefined => {
      if (!virtual.isOn()) return undefined;
      return {
        span(key) {
          if (virtual.position(key) === undefined) return undefined;
          const start = virtual.startOf(key);
          return { start, size: virtual.endOf(key) - start };
        },
        view: virtual.viewSize(),
        content: virtual.total(),
        // Once the store has flushed, after the binder wrote the rows.
        scrollTo: (key) => ctx.afterFlush(() => virtual.scrollTo(key)),
      };
    };

    /** Whether an event comes from inside a row's toggle or checkbox. */
    const isFromControl = (key: string, domEvent: Event) => {
      const target = domEvent.target as Node | null;
      return [toggleElement(key), checkboxElement(key)].some(
        (element) => !!element && !!target && element.contains(target),
      );
    };

    /** The row's press, leaving events to its toggle and checkbox parts. */
    const rowPressHandlers = (key: string): DomHandlers => {
      const handlers = press.handlers(key) as Record<
        string,
        ((domEvent: Event) => void) | undefined
      >;
      const guarded: Record<string, (domEvent: Event) => void> = {};
      for (const [type, handler] of Object.entries(handlers)) {
        if (!handler) continue;
        guarded[type] = (domEvent) => {
          if (!isFromControl(key, domEvent)) handler(domEvent);
        };
      }
      return guarded as DomHandlers;
    };

    const hoveredKey = ctx.state<string | null>(null);

    /** A mouse or pen over an enabled row marks it (Pointer and touch). */
    const onHover = (key: string, pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerType === 'touch') return;
      const element = itemElement(key);
      if (!element || !isEnabled(key)) return;
      // A press that started on another row holds the pointer until it ends.
      const pressing = press.activeKey();
      if (pressing !== null && pressing !== key) return;
      if (
        pointerEvent.pointerType === 'mouse' &&
        modalityTrackerFor(element)?.isEmulatingMouse()
      ) {
        return;
      }
      hoveredKey.set(key);
    };

    /** Alt+Enter picks a row up, and drops it (Reordering). */
    const onReorderKey = (key: string, keyEvent: KeyboardEvent) => {
      if (
        !props.allowsReordering() ||
        keyEvent.key !== 'Enter' ||
        !keyEvent.altKey ||
        keyEvent.ctrlKey ||
        keyEvent.metaKey ||
        keyEvent.shiftKey ||
        keyEvent.defaultPrevented ||
        isComposing(keyEvent)
      ) {
        return;
      }
      keyEvent.preventDefault();
      if (keyEvent.repeat) return;
      if (reorder.isMoving(key)) reorder.drop(keyEvent);
      else reorder.grab(key);
    };

    /**
     * A row's handlers. While it can move, the reorder's come first: a key
     * it takes, or a drag, doesn't reach the others.
     */
    const itemHandlers = (key: string): DomHandlers => {
      const handlers = rowHandlers(key);
      return props.allowsReordering()
        ? (reorder.itemProps(key, handlers).on ?? handlers)
        : handlers;
    };

    const rowHandlers = (key: string) =>
      mergeHandlers(
        { keydown: (keyEvent) => onReorderKey(key, keyEvent) },
        {
          // Before roving focus, which would take Space for typeahead.
          keydown: (keyEvent) => onItemKeyDown(key, keyEvent),
          pointerdown() {
            focusBeforePress = lastFocused.get();
          },
          mousedown(mouseEvent) {
            // Shift+click selects no text.
            if (
              mouseEvent.shiftKey &&
              isMultiple() &&
              !isFromControl(key, mouseEvent)
            ) {
              mouseEvent.preventDefault();
            }
          },
        },
        roving.itemProps(key).on ?? {},
        rowPressHandlers(key),
        {
          pointerenter: (pointerEvent) => onHover(key, pointerEvent),
          pointerleave() {
            if (hoveredKey.get() === key) hoveredKey.set(null);
          },
        },
      );

    const toggleHandlers = (key: string) =>
      mergeHandlers(togglePress.handlers(key), {
        // The toggle in a link row opens its branch, not the link.
        click(clickEvent) {
          if (isLink(key)) clickEvent.preventDefault();
        },
      });

    ctx.itemEffect('item', (key) => () => {
      // A row that unmounts under a resting pointer gets no pointerleave.
      if (hoveredKey.get() === key) hoveredKey.set(null);
    });
    // Every row follows it, from a prop or a fieldset.
    ctx.watch(isDisabled, (isOn) => {
      if (isOn) hoveredKey.set(null);
      ctx.invalidateItems();
    });

    // Each change a row shows names its keys (see the module notes).
    const invalidate = (...keys: (string | null)[]) => {
      ctx.invalidateItems(keys.filter((key): key is string => key !== null));
    };
    const follow = (read: () => string | null) =>
      ctx.watch(read, (key, previous) => invalidate(key, previous));
    follow(roving.focusedKey);
    follow(hoveredKey.get);
    follow(press.pressedKey);
    follow(togglePress.pressedKey);
    follow(checkboxPress.pressedKey);
    ctx.watch(focusWithin.isFocusVisible, () =>
      invalidate(roving.focusedKey()),
    );
    // Opening and closing shows and hides rows.
    ctx.watch(expanded, () => ctx.invalidateItems());
    ctx.watch(value, (next, previous) => {
      // A check cascades to the rows above and under it.
      if (props.isCheckable()) ctx.invalidateItems();
      else ctx.invalidateItems(difference(next, previous));
    });

    // The empty part describes the tree while it is empty, once rendered.
    const hasEmpty = ctx.state(false);
    partEffect(ctx, 'empty', () => {
      hasEmpty.set(true);
      return () => hasEmpty.set(false);
    });

    if (isDevelopmentMode) {
      // Extras act on nothing: a row holds no controls (Not part of Tree).
      // Once per tree.
      let hasWarned = false;
      ctx.itemEffect('itemExtras', (key, element) => {
        if (hasWarned || !holdsFocusable(element as Element)) return;
        hasWarned = true;
        warn(
          `tree: the extras of row "${key}" hold a focusable element, ` +
            'which a treeitem cannot contain. Keep badges, counts and icons ' +
            'there.',
        );
      });
      ctx.effect(() => {
        if (props.isCheckable() && props.selectionMode() !== 'none') {
          warn(
            'tree: selectionMode is ignored while isCheckable makes the rows ' +
              'checkboxes.',
          );
        }
      });
      // A tree needs a name (Props).
      ctx.effect(() => {
        const check = () => {
          const root = rootElement();
          if (
            !root ||
            root.hasAttribute('aria-label') ||
            root.getAttribute('aria-labelledby')
          ) {
            return;
          }
          warn(
            'tree: the tree has no name. Give it labelledBy or an aria-label.',
          );
        };
        const doc = (ctx.env.document ?? globalThis.document) as
          Document | undefined;
        if (doc?.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', check, { once: true });
          return () => doc.removeEventListener('DOMContentLoaded', check);
        }
        const timer = setTimeout(check);
        return () => clearTimeout(timer);
      });
    }

    /** A row an agent names, refused when a person couldn't use it. */
    const usableRow = (key: string, what: string) => {
      const node = dataOf().get(key);
      const name = node?.textValue || key;
      if (!node) throw new Error(`The tree has no row "${name}".`);
      if (isLink(key)) {
        throw new Error(`"${name}" is a link, which is never ${what}.`);
      }
      if (!isEnabled(key)) throw new Error(`"${name}" is disabled.`);
    };

    return {
      isDisabled,
      /** The tree as it shows: the draft while a row moves. */
      tree: rowsOf,
      /** The items' tree. */
      data: dataOf,
      rows,
      isExpanded,
      isLink,
      hrefOf: (key: string) => hrefs().get(key),
      hasCheckbox,
      /** Rows are checkboxes: the agent reports `checked` only then. */
      hasCheckboxes: () => props.isCheckable(),
      checkStateOf,
      selected,
      isSelecting,
      isMultiple,
      isEnabled,
      isLoading: (key: string) => props.loadingKeys().includes(key),
      roving,
      hoveredKey: () => hoveredKey.get(),
      pressedKey: press.pressedKey,
      togglePressedKey: togglePress.pressedKey,
      checkboxPressedKey: checkboxPress.pressedKey,
      isFocusVisible: focusWithin.isFocusVisible,
      hasEmpty: () => hasEmpty.get(),
      virtual,
      reorder,
      base: () => ctx.ids.root,
      itemHandlers,
      toggleHandlers,
      checkboxHandlers: (key: string) => checkboxPress.handlers(key),
      isRendered: (part: string, key: string) =>
        ctx.itemElement(part, key) !== null,
      /**
       * Row extras describe their row while rendered, unless the consumer
       * hid them: a reference reads hidden content (accname, step 2A).
       */
      isDescribedByExtras(key: string) {
        const extras = ctx.itemElement('itemExtras', key) as Element | null;
        return extras !== null && extras.getAttribute('aria-hidden') !== 'true';
      },
      /**
       * Runs a row as a press does, with no event (Pressing a row): refused
       * for a link or a disabled row.
       */
      activate: (key: string): boolean => activate(key),
      /**
       * Opens the branch `key` and every closed ancestor; for a leaf, its
       * ancestors only (Actions).
       */
      expand(key: string): boolean {
        const node = dataOf().get(key);
        if (!node) return false;
        return open(
          [
            ...dataOf().ancestors(key).reverse(),
            ...(node.isBranch ? [key] : []),
          ],
          changeOf('action'),
        );
      },
      /** Closes the branch `key`; the branches under it keep their state. */
      collapse: (key: string): boolean => close([key], changeOf('action')),
      /** Opens every branch whose children are loaded. */
      expandAll(): boolean {
        const collection = dataOf();
        return open(
          collection
            .branches()
            .filter((key) => collection.get(key)!.children.length > 0),
          changeOf('action'),
        );
      },
      /** Closes every branch. */
      collapseAll: (): boolean => setExpandedKeys([], changeOf('action')),
      /** The open branches an agent asks for, replacing the others. */
      setExpanded: (keys: readonly string[]): boolean =>
        setExpandedKeys(keys, changeOf('action')),
      /** Selects the rows an agent names, as a press can (Agent bridge). */
      setValue(keys: readonly string[]): void {
        if (!isSelecting()) throw new Error('The tree selects no rows.');
        for (const key of keys) usableRow(key, 'selected');
        const next = isMultiple() ? keys : keys.slice(0, 1);
        if (!isSame(next, value())) {
          props.value.set(next, changeOf('action'));
        }
      },
      /**
       * Checks exactly the rows an agent names and the rows under them,
       * cascading as a press does; rows that can't change keep their state
       * (Agent bridge).
       */
      setChecked(keys: readonly string[]): void {
        if (!props.isCheckable())
          throw new Error('The tree has no checkboxes.');
        for (const key of keys) {
          usableRow(key, 'checked');
          if (!checkboxes().has(key)) {
            throw new Error(
              `"${dataOf().get(key)!.textValue}" has no checkbox.`,
            );
          }
        }
        const collection = dataOf();
        const options = checkOptions();
        const isUsable = (key: string) =>
          isEnabled(key) && checkboxes().has(key);
        let next: readonly string[] = value();
        if (options.strategy === 'independent') {
          next = [
            ...next.filter((key) => !collection.get(key) || !isUsable(key)),
            ...keys,
          ];
        } else {
          const asked = new Set(
            keys.flatMap((key) => [key, ...collection.descendants(key)]),
          );
          const stateOf = (key: string) =>
            treeCheckStates(collection, next, options)(key);
          // The usable leaves outside what is asked for go, then each row
          // asked for checks as a press does.
          for (const node of collection.nodes) {
            if (node.children.length > 0 || asked.has(node.key)) continue;
            if (isUsable(node.key) && stateOf(node.key) === 'checked') {
              next = toggleTreeChecked(collection, next, node.key, options);
            }
          }
          for (const key of keys) {
            if (stateOf(key) !== 'checked') {
              next = toggleTreeChecked(collection, next, key, options);
            }
          }
        }
        setChecked(next, changeOf('action'));
      },
    };
  },
  expose({ props, api }) {
    return {
      value: keysOf(props.value.get()),
      expandedKeys: keysOf(props.expandedKeys.get()),
      visibleKeys: api.rows().keys,
      focusedKey:
        api.roving.focusedKey() ??
        (api.isDisabled() ? null : api.roving.tabStop()),
      isEmpty: api.tree().nodes.length === 0,
      isDisabled: api.isDisabled(),
      isVirtualized: api.virtual.isOn(),
      renderedKeys: api.virtual.renderedKeys(),
    };
  },
  connect({ props, ids, api }) {
    const isEmpty = api.tree().nodes.length === 0;
    const isDisabled = api.isDisabled();
    const isMultiple = api.isMultiple() || props.isCheckable();
    const rootProps = api.roving.rootProps();
    const isVirtualized = api.virtual.isOn();
    const root: DomPartProps = {
      attrs: {
        id: ids.root,
        role: 'tree',
        'aria-multiselectable': isMultiple ? 'true' : undefined,
        'aria-labelledby': props.labelledBy(),
        'aria-describedby': isEmpty && api.hasEmpty() ? ids.empty : undefined,
        'aria-disabled': isDisabled ? 'true' : undefined,
        // Focus sits on a row; with none, the tree takes it (Focus). A
        // disabled tree takes none.
        tabindex: isDisabled ? undefined : rootProps.attrs.tabindex,
        'data-multiple': flag(isMultiple),
        'data-empty': flag(isEmpty),
        'data-disabled': flag(isDisabled),
        'data-focus-visible': flag(api.isFocusVisible()),
        'data-virtualized': flag(isVirtualized),
      },
      style: api.virtual.listStyle(),
      on: rootProps.on ?? {},
    };
    return {
      root: root as PartProps,
      // Only while virtualized: a box that scrolls and holds nothing
      // focusable is a tab stop in Chromium and Firefox.
      scroller: {
        attrs: {
          tabindex: isVirtualized ? '-1' : undefined,
          'data-virtualized': flag(isVirtualized),
        },
        style: api.virtual.scrollerStyle(),
      },
      empty: {
        attrs: {
          id: ids.empty,
          hidden: flag(!isEmpty),
          'data-disabled': flag(isDisabled),
        },
      },
    };
  },
  connectItem({ props, api }, part, key) {
    const base = api.base();
    const node = api.tree().get(key);
    if (!node) {
      // A row the data no longer holds shows nothing until it goes.
      return part === 'item'
        ? {
            attrs: {
              role: 'treeitem',
              id: itemId(base, part, key),
              hidden: '',
            },
          }
        : { attrs: {} };
    }
    const isTreeDisabled = api.isDisabled();
    const isDisabled = isTreeDisabled || node.isDisabled;
    const isLink = api.isLink(key);
    const isOpen = node.isBranch && api.isExpanded(key);
    const checkState = api.checkStateOf(key);
    const isSelectable = api.isSelecting() && !isLink;
    const isSelected =
      checkState === undefined
        ? isSelectable && api.selected().has(key)
        : checkState === 'checked';
    const isCurrent = props.currentKey() === key;
    const isLoading = api.isLoading(key);
    // The row's state on every item part (Styling tokens).
    const tokens = {
      'data-branch': flag(node.isBranch),
      'data-expanded': flag(isOpen),
      'data-selected': flag(isSelected),
      'data-indeterminate': flag(checkState === 'mixed'),
      'data-checkable': flag(checkState !== undefined),
      'data-disabled': flag(isDisabled),
      'data-link': flag(isLink),
      'data-current': flag(isCurrent),
      'data-loading': flag(isLoading),
    };
    switch (part) {
      case 'itemLabel':
      case 'itemDescription':
      case 'itemExtras':
        return { attrs: { id: itemId(base, part, key), ...tokens } };
      case 'itemToggle':
        return {
          attrs: {
            'aria-hidden': 'true',
            ...tokens,
            'data-pressed': flag(api.togglePressedKey() === key),
          },
          on: api.toggleHandlers(key),
        } as PartProps;
      case 'itemCheckbox':
        return {
          attrs: {
            'aria-hidden': 'true',
            ...tokens,
            'data-pressed': flag(api.checkboxPressedKey() === key),
          },
          on: api.checkboxHandlers(key),
        } as PartProps;
    }
    const roving = api.roving.itemProps(key);
    const isFocused = api.roving.focusedKey() === key;
    const result: DomPartProps = {
      attrs: {
        role: 'treeitem',
        id: itemId(base, 'item', key),
        ...roving.attrs,
        // A disabled tree has no tab stop (States).
        tabindex: isTreeDisabled ? undefined : roving.attrs.tabindex,
        'aria-level': String(node.level),
        'aria-posinset': String(node.posInSet),
        'aria-setsize': String(node.setSize),
        'aria-expanded': node.isBranch ? String(isOpen) : undefined,
        'aria-selected':
          checkState === undefined && isSelectable
            ? String(isSelected)
            : undefined,
        'aria-checked':
          checkState === undefined
            ? undefined
            : checkState === 'mixed'
              ? 'mixed'
              : String(checkState === 'checked'),
        'aria-disabled': isDisabled ? 'true' : undefined,
        'aria-current': isCurrent ? 'page' : undefined,
        'aria-busy': isLoading ? 'true' : undefined,
        'aria-labelledby': api.isRendered('itemLabel', key)
          ? itemId(base, 'itemLabel', key)
          : undefined,
        'aria-describedby': references(
          api.isRendered('itemDescription', key)
            ? itemId(base, 'itemDescription', key)
            : undefined,
          api.isDescribedByExtras(key)
            ? itemId(base, 'itemExtras', key)
            : undefined,
        ),
        hidden: flag(api.rows().get(key) === undefined),
        // Only a link's: a disabled link has none, so nothing opens it.
        ...(isLink ? { href: isDisabled ? undefined : api.hrefOf(key) } : {}),
        ...tokens,
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isFocusVisible()),
        'data-hovered': flag(!isDisabled && api.hoveredKey() === key),
        'data-pressed': flag(api.pressedKey() === key),
        'data-moving': flag(api.reorder.isMoving(key)),
        'data-dragging': flag(api.reorder.isDragging(key)),
      },
      style: {
        '--tree-level': String(node.level),
        ...api.virtual.itemStyle(key),
      },
      on: api.itemHandlers(key),
    };
    return result as PartProps;
  },
  // The agent bridge's tree (Agent bridge, Resolved questions 14): UI SDK's
  // kind, state and actions, and every row as an item.
  agent: {
    kind: 'tree',
    state: {
      expanded: (state) => state.expandedKeys,
      value: (state, api) =>
        api.isSelecting()
          ? listValue(state.value, api.isMultiple())
          : undefined,
      multiple: (_state, api) =>
        api.isSelecting() ? api.isMultiple() : undefined,
      checked: (state, api) => (api.hasCheckboxes() ? state.value : undefined),
    },
    actions: {
      setExpanded: {
        args: ['items'],
        run: (api, [keys]) => api.setExpanded(toKeys(keys)),
      },
      expand: {
        args: ['item'],
        run: (api, [keys]) => api.expand(toKeys(keys)[0] ?? ''),
      },
      collapse: {
        args: ['item'],
        run: (api, [keys]) => api.collapse(toKeys(keys)[0] ?? ''),
      },
      expandAll: { run: (api) => api.expandAll() },
      collapseAll: { run: (api) => api.collapseAll() },
      setValue: {
        args: ['item'],
        run: (api, [keys]) => api.setValue(toKeys(keys)),
      },
      setChecked: {
        args: ['items'],
        run: (api, [keys]) => api.setChecked(toKeys(keys)),
      },
    },
    items: (api) =>
      api.data().nodes.map((node) => ({
        value: node.key,
        label: node.textValue || node.key,
      })),
    isClosed: true,
  },
});
