# Tree spec

Status: approved by @tenphi on 2026-12-07

## Summary

A tree is a hierarchical list whose rows expand and collapse: a file tree,
a navigation tree of pages, a filter tree with checkboxes. Each row is an
item, and an item with children is a branch that opens to show them.
There is no native element underneath. One definition, a control:

- **Tree** (`tree`, `name: 'tree'`) is a `role="tree"` list of
  `treeitem` rows: expansion, focus, typeahead, selection or checkboxes,
  actions and links. Rows are flat siblings that carry their level, and
  UniAria hides the rows under a closed branch (Resolved questions 2).

Cube UI Kit's `Tree` (React Aria's `useTree`, a `treegrid`, with UI Kit's
checkboxes, lazy loading, row menus and virtualization) is where the
behavior starts, as the component workflow asks for collections. UI SDK's
`tree` is the model for what UniAria's building blocks already took from
it: the tree collection, its keys and its checkboxes. React Aria stays the
reference for browser and assistive-technology edge cases. Every place they
differ is in
[Differences](#differences-from-cube-ui-kit-react-aria-the-apg-and-ui-sdk),
with the choice made here or in
[Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** [Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/)
  (`references/aria-practices/content/patterns/treeview/`, the file
  directory and navigation examples).
- **Builds on:** `createTreeCollection` and its `visible()` rows,
  `treeKeyAction`, `treeCheckStates` and `toggleTreeChecked` from
  `collections/`; `createRovingFocus` (vertical, its `move` from
  `treeKeyAction`, `fallback` to the branch that closed, typeahead, page
  keys, focusable disabled rows), `createPlainItemPress`, `createHover`,
  `navigationIntent`, `openLink` and `isRtl` from `dom/`; item parts
  (`itemParts`, `connectItem`), as Listbox and MenuList.
- **Owner:** none.
- **Custom element:** yes, `<uni-tree>`, hosting consumer markup. Items come
  from the `items` property, or from flat rows in the markup that carry
  their level (Resolved questions 13).

Already decided elsewhere, and kept:

- The tree collection (#115, #143): `getChildren()` returning `undefined`
  is a leaf and `[]` a branch whose children aren't loaded yet;
  `visible(expandedKeys)` is the rows on screen as a `ListCollection`.
- `treeKeyAction` (#150): Right opens a closed branch and enters an open
  one, Left closes an open branch and goes to the parent, `*` opens the
  siblings, and `shouldToggleOnEnter` is React Aria's Enter on a tree with
  no row action. Page keys page through the rows on screen (#167).
- Tree checkboxes (#150, #179): four strategies (`leaf`, `trunk`, `branch`,
  `independent`), a `mixed` state, and cascades that look through rows that
  can't change, as UI Kit's.
- Listbox leaves actions and links to lists whose items run them: Tree
  reports `action` as MenuList does, and opens a link row as Menu's Links
  section (#266) says.
- `dom/tree.browser.test.ts` already wires these pieces into a file tree:
  every node rendered depth first, closed ones `hidden`, and focus falling
  back to the branch that closed around it.
- `checkPattern('tree')` already checks a name, `treeitem` rows only,
  `aria-expanded` on branches, one tab stop, the arrows, Home, End, Right
  and Left on a branch, and typeahead
  (`packages/testing/src/pattern/pattern-lists.ts`).

### Steps

The spec covers all of Tree's first version. It is built in three steps,
each with its own conformance scenarios and pull requests:

1. **Tree:** rows, expansion, selection, checkboxes, actions, links, the
   current row, loading rows, typeahead, page keys, the agent bridge and
   `<uni-tree>`.
2. **Virtualization:** `virtualizer` and the props Listbox's
   virtualization spec gives it (Resolved questions 9).
3. **Reordering:** dragging rows, and moving them with the keyboard, with
   `createTreeReorder` (Resolved questions 11).

### Not part of Tree

- **Controls inside rows** (UI Kit's row menu button, inline actions, a
  real checkbox in the row). They make the tree a `treegrid`, which comes
  in the later spec for grid mode and inline actions (Menu's Resolved
  questions 12), with `createRovingFocus`'s `hasItemControls()` (Resolved
  questions 1).
- **Row context menus** (UI Kit's `contextMenu`) need nothing from Tree:
  one Menu whose `target` holds the tree, with the row read from the event
  that opened it (the Tree page, Context menus on rows).
- **A tree in a popup** (a tree select, UI Kit's `FilterPicker` tree mode):
  a later composite, with virtual focus driven from a search field, as
  Autocomplete drives Listbox (UI Kit's `_activeKey` and `_onRowAction`).
- **Find in page.** Closed rows are `hidden`, so find doesn't reach them.
  `hidden="until-found"` on rows needs every closed ancestor opened on
  `beforematch`, and isn't Baseline: later, as Disclosure's.
- **A locked checkbox on an enabled row** (UI Kit's `isCheckboxDisabled`).
  A disabled row covers it for now.
- **Loading children for the consumer** (UI SDK's `loadChildren`, UI Kit's
  `loadData`). The consumer loads them when a branch opens (Resolved questions
  8).
- **Expanding everything under a row** (UI SDK's Alt+Right), selection
  that follows focus, Escape clearing the selection (UI Kit), editing a
  row's name and double-click: the consumer's, or later.
- **Animating a branch open.** Rows are flat siblings, so there is no
  group to animate; a consumer can animate rows as they lose `hidden`.
- **Looks.** Indentation, guide lines, the chevron, the checkbox drawing,
  sizes and shapes are the design system's, from the tokens in
  [Styling tokens](#styling-tokens).

## Anatomy

| Part     | Element                             | Attributes UniAria owns                                                                                                                                             | Notes                                                                                                                                                                                |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| root     | any; usually `div` or `ul`          | `data-uni="tree"`, `role="tree"`, `id` (unless it has one), `aria-multiselectable`, `aria-labelledby` (`labelledBy`), `aria-disabled`, `tabindex`; state attributes | The tree itself, holding every row. Focus sits on a row; focus on the root moves to the tab stop. No Field (Resolved questions 12).                                                  |
| empty    | any; outside the root               | `id` (unless it has one), `hidden` while there are items                                                                                                            | Optional, as Listbox's. While the tree is empty it describes the root, so focus on the root reads it.                                                                                |
| scroller | any; usually `div`; around the root | `data-uni-part="tree-scroller"`, `tabindex="-1"` and `data-virtualized` while virtualized; style `overflow-anchor: none`                                            | Step 2, Listbox's (Virtualization). Required when virtualized, ignored otherwise. The root is as long as every row then, so the box that scrolls goes around it, as an outside part. |

Item parts, one per row and part, keyed by the row's key (in custom
elements, the consumer's `data-key`), from `connectItem(part, key)`:

| Part            | Element              | Attributes UniAria owns                                                                                                                                                                                                                                                                                                                                   | Notes                                                                                                                                                                                    |
| --------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| item            | any; `a` for a link  | `role="treeitem"`, `id`, `tabindex` (roving), `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded` (branches), `aria-selected` or `aria-checked`, `aria-disabled`, `aria-current`, `aria-busy`, `aria-labelledby`, `aria-describedby`, `hidden` under a closed branch, `href` (links, removed while disabled), `--tree-level`; state attributes | One per row, branches included. A direct child of the root, never inside another row. Its name is its text, or its `itemLabel` while rendered.                                           |
| itemLabel       | any, inside the item | `id`                                                                                                                                                                                                                                                                                                                                                      | Optional. Names the row (`aria-labelledby`), so the description and extras stay out of the name.                                                                                         |
| itemDescription | any, inside the item | `id`                                                                                                                                                                                                                                                                                                                                                      | Optional. Describes the row (`aria-describedby`).                                                                                                                                        |
| itemExtras      | any, inside the item | `id`                                                                                                                                                                                                                                                                                                                                                      | Optional. A size, a count, a badge: nothing focusable (the items spec). Describes the row after its description, unless `aria-hidden="true"`.                                            |
| itemToggle      | any, inside the item | `aria-hidden="true"`; state attributes                                                                                                                                                                                                                                                                                                                    | Optional. The chevron. A press on it opens or closes the branch and does nothing else (Pressing a row). Hidden, since a `treeitem` holds no controls; the row's `aria-expanded` says it. |
| itemCheckbox    | any, inside the item | `aria-hidden="true"`; state attributes                                                                                                                                                                                                                                                                                                                    | Optional, with `isCheckable`. The checkbox drawing. A press on it checks or unchecks the row only. Hidden, since the row's `aria-checked` says it.                                       |

Item parts carry `data-element` with the part's name capitalized (`Item`,
`ItemLabel`, `ItemToggle`). The row's state attributes marked "every item
part" in [Styling tokens](#styling-tokens) are on all its item parts, so
the chevron and the checkbox style from their own element. A part keeps an `id` the consumer gives its element, and item ids
are made from the root's id and the key (Listbox's Item parts).

**Rendering rows.** Every row is a direct child of the root, in the
collection's order: depth first, a branch before its children.

- **Render every row** (the default, and the element's markup): UniAria
  writes `hidden` on the rows under a closed branch, so opening and closing
  re-render nothing.
- **Render only the rows on screen**: read `visibleKeys` with a selector
  (`useBehaviorState(tree, (s) => s.visibleKeys)`), which re-renders when a
  branch opens or closes, as root AGENTS.md allows for state that changes
  the rendered tree.
- **Render only the rows in and near the view** (step 2, Virtualization):
  with a `virtualizer`, read `renderedKeys` the same way.
- **Render the rows as they move** (step 3, Reordering): a tree that
  reorders renders `renderedKeys`, which follows a row while it moves.

## Props

Keys are strings. `Item` is whatever the accessors read. Without accessors
it is
`{ key: string; textValue: string; isDisabled?: boolean; href?: string; isCheckable?: boolean; items?: Item[] }`.

| Prop                                                                  | Type                                             | Default                      | Bindable | Change event         | Notes                                                                                                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------- | -------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| items                                                                 | `readonly Item[]`                                | `[]`                         | no       | —                    | The roots, each with its children. A property on the element; without it, the element reads its rows from the markup (Resolved questions 13).                                          |
| getKey                                                                | `(item: Item) => string`                         | `item.key`                   | no       | —                    | Unique across the whole tree; development warns about duplicates (the collection's `duplicates`).                                                                                      |
| getTextValue                                                          | `(item: Item) => string`                         | `item.textValue`             | no       | —                    | What typeahead matches.                                                                                                                                                                |
| getChildren                                                           | `(item: Item) => readonly Item[] \| undefined`   | `item.items`                 | no       | —                    | `undefined`: a leaf. `[]`: a branch whose children aren't loaded yet (Loading). Listbox's accessor, nesting here.                                                                      |
| isItemDisabled                                                        | `(item: Item) => boolean`                        | `item.isDisabled === true`   | no       | —                    | A disabled row still takes focus and opens and closes (Resolved questions 7).                                                                                                          |
| disabledKeys                                                          | `readonly string[]`                              | `[]`                         | no       | —                    | Disabled too, as Listbox's. Attribute `disabled-keys`, JSON.                                                                                                                           |
| getHref                                                               | `(item: Item) => string \| undefined`            | `item.href`                  | no       | —                    | A row with an `href` is a link: render an `<a>`. It is never selected or checked (Links).                                                                                              |
| selectionMode                                                         | `'none' \| 'single' \| 'multiple'`               | `'none'`                     | no       | —                    | MenuList's modes, and `aria-selected` on rows outside `none` (Resolved questions 3). Ignored with `isCheckable`, and development warns.                                                |
| isCheckable                                                           | `boolean`                                        | `false`                      | no       | —                    | Rows are checkboxes: `value` holds the checked keys, rows take `aria-checked` and cascade (Resolved questions 5). Attribute `checkable`.                                               |
| checkStrategy                                                         | `'leaf' \| 'trunk' \| 'branch' \| 'independent'` | `'leaf'`                     | no       | —                    | `TreeCheckStrategy`: what `value` lists (Checkboxes). Attribute `check-strategy`.                                                                                                      |
| isItemCheckable                                                       | `(item: Item) => boolean`                        | `item.isCheckable !== false` | no       | —                    | `false`: the row has no checkbox and no `aria-checked`; cascades look through it (`treeCheckStates`'s `checkable`).                                                                    |
| value                                                                 | `readonly string[]`                              | `[]`                         | yes      | `valueChange`        | The selected keys, or the checked keys with `isCheckable`. Keys the tree doesn't hold stay in it (children not loaded yet).                                                            |
| expandedKeys                                                          | `readonly string[]`                              | `[]`                         | yes      | `expandedKeysChange` | The open branches. A key that isn't a branch, or whose ancestors are closed, shows nothing until they open. Seeded by `defaultExpandedKeys` (attribute `default-expanded-keys`, JSON). |
| shouldExpandOnPress                                                   | `boolean`                                        | `true`                       | no       | —                    | A press on a branch row without a checkbox opens or closes it too (Resolved questions 4). Attribute `expand-on-press`; `expand-on-press="false"` turns it off.                         |
| currentKey                                                            | `string \| null`                                 | `null`                       | no       | —                    | The row for the page the user is on: `aria-current="page"`, and the tab stop until focus moves (Links). Attribute `current-key`.                                                       |
| loadingKeys                                                           | `readonly string[]`                              | `[]`                         | no       | —                    | Branches whose children are loading: `aria-busy="true"` and `data-loading` (Loading). Attribute `loading-keys`, JSON.                                                                  |
| isDisabled                                                            | `boolean`                                        | `false`                      | no       | —                    | Every row is disabled; the tree has no tab stop.                                                                                                                                       |
| labelledBy                                                            | `string \| undefined`                            | —                            | no       | —                    | Ids that name the tree. Development warns when it has no name: no `labelledBy`, `aria-label` or `aria-labelledby`.                                                                     |
| virtualizer, itemSize, shouldMeasureItems, overscan, initialItemCount | as on Listbox                                    | as on Listbox                | no       | —                    | Step 2: Listbox's virtualization props, on the rows on screen (Virtualization).                                                                                                        |
| allowsReordering                                                      | `boolean`                                        | `false`                      | no       | —                    | Step 3: rows move with Alt+Enter and a mouse or pen (Reordering). Attribute `allows-reordering`, TagGroup's `allowsRemoving` pattern.                                                  |
| maxLevel                                                              | `number \| undefined`                            | —                            | no       | —                    | Step 3: the deepest level a moved row, or a row under it, may reach, from 1 (`createTreeReorder`'s `maxLevel()`). Attribute `max-level`.                                               |
| reorderAnnouncement                                                   | `(message: TreeReorderMessage) => string`        | `treeReorderMessage`         | no       | —                    | Step 3: what screen readers hear for each step of a move, in the page's language; `''` says nothing. A property only.                                                                  |

A row is disabled when `isItemDisabled` or `disabledKeys` says so, or the
tree is disabled. Its descendants aren't: each row has its own.

## Events

| Event                | Detail                                              | When                                                                                                                                                                                                                                                |
| -------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `valueChange`        | `readonly string[]`                                 | The user selected or checked rows, or an agent did. Never for a value the consumer sets.                                                                                                                                                            |
| `expandedKeysChange` | `readonly string[]`                                 | A branch opened or closed: a press, a key, an action or an agent. Never for keys the consumer sets.                                                                                                                                                 |
| `action`             | `string` (the key)                                  | A row is pressed, or Enter or Space reaches it, after any `valueChange` and `expandedKeysChange`, also when nothing changed. Not for a link, which navigates, a disabled row, or the toggle part.                                                   |
| `renderedKeysChange` | `{ keys: readonly string[] }`                       | Step 2: the rows to render changed (Virtualization). Listbox's event, without `sections`.                                                                                                                                                           |
| `treeReorder`        | `TreeReorderDetail`: `{ key, parent, index, rows }` | Step 3: a moved row dropped somewhere new (Reordering): its new parent (`null` at the top level), its place among the parent's children from 0, and every row in the new order with its level. Once per drop; never when it drops where it started. |

Both bindables carry change details (the change details spec):

- `value`: `option` for a press, Enter or Space on a row that selects;
  `press` for one that checks (the control itself, as a checkbox's);
  `navigation` for the range keys and Ctrl+A; `action` for an agent.
- `expandedKeys`: `trigger` for a press on a row or its toggle, Enter or
  Space; `navigation` for Right, Left and `*`; `action` for an action or an
  agent.

## Public state

| Field         | Type                | Meaning                                                                                                  |
| ------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| value         | `readonly string[]` | The selected or checked keys.                                                                            |
| expandedKeys  | `readonly string[]` | The open branches.                                                                                       |
| visibleKeys   | `readonly string[]` | The rows on screen, in order: the roots, and the children of every open branch whose ancestors are open. |
| focusedKey    | `string \| null`    | The row with focus, or the one Tab will focus.                                                           |
| isEmpty       | `boolean`           | No items.                                                                                                |
| isDisabled    | `boolean`           |                                                                                                          |
| isVirtualized | `boolean`           | Step 2: a `virtualizer` is set.                                                                          |
| renderedKeys  | `readonly string[]` | Step 2: the rows to render, in order (Virtualization); `visibleKeys` itself without a virtualizer.       |

Per row, a selector reads these
(`useBehaviorState(tree, (s) => s.expandedKeys.includes(key))`), or CSS
reads the row's state attributes. A row's checkbox state (`checked`,
`unchecked` or `mixed`) is on its parts as tokens, and
`treeCheckStates()` from `@uniaria/core/collections` computes the same from
`value` for a framework that renders it.

## Actions

| Action          | What it does                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `expand(key)`   | Opens the branch `key` and every closed ancestor, so its children show; for a leaf, its ancestors only, so it shows. |
| `collapse(key)` | Closes the branch `key`. Branches under it keep their own state.                                                     |
| `expandAll()`   | Opens every branch whose children are loaded (`branches()`), so it never starts a load.                              |
| `collapseAll()` | Closes every branch.                                                                                                 |

Each reports `expandedKeysChange` with `reason: 'action'`, unless nothing
changed. `expand(currentKey)` shows the current page's row, which UI Kit's
`autoExpandParent` did on its own.

## Pressing a row

A press (mouse, pen, touch, a screen reader's click), and Enter and Space,
do the same on a row, in this order (Resolved questions 4):

1. **A link** opens (Links), and nothing else happens.
2. **A row with a checkbox** (`isCheckable`, and `isItemCheckable` for the
   row) checks or unchecks (`toggleTreeChecked`); a branch doesn't open or
   close.
3. **Otherwise, with a selection mode**, the row is selected as in
   Listbox: `single` replaces the selection, and the selected row again
   changes nothing; `multiple` toggles the row.
4. **A branch** without a checkbox, with `shouldExpandOnPress`, opens or
   closes.
5. `action` reports the row's key.

A disabled row does none of this: a press only focuses it.

The toggle part (`itemToggle`) opens or closes its branch and does nothing
else: no selection, no check, no link, no `action`. The checkbox part
(`itemCheckbox`) toggles the check only, with no `action`. A press on
either still focuses the row.

## Selection

- `none` (default): rows don't select and have no `aria-selected`.
- `single`: one selected row, as Listbox's single mode. The user can't
  empty the selection.
- `multiple`: as Listbox's multiple mode. A press, Enter or Space toggles
  the row. Shift+ArrowDown and Shift+ArrowUp, Shift+PageDown and
  Shift+PageUp, Ctrl+Shift+Home and Ctrl+Shift+End (⌘ on Apple platforms),
  Shift+Space and Shift+click select the range from the anchor; Ctrl+A (⌘A)
  selects every enabled row on screen. Ranges run over the rows on screen
  and skip disabled ones.
- Selection doesn't follow focus, in either mode (Listbox).
- Closing a branch keeps its rows selected.
- A link is never selected.

## Expansion

- `expandedKeys` holds the open branches, whatever their ancestors are, so
  a branch opened under a closed one shows open when its parent opens
  (React Aria, UI Kit, UI SDK).
- Right, Left, `*`, Enter, Space, a press on the row (with
  `shouldExpandOnPress`) or on its toggle, and the actions open and close
  branches.
- A disabled branch opens and closes too, so its enabled children stay
  reachable (Resolved questions 7).
- A branch whose children aren't loaded opens like any other: it reports
  `expandedKeysChange`, and the consumer loads them (Loading).
- `*` opens every closed sibling branch of the focused row
  (`treeKeyAction`).

## Checkboxes

With `isCheckable`, every row with a checkbox (`isItemCheckable`) is a
checkbox: `aria-checked` is `true`, `false` or `mixed`, from
`treeCheckStates(tree, value, { strategy: checkStrategy, checkable })`.

- Checking a branch checks every usable row under it, unless they all are,
  then unchecks them (`toggleTreeChecked`). A disabled row, or a row with
  no checkbox, keeps its state and doesn't stop a cascade.
- `checkStrategy` says what `value` lists:
  - `leaf` (default): the checked leaves. A branch reads checked when every
    usable leaf under it is.
  - `trunk`: the outermost checked rows, so a checked folder stands for
    everything in it.
  - `branch`: every checked row, branches and leaves (UI Kit's
    `checkedKeys`).
  - `independent`: each row alone, never `mixed`.
- Keys whose rows aren't loaded stay in `value`, and a branch checked before
  its children load reads the same once they do.
- Rows have no `aria-selected` and `selectionMode` is ignored: one state
  per row, as the APG advises (Resolved questions 5).
- The root has `aria-multiselectable="true"`, since several rows can be
  checked (the APG).

## Links

A row with an `href` is an `<a href role="treeitem">`, as the APG's
navigation tree. It opens as Menu's link items do (Menu's Links, #266):

- **Enter** stays native: the browser follows it, modifiers included.
- **A press** opens it through the anchor's native click.
- **Space** opens it too: UniAria dispatches a click with the modifiers
  held (`openLink`), as the APG's navigation tree does.
- A link is never selected or checked and reports no `action`. A disabled
  link has no `href`.
- A branch that is a link opens and closes with Right, Left and its toggle;
  a press follows the link.

`currentKey` marks the row for the current page: `aria-current="page"` and
`data-current`, and it is the tab stop until focus moves (the APG's
navigation tree). Its ancestors are the consumer's to open
(`defaultExpandedKeys`, or `expand(currentKey)`); UniAria doesn't open them
on its own, since `expandedKeys` changes only on a request.

## Loading

A branch whose `getChildren()` returns `[]` is a branch whose children
aren't loaded. It shows as closed (`aria-expanded="false"`) and opens like
any branch.

1. It opens: `expandedKeysChange` with its key.
2. The consumer puts its key in `loadingKeys`, so the row reads busy
   (`aria-busy="true"`, `data-loading`), and loads.
3. The consumer passes the new `items` with its children, and takes the key
   out of `loadingKeys`. A branch that turned out empty returns `undefined`
   from `getChildren()`, so it becomes a leaf.

A failed load is the consumer's to show, in the row's description or
extras. Focus stays on the branch throughout.

## Virtualization

Step 2 (Resolved questions 9 (a)). With a `virtualizer`, the tree renders
only the rows in and near the scroller's view, as Listbox's virtualization
spec (`../listbox/virtualization.md`) has it, on the rows on screen
(`visibleKeys`): rows under a closed branch aren't laid out or rendered.

- **The scroller** goes around the root: the root holds every row as a
  direct child and is as long as all of them (`position: relative` and its
  length), so it is Listbox's list, and the scroller an outside part,
  marked `data-uni-part="tree-scroller"`.
- **Rendered rows**: `renderedKeys`, in the tree's order, reported with
  `renderedKeysChange` (`{ keys }`). Rows are positioned through the binder
  (`position: absolute`, a `translate`), so scrolling within them, or a row
  that keeps its place, renders nothing.
- **Pinned rows** stay rendered wherever the view is: the focused row, the
  tab stop (which a key's target becomes before it renders), the row
  focused last, the branches around those three, so focus can move to the
  branch that closes around it (Focus), and a row being pressed, or its
  toggle or checkbox.
- **Keys** reach rows that aren't rendered. Roving focus reads the layout
  (`createRovingFocus`'s `layout()`): Home, End, the arrows and typeahead
  make the target the tab stop, scroll to it by its position and focus it
  once it renders; Page Up and Page Down measure a page by the layout, as
  they measure the elements without a virtualizer (#167).
- **Positions.** `aria-level`, `aria-posinset` and `aria-setsize` are
  written on every row already, so the whole tree reads the same.
- **Before the scroller has a size**, the first `initialItemCount` rows on
  screen render, with the pins.

## Reordering

Step 3 (Resolved questions 11 (a)). `allowsReordering` opts in to
`createTreeReorder` over every row with its level (`TreeRow`), so a row
moves with every row under it, closed branches' included, and the tree
asks for the new order once, at the drop.

- **Picking up.** Enter and Space press a row, so Alt+Enter picks the
  focused row up, React Aria's key for a drag where Enter acts
  (`createTreeReorder`'s `grab()`; its `grabKeys()` is empty). There is no
  handle part: a row holds no controls (Resolved questions 1).
- **Moving.** Up and Down move it among the rows on screen, Left and Right
  out of a branch and into the branch above (swapped right to left), Home
  and End to the first and last place it fits. Enter, Space or Alt+Enter
  drop it; Escape, Tab and focus leaving put it back. Other keys do
  nothing while it moves, so focus stays on it.
- **Dragging.** A mouse or pen press that moves 3px drags the row; a press
  that doesn't still presses it. A copy follows the pointer
  (`bindDragPreview`, `data-drag-preview`) while the row shows where it
  would drop, which needs no CSS and works with a virtualizer's
  positioning. Each 24px sideways is a level; the tree scrolls near a
  scroller's edge; Escape cancels. Touch scrolls, since dragging by touch
  needs a handle.
- **Where a row goes.** The top level, or into an open branch, at the
  level nearest its own that fits (no adoption: `treeLevelRange`). Never
  into a leaf or a closed branch, so the keys never take it, and focus, off
  screen. `maxLevel` keeps its deepest row within the limit. A disabled
  row, or any row of a disabled tree, can't be picked up; it still makes
  way.
- **The draft shows.** While a row moves, the tree nests the draft's rows
  by level, so the rows on screen, `visibleKeys`, `renderedKeys`, and
  every row's `aria-level`, `aria-posinset` and `aria-setsize` follow it.
  The consumer renders `renderedKeys`. The moving rows get `data-moving`,
  and while a pointer drags them `data-dragging`.
- **The drop** reports `treeReorder` with change details (reason `drag`):
  `{ key, parent, index, rows }`. The tree's rows come from `items`, so
  they go back until the consumer applies it. Cancelling the details
  announces the row going back.
- **Announcements**, assertive, through the live announcer: "Picked up
  Guide, level 2 in Docs, position 1 of 2." on pick-up, "Guide, level 2 in
  Src, position 1 of 3." for each move, "Dropped Guide at …" and "Moved
  Guide back to …" (`treeReorderMessage`); `reorderAnnouncement` words
  them.
- **Virtualized**, a row moves among the rendered rows, so Home and End
  reach the first and last rendered ones.
- **Not in this step**: dragging by touch (a handle part), moving into a
  leaf or a closed branch, an action or an agent action that moves a row,
  and drags between trees.

## Keyboard

Keys act on `keydown` of the focused row and call `preventDefault`;
UniAria never stops propagation. Right to left swaps ArrowLeft and
ArrowRight (`isRtl`).

| Key                                                  | Where                   | Behavior                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab, Shift+Tab                                       | tree                    | The tree is one tab stop. It enters at the row focused last; before any, at the `currentKey` row if it is on screen and enabled, else the first enabled selected or checked row on screen, else the first enabled row (the APG's first row; a disabled row takes focus, but isn't where Tab enters, as in every UniAria composite). |
| ArrowDown, ArrowUp                                   | row                     | The next or previous row on screen, disabled ones included. No wrapping (the APG).                                                                                                                                                                                                                                                  |
| ArrowRight                                           | row                     | A closed branch opens, focus stays. An open branch: focus to its first child. A leaf: nothing.                                                                                                                                                                                                                                      |
| ArrowLeft                                            | row                     | An open branch closes. Otherwise focus to the parent. A root that isn't open: nothing.                                                                                                                                                                                                                                              |
| Home, End                                            | row                     | The first or last row on screen.                                                                                                                                                                                                                                                                                                    |
| PageDown, PageUp                                     | row                     | A page of rows on screen (`allowsPageKeys`, #167).                                                                                                                                                                                                                                                                                  |
| `*`                                                  | row                     | Opens every closed sibling branch.                                                                                                                                                                                                                                                                                                  |
| A printable character                                | row                     | Typeahead: the next row on screen whose text starts with what was typed (`allowsTypeahead`).                                                                                                                                                                                                                                        |
| Enter                                                | row                     | As a press (Pressing a row). A link follows its `href` natively.                                                                                                                                                                                                                                                                    |
| Space                                                | row                     | As a press. A link opens through a click (Links). Joins a typeahead query instead within a second of the last typed key.                                                                                                                                                                                                            |
| Shift+ArrowDown, Shift+ArrowUp                       | row, `multiple`         | Moves focus and selects the range from the anchor (Selection). Shift+PageDown and Shift+PageUp too.                                                                                                                                                                                                                                 |
| Ctrl+Shift+Home, Ctrl+Shift+End                      | row, `multiple`         | Selects from the anchor to the first or last row on screen, and moves focus there (⌘ on Apple platforms). Shift+Home and Shift+End only move, as Listbox's.                                                                                                                                                                         |
| Shift+Space                                          | row, `multiple`         | Selects the range from the anchor to the row.                                                                                                                                                                                                                                                                                       |
| Ctrl+A (⌘A on Apple platforms)                       | row, `multiple`         | Selects every enabled row on screen.                                                                                                                                                                                                                                                                                                |
| Ctrl with an arrow (Alt on Apple)                    | row                     | Moves focus as the arrow alone and selects nothing (`navigationIntent`, React Aria).                                                                                                                                                                                                                                                |
| Escape                                               | row                     | Not handled, so a popover around the tree closes.                                                                                                                                                                                                                                                                                   |
| Alt+Enter                                            | row, `allowsReordering` | Step 3: picks the row up with the rows under it, or drops the row picked up (Reordering).                                                                                                                                                                                                                                           |
| ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, End | a row picked up         | Step 3: moves it (Reordering).                                                                                                                                                                                                                                                                                                      |
| Enter, Space                                         | a row picked up         | Step 3: drops it.                                                                                                                                                                                                                                                                                                                   |
| Escape, Tab                                          | a row picked up         | Step 3: puts it back; Tab then moves on.                                                                                                                                                                                                                                                                                            |

Keys the tree doesn't use pass to the page: Alt with an arrow off Apple
platforms (Back), Meta with an arrow.

## ARIA and state attributes per state

| State                   | Part | Attributes                                                                                                                            |
| ----------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- |
| any                     | root | `role="tree"`, `aria-labelledby` (`labelledBy`), `tabindex="-1"` while a row is the tab stop                                          |
| `multiple` or checkable | root | + `aria-multiselectable="true"`, `data-multiple`                                                                                      |
| empty                   | root | `tabindex="0"`, `aria-describedby` = the empty part's id, `data-empty`                                                                |
| any                     | item | `role="treeitem"`, `aria-level`, `aria-posinset`, `aria-setsize`, `tabindex` `0` on the tab stop and `-1` on the rest, `--tree-level` |
| branch, closed          | item | `aria-expanded="false"`, `data-branch`                                                                                                |
| branch, open            | item | `aria-expanded="true"`, `data-branch`, `data-expanded`                                                                                |
| under a closed branch   | item | `hidden`                                                                                                                              |
| selectable              | item | `aria-selected="false"`                                                                                                               |
| selected                | item | `aria-selected="true"`, `data-selected`                                                                                               |
| checkable, unchecked    | item | `aria-checked="false"`, `data-checkable`                                                                                              |
| checkable, checked      | item | `aria-checked="true"`, `data-checkable`, `data-selected`                                                                              |
| checkable, mixed        | item | `aria-checked="mixed"`, `data-checkable`, `data-indeterminate`                                                                        |
| disabled                | item | `aria-disabled="true"`, `data-disabled`, still focusable; a link loses its `href`                                                     |
| link                    | item | `<a href role="treeitem">`, `data-link`; never `aria-selected` or `aria-checked`                                                      |
| current                 | item | `aria-current="page"`, `data-current`                                                                                                 |
| loading                 | item | `aria-busy="true"`, `data-loading`                                                                                                    |
| disabled tree           | root | `aria-disabled="true"`, every part `data-disabled`; no row has a `tabindex`                                                           |

`aria-level`, `aria-posinset` and `aria-setsize` are always written: the
rows are flat siblings, so the browser can't count them from the DOM (the
APG requires them when the structure isn't in the DOM). `aria-selected="false"`
is explicit on every row that can be selected, as Listbox's.

## Focus

Roving tabindex (`createRovingFocus`): DOM focus moves to the row, which
has `tabindex="0"` while it is the tab stop. The root has `tabindex="-1"`,
and focus on it moves to the tab stop.

- **Moving** focuses the row with `preventScroll`, then scrolls it into
  view (`block: 'nearest'`) after a key, as Listbox.
- **A press** focuses the row: a mouse or pen on pointer down, a touch on
  release (#266), so a touch that scrolls moves no focus.
- **Disabled rows** take focus, so a screen reader reads them and their
  description (Resolved questions 7). A disabled tree has no tab stop.
- **A branch closes around the focused row** (a press on an ancestor's
  toggle, `collapse()`, `collapseAll()`): focus moves to the nearest
  ancestor on screen, the branch that closed (`fallback`, React Aria's
  tree).
- **The focused row goes away** (its item removed): the next row on screen
  in the old order, else the previous, else the root (`createRovingFocus`'s
  recovery, #113).
- **Focus out** keeps the tab stop on the last focused row.

## Pointer and touch

- **A press** acts on release over the row it started on (`createPlainItemPress`),
  as Listbox's, for every pointer: Pressing a row.
- **Modifiers** (`multiple`): Shift+click selects the range from the anchor
  and selects no text; Ctrl+click and ⌘-click toggle, as a plain click
  does.
- **The toggle and checkbox parts** act on their own press, on release,
  without the row's.
- **Hover** marks the row with `data-hovered`, from a mouse or pen, never
  touch, never a disabled row. Hover doesn't move focus.
- **Other buttons** do nothing. A double click is two presses: a branch
  opens and closes again with `shouldExpandOnPress`, so a consumer that
  opens files on a double click turns it off.

## Styling tokens

| Token                | On                             | Meaning                                                                           |
| -------------------- | ------------------------------ | --------------------------------------------------------------------------------- |
| `--tree-level`       | item                           | The row's level, from 1, for indentation (`calc()` on padding).                   |
| `data-branch`        | every item part                | A branch, loaded or not.                                                          |
| `data-expanded`      | every item part                | An open branch.                                                                   |
| `data-selected`      | every item part                | Selected, or checked: as Listbox's options and Checkbox, so styles share a token. |
| `data-indeterminate` | every item part                | Checkbox `mixed`, as Checkbox's.                                                  |
| `data-checkable`     | every item part                | The row has a checkbox.                                                           |
| `data-focused`       | item                           | Has focus.                                                                        |
| `data-focus-visible` | item, root                     | Keyboard focus.                                                                   |
| `data-hovered`       | item                           | A mouse or pen is over it.                                                        |
| `data-pressed`       | item, itemToggle, itemCheckbox | Being pressed.                                                                    |
| `data-disabled`      | every item part, root          | The row, or the whole tree.                                                       |
| `data-link`          | every item part                | A link.                                                                           |
| `data-current`       | every item part                | The current page's row.                                                           |
| `data-loading`       | every item part                | Its children are loading.                                                         |
| `data-multiple`      | root                           | Several rows can be selected or checked.                                          |
| `data-empty`         | root                           | No items.                                                                         |
| `hidden`             | item, empty                    | A row under a closed branch; the empty part while there are items.                |
| `data-virtualized`   | root, scroller                 | Step 2: a `virtualizer` is set.                                                   |
| `data-moving`        | item                           | Step 3: picked up, or under the row that is.                                      |
| `data-dragging`      | item                           | Step 3: a pointer drags it, or the row it is under.                               |
| `data-drag-preview`  | the copy of a dragged row      | Step 3: the copy that follows the pointer (`bindDragPreview`).                    |

UniAria writes no styles but `--tree-level` and `hidden`, and while
virtualized the layout Listbox's virtualization writes (Virtualization).

## Expected spoken output

From `@guidepup/virtual-screen-reader` in Chromium, on the markup this
spec describes (probed on 2026-12-07). Real screen readers word positions
differently.

| Step                                    | Spoken                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| The tree                                | "tree, Files, orientated vertically"                                            |
| The tree, `multiple` or checkable       | "tree, Files, orientated vertically, multi-selectable"                          |
| An open branch, `single`                | "treeitem, Docs, expanded, level 1, position 1, not selected, set size 2"       |
| A selected child                        | "treeitem, Guide, level 2, position 1, selected, set size 1"                    |
| A closed branch                         | "treeitem, Src, not expanded, level 1, position 2, not selected, set size 2"    |
| A row under a closed branch             | not read                                                                        |
| A checkable branch, some leaves checked | "treeitem, Fruit, partially checked, expanded, level 1, position 1, set size 1" |
| A checked leaf                          | "treeitem, Apple, checked, level 2, position 1, set size 2"                     |
| A disabled leaf                         | "treeitem, Cherry, not checked, disabled, level 2, position 2, set size 2"      |
| A loading branch                        | "treeitem, Src, busy, expanded, level 1, position 1, set size 2"                |
| A row with label, description, extras   | "treeitem, Readme, Project notes 2 KB, level 1, position 1, set size 2"         |
| A row with extras and no label part     | "treeitem, License1 KB, level 1, position 2, set size 2"                        |
| A link to the current page              | "treeitem, Home, current page, level 1, position 1, set size 2"                 |
| A link that is a closed branch          | "treeitem, Guide, not expanded, level 1, position 2, set size 2"                |
| An empty tree with an empty part        | "tree, Files, No files, orientated vertically"                                  |

The hidden toggle and checkbox parts stay out of the name. Without the
`itemLabel` part, extras join the name ("License1 KB"), which is why the
label part exists. The selection modes add "selected" or "not selected" to
every row, which is why `none` has no `aria-selected` (Resolved questions 3).

## Agent bridge

| Kind   | State                                                                                                             | Actions                                                                                     | Items                  |
| ------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------- |
| `tree` | `expanded` ← `expandedKeys`; `value` and `multiple` with a selection mode; `checked` ← `value` with `isCheckable` | `setExpanded`, `expand`, `collapse`, `expandAll`, `collapseAll`; `setValue` or `setChecked` | every row, depth first |

UI SDK's kind, state and action names, so an agent's step for a UI SDK
tree works here (Resolved questions 14). Each action runs through the function
a person's input calls: `setValue` and `setChecked` refuse disabled rows
and links, `setChecked` cascades as a press does, and `expand` opens the
ancestors too. Items list every row as `{ value, label }` with the row's
text, rows under closed branches included, so an agent can name one and
`expand` shows it. `isClosed`: a value must be one of the rows. The
protocol's items carry no level.

## Adapter surface

```tsx
// React
const files = useBehavior(tree, {
  items, // [{ key: 'docs', textValue: 'Docs', items: [{ key: 'guide', textValue: 'Guide' }] }]
  selectionMode: 'single',
  defaultExpandedKeys: ['docs'],
  onAction: openFile,
});
// Every row, depth first: a branch before its children.
const flatten = (list: Item[]): Item[] =>
  list.flatMap((item) => [item, ...flatten(item.items ?? [])]);
const rows = flatten(items);
return (
  <div {...files.parts.root} aria-label="Files">
    {rows.map((item) => (
      <div key={item.key} {...files.getItemProps('item', item.key)}>
        <span {...files.getItemProps('itemToggle', item.key)} />
        <span {...files.getItemProps('itemLabel', item.key)}>
          {item.textValue}
        </span>
      </div>
    ))}
  </div>
);
```

```html
<!-- Custom elements: flat rows with their level (Resolved questions 13) -->
<uni-tree default-expanded-keys='["docs"]' selection-mode="single">
  <div data-uni="tree" aria-label="Files">
    <div data-element="Item" data-key="docs" data-level="1">
      <span data-element="ItemToggle" data-key="docs"></span>
      <span data-element="ItemLabel" data-key="docs">Docs</span>
    </div>
    <div data-element="Item" data-key="guide" data-level="2">
      <span data-element="ItemLabel" data-key="guide">Guide</span>
    </div>
    <div data-element="Item" data-key="readme" data-level="1">
      <span data-element="ItemLabel" data-key="readme">Readme</span>
    </div>
  </div>
</uni-tree>
```

`@uniaria/core/tree` exports `tree`, and the element registers from the
same subpath of `@uniaria/elements`. Attributes: `selection-mode`,
`checkable`, `check-strategy`, `disabled-keys`, `default-expanded-keys`,
`expand-on-press`, `current-key`, `loading-keys`, `disabled`,
`labelled-by`, from step 2 `item-size`, `measure-items`, `overscan` and
`initial-item-count`, and from step 3 `allows-reordering` and
`max-level`; properties `items`, `value`, `defaultValue`, `expandedKeys`
and `defaultExpandedKeys`, from step 2 `virtualizer`, and from step 3
`reorderAnnouncement`; events `valuechange`, `expandedkeyschange` and
`action`, from step 2 `renderedkeyschange`, and from step 3 `treereorder`
(not cancelable, as TagGroup's `remove`); methods `expand()`, `collapse()`,
`expandAll()` and `collapseAll()`. In markup, a row with `data-level`
deeper than the row before it is that row's child, and a row's
`data-href` is its link, which UniAria writes as its `href`, as in
MenuList's markup.

## Mapping from Cube UI Kit

Tree backs UI Kit's `Tree`, and later its `FilterPicker` tree mode (Not
part of Tree). UI Kit's names that differ, for the migration:

- `treeData` → `items`; a node's `title` → the consumer's rendered label,
  with `textValue` for typeahead; `children` → `items` (or
  `getChildren: (node) => node.children`); `isLeaf: false` with no children
  → `[]` children.
- `selectedKeys`, `defaultSelectedKeys` and `onSelect` → `value`,
  `defaultValue` and `onValueChange`. `isSelectable: false` →
  `selectionMode: 'none'`, which is the default here (UI Kit's is
  `single`).
- `checkedKeys`, `defaultCheckedKeys` and `onCheck` → `value`,
  `defaultValue` and `onValueChange` with `isCheckable` and
  `checkStrategy: 'branch'`. `halfChecked` is read from the rows
  (`data-indeterminate`, or `treeCheckStates()`). A node's
  `isCheckable: false` → `isItemCheckable`; `isCheckboxDisabled` → a
  disabled row (Not part of Tree).
- `expandedKeys` and `defaultExpandedKeys` keep their names; `onExpand` →
  `onExpandedKeysChange`. `autoExpandParent` → `expand(key)`.
- `loadData` → `onExpandedKeysChange` with `loadingKeys` (Loading).
- `isDisabled` keeps its name; a node's `isDisabled` → `isItemDisabled`.
- `aria-label` (default "Tree") → no default: the consumer names the tree.
- `menu`, `contextMenu` and `onAction(action, key)` → later (Not part of
  Tree); a row's own `action` event takes the key.
- `height` → the `scroller` part's height, with a `virtualizer`
  (Virtualization); `size`, `shape`, `containerPadding`, `itemProps` and
  `rowStyles` → the design system's.
- **Fixes.** A disabled row is read and its enabled children stay
  reachable. Space does one thing, not a check and a selection at once. A
  row's name is its label, not its label and its checkbox's.

## Differences from Cube UI Kit, React Aria, the APG and UI SDK

| #   | Topic                        | Cube UI Kit                     | React Aria                                   | The APG, UI SDK and Vaadin                                                              | UniAria                                                                  |
| --- | ---------------------------- | ------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Role                         | `treegrid` (React Aria's)       | `treegrid`: rows hold buttons and checkboxes | APG: `tree`; UI SDK: `tree`; Vaadin #5791: NVDA misses a treegrid row's `aria-expanded` | `tree`, no controls in rows (Resolved questions 1)                       |
| 2   | Structure                    | Flat rows, virtualized          | Flat rows                                    | APG: nested `group`s; UI SDK: nested groups, or flat from data                          | Flat rows with `aria-level`, closed ones `hidden` (Resolved questions 2) |
| 3   | Default selection            | `single`                        | `none`                                       | UI SDK: `single`                                                                        | `none` (Resolved questions 3)                                            |
| 4   | A press on a branch row      | Selects; the chevron opens      | Opens only with no selection, action or link | UI SDK: selects and opens (`expandOnPress`)                                             | Selects or checks, opens unless checkable (Resolved questions 4)         |
| 5   | Checkboxes                   | Beside selection; both at once  | None; a checkbox draws the selection         | APG: `aria-checked` or `aria-selected`, not both; UI SDK: both                          | `isCheckable` replaces selection (Resolved questions 5)                  |
| 6   | Checked value                | Every checked row (`branch`)    | —                                            | UI SDK: four strategies, `leaf` by default                                              | Four strategies, `leaf` by default                                       |
| 7   | Disabled rows                | Focusable, inert, don't open    | Skipped (`disabledBehavior: 'all'`)          | UI SDK: focusable and open                                                              | Focusable and open (Resolved questions 7)                                |
| 8   | Right on an open branch      | React Aria's                    | Into the row's controls                      | APG: first child                                                                        | First child (`treeKeyAction`)                                            |
| 9   | Lazy children                | `loadData`, once per key        | A load-more row                              | UI SDK: `loadChildren` with a signal                                                    | The consumer loads, `loadingKeys` (Resolved questions 8)                 |
| 10  | Virtualization               | Always                          | Optional                                     | UI SDK: keys follow data, for a virtualized list                                        | Optional, Listbox's props (Resolved questions 9)                         |
| 11  | Links                        | —                               | `href` rows, `NavigationTree`                | APG: `<a role="treeitem">`, Enter or Space; UI SDK: `current`                           | `href` rows, Menu's rules, `currentKey` (Resolved questions 10)          |
| 12  | Name                         | `aria-label` defaults to "Tree" | Required                                     | APG: required                                                                           | Required, development warns (Resolved questions 12)                      |
| 13  | The chevron                  | A button out of the tab order   | A labelled button out of the tab order       | UI SDK: `aria-hidden`; Vaadin #3433: hide toggle icons                                  | `aria-hidden`, pressable (`itemToggle`)                                  |
| 14  | Enter                        | React Aria's                    | Toggles a branch with no action              | APG: the default action; UI SDK: a press                                                | A press (Pressing a row)                                                 |
| 15  | Space                        | Checks and selects              | Selects                                      | APG: toggles selection; UI SDK: checks, else selects                                    | A press: checks, or selects                                              |
| 16  | Escape                       | Clears the selection            | Clears the selection                         | APG: nothing                                                                            | Not handled                                                              |
| 17  | Ancestors of the current row | `autoExpandParent`              | —                                            | UI SDK: `current` opens them                                                            | The consumer's, `expand()` (Links)                                       |
| 18  | Announcing expansion         | —                               | —                                            | UI SDK: announces on Apple only                                                         | `aria-expanded` only                                                     |
| 19  | Picking a row up with keys   | — (drag only)                   | Alt+Enter where Enter acts                   | UI SDK: Enter or Space                                                                  | Alt+Enter (Reordering)                                                   |
| 20  | Where a row drops            | Rows that take children         | Anywhere, `onMove`                           | UI SDK: `accepts()`, collapsed items by pointer                                         | The top level or an open branch (Reordering)                             |

## Deviations from the WAI-ARIA pattern

- **Flat rows** instead of `group`s holding a branch's children (Resolved
  questions 2). The APG allows it: it requires `aria-level`,
  `aria-posinset` and `aria-setsize` when the structure isn't in the DOM,
  and Tree writes them on every row.
- **Selection doesn't follow focus**, and Space and Enter do the same: the
  APG allows both.
- **Disabled rows open and close** (Resolved questions 7); the APG doesn't
  cover disabled rows.

## Changes outside this spec

- **Root AGENTS.md:** Tree in the first scope, with its element
  `<uni-tree>`; Tree's `expand`, `collapse`, `expandAll` and `collapseAll`
  in the list of components with actions.
- **The agent bridge spec:** a Tree row in its Components table.
- **The change details spec:** Tree's rows in its Components table.
- **The custom-element contract:** items read from markup nest by a
  level (`ItemsAdoption` reads one level of sections today; Resolved questions
  13). It needs the owner's approval.
- **The interaction layer** (step 2): virtualizing a tree on roving focus,
  which keeps the focused row rendered and pages by data
  (`docs/_internal/interaction-layer.md`): `createRovingFocus`'s
  `layout()`.
- **The interaction layer** (step 3): `createTreeReorder` passes rows
  whose element is `hidden` as rows it has none, so a tree that renders
  every row moves a row past a closed branch's rows.

## Resolved questions

Decided by @tenphi on 2026-12-07, each as recommended.

1. **Tree or treegrid.** (a) `role="tree"`: rows hold no controls, the
   chevron and the checkbox are `aria-hidden` drawings, and the row carries
   `aria-expanded` and `aria-checked`. (b) `role="treegrid"`, as React Aria
   and UI Kit: the chevron, a checkbox and a menu button are real controls
   in the row. Decided: (a) (owner, 2026-12-07). It is the APG's tree view,
   what `treeKeyAction` serves and `checkPattern('tree')` checks, and what
   UI SDK does. A treegrid's row controls need Left and Right inside the
   row, which conflict with opening and closing, and NVDA misses a treegrid
   row's `aria-expanded` in cell focus (Vaadin #5791). A treegrid comes
   with the grid mode and inline actions spec, for UI Kit's row menus.
2. **Structure.** (a) Flat rows in every adapter: every row a child of the
   root, with `aria-level`, `aria-posinset` and `aria-setsize`, closed ones
   `hidden`. (b) The APG's nested structure: a branch's children in a
   `group` inside its row. Decided: (a) (owner, 2026-12-07). Opening a
   branch writes attributes and renders nothing; the rows match
   `visible()`, roving focus and virtualization; and a row's `keydown` and
   `focusin` never reach another row, as they would bubble through nested
   rows. React Aria, UI Kit and VS Code's tree are flat; the APG allows it
   with the three attributes.
3. **Selection modes and the name of the selection.** (a) `selectionMode`
   `'none' | 'single' | 'multiple'`, default `'none'`, and the selected keys
   in `value`, as Listbox and MenuList (Tabs, CheckboxGroup and
   DisclosureGroup call theirs `value` too). (b) Default `'single'`, as UI
   Kit and UI SDK. (c) The keys in `selectedKeys`, as React Aria, and the
   naming rule's example. Decided: (a) (owner, 2026-12-07). A tree most
   often opens what a row stands for (a page, a file, a filter), and
   `aria-selected` on every row adds "not selected" to each (Expected
   spoken output). `value` is what every UniAria component that selects
   keys calls them; root AGENTS.md's naming rule cites `selectedKeys`,
   which no component has.
4. **What a press on a row does.** (a) As Pressing a row: a link opens;
   otherwise the row is checked or selected, a branch without a checkbox
   also opens or closes (`shouldExpandOnPress`, default `true`), and
   `action` reports it; the toggle part only opens and closes. Enter and
   Space do what a press does. (b) React Aria's: a press opens a branch
   only when the tree has no selection, no action and no link; otherwise
   only the chevron and the keys open it. Decided: (a) (owner,
   2026-12-07). UI SDK's `expandOnPress` and VS Code's tree work this way,
   a navigation tree needs it, and `shouldExpandOnPress: false` gives (b)
   for a tree that opens files on a double click.
5. **Checkboxes and selection.** (a) `isCheckable` makes rows checkboxes:
   `value` holds the checked keys, rows take `aria-checked` (with `mixed`)
   and no `aria-selected`, and `selectionMode` is ignored. (b) Two
   bindables, `value` for the selection and `checkedKeys` for the
   checkboxes, both at once (UI Kit, UI SDK). Decided: (a) (owner,
   2026-12-07). The APG strongly advises one state per row; UI Kit's Space
   both checks and selects; MenuList's checked items are its `value` too;
   and the tree checkbox functions already read a `value`. A row that
   opens details while rows are checked uses `action`. The strategy
   defaults to `leaf` (UI SDK, the tree collection); UI Kit's
   `checkedKeys` is `branch`.
6. **Expansion.** `expandedKeys`, `defaultExpandedKeys` and
   `expandedKeysChange`, a bindable of the open branches, with the actions
   `expand(key)` (opening its ancestors too), `collapse(key)`,
   `expandAll()` and `collapseAll()`. React Aria's and UI Kit's name.
   DisclosureGroup calls its open sections `value`, but a tree's `value` is
   its selection. Decided: as written (owner, 2026-12-07).
7. **Disabled rows.** (a) Focusable, read as disabled, and they open and
   close, but don't select, check, act or follow a link (UI SDK, and the
   tree collection's `isFocusableWhenDisabled`). (b) Focusable and inert,
   closed for good (UI Kit). (c) Skipped (React Aria, Listbox). Decided:
   (a) (owner, 2026-12-07). A screen reader hears the row and its
   description, as Menu decided, and a disabled folder's enabled files
   stay reachable.
8. **Lazy children.** (a) The consumer's: `[]` children mark a branch not
   loaded, opening reports `expandedKeysChange`, and `loadingKeys` marks it
   busy. (b) A `loadChildren(key, { signal })` prop returning a promise, as
   UI SDK, with UniAria tracking loading and failure. Decided: (a) for the
   first version (owner, 2026-12-07). It needs no promises in the
   definition and fits any data layer; (b) can come on top.
9. **Virtualization.** (a) Step 2, with Listbox's props (`virtualizer`,
   `itemSize`, `shouldMeasureItems`, `overscan`, `initialItemCount`) on the
   rows on screen. (b) In the first version. Decided: (a) (owner,
   2026-12-07). Roving focus doesn't virtualize yet (it must keep the
   focused row rendered and page by data), and rendering only
   `visibleKeys` holds large trees until then.
10. **Links.** Rows with an `href` in the first version, opening by Menu's
    rules (#266), never selected or checked, with `currentKey` for
    `aria-current="page"` and the first tab stop. Decided: as written
    (owner, 2026-12-07); a navigation tree is one of the three uses.
11. **Reordering.** (a) Step 3, opt in, with `createTreeReorder` and an
    `onTreeReorder` callback. Its keys pick a row up with Enter or Space,
    which a row uses as a press, so step 3 picks up from a handle part or
    other `grabKeys()`. (b) A separate spec later. Decided: (a) (owner,
    2026-12-07); the building block exists, and UI Kit's tree table needs
    it.
12. **Name.** (a) The root is the tree, named by `aria-label`,
    `aria-labelledby` or `labelledBy`, as MenuList and Toolbar; development
    warns without one. (b) Field around it, with label, description and
    error parts, as Listbox. Decided: (a) (owner, 2026-12-07). A tree isn't
    a form field; a tree that picks a form value is the later tree select,
    which can compose Field.
13. **Custom element markup.** (a) Flat rows in the markup, each with a
    `data-level` the element reads (1 by default), so the element builds
    nested items from levels: `ItemsAdoption` gains nesting by a level
    attribute. (b) Nested rows, a branch's children in a wrapper inside it.
    (c) No markup: `items` only. Decided: (a) (owner, 2026-12-07). It
    matches the rows every adapter renders (question 2), and a static tree
    in HTML stays possible. Markup trees are static, so a branch not loaded
    comes from `items`.
14. **The `agent` field.** Kind `tree`; state `expanded`, and `value` with
    `multiple` while it selects or `checked` while it checks; actions
    `setExpanded`, `expand`, `collapse`, `expandAll`, `collapseAll`, and
    `setValue` or `setChecked`; every row as an item, and `isClosed`.
    Decided: as written (owner, 2026-12-07), UI SDK's names, so its agents'
    steps work.
