# Menu spec

Status: draft

## Summary

A menu is a list of actions or options in a popup: a row's "More actions"
button, a "Sort by" picker with radio items, a right-click menu on a file.
Unlike Listbox, which picks a value, a menu's items run actions; some items
check and uncheck, and some are links. Two definitions, as Listbox and
Select:

- **MenuList** (`menuList`, `name: 'menu-list'`) is the control: a
  `role="menu"` list of items, groups and their selection, keys, typeahead
  and actions. It has no popup, so a later command palette can put it under
  a search field (Open questions 2).
- **Menu** (`menu`) is the composite: a trigger, MenuList and Popover
  (`ctx.use`), as Select is a trigger, Listbox and Popover. It opens from a
  button press, a long press, or a context menu on a target part, and a
  `menu` inside an item of another opens as its submenu.

Cube UI Kit's `Menu` and `MenuTrigger` (React Aria's `useMenu`,
`useMenuItem` and `useMenuTrigger`, plus UI Kit's own submenus, context
menus and links) are the starting point, as the component workflow asks for
collections and overlays. React Aria stays the reference for browser and
assistive-technology edge cases, and UI SDK's `menu` for what it adds.
Every place they differ is in
[Differences](#differences-from-cube-ui-kit-react-aria-and-the-apg), with
the choice made here or left to [Open questions](#open-questions).

- **WAI-ARIA pattern:** [Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)
  and [Menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)
  (`references/aria-practices/content/patterns/menu-button/` and
  `.../menubar/`).
- **Builds on:** MenuList: `createListCollection` with groups,
  `createRovingFocus` (vertical, wrapping, focusable disabled items,
  typeahead, page keys), `createItemPress`, `createHover`. Menu: MenuList,
  Popover and Button (`ctx.use`), `createPress`'s long press,
  `createContextMenu`, `createPosition`, the layer stack.
- **Owner:** a submenu's `menu` owns nothing; it finds the menu it opens
  from through `ctx.owner(menu)` (Submenus). On elements, a `<uni-menu>`
  inside an item of another `<uni-menu>` is its submenu.
- **Custom elements:** yes, `<uni-menu-list>` and `<uni-menu>`, hosting
  consumer markup. Items come from the `items` property, or from the markup
  (`data-element="Item"` with `data-key`), as Listbox's do.

Already decided elsewhere, and kept:

- Popover leaves menus and anchoring to a point to this spec
  (`../popover/spec.md`, Not part of Popover).
- Listbox leaves actions and links to Menu (`../listbox/spec.md`).
- The items spec leaves interactive extras in menu items and keyboard
  shortcuts to Menu (`../button/items.md`, Not part of this spec).
- A command palette waits for Menu (`../composition.md`).
- `checkPattern('menu')` already expects `aria-haspopup="menu"` or `"true"`
  and `aria-expanded` on the trigger, focus in the menu while it is open,
  and `aria-checked` on checkable items
  (`packages/testing/src/pattern/pattern-popups.ts`).

### Phases

The spec covers all of Menu. It is built in three steps, each with its own
conformance scenarios and pull requests:

1. **MenuList and Menu with a button:** press and long press, action items,
   links, checkbox and radio items in groups, shortcuts, closing on select,
   typeahead, the agent bridge.
2. **Context menus:** the `target` part and anchoring to a point
   (Positioning).
3. **Submenus:** a nested `menu`, with the safe area a pointer crosses to
   reach it (Submenus).

### Not part of Menu

- **Inline actions** (UI Kit's `actions`: buttons beside an item's label,
  reached with Left and Right). The items spec routed them here; they need
  their own keys inside a menu, and grow this spec a lot. Extras stay
  non-interactive for now, and inline actions come in a later spec, with
  the grid mode for lists (Open questions 12).
- **A menubar**, **a command palette** (Autocomplete driving a MenuList with
  virtual focus), **a small-screen tray** (UI Kit's `mobileType`: the
  design system's), **pending actions** (UI SDK's async `onAction`) and
  React Spectrum 2's **unavailable items** (a disabled item that opens help).
- **Running shortcuts.** An item can show its shortcut, but Menu doesn't
  listen for it: the app does, with `matchesShortcut()`, whether the menu is
  open or not (Open questions 11).
- **Virtualization.** A menu is short. MenuList's item parts are lazy, as
  Listbox's, so `virtualizer` can come later.

## Anatomy

MenuList:

| Part  | Element                    | Attributes UniAria owns                                                                                                                                                                             | Notes                                                                                  |
| ----- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| root  | any; usually `div` or `ul` | `data-uni="menu-list"`, `role="menu"`, `id` (unless it has one), `aria-orientation="vertical"`, `aria-labelledby` (`labelledBy`), `aria-disabled` while disabled, `tabindex="-1"`; state attributes | The list itself. Focus sits on an item, never here: focus on it moves to the tab stop. |
| empty | any; outside the root      | `id` (unless it has one), `hidden` while there are items                                                                                                                                            | Optional. What shows when `items` is empty.                                            |

Item parts, one per item, from `connectItem(part, key)`:

| Part            | Element                 | Attributes UniAria owns                                                                                                                                                                                                                   | Notes                                                                                                                                                |
| --------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| item            | any; `a` for a link     | `role` (`menuitem`, `menuitemcheckbox` or `menuitemradio`), `id`, `tabindex` (roving), `aria-checked` (checkable items), `aria-disabled`, `aria-labelledby`, `aria-describedby`, `href` (links, removed while disabled); state attributes | One per item that isn't a group. Its name is its text, or its `itemLabel` while rendered.                                                            |
| itemLabel       | any, inside the item    | `id`                                                                                                                                                                                                                                      | Optional. When rendered, it names the item (`aria-labelledby`), so the description and the shortcut stay out of the name.                            |
| itemDescription | any, inside the item    | `id`                                                                                                                                                                                                                                      | Optional. Describes the item (`aria-describedby`), like the reason a disabled item can't run.                                                        |
| itemShortcut    | any, inside the item    | `id`, `aria-hidden="true"`                                                                                                                                                                                                                | Optional. The shortcut as shown ("⌘C"). Hidden itself; the item gets `aria-keyshortcuts` and its spoken form in the description (Open questions 11). |
| itemExtras      | any, inside the item    | `id`                                                                                                                                                                                                                                      | Optional. Badges, icons, a count: nothing that takes focus or a press of its own (Not part of Menu).                                                 |
| group           | any; usually `div`      | `role="group"`, `aria-labelledby`; state attributes                                                                                                                                                                                       | One per item with children (a section). Groups don't nest.                                                                                           |
| groupLabel      | any, first in the group | `role="presentation"`, `id`                                                                                                                                                                                                               | Names the group. `presentation`, as React Aria's section heading, so screen readers don't read it again as text after the group's name.              |

Separators are the consumer's markup between items: `<hr>` or
`role="separator"`. They hold no behavior, so UniAria writes nothing on
them; the arrows and typeahead skip them, since they aren't items.

Menu: Popover's parts, with MenuList's root as its `list` part and its item
parts as its own (`data-element="Item"` and the rest).

| Part                             | Element            | Attributes UniAria owns                                                                                                                   | Notes                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| trigger                          | `button`           | Button's; `id` (unless it has one), `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` = the list's id while open; state attributes | Outside the root: `data-uni-part="menu-trigger"`. Absent for a context menu and a submenu. `aria-haspopup` the consumer set (`dialog`) is kept (Vaadin #511).                                                                             |
| target                           | any                | none (Context menus)                                                                                                                      | Outside the root: `data-uni-part="menu-target"`. Phase 2. Its context menu opens the menu at the pointer. No `aria-haspopup`: no ARIA attribute says "has a context menu" (w3c/aria#1971).                                                |
| anchor                           | any                | none                                                                                                                                      | Outside the root: `data-uni-part="menu-anchor"`. Optional, as Popover's: the menu is placed against it instead of the trigger. For a context menu in CSS mode, UniAria places it at the point (Positioning).                              |
| root                             | any; usually `div` | Popover's (`id`, `popover="manual"`, `data-placement`, positioning styles); `role="presentation"`, no `tabindex`, no name                 | The popup. The list is the menu, so the popup is a box only: React Spectrum's popover is `presentation`, and a role-less `popover` element is an unnamed `group` in Chromium and Firefox (Vaadin #13239, Open questions 13).              |
| header, footer                   | any                | state attributes                                                                                                                          | Optional, in the root around the list: a title, a search hint, a "Manage…" button. Outside `role="menu"`, as UI Kit's, so the arrows never reach them; Tab does nothing in a menu (Keyboard), so a control there is for the pointer only. |
| list                             | any; usually `div` | MenuList's root, marked `data-element="List"`; `aria-labelledby` = the trigger (or the parent item, for a submenu)                        |                                                                                                                                                                                                                                           |
| arrow                            | any                | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |
| triggerLabel, triggerDescription | inside the trigger | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |
| triggerFrame, triggerExtras      | around and beside  | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |

Popover's `title`, `description` and `close` parts are left out (`null`
mappings): the list's name is its trigger's, and Escape and a press outside
close a menu.

State attributes on every Menu part: Popover's `data-open`,
`data-entering` and `data-exiting`.

## Props

MenuList:

| Prop             | Type                                           | Default                    | Bindable | Change event  | Notes                                                                                                                                   |
| ---------------- | ---------------------------------------------- | -------------------------- | -------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| items            | `readonly Item[]`                              | `[]`                       | no       | —             | The items and groups, in order. A property on the element; without it, the element reads its items from the markup, as Listbox's.       |
| getKey           | `(item: Item) => string`                       | `item.key`                 | no       | —             | Unique across the menu, groups included.                                                                                                |
| getTextValue     | `(item: Item) => string`                       | `item.textValue`           | no       | —             | What typeahead matches.                                                                                                                 |
| isItemDisabled   | `(item: Item) => boolean`                      | `item.isDisabled === true` | no       | —             | A disabled item still takes focus, so its name and description are read (Open questions 4).                                             |
| getChildren      | `(item: Item) => readonly Item[] \| undefined` | `item.items`               | no       | —             | An item with children is a group.                                                                                                       |
| getHref          | `(item: Item) => string \| undefined`          | `item.href`                | no       | —             | An item with an `href` is a link: render an `<a>`. It is always a `menuitem`, never checkable, even in a selectable group (UI Kit).     |
| disabledKeys     | `readonly string[]`                            | `[]`                       | no       | —             | Disabled too, as Listbox's.                                                                                                             |
| selectionMode    | `'none' \| 'single' \| 'multiple'`             | `'none'`                   | no       | —             | For items outside a group, and groups that don't set their own. `single` items are radios, `multiple` items checkboxes.                 |
| getSelectionMode | `(group: Item) => SelectionMode \| undefined`  | `group.selectionMode`      | no       | —             | A group's own mode, so "Sort by" is radios and "Show" checkboxes in one menu (Open questions 5). `undefined` takes `selectionMode`.     |
| value            | `readonly string[]`                            | `[]`                       | yes      | `valueChange` | The checked keys, across every group. A radio group holds at most one of its keys.                                                      |
| shouldFocusWrap  | `boolean`                                      | `true`                     | no       | —             | The arrows go from the last item to the first and back (React Aria, UI Kit). Attribute `focus-wrap`; `focus-wrap="false"` turns it off. |
| isDisabled       | `boolean`                                      | `false`                    | no       | —             | Every item is disabled.                                                                                                                 |
| labelledBy       | `string \| undefined`                          | —                          | no       | —             | Ids that name the list. Menu passes its trigger's.                                                                                      |

Menu: MenuList's, Popover's `isOpen` (`defaultOpen`, `openChange`),
`isDismissable`, `isKeyboardDismissDisabled`,
`shouldCloseOnInteractOutside`, `isDisabled`, `shouldRestoreFocus`,
`positionTryFallbacks` and `labelledBy`, and:

| Prop                | Type                     | Default                       | Bindable | Change event | Notes                                                                                                                                                   |
| ------------------- | ------------------------ | ----------------------------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| triggerMode         | `'press' \| 'longPress'` | `'press'`                     | no       | —            | `longPress`: a press runs the trigger's own `press`, and a long press (or Alt+ArrowDown) opens the menu (React Aria, UI Kit). Attribute `trigger-mode`. |
| shouldCloseOnSelect | `boolean \| undefined`   | —                             | no       | —            | `undefined` follows React Aria's rules (Pointer and touch); `true` or `false` overrides them for every item. Attribute `close-on-select`.               |
| positionArea        | `PositionArea`           | `'block-end span-inline-end'` | no       | —            | Below the trigger, from its start edge (UI Kit's `bottom start`). A submenu takes `'inline-end span-block-end'`: beside its item, from its top.         |

Popover's `isNonModal` and `shouldFocusOnOpen` aren't Menu's: a menu is
modal (Open questions 7), and focus always moves into it.

## Events

| Event         | Detail              | When                                                                                                                          |
| ------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `action`      | `string` (the key)  | An item runs: a press, Enter, or Space on an action item. Not for a link, which navigates, or a disabled item. MenuList's.    |
| `valueChange` | `readonly string[]` | A checkable item is pressed. MenuList's; with change details (`reason: 'option'`).                                            |
| `openChange`  | `boolean`           | Popover's: the trigger, an item, a dismissal or a parent menu opens or closes it. Menu's.                                     |
| `dismiss`     | `{ reason }`        | Popover's. Menu adds no reasons: an item closing the menu reports `openChange(false)` with `reason: 'option'`, not a dismiss. |

A checkable item reports `action` too, after `valueChange`, so one handler
can hear every item (React Aria's `onAction` runs for every item).

## Public state

MenuList:

| Field      | Type                | Meaning                              |
| ---------- | ------------------- | ------------------------------------ |
| value      | `readonly string[]` | The checked keys.                    |
| focusedKey | `string \| null`    | The item with focus, `null` outside. |
| isDisabled | `boolean`           |                                      |

Menu: MenuList's, and Popover's `isOpen` and `placement`.

## Actions

Menu's: Popover's `open()` and `close()`. `open()` focuses the first
enabled item, as a press does. MenuList has none.

## Selection

- Each group has a mode, its own (`getSelectionMode`) or the menu's
  (`selectionMode`). Items outside groups take the menu's.
- `none`: items run actions (`menuitem`).
- `single`: items are radios (`menuitemradio`). Pressing one checks it and
  unchecks the rest of its group; pressing the checked one keeps it
  checked, as a radio does. The group's name is the radio set's name.
- `multiple`: items are checkboxes (`menuitemcheckbox`). Pressing one
  toggles it.
- `value` is one flat list of checked keys across groups, so one bindable
  holds the whole menu, and keys stay unique. A key the menu doesn't have
  stays in `value` untouched.
- A link in a selectable group stays a `menuitem` (UI Kit: a destination
  can't be checked).

## Keyboard

| Key                                  | Where                     | Behavior                                                                                                                 |
| ------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Enter, Space                         | trigger                   | Opens the menu, focus on the first enabled item. In `longPress` mode they run the trigger's `press`.                     |
| ArrowDown                            | trigger                   | Opens the menu, focus on the first enabled item (React Aria, UI Kit; the APG makes it optional).                         |
| ArrowUp                              | trigger                   | Opens the menu, focus on the last enabled item.                                                                          |
| Alt+ArrowDown, Alt+ArrowUp           | trigger, `longPress` mode | Opens the menu, as ArrowDown and ArrowUp (React Aria).                                                                   |
| ArrowDown, ArrowUp                   | item                      | The next or previous item, disabled ones included; wraps with `shouldFocusWrap`.                                         |
| Home, End                            | item                      | The first or last item.                                                                                                  |
| Page Down, Page Up                   | item                      | By a page of the list, as Listbox's.                                                                                     |
| A printable character                | item                      | Typeahead: the next item whose text starts with what was typed.                                                          |
| Enter                                | item                      | Runs it (Pointer and touch, Closing). A link follows its `href`, natively. A submenu trigger opens its submenu.          |
| Space                                | item                      | Runs it, as Enter, except that a checkable item stays open (React Aria). On a link, nothing: Space doesn't follow links. |
| ArrowRight (ArrowLeft right to left) | submenu trigger           | Opens its submenu, focus on its first enabled item.                                                                      |
| ArrowLeft (ArrowRight right to left) | item in a submenu         | Closes the submenu, focus back on its trigger item.                                                                      |
| Escape                               | item                      | Closes this level, focus back on its trigger (the button, or the parent item for a submenu).                             |
| Tab, Shift+Tab                       | item                      | Closes every level; focus moves on from the trigger, as Select's (its Resolved questions 5). No item runs.               |

Keys with Ctrl, Alt or ⌘ (other than the ones above) are left to the page.

## ARIA and state attributes per state

| State                     | Part         | Attributes                                                                             |
| ------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| closed                    | trigger      | `aria-haspopup="menu"`, `aria-expanded="false"`                                        |
| open                      | trigger      | `aria-expanded="true"`, `aria-controls` = the list's id, `data-open`                   |
| open                      | list         | `role="menu"`, `aria-labelledby` = the trigger's id                                    |
| any                       | item         | `role="menuitem"`, `tabindex` `0` on the focused item and `-1` on the rest             |
| checkable, checked        | item         | `role="menuitemcheckbox"` or `"menuitemradio"`, `aria-checked="true"`, `data-selected` |
| checkable, unchecked      | item         | `aria-checked="false"`                                                                 |
| disabled                  | item         | `aria-disabled="true"`, `data-disabled`, still focusable; a link loses its `href`      |
| link                      | item         | `<a href role="menuitem">`, never `aria-checked`                                       |
| submenu trigger           | item         | `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open                    |
| submenu open              | item         | `aria-expanded="true"`, `data-open`, `tabindex="-1"`, so Shift+Tab leaves (React Aria) |
| submenu trigger, disabled | item         | no `aria-haspopup` (React Aria): it opens nothing                                      |
| any                       | group        | `role="group"`, `aria-labelledby` = its label's id                                     |
| any                       | itemShortcut | `aria-hidden="true"`; the item has `aria-keyshortcuts`                                 |

`aria-posinset` and `aria-setsize` aren't written: every item is rendered,
so browsers count them (React Aria writes them only while virtualized).

## Focus

- **Opening** moves focus to the first enabled item (the last for ArrowUp),
  for every way of opening, a pointer included (UI Kit, the APG, Select's
  Resolved questions 4; Open questions 3). `data-focus-visible` shows only
  for a keyboard opening, as modality decides.
- **With no enabled item**, the first item takes focus; with no item, the
  list does, and the `empty` part is read through `aria-describedby`.
- **Closing** returns focus to the trigger, a task later, unless an item's
  action moved focus elsewhere first, like a "Rename" that focuses a field
  (UI Kit's fix: focus restored over it was a bug). A context menu returns
  focus to where it was before it opened.
- **A submenu** opened with a key or a press takes focus to its first item;
  opened by hover, focus stays on its trigger item until Right, Enter or a
  move into the submenu (React Aria; Open questions 8). Closing it returns
  focus to its trigger item.
- **Tab** closes every level and focus moves on from the trigger: Popover's
  modal focus handling, with the trigger as the place Tab leaves from.
- **Hover** moves focus to the item under a mouse or pen, unless focus is
  visible, as React Aria and UI Kit do, so the keyboard and the pointer
  share one focused item.

## Pointer and touch

- **Opening.** A mouse or pen opens the menu on press start; touch on
  release (React Aria). A press on the trigger of an open menu closes it.
- **Press, drag, release.** A mouse or pen pressing the trigger, moving
  10 px onto an item and releasing there runs it, as Select's (its Resolved
  questions 6).
- **Long press mode.** A press runs the trigger's own `press`; holding
  500 ms opens the menu (`createPress`'s long press), and
  `longPressDescription` tells screen readers ("Long press or press Alt +
  ArrowDown to open menu", React Aria's text, through the trigger's
  description).
- **Pressing an item** runs it on release, as a button does.
- **Closing** after an item runs (`shouldCloseOnSelect` unset), React
  Aria's rules:
  - an action item or a link: closes;
  - Enter on any item: closes;
  - Space on a checkable item: stays open;
  - a pointer on a checkbox item (`multiple`): stays open;
  - a pointer on a radio item (`single`): closes.
  - A disabled item does nothing, and the menu stays open.
- **Outside.** The menu is modal: the page is hidden from assistive
  technology but not inert, and one press outside closes every level and
  acts on what it hit (UniAria's popovers, root AGENTS.md). A press inside
  any level of the open tree keeps them all open.
- **Scrolling** the trigger out of view closes the menu (Popover).
- **Touch** gets no hover: a tap on a submenu trigger opens the submenu.

## Context menus

Phase 2.

- The `target` part takes `createContextMenu`: a right click, Shift+F10,
  the Menu key, Control+click on a Mac, a long press on Android and on iOS
  (the 500 ms hold `dom/context-menu.ts` adds).
- The menu opens at the point asked, from a pointer, or at the target's
  center from a key (`createContextMenu`'s `x` and `y`).
- A context menu asked for on the target while the menu is open moves the
  menu to the new point (UI Kit).
- A right click outside closes it, and the browser's own menu opens there,
  since the press isn't prevented (React Aria).
- While `isDisabled`, nothing is prevented: the browser's menu opens.
- The target gets no `aria-haspopup`, `aria-expanded` or `aria-controls`
  (React Aria, w3c/aria#1971). The docs ask for a visible "More" button too,
  since a context menu is hard to find for many people.

### Positioning

`createPosition` places a part against an element. A context menu needs a
point (Open questions 10):

- **Script mode** places the menu against a zero-size rect at the point,
  with Popover's flips.
- **CSS mode** needs an element for `position-anchor`. UniAria moves the
  consumer's `anchor` part to the point (`position: fixed`, `left`, `top`,
  zero size) while open, and the menu anchors to it. Without an `anchor`
  part, development warns and the menu opens against the target.
- A `position: fixed` anchor inside a transformed ancestor is placed
  against that ancestor, not the viewport, so the docs say to keep the
  anchor outside transformed boxes (UI Kit portals its anchor to `body`
  for this; UniAria creates no nodes).

## Submenus

Phase 3.

- **Model.** A `menu` inside an item of another menu is its submenu, as the
  APG nests the submenu's list right after its item: `nested('menu')` in
  conformance, `useBehavior(menu)` inside the item in React and Vue, a
  `<uni-menu>` inside the item on elements. It finds the menu it opens from
  through `ctx.owner(menu)`, and its trigger item by key: the `triggerKey`
  prop in React and Vue, the key of the item it sits in on elements (Open
  questions 1).
- **Trigger item.** The parent writes the item's `aria-haspopup`,
  `aria-expanded` and `aria-controls` (the submenu registers through the
  owner link); the submenu has no `trigger` part, so nothing is bound
  twice to one element. The trigger item runs no action of its own.
- **Opening.** Enter, Space, ArrowRight (ArrowLeft right to left) and a
  press open it with focus inside. A mouse or pen resting on the item for
  200 ms opens it with focus on the item (React Aria, UI Kit).
- **One per level.** Opening a submenu closes its open siblings, and focus
  or hover on another item of the parent closes it.
- **Safe area.** A pointer moving from the trigger item toward the open
  submenu crosses other items. While it moves inside the triangle from the
  pointer to the submenu's near edge, those items don't take hover or
  focus, until it rests for 300 ms (UI SDK's method, which needs no
  `pointer-events` changes on the parent, unlike React Aria's). This is a
  new `dom/` primitive, `createSafeArea`.
- **Closing.** Escape and ArrowLeft close one level. Choosing an item
  closes the whole tree. A press outside every level closes them all.
  Closing a menu closes its submenus (the layer stack does this already).
- **`action` and `valueChange`** are the submenu's own: a consumer listens
  on each menu, as React Aria's submenus take their own `onAction`.

## Styling tokens

| Token                                        | On               | Meaning                                                     |
| -------------------------------------------- | ---------------- | ----------------------------------------------------------- |
| `data-open`, `data-entering`, `data-exiting` | every Menu part  | Popover's.                                                  |
| `data-placement`                             | root, arrow      | Popover's: the side it landed on.                           |
| `data-focused`                               | item             | Has focus.                                                  |
| `data-focus-visible`                         | item, trigger    | Keyboard focus.                                             |
| `data-hovered`                               | item, trigger    | A mouse or pen is over it.                                  |
| `data-pressed`                               | item, trigger    | Being pressed.                                              |
| `data-selected`                              | item             | Checked, as Listbox's options, so styles share a token.     |
| `data-disabled`                              | item, every part | The item, or the whole menu.                                |
| `data-checkable`                             | item             | `checkbox` or `radio`, for the indicator's space and shape. |
| `data-link`                                  | item             | A link.                                                     |
| `data-open`                                  | item             | Its submenu is open.                                        |
| `data-empty`                                 | list             | No items.                                                   |
| `hidden`                                     | empty            | While there are items.                                      |

The positioning styles are Popover's. No other CSS variables.

## Expected spoken output

From `@guidepup/virtual-screen-reader`, on the markup this spec describes
(probed on 2026-12-06). Real screen readers count positions differently.

| Step                       | Spoken                                                 |
| -------------------------- | ------------------------------------------------------ |
| Trigger, closed            | "button, Actions, not expanded, has popup menu"        |
| Trigger, open              | "button, Actions, 1 control, expanded, has popup menu" |
| The list                   | "menu, Actions, orientated vertically"                 |
| Focus on an item           | "menuitem, Rename, position 1, set size 5"             |
| An item with a description | "menuitem, Duplicate, Makes a copy, …"                 |
| A disabled item            | "menuitem, Delete, disabled, …"                        |
| A group                    | "group, Sort by"                                       |
| Radio items                | "menuitemradio, Name, checked, position 1, set size 2" |
| A checkbox item            | "menuitemcheckbox, Show hidden files, not checked"     |
| A submenu trigger          | "menuitem, Share, not expanded, has popup menu, …"     |

Without the `itemLabel` part, a description inside the item joins its name
("DuplicateMakes a copy"), which is why the label part exists. A shortcut
marked `aria-hidden` stays out of the name ("Rename", not "RenameF2").

## Agent bridge

| Kind   | State                                        | Actions                               | Items     |
| ------ | -------------------------------------------- | ------------------------------------- | --------- |
| `menu` | `open`; `value` when any group is selectable | `setOpen`, `activate` (an item's key) | its items |

`activate` runs through the function a press calls, so it checks a
checkable item, follows a link (through the item element's `click()`), and
opens a submenu, which lists itself as its own `menu` entry. A disabled
item refuses it. Closed menus list their items from `items`.

## Differences from Cube UI Kit, React Aria and the APG

| #   | Topic                       | Cube UI Kit                                  | React Aria                                                                   | The APG and others                              | UniAria                                                                           |
| --- | --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | Focus after a pointer opens | First item                                   | The menu itself; first item for keys and long press                          | APG: first item; UI SDK: the menu               | First enabled item (Open questions 3)                                             |
| 2   | Disabled items              | Focusable, read as disabled                  | Skipped                                                                      | APG and UI SDK: focusable                       | Focusable (Open questions 4)                                                      |
| 3   | Modality                    | Non-modal, one popover open app-wide         | Modal: page inert, scroll locked, Tab contained                              | UI SDK: modal for a pointer                     | Modal as Select's: page hidden from AT, not inert, scroll free (Open questions 7) |
| 4   | A press outside             | Swallowed, except UI Kit's own controls      | Swallowed                                                                    | —                                               | Closes and acts (root AGENTS.md)                                                  |
| 5   | Tab                         | Leaves; whether it closes is unverified      | Contained                                                                    | APG: closes every level, moves on               | Closes every level, moves on                                                      |
| 6   | Submenu hover               | 200 ms, focus moves in                       | 200 ms, focus stays on the trigger                                           | UI SDK: 100 ms                                  | 200 ms, focus stays (Open questions 8)                                            |
| 7   | Submenu grace               | 300 ms timer                                 | Safe triangle with `pointer-events: none` on the parent                      | UI SDK: triangle, then a 300 ms rest            | UI SDK's triangle (`createSafeArea`)                                              |
| 8   | Submenu keys right to left  | Not flipped (the docs say they flip)         | Flipped                                                                      | APG: Right opens                                | Flipped                                                                           |
| 9   | Selection scope             | Menu-wide                                    | Per section too                                                              | APG: radios per group; UI SDK: radio groups     | Per group, one flat `value` (Open questions 5)                                    |
| 10  | Links in a selectable menu  | Always `menuitem`                            | Role follows the selection mode                                              | APG: `<a role="menuitem">`                      | Always `menuitem`                                                                 |
| 11  | Inline actions              | Sibling menuitems, Left and Right            | None                                                                         | APG: no controls inside a menuitem              | Later spec (Not part of Menu)                                                     |
| 12  | Closing on select           | `closeOnSelect` over React Aria's rules      | Enter closes; Space keeps a checkable open; pointer closes unless `multiple` | APG: Space keeping open is optional             | React Aria's rules, `shouldCloseOnSelect` overrides                               |
| 13  | Focus after closing         | Trigger, unless the action moved focus       | Focus scope restores                                                         | APG: the button or parent item                  | UI Kit's                                                                          |
| 14  | Context target              | Hook with an invisible anchor node in `body` | No ARIA on the target; a point rect                                          | APG: Shift+F10                                  | No ARIA on the target; a point rect, the `anchor` part in CSS mode                |
| 15  | Wrapping                    | On                                           | On                                                                           | APG: optional; UniAria's Listbox: off           | On                                                                                |
| 16  | Press, drag, release        | React Aria's                                 | Any mouse release over an item                                               | UI SDK: after 200 ms or 4 px; Select: 10 px     | Select's 10 px                                                                    |
| 17  | Trigger ARIA                | React Aria's                                 | `aria-haspopup="true"`, `aria-controls` while open                           | APG: `menu` or `true`, `aria-controls` optional | `aria-haspopup="menu"`, `aria-controls` while open                                |
| 18  | Shortcuts                   | Run while the menu is open                   | Shown only (`Keyboard` slot)                                                 | UI SDK: shown only                              | Shown only; the app runs them                                                     |

Bugs in UI Kit not carried over: a submenu's trigger props are never applied
(no `aria-controls`, and the submenu's `aria-labelledby` likely points at a
missing id); right-to-left submenu keys; hover moving focus into a submenu,
which makes screen readers talk and sends typed keys there.

UI Kit fixes kept: Escape during the closing animation doesn't close a
second layer; a menu opened from a dialog stays inside the dialog's focus
handling; reopening during the closing phase keeps focus in the menu.

## Deviations from the WAI-ARIA pattern

- **A press outside acts as well as closing**, as for every UniAria
  popover (root AGENTS.md); the APG says only that it closes.
- **Context menus** aren't in the APG beyond Shift+F10. The target has no
  ARIA (w3c/aria#1971), as React Aria.
- **Hover moves focus** to the item under the pointer (React Aria, UI Kit);
  the APG doesn't cover hover.

## Open questions

1. **Submenu model.** (a) A nested `menu` instance inside its item, linked
   with `ctx.owner(menu)` and naming its trigger item by key, as above.
   (b) One instance over a tree of items, with a popover per open branch
   (React Aria's `expandedKeysStack`, UI SDK). (a) keeps one definition per
   popup and matches the APG's DOM. **Recommended: (a).**
2. **A standalone list.** (a) MenuList, a control that Menu composes, as
   Listbox under Select. (b) One definition whose popover parts are
   optional. (a) matches the controls and composites split, and gives a
   command palette its list. **Recommended: (a).**
3. **Focus when a pointer opens it.** (a) The first enabled item for every
   opening, `data-focus-visible` only from keys (UI Kit, the APG, Select).
   (b) The list itself, so nothing looks focused under the mouse (React
   Aria, UI SDK). **Recommended: (a)**, as Select decided.
4. **Disabled items.** (a) Focusable and read as disabled (UI Kit, the APG,
   UI SDK). (b) Skipped (React Aria). (a) lets a screen reader hear the
   item and its description of why. **Recommended: (a).**
5. **Selection.** (a) Per group, with the menu's mode as the default, and
   one flat `value` of keys (React Aria's sections, the APG, UI SDK). (b)
   Menu-wide (UI Kit). (c) Per group with `Record<group, string[]>`.
   **Recommended: (a)**: one bindable, and a radio group and a checkbox
   group in one menu.
6. **Closing on select.** React Aria's rules, with `shouldCloseOnSelect` on
   the menu overriding them. A per-item override (UI Kit has none) can come
   later. **Recommended: as written.**
7. **Modality and Tab.** (a) Modal as Select's (its Resolved questions 7),
   and Tab closes every level and moves on (the APG). (b) Non-modal, as UI
   Kit's. **Recommended: (a).**
8. **Submenu hover.** 200 ms, focus staying on the trigger item after a
   hover opening (React Aria), keys and presses moving it in, and UI SDK's
   safe triangle rather than UI Kit's 300 ms timer. **Recommended: as
   written.**
9. **Right to left.** The arrows that open and close submenus follow the
   reading direction (React Aria; UI Kit's docs say so, its code doesn't).
   **Recommended: as written.**
10. **Anchoring to a point.** (a) A point rect in script mode, and the
    consumer's `anchor` part moved to the point in CSS mode. (b) Always the
    consumer's `anchor` part, moved in both modes. (c) A node UniAria adds
    to `body` (UI Kit), which breaks "the element never creates nodes".
    **Recommended: (a).** A keyboard context menu opens at the target's
    center, and a right click outside closes it so the browser's menu shows
    (React Aria).
11. **Shortcuts.** The `itemShortcut` part shows the keys, hidden from
    screen readers; the item gets `aria-keyshortcuts` and the spoken label
    (`shortcutLabel()`, "Command C") in its description. Menu never runs a
    shortcut: the app does, with `matchesShortcut()`, so it works with the
    menu closed (UI Kit's shortcuts work only while open, a trap).
    Needs a `shortcut` accessor (`getShortcut(item)`) to fill both.
    **Recommended: as written.**
12. **Inline actions.** (a) Later, in their own spec with a grid mode for
    lists; extras non-interactive now. (b) UI Kit's: extra menuitems beside
    the label, Left and Right along the row (`createRovingFocus`'s
    `hasItemControls` covers the keys). **Recommended: (a)**, to keep this
    spec buildable; (b) fits on top later.
13. **The popup's role.** `role="presentation"` on the popover root, with
    `role="menu"` on the list inside, so header and footer fit and Chromium
    exposes no unnamed group. Select and Combobox have the same unnamed
    group today, and their conformance scenarios assert a popover "with no
    role", so moving them to `presentation` changes conformance too: a
    separate change, once you agree. **Recommended: as written, and the
    same for Select and Combobox.**
14. **Out of scope:** a menubar, a command palette, a small-screen tray,
    pending actions and unavailable items (Not part of Menu). **Agree?**
