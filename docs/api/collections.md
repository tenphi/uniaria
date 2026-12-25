---
title: Collections
description: '@uniaria/core/collections and @uniaria/core/virtual.'
---

Lists in UniAria are data: an array of items plus functions that read each
item's key, text and disabled state. Listbox, Select and Combobox build on
the two entries on this page, and so can your own definitions.

- [`@uniaria/core/collections`](#list-collections) turns items into a list
  with the lookups keyboard navigation and selection need, and implements
  [trees](#trees), [selection](#selection), [arrow keys](#arrow-keys) and
  [typeahead](#typeahead). It has no DOM code, so it runs anywhere.
- [`@uniaria/core/virtual`](#virtualization) is the engine a virtualized list
  takes. Only lists that virtualize import it.

For using collections in components (items, keys, sections, disabled keys),
see [Collections](../guide/collections.md) and
[Listbox](../components/listbox.mdx).

## List collections

```ts
createListCollection<Item>(
  items: readonly Item[],
  accessors?: Partial<ListAccessors<Item>>,
  disabledKeys?: Iterable<string>,
): ListCollection<Item>
```

Flattens items once into options in display order. An item with children is a
section: its children are options, and a section is never an option itself.
Sections don't nest. Keys map to indexes, so moving from a key costs only the
disabled options it skips, never a search.

Items in the default shape, `DefaultItem`, need no accessors:

```ts
import { createListCollection } from '@uniaria/core/collections';

const fruit = createListCollection([
  { key: 'apple', textValue: 'Apple' },
  {
    key: 'citrus',
    textValue: 'Citrus',
    items: [
      { key: 'lemon', textValue: 'Lemon', isDisabled: true },
      { key: 'lime', textValue: 'Lime' },
    ],
  },
]);

fruit.keys; // ['apple', 'lemon', 'lime']
fruit.next('apple'); // 'lime': lemon is disabled
fruit.get('lime')?.section; // 'citrus'
```

Items of another shape name the accessors that differ, and the rest read
the default shape; without `getKey`, TypeScript asks for a `key` on each
item. The same collection from items of their own shape:

```ts
interface Fruit {
  id: string;
  name: string;
  isSoldOut?: boolean;
  children?: Fruit[];
}

const fruit = createListCollection<Fruit>(
  [
    { id: 'apple', name: 'Apple' },
    {
      id: 'citrus',
      name: 'Citrus',
      children: [
        { id: 'lemon', name: 'Lemon', isSoldOut: true },
        { id: 'lime', name: 'Lime' },
      ],
    },
  ],
  {
    getKey: (item) => item.id,
    getTextValue: (item) => item.name,
    isDisabled: (item) => item.isSoldOut === true,
    getChildren: (item) => item.children,
  },
);
```

### Accessors

| Accessor             | Description                                                                         | Default                     |
| -------------------- | ----------------------------------------------------------------------------------- | --------------------------- |
| `getKey(item)`       | The item's key, a string unique in the collection.                                  | `item.key`                  |
| `getTextValue(item)` | Its plain text: typeahead matches it, and Select and Combobox show it as the value. | `item.textValue`, else `''` |
| `isDisabled(item)`   | Whether the option can't be focused or selected.                                    | `item.isDisabled === true`  |
| `getChildren(item)`  | A section's items, or `undefined` for an option.                                    | `item.items`                |

The defaults read `DefaultItem`, `{ key, textValue?, isDisabled?, items? }`:
the shape the collection components (Listbox, Select, Combobox, Menu, Tabs)
read when you pass them no accessors, and the one a custom element's `items`
adopts from its markup, `{ key, textValue }` per item part.
`defaultAccessors` holds them.

`disabledKeys` disables options by key on top of `isDisabled`. A key that
appears twice keeps its first item; the rest are dropped and listed in
`duplicates`.

### ListCollection

| Member                       | Description                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `options`                    | Every option in display order, sections flattened: `{ key, textValue, isDisabled, item, index, section }`.                      |
| `sections`                   | Every section: `{ key, item, keys }`, `keys` being its options' keys in order.                                                  |
| `keys`                       | Every option key in display order.                                                                                              |
| `duplicates`                 | Keys that appeared more than once.                                                                                              |
| `get(key)`, `section(key)`   | An option or a section by key, or `undefined`.                                                                                  |
| `isEnabled(key)`             | The option exists and isn't disabled.                                                                                           |
| `first()`, `last()`          | The first or last enabled option, or `null`.                                                                                    |
| `next(key, isWrapping?)`     | The enabled option after `key`: `null` past the last, or the first with `isWrapping`. From `null` or an unknown key, the first. |
| `previous(key, isWrapping?)` | The enabled option before `key`, the same way.                                                                                  |
| `range(a, b)`                | The enabled options from `a` to `b`, both included, in display order, for Shift-selection.                                      |
| `enabledKeys()`              | Every enabled option, in display order.                                                                                         |

## Trees

```ts
createTreeCollection<Item>(items, accessors, disabledKeys?): TreeCollection<Item>
treeKeyAction(tree, from, event, { rows, isExpanded, isRtl? }): TreeKeyAction | null | undefined
treeCheckStates(tree, value, strategy? | { strategy?, checkable? }): (key: string) => TreeCheckState
toggleTreeChecked(tree, value, key, strategy? | { strategy?, checkable? }): string[]
```

A tree collection holds items with children, for a tree, a tree select or
nested navigation, as the WAI-ARIA Authoring Practices'
[tree view](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/) describes.
Its accessors are a list's, all optional with the same defaults, but
`getChildren(item)` returns a branch's children at any depth: by default
`item.items`. An empty array is a branch whose children aren't loaded yet: it
opens like any other, and you load its children then.

`TreeCollection` has:

| Member                  | Description                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nodes`                 | Every node, depth first, parents before their children.                                                                                                                                              |
| `roots`                 | The roots' keys.                                                                                                                                                                                     |
| `get(key)`              | A node: `key`, `item`, `textValue`, `isDisabled`, `parent`, `children`, `isBranch`, and `level`, `posInSet` and `setSize`, counted from 1 as `aria-level`, `aria-posinset` and `aria-setsize` count. |
| `ancestors(key)`        | The keys from the parent up to the root.                                                                                                                                                             |
| `descendants(key)`      | Every key under a node, depth first.                                                                                                                                                                 |
| `branches()`            | Every branch's key: what "expand all" opens.                                                                                                                                                         |
| `visible(expandedKeys)` | The rows on screen, as a [`ListCollection`](#listcollection) whose items are the nodes: the roots, and the children of each open branch whose ancestors are open too.                                |
| `duplicates`            | Keys that appear more than once; all but the first are dropped.                                                                                                                                      |

Because the rows are a list collection, roving focus, selection and
typeahead work on a tree unchanged. A virtualized
[Tree](../components/tree.mdx#virtualization) keeps the focused row
rendered while it scrolls out of view, as Listbox does, since roving focus
moves DOM focus. `treeKeyAction()` is the
tree's keys, as the `move` of
[`createRovingFocus`](./dom.md#createrovingfocus):

| Key          | Does                                                            |
| ------------ | --------------------------------------------------------------- |
| Down and Up  | Focuses the next or previous row.                               |
| Home and End | Focuses the first or last row.                                  |
| Right        | Opens a closed branch; on an open one, focuses its first child. |
| Left         | Closes an open branch; on any other row, focuses the parent.    |
| `*`          | Opens every closed branch among the row's siblings.             |
| Enter        | With `shouldToggleOnEnter`: opens or closes a branch.           |

It returns `{ type: 'focus', key }`, `{ type: 'expand', keys }` or
`{ type: 'collapse', key }`; `null` when the key has nothing to do (Up on
the first row), and `undefined` for a key that isn't the tree's (Enter,
Space, letters, and the modifiers [`navigationIntent`](#modifiers) leaves
to the page). Shift and Ctrl (Alt on Apple devices) act as the plain key
does, so a tree that selects can extend its selection or move focus alone;
pass `isApple` so Alt does that on a Mac. Disabled rows are skipped and `*`
leaves disabled branches closed, unless you pass
`isFocusableWhenDisabled: true` as roving focus's option of the same name.
Pass `shouldToggleOnEnter: true` for a tree whose rows have no action of
their own, so Enter opens and closes branches; Enter on a leaf, or with a
modifier, stays yours. For Page Up and Page Down, give roving focus
`allowsPageKeys`: the tree leaves them to it.
Right to left, Left and Right swap.

```ts
import { createTreeCollection, treeKeyAction } from '@uniaria/core/collections';
import { createRovingFocus, isRtl, partElement } from '@uniaria/core/dom';

const tree = ctx.memo(
  () => [ctx.props.items()] as const,
  (items) => createTreeCollection(items),
);
const expanded = ctx.state<ReadonlySet<string>>(new Set());
const rows = ctx.memo(
  () => [tree(), expanded.get()] as const,
  (files, open) => files.visible(open),
);
const setExpanded = (key: string, isOpen: boolean) => {
  const next = new Set(expanded.get());
  if (isOpen) next.add(key);
  else next.delete(key);
  expanded.set(next);
};

const roving = createRovingFocus(ctx, {
  collection: rows,
  part: 'item',
  axis: () => 'vertical',
  move(key, event) {
    const action = treeKeyAction(tree(), key, event, {
      rows: rows(),
      isExpanded: (each) => expanded.get().has(each),
      isRtl: isRtl(partElement(ctx, 'root')),
    });
    if (action?.type === 'focus') return action.key;
    if (action?.type === 'expand') {
      for (const each of action.keys) setExpanded(each, true);
    }
    if (action?.type === 'collapse') setExpanded(action.key, false);
    // Handled without moving, or not the tree's key.
    return action === undefined ? undefined : key;
  },
  // A branch that closes around the focused row takes focus; a row that is
  // deleted passes it on as usual.
  fallback(lost) {
    const branch = tree()
      .ancestors(lost.key)
      .find((each) => rows().isEnabled(each));
    return branch
      ? (ctx.itemElement('item', branch) as HTMLElement | null)
      : undefined;
  },
});
```

Render the rows, give the root `role="tree"` and each row `role="treeitem"`
with `aria-level`, `aria-posinset`, `aria-setsize` from its node and, on a
branch, `aria-expanded`. Have the rows written again when `expanded` changes,
with `ctx.watchItems(expanded)`, since rows appear and disappear.

### Checkboxes

`treeCheckStates(tree, value, options)` gives each node's checkbox for a
checked value: `'checked'`, `'unchecked'` or `'mixed'` (`aria-checked` and
a checkbox's `isIndeterminate`). `toggleTreeChecked(tree, value, key,
options)` returns the value after a node's checkbox is pressed: a branch
checks every leaf under it that can change, unless they are all checked
already, then unchecks them. Keys the tree doesn't hold, such as rows under
a branch whose children aren't loaded now, stay in the value. `options` is
a `strategy` (below), or `{ strategy, checkable }`; pass both functions the
same.

A disabled node can't change, and neither can one `checkable(key)` returns
`false` for, such as a row with no checkbox or a locked one in a tree
whose rows stay enabled. Pressing it returns the value as it was, but
cascades look through it:

- Checking its parent still checks the rows under it that can change.
- A branch is checked when every leaf under it that can change is, so an
  unchecked locked leaf doesn't leave it mixed forever. A branch with no
  leaf that can change follows all its leaves.
- A row under a disabled branch can still be checked on its own.

| `strategy`       | What the value holds                                                         |
| ---------------- | ---------------------------------------------------------------------------- |
| `leaf` (default) | The checked leaves. A branch is checked when every leaf under it is.         |
| `trunk`          | The outermost fully checked nodes, so a checked folder stands for all of it. |
| `branch`         | Every fully checked node, branches and leaves.                               |
| `independent`    | Each node on its own: no cascade, never mixed.                               |

The first three read a value alike: a branch in it stands for every leaf
under it that can change, so a value written for another strategy, or
checked before a branch's children loaded, reads the same. A checked leaf
that can't change is listed on its own, so `trunk` writes it beside its
folder. A branch with no children counts as a leaf.

## Selection

```ts
import { createSelection } from '@uniaria/core/collections';
```

`createSelection(options)` is the selection model Listbox runs on: what a
press, Enter or Space on an item does, ranges from an anchor with Shift, and
select-all. It owns no value: it reads `value()` and asks `setValue()`, so
the value stays your bindable, controlled or not.

```ts
const selection = createSelection<ChangeOptions>({
  collection,
  isMultiple: () => props.selectionMode() === 'multiple',
  value: () => props.value.get(),
  setValue: (next, change) => props.value.set(next, change),
  isReadOnly: props.isReadOnly,
  isDisabled: props.isDisabled,
});

selection.toggle('bold', changeOf('option', event)); // true: it acted
selection.extendTo('strike', focusedKey, changeOf('navigation', event));
selection.selectAll(changeOf('navigation', event));
```

| Member                            | Description                                                                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toggle(key, change?)`            | Single mode selects `key`; multiple mode toggles it, a new key last. Returns whether it acted: `false` for a disabled item or while read-only or disabled.                                              |
| `extendTo(target, from, change?)` | Multiple mode: selects from the anchor to `target`, replacing the range last made from the same anchor; `from`, the item focused before, is the anchor when there is none yet. Disabled items stay out. |
| `selectAll(change?)`              | Multiple mode: adds every enabled item.                                                                                                                                                                 |
| `isSelected(key)`                 | Whether `key` is in `value()`.                                                                                                                                                                          |

`setValue()` is called only when the keys differ, with the `change` you
passed, so a bindable reports it with its details (see
[State](../guide/state.md#why-a-value-changed)). For a toggle group built
on it, see
[A composite of items](../guide/custom-components.md#a-composite-of-items).

## Arrow keys

```ts
import { arrowDirection } from '@uniaria/core/collections';

arrowDirection('ArrowRight', { axis: 'horizontal', isRtl: true }); // -1
```

`arrowDirection(key, { axis, isRtl })` is `1` for an arrow that moves
forward, `-1` backward, and `null` for any other key. `axis` is `vertical`
(Up and Down), `horizontal` (Left and Right) or `both`, as a radio group
takes all four; right to left, Left and Right swap. Listbox, RadioGroup and
[`createRovingFocus`](./dom.md#createrovingfocus) share it. To build a
toolbar or a tab list on them, see
[A composite of items](../guide/custom-components.md#a-composite-of-items).

### Modifiers

```ts
import { navigationIntent } from '@uniaria/core/collections';

navigationIntent(event, { isApple: false });
// Shift+ArrowDown: { isExtending: true, isFocusOnly: false }
// Ctrl+ArrowDown:  { isExtending: false, isFocusOnly: true }
// Alt+ArrowLeft:   undefined, the browser's Back
```

`navigationIntent(input, { isApple })` says what the modifiers held with an
arrow, Home, End or a Page key ask of a collection that selects, as React
Aria's collections read them:

| Held                           | Asks                                                 |
| ------------------------------ | ---------------------------------------------------- |
| Shift                          | `isExtending`: extend the selection to the new item. |
| Ctrl, or Alt on Apple devices  | `isFocusOnly`: move focus and leave the selection.   |
| Both                           | Both: extend from where focus moved alone.           |
| Ctrl or Meta with Home and End | Neither: go to a grid's corners and select there.    |

It returns `undefined` for the combinations the page keeps: Alt off Apple
devices (Alt with Left and Right is Back and Forward), Meta with an arrow or
a Page key (Back or scrolling on a Mac, the Windows key elsewhere), Ctrl
with an arrow on a Mac (switching desktops), and Ctrl with a Page key
(switching browser tabs, or moving them with Shift). `gridMove`, `treeKeyAction`,
roving focus and `spatialMove` take the keys it accepts and leave the rest
alone. In the DOM, [`navigationIntentOf(event)`](./dom.md#createrovingfocus)
reads `isApple` from the event's window.

## Grids

```ts
gridMove(layout: GridLayout, from: string, input: GridKeyInput, options?): string | undefined
nearestInDirection(from: SpatialRect, candidates, direction): Key | undefined
```

`gridMove()` is the cell a key moves focus to in a grid of rows and columns,
such as a calendar, swatches or a grid of cards, as the WAI-ARIA Authoring
Practices' grid pattern describes. Pass it as the `move` of
[`createRovingFocus`](./dom.md#grids-and-places-on-screen), which keeps the
grid's one tab stop.

| `layout` / `options` | Description                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `keys`               | Every cell's key, row by row in reading order. The last row may be shorter.                   |
| `columns`            | Cells to a row.                                                                               |
| `isDisabled?(key)`   | Cells focus skips.                                                                            |
| `isRtl?`             | Right to left: Left and Right swap.                                                           |
| `pageRows?`          | Rows Page Up and Page Down move. Without it they are left alone, for a calendar's own months. |
| `shouldWrapRows?`    | Left and Right go on to the previous or next row at a row's end, as a calendar's days do.     |
| `isApple?`           | An Apple device: Alt moves focus alone, and Ctrl and Meta with an arrow are the system's.     |

| Key                            | Moves to                                        |
| ------------------------------ | ----------------------------------------------- |
| Left and Right                 | The previous or next cell in the row.           |
| Up and Down                    | The cell above or below, in the same column.    |
| Home and End                   | The first or last cell in the row.              |
| Ctrl or Meta with Home and End | The first or last cell in the grid.             |
| Page Up and Page Down          | `pageRows` rows up or down, in the same column. |

- **Disabled cells** are skipped in the direction of the move.
- **At an edge** it returns `from`: the key is still handled, so it doesn't
  scroll the page, and focus stays. Only Left and Right with
  `shouldWrapRows` go on to another row.
- **Shift and Ctrl** (Alt on Apple devices) move as the plain key does, so a
  grid that selects can extend its selection or move focus alone: read
  which with [`navigationIntent`](#modifiers).
- **Other keys** return `undefined`: a letter, and the modifiers
  `navigationIntent` leaves to the page.
- It reads only `key` and the modifier flags, so a DOM `KeyboardEvent` fits
  as is.

`nearestInDirection(from, candidates, direction)` is the key of the box
nearest `from` in a direction (`'up'`, `'down'`, `'left'` or `'right'`), for
layouts with no fixed columns. A box straight ahead beats a closer one off
to the side. `arrowSpatialDirection(key)` turns an arrow key into a
direction. [`spatialMove`](./dom.md#grids-and-places-on-screen) wraps both
for roving focus, measuring the items on screen.

## Pagination

```ts
import { paginationRange } from '@uniaria/core/collections';

paginationRange({ page: 5, pageCount: 10 });
// [1, 'gap-start', 4, 5, 6, 'gap-end', 10]
```

`paginationRange()` is the page numbers to show, and where the gaps go. See
[Pagination](../components/pagination.mdx) for its options, and for what to
render from it.

## Reordering

```ts
moveKeys(order, keys, index): readonly Key[]
dropIndex(middles: number[], position: number, { isReversed? }): number
gridDropIndex(rects: ReorderRect[], point: { x, y }, { isReversed? }): number
```

The math for moving items to a new place, with a drag or a key, apart from
the DOM. [`createReorder`](./dom.md#createreorder) uses it for a whole
sortable list; reach for these when you build your own on
[`createDrag`](./dom.md#createdrag).

An index counts the items that stay, not the ones moving, so the same index
means the same place whichever items are dragged.

- `moveKeys(order, keys, index)` is the order with `keys` moved, as one
  block in the order they have, to `index` among the others (clamped). It
  returns the same array when they are there already, so a store compares
  it by identity.
- `dropIndex(middles, position)` is where a dragged item goes in a row or a
  column: after every other item whose middle the pointer has passed.
  `middles` are those items' centers along the axis, in order. Pass
  `isReversed` for a row read right to left, or a list you show in reverse
  (`column-reverse`, `row-reverse`).
- `gridDropIndex(rects, point)` is the same for a grid that wraps in rows:
  after every item on a row above the pointer, and each item on its row
  whose middle it has passed. `rects` are the other items' boxes (a
  `DOMRect` fits). A row reaches from its highest item to its lowest, so in
  a row of items of different heights the pointer below a short one is
  still on its row. `isReversed` runs each row right to left; the rows
  still run top to bottom.

```ts
// In onDrag: where the dragged card goes among the others.
const others = order.filter((key) => key !== dragged);
const rects = others.map((key) => cardOf(key).getBoundingClientRect());
const index = gridDropIndex(rects, { x: detail.x, y: detail.y });
const next = moveKeys(order, [dragged], index);
```

### Reordering a tree

```ts
subtreeEnd(rows: TreeRow[], index: number): number
treeRowPlace(rows: TreeRow[], index: number): TreeRowPlace
treeLevelRange(above?: TreeRow, below?: TreeRow, maxLevel?): { min, max }
moveTreeRows(rows: TreeRow[], key, before: Key | null, level): readonly TreeRow[]
placeTreeRows(rows: TreeRow[], key, before: Key | null, level, maxLevel?): readonly TreeRow[]
```

The same for a tree, as a flat list of rows in reading order, each
`{ key, level }` with levels from 1. An item and the rows under it are one
block. [`createTreeReorder`](./dom.md#createtreereorder) uses them.

- `subtreeEnd(rows, index)` is the index past the last row under
  `rows[index]`.
- `treeRowPlace(rows, index)` is where a row sits: `{ parent, index }`, its
  parent's key (`null` at the top level) and its place among its siblings,
  from 0.
- `treeLevelRange(above, below)` is the levels a block can take between two
  rows without changing anyone else's parent: no deeper than a child of the
  row above, and no shallower than the row below, which would otherwise
  become its child. With `maxLevel`, `min` can pass `max`: nothing fits
  there.
- `moveTreeRows(rows, key, before, level)` is the rows with the block at
  `key` moved before the row `before` (`null`: the end) at `level`, the
  rows under it keeping their levels relative to it. It returns the same
  array when nothing moves or a key is missing.
- `placeTreeRows(rows, key, before, level, maxLevel?)` is `moveTreeRows`
  with the level held where the block fits there, its deepest row within
  `maxLevel`. It returns the same array when nothing fits.

```ts
// "Indent": under the row above, as its last child.
const index = rows.findIndex((row) => row.key === key);
const next = placeTreeRows(
  rows,
  key,
  rows[subtreeEnd(rows, index)]?.key ?? null,
  rows[index].level + 1,
);
```

## Spans

```ts
spanValueOnGrid(value: number, range, round?): number
fitSpan(span: Span, keep: 'start' | 'end' | 'size', range: SpanRange): Span
isSpanFree(spans: Span[], span: Span): boolean
stackSpans(spans: Span[]): Map<string, { lane, lanes }>
```

The math for spans on tracks, apart from the DOM: events in a calendar's
days, bars in a Gantt chart's rows. A span is `{ id, track, start, end }`
in the tracks' own units, like minutes from midnight, and a `SpanRange` is
`{ min, max, step, minSize?, maxSize? }`.
[`createSpans`](./dom.md#createspans) uses them for drawing, moving and
resizing; reach for them to lay out spans yourself.

- `spanValueOnGrid(value, range, round?)` is `value` on the `step` grid,
  counted from `min`, and inside the range. `round` picks the line:
  `Math.floor` for the one before, `Math.ceil` for the one after.
- `fitSpan(span, keep, range)` holds a span inside the range and its size
  limits: `keep: 'start'` moves its end, `'end'` its start, and `'size'`
  slides it whole, as a move does, resized to the limits first. The kept
  edge moves too when the shortest span from it would leave the range. A
  span is never shorter than a step, nor longer than the range.
- `isSpanFree(spans, span)` is whether `span` overlaps no other span on its
  track. Spans that only touch don't overlap.
- `stackSpans(spans)` is each span's lane by id: spans that overlap, at
  once or through others, share a lane count, and each takes the first
  lane free at its start, so overlapping events share their day's width.

```ts
// An event's place in its day, for a server-rendered calendar.
const lanes = stackSpans(events);
const { lane, lanes: count } = lanes.get(event.id);
const style = `top: ${(event.start / 1440) * 100}%; left: ${(lane / count) * 100}%; width: ${100 / count}%`;
```

## Cell ranges

```ts
cellRange(layout: GridLayout, anchor: string, end: string): CellRange | null
cellRangeChanges(before: CellRange | null, after: CellRange | null): string[]
cellsToText(rows: string[][]): string
textToCells(text: string): string[][]
```

A rectangle of cells, as a spreadsheet selects them, in a grid laid out as
[`gridMove`](#grids) reads it (`keys` row by row, and `columns`).
[`createCellRange`](./dom.md#createcellrange) builds the keyboard and
pointer selection on these; use them directly for your own.

`cellRange(layout, anchor, end)` is the range from the cell it started at to
the cell it reaches, either way round, or `null` when the layout lacks one
of them. It has:

- `top`, `left`, `bottom` and `right`: its rows and columns, from 0.
- `keys`: every key inside, row by row.
- `includes(key)`: whether a key is inside, for `aria-selected`.
- `edges(key)`: the sides a cell inside sits on, such as `'top left'`, to
  outline the range with `[data-range-edge~="top"]`. Beside the missing
  cells of a short last row, the range ends too: a cell with none below it
  has `bottom`, and the row's last cell has `right`.

`cellRangeChanges(before, after)` is the cells whose state differs between
two ranges: those that joined or left, and those whose edges moved. Return
them from the `keys` of `ctx.watchItems()`, so a range that grows by a row
rewrites that row and its old edge, not every cell.

`cellsToText(rows)` writes cells as spreadsheets copy them: tabs between
cells, newlines between rows, and quotes around a cell holding a tab, a
newline or a quote. `textToCells(text)` reads them back, including what
Excel, Numbers and Google Sheets put on the clipboard.

```ts
// Shift with an arrow key grows the range from the anchor.
const next = gridMove(layout, range.end, {
  key: event.key,
  ctrlKey: event.ctrlKey,
  metaKey: event.metaKey,
  altKey: false,
  shiftKey: false,
});
if (next !== undefined) setRange(cellRange(layout, range.anchor, next));

// Copy: the range's cells as text.
const width = range.right - range.left + 1;
const rows = [];
for (let index = 0; index < range.keys.length; index += width) {
  rows.push(range.keys.slice(index, index + width).map(textOf));
}
event.clipboardData.setData('text/plain', cellsToText(rows));
```

## Typeahead

Typing moves focus to the first item whose text starts with what was typed,
as in a native `<select>`.

```ts
createTypeahead(): Typeahead
findByText<Key>(query: string, options: FindByTextOptions<Key>): Key | null
```

`createTypeahead()` keeps the query. `handleKey(input, search)` adds a
printable key to it and asks `search` for the key to focus; it returns
`{ isHandled, key }`, where `isHandled` means the key joined the query and
the caller should call `preventDefault()`. It never moves focus or changes
selection itself.

```ts
import { createTypeahead, findByText } from '@uniaria/core/collections';

const typeahead = createTypeahead();

/** The key to focus for a keydown, or `null`. */
function keyForTyping(event: KeyboardEvent, focusedKey: string | null) {
  const { isHandled, key } = typeahead.handleKey(event, (query) =>
    findByText(query, {
      keys: fruit.keys,
      getTextValue: (key) => fruit.get(key)!.textValue,
      isDisabled: (key) => !fruit.isEnabled(key),
      fromKey: focusedKey,
    }),
  );
  if (isHandled) event.preventDefault();
  return key;
}
```

- **The query** lasts until a second passes without a keystroke, matched or
  not, measured with the events' own `timeStamp`, so there are no timers.
  A miss keeps the query, so a typo leaves focus where it is.
- **Space** joins the query only while one is in progress, so "New York"
  can be typed; otherwise it keeps its meaning (selection).
  `isSearching(timeStamp)` tells a handler that sees Space first whether to
  leave it to typeahead. `reset()` forgets the query.
- **Shortcuts** don't type: a key with Ctrl, Meta or Alt isn't handled.
- `handleKey` reads only `key`, `ctrlKey`, `metaKey`, `altKey` and
  `timeStamp`, so a DOM `KeyboardEvent` fits as is.

`findByText(query, options)` returns the first key whose text starts with the
query, from `fromKey` (inclusive) to the end, then from the top. Starting at
the focused item keeps focus there while its text still matches, so typing
the same letter twice extends the query instead of jumping.

| Option              | Description                                                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys`              | Every key, in display order.                                                                                                                                                                                                            |
| `getTextValue(key)` | A key's text. Items without text never match.                                                                                                                                                                                           |
| `isDisabled?(key)`  | Keys typeahead never lands on.                                                                                                                                                                                                          |
| `fromKey?`          | Where the search starts: the focused key.                                                                                                                                                                                               |
| `collator?`         | Compares the start of each text with the query, both in Unicode NFC form. Defaults to `searchCollator()`, case- and accent-insensitive in the runtime's default language; pass `searchCollator(localeOf(element))` for the component's. |

## Text matching

The rules Autocomplete filters by, so your code can match text the same way:
highlight what the filter kept, filter a list of your own, or search in a
component you build.

```ts
canonicalLocale(tag: string | null | undefined): string | undefined
searchCollator(locale?: string, options?: Intl.CollatorOptions): Intl.Collator
contains(text: string, query: string, collator: Intl.Collator): boolean
startsWith(text: string, query: string, collator: Intl.Collator): boolean
endsWith(text: string, query: string, collator: Intl.Collator): boolean
fuzzyScore(text: string, query: string, collator: Intl.Collator): number
matchRanges(text, query, collator, options?): readonly MatchRange[]
matchSegments(text, query, collator, options?): readonly MatchSegment[]
```

- **`searchCollator(locale, options?)`** compares as Autocomplete does:
  case and accents don't count (`É` matches `e`), in the language's own
  rules. Without a locale it uses the runtime's default. `options` change
  the comparison, as React Aria's `useFilter` options do:
  `{ sensitivity: 'accent' }` keeps accents apart. Each locale and options
  get one collator, made once.
- **`contains(text, query, collator)`** is Autocomplete's default filter.
  An empty query matches every text. It compares slices as long as the
  query, as React Aria does, so letters that expand don't match: `ß` and
  `ss`, `æ` and `ae`.
- **`startsWith()` and `endsWith()`** compare only the slice at the start
  or the end, by the same rules. A query longer than the text never
  matches, so `'Straße'` doesn't start with `'strasse'` either, and
  `matchRanges()` highlights every text they keep.
- **`fuzzyScore(text, query, collator)`** is Autocomplete's `fuzzy`
  filter: how well the text matches, from 0 (no match) to 1 (the same
  text). It finds the query's letters in order, with anything between
  them, so `'gp'` finds `'Git push'`. Spaces in the query only separate
  words, so `'git ps'` finds it too. Better matches score higher: the
  whole text, then a prefix, then the query at the start of a word, then
  anywhere else, and last the letters in order, which score more where
  they start a word or follow each other. A text the query covers more of
  scores a little higher, so `'Set'` beats `'Settings'` for `'set'`. An
  empty query scores 1. Sort by it, best first, to rank a list.
- **`matchRanges()`** returns where the query matches: `{ start, end }`
  pairs, `end` excluded, in order and never overlapping. The query is
  trimmed first, as Autocomplete filters with it, so the match of `'red '`
  is `Red`. An empty query matches nothing.
- **`matchSegments()`** cuts the text at those matches, ready to render:
  `{ text, isMatch }` pieces that join back into the whole text. With no
  match it returns one piece, the whole text.
- **`{ mode: 'startsWith' }`** finds only a match at the start, as
  typeahead does; the default, `contains`, finds every match.
  `{ mode: 'fuzzy' }` finds what `contains` finds, and where the text
  doesn't contain the query, each of its letters in order, as
  `fuzzyScore()` matches them, with letters side by side joined.
  `{ shouldMatchFirstOnly: true }` finds only the first one.
- **`canonicalLocale(tag)`** turns a BCP 47 tag into the form `Intl` takes,
  or `undefined` for an empty or invalid one. A POSIX locale (`en_US`,
  `de_DE.UTF-8`) gives its language and region.

Matching works on the text in Unicode NFC form, so an accent typed as a
separate mark still matches. A match takes the combining marks that follow
it, so a highlight never splits a letter from its accent or vowel sign (`क`
in `कि` highlights `कि`). That form is the text itself for nearly every
string; if yours may not be, use `matchSegments()`, whose pieces are always
right, rather than slicing the text with `matchRanges()`.

```ts
import {
  fuzzyScore,
  matchSegments,
  searchCollator,
} from '@uniaria/core/collections';

const collator = searchCollator('fr');

matchSegments('Crème brûlée', 'creme', collator);
// [{ text: 'Crème', isMatch: true }, { text: ' brûlée', isMatch: false }]

// Rank commands as a command palette does.
const commands = ['Settings', 'Git push', 'Set', 'Reset'];
commands
  .map((text) => ({ text, score: fuzzyScore(text, 'set', collator) }))
  .filter((each) => each.score > 0)
  .sort((a, b) => b.score - a.score);
// Set, Settings, Reset

matchSegments('Git push', 'gp', collator, { mode: 'fuzzy' });
// G, it, p, ush: the first and third pieces are matches
```

The components read the language from the page with `localeOf(element)`
from `@uniaria/core/dom` ([DOM layer](./dom.md#language-and-direction)):
pass the same one, so your matches agree with theirs.

## Virtualization

A virtualized list renders only the options in and near its scrolled view:
a few dozen elements stand in for thousands of items. Listbox, Select,
Autocomplete, Combobox and Tree virtualize when you pass an engine as their
`virtualizer` prop:

```ts
import { virtualizer } from '@uniaria/core/virtual';
```

`virtualizer` wraps [TanStack Virtual](https://tanstack.com/virtual)'s
`@tanstack/virtual-core`, bundled into this entry at one pinned version, so
there is nothing else to install and a list that doesn't virtualize never
loads it. Nothing about the list changes for the user: keys, selection,
typeahead, focus and what screen readers say stay the same, and moving to an
option that isn't rendered renders it, scrolls it into view and focuses it.

### How a Listbox uses it

With a `virtualizer`, the list keeps a rendered set: the options in the view,
`overscan` more beyond each edge, and a few it pins, such as the focused
option. You render only that set, inside a `scroller` part, and UniAria
positions each row.

| Listbox API                              | Description                                                                                                                                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `virtualizer` prop                       | The engine. Property only on the element.                                                                                                                                                    |
| `itemSize` prop                          | A row's size in pixels along the list's axis, or a function of the key. Exact unless `shouldMeasureItems`; unset, rows are measured and estimated at 32. Attribute `item-size` for a number. |
| `shouldMeasureItems` prop                | `itemSize` is an estimate and each rendered row is measured. Attribute `measure-items`.                                                                                                      |
| `overscan` prop                          | Options rendered beyond each edge of the view. Default `10`.                                                                                                                                 |
| `initialItemCount` prop                  | Options rendered before the scroller has a size (on the server, in a closed popover). Default `20`.                                                                                          |
| `scroller` part                          | The element that scrolls, around the list. Give it a height (or a max height) and `overflow: auto`.                                                                                          |
| `renderedKeys`, `renderedSections` state | The options and the sections to render, in list order. Each array is new only when its contents change.                                                                                      |
| `renderedKeysChange` event               | The rendered set changed: `{ keys, sections }`. `renderedkeyschange` on the element.                                                                                                         |

While virtualized, UniAria writes `position: relative` and the total size on
the list, `position: absolute` with a `translate` on each row (so your own
`transform` still composes), `overflow-anchor: none` on the scroller, and
`aria-posinset` and `aria-setsize` on each option, since not every option is
in the DOM. The root, scroller and list get `data-virtualized`, and the
scroller `tabindex="-1"`, so a box that scrolls isn't a tab stop of its own. Width is
yours: give options `inset-inline-end: 0` or `inline-size: 100%`, and put
gaps inside the row size, since absolutely positioned rows ignore margins.

In React, read `renderedKeys` in a child component, so a change of the
rendered set renders only the rows:

```tsx
import { virtualizer } from '@uniaria/core/virtual';
import { useListbox, useListboxState } from '@uniaria/react/listbox';
import type { ListboxHandle } from '@uniaria/react/listbox';

const zones = Intl.supportedValuesOf('timeZone').map((zone) => ({
  key: zone,
  textValue: zone,
}));

export function TimeZones() {
  const ui = useListbox({ items: zones, virtualizer, itemSize: 32 });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Time zone</span>
      <div {...ui.parts.scroller} className="scroller">
        <div {...ui.parts.list}>
          <Rows ui={ui} />
        </div>
      </div>
    </div>
  );
}

function Rows({ ui }: { ui: ListboxHandle }) {
  const keys = useListboxState(ui, (state) => state.renderedKeys);
  return keys.map((key) => (
    <div key={key} {...ui.getItemProps('option', key)}>
      {key}
    </div>
  ));
}
```

```css
.scroller {
  block-size: 240px;
  overflow: auto;
}

.scroller [data-element='Option'] {
  inset-inline-end: 0;
  block-size: 32px;
}
```

A custom element takes `items` as a property, since the markup can't hold
items that aren't rendered. Render the rows from `renderedKeys`, and again on
each `renderedkeyschange`, synchronously. Keep the element of a row that
stays: removing the focused option's element would drop focus.

```html
<uni-listbox id="zones" item-size="32">
  <span data-element="Label">Time zone</span>
  <div data-element="Scroller" class="scroller">
    <div data-element="List"></div>
  </div>
</uni-listbox>

<script type="module">
  import '@uniaria/elements/listbox';
  import { virtualizer } from '@uniaria/core/virtual';

  const host = document.querySelector('#zones');
  const list = host.querySelector('[data-element="List"]');

  function render(keys) {
    const wanted = new Set(keys);
    for (const row of [...list.children]) {
      if (!wanted.has(row.dataset.key)) row.remove();
    }
    let next = list.firstElementChild;
    for (const key of keys) {
      if (next?.dataset.key === key) {
        next = next.nextElementSibling;
        continue;
      }
      const row = document.createElement('div');
      row.dataset.element = 'Option';
      row.dataset.key = key;
      row.textContent = key;
      list.insertBefore(row, next);
    }
  }

  host.addEventListener('renderedkeyschange', (event) => {
    if (event.target === host) render(event.detail.keys);
  });
  host.virtualizer = virtualizer;
  host.items = Intl.supportedValuesOf('timeZone').map((zone) => ({
    key: zone,
    textValue: zone,
  }));
  render(host.instance.getState().renderedKeys);
</script>
```

In development, UniAria warns once when the `scroller` part is missing, when
a pinned option in `renderedKeys` has no element, and, with an exact
`itemSize`, when a row's measured size differs from it.

### Your own list

A definition of your own virtualizes with
[`createVirtualizer`](./dom.md#createvirtualizer) from `@uniaria/core/dom`,
the same code Listbox runs: a log, a table's rows or a strip of days, with
the same engine.

### The Virtualizer interface

The `virtualizer` prop takes any object with this shape, so another engine
can stand in for TanStack Virtual. The types come from
`@uniaria/core/virtual` (and `@uniaria/core/dom`).

```ts
interface Virtualizer {
  create(options: VirtualRowsOptions): VirtualRows;
}
```

| `VirtualRowsOptions`    | Description                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `scroller`              | The element that scrolls.                                                                                                                |
| `count`                 | How many rows. A row is an option or a section's label row.                                                                              |
| `keyOf(index)`          | A row's key: measured sizes stay with it when the rows change.                                                                           |
| `sizeOf(index)`         | A row's size along the axis: exact, or an estimate until measured.                                                                       |
| `isHorizontal`, `isRtl` | The list's axis and direction.                                                                                                           |
| `overscan`              | Rows kept beyond each edge of the view.                                                                                                  |
| `scrollMargin?`         | How far the rows' box starts into the scroller's content, such as below a sticky header, which `scrollTo` keeps a row out from under; 0. |
| `onChange()`            | Call it when the rows in view, the view's size or a row's size change.                                                                   |

| `VirtualRows`                            | Description                                                                                                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `update(options)`                        | New rows, sizes or overscan: every size is read again from `sizeOf`.                                                                                                                                      |
| `committed?()`                           | Called once the list's new length and the rows' places are written after `update()` or `resize()`: a scroll that keeps the first visible row in place lands now, where the list was too short before.     |
| `viewSize()`                             | The view's length along the axis; `0` until the scroller has a size.                                                                                                                                      |
| `range()`                                | The first and last row in view with the overscan, both included, or `null` while the view has no size.                                                                                                    |
| `inView?()`                              | The first and last row in view, without the overscan: `onEnd` counts from its last. Without it, from `range()`'s.                                                                                         |
| `start(index)`, `size(index)`, `total()` | Where a row starts, its size, and the list's length.                                                                                                                                                      |
| `resize(index, size)`                    | A row's measured size. A row above the view keeps the first visible row in place.                                                                                                                         |
| `scrollTo(index, align?)`                | Scrolls a row into view inside the scroller's `scroll-padding`: to the nearest edge (`'auto'`), or with its `'start'`, `'center'` or `'end'` at the view's; once the view has a size, if it has none yet. |
| `destroy()`                              | Stops observing the scroller.                                                                                                                                                                             |
