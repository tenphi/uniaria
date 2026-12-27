# Menu spec

Status: approved by @tenphi on 2026-12-07

## Summary

A menu is a list of actions or options in a popup: a row's "More actions"
button, a "Sort by" picker with radio items, a right-click menu on a file.
Unlike Listbox, which picks a value, a menu's items run actions; some items
check and uncheck, and some are links. Two definitions, as Listbox and
Select:

- **MenuList** (`menuList`, `name: 'menu-list'`) is the control: a
  `role="menu"` list of items, groups and their selection, keys, typeahead
  and actions. It has no popup, so a later command palette can put it under
  a search field (Resolved questions 2).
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
the choice made here or in [Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** [Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)
  and [Menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)
  (`references/aria-practices/content/patterns/menu-button/` and
  `.../menubar/`).
- **Builds on:** MenuList: `createListCollection` with groups,
  `createRovingFocus` (vertical, wrapping, focusable disabled items,
  typeahead, page keys), `createPlainItemPress`, `createHover`, and
  `createPending` for pending actions (owner, 2026-12-08, #362). Menu: MenuList,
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

The spec covers all of Menu. It is built in four steps, each with its own
conformance scenarios and pull requests:

1. **MenuList and Menu with a button:** press and long press, action items,
   links, checkbox and radio items in groups, shortcuts, closing on select,
   typeahead, the agent bridge.
2. **Context menus:** the `target` part and anchoring to a point
   (Positioning).
3. **Submenus:** a nested `menu`, with the safe area a pointer crosses to
   reach it (Submenus).
4. **Pending actions** (owner, 2026-12-08, #362): an item whose action
   returns a Promise ([Pending actions](#pending-actions)).

### Not part of Menu

- **Inline actions** (UI Kit's `actions`: buttons beside an item's label,
  reached with Left and Right). The items spec routed them here; they need
  their own keys inside a menu, and grow this spec a lot. Extras stay
  non-interactive for now, and inline actions come in a later spec, with
  the grid mode for lists (Resolved questions 12). An action there can open
  a menu of its own: [A menu inside an item](#a-menu-inside-an-item) holds
  the rules that spec keeps.
- **A menubar**, **a command palette** (Autocomplete driving a MenuList with
  virtual focus), **a small-screen tray** (UI Kit's `mobileType`: the
  design system's) and React Spectrum 2's **unavailable items** (a disabled
  item that opens help). Changed on 2026-12-08 (owner, #362): **pending
  actions** (UI SDK's async `onAction`), listed here before, are part of
  Menu now ([Pending actions](#pending-actions)).
- **Running shortcuts.** An item can show its shortcut, but Menu doesn't
  listen for it: the app does, with `matchesShortcut()`, whether the menu is
  open or not (Resolved questions 11).
- **Virtualization.** A menu is short. MenuList's item parts are lazy, as
  Listbox's, so `virtualizer` can come later.

## Anatomy

MenuList:

| Part  | Element                    | Attributes UniAria owns                                                                                                                                                                             | Notes                                                                                  |
| ----- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| root  | any; usually `div` or `ul` | `data-uni="menu-list"`, `role="menu"`, `id` (unless it has one), `aria-orientation="vertical"`, `aria-labelledby` (`labelledBy`), `aria-disabled` while disabled, `tabindex="-1"`; state attributes | The list itself. Focus sits on an item, never here: focus on it moves to the tab stop. |
| empty | any; outside the root      | `id` (unless it has one), `hidden` while there are items                                                                                                                                            | Optional. What shows when `items` is empty.                                            |

Item parts, one per item, from `connectItem(part, key)`:

| Part            | Element                 | Attributes UniAria owns                                                                                                                                                                                                                                          | Notes                                                                                                                                                    |
| --------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| item            | any; `a` for a link     | `role` (`menuitem`, `menuitemcheckbox` or `menuitemradio`), `id`, `tabindex` (roving), `aria-checked` (checkable items), `aria-disabled`, `aria-busy` (pending), `aria-labelledby`, `aria-describedby`, `href` (links, removed while disabled); state attributes | One per item that isn't a group. Its name is its text, or its `itemLabel` while rendered.                                                                |
| itemLabel       | any, inside the item    | `id`                                                                                                                                                                                                                                                             | Optional. When rendered, it names the item (`aria-labelledby`), so the description and the shortcut stay out of the name.                                |
| itemDescription | any, inside the item    | `id`                                                                                                                                                                                                                                                             | Optional. Describes the item (`aria-describedby`), like the reason a disabled item can't run.                                                            |
| itemShortcut    | any, inside the item    | `id`, `aria-hidden="true"`                                                                                                                                                                                                                                       | Optional. The shortcut as shown ("⌘C"). Hidden itself; the item gets `aria-keyshortcuts` and its spoken form in the description (Resolved questions 11). |
| itemExtras      | any, inside the item    | `id`                                                                                                                                                                                                                                                             | Optional. Badges, icons, a count: nothing that takes focus or a press of its own (Not part of Menu).                                                     |
| group           | any; usually `div`      | `role="group"`, `aria-labelledby`; state attributes                                                                                                                                                                                                              | One per item with children (a section). Groups don't nest.                                                                                               |
| groupLabel      | any, first in the group | `role="presentation"`, `id`                                                                                                                                                                                                                                      | Names the group. `presentation`, as React Aria's section heading, so screen readers don't read it again as text after the group's name.                  |

Separators are the consumer's markup between items: `<hr>` or
`role="separator"`. They hold no behavior, so UniAria writes nothing on
them; the arrows and typeahead skip them, since they aren't items.

Menu: Popover's parts, with MenuList's root as its `list` part and its item
parts as its own (`data-element="Item"` and the rest).

| Part                             | Element               | Attributes UniAria owns                                                                                                                   | Notes                                                                                                                                                                                                                                     |
| -------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| trigger                          | `button`              | Button's; `id` (unless it has one), `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` = the list's id while open; state attributes | Outside the root: `data-uni-part="menu-trigger"`. Absent for a context menu and a submenu. `aria-haspopup` the consumer set (`dialog`) is kept (Vaadin #511).                                                                             |
| target                           | any                   | none (Context menus)                                                                                                                      | Outside the root: `data-uni-part="menu-target"`. Phase 2. Its context menu opens the menu at the pointer. No `aria-haspopup`: no ARIA attribute says "has a context menu" (w3c/aria#1971).                                                |
| anchor                           | any                   | none                                                                                                                                      | Outside the root: `data-uni-part="menu-anchor"`. Optional, as Popover's: the menu is placed against it instead of the trigger. For a context menu in CSS mode, UniAria places it at the point (Positioning).                              |
| root                             | any; usually `div`    | Popover's (`id`, `popover="manual"`, `data-placement`, positioning styles); `role="presentation"`, no `tabindex`, no name                 | The popup. The list is the menu, so the popup is a box only: React Spectrum's popover is `presentation`, and a role-less `popover` element is an unnamed `group` in Chromium and Firefox (Vaadin #13239, Resolved questions 13).          |
| header, footer                   | any                   | state attributes                                                                                                                          | Optional, in the root around the list: a title, a search hint, a "Manage…" button. Outside `role="menu"`, as UI Kit's, so the arrows never reach them; Tab does nothing in a menu (Keyboard), so a control there is for the pointer only. |
| list                             | any; usually `div`    | MenuList's root, marked `data-element="List"`; `aria-labelledby` = the trigger (or the parent item, for a submenu)                        |                                                                                                                                                                                                                                           |
| empty                            | any; outside the list | MenuList's                                                                                                                                | Optional, in the root: what shows when `items` is empty, and the list's description then (Focus; Resolved questions 19).                                                                                                                  |
| arrow                            | any                   | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |
| triggerLabel, triggerDescription | inside the trigger    | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |
| triggerFrame, triggerExtras      | around and beside     | Popover's                                                                                                                                 | Optional.                                                                                                                                                                                                                                 |

Popover's `title`, `description` and `close` parts are left out (`null`
mappings): the list's name is its trigger's, and Escape and a press outside
close a menu.

State attributes on every Menu part: Popover's `data-open`,
`data-entering` and `data-exiting`.

## Props

MenuList:

| Prop                | Type                                           | Default                    | Bindable | Change event  | Notes                                                                                                                                                                      |
| ------------------- | ---------------------------------------------- | -------------------------- | -------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| items               | `readonly Item[]`                              | `[]`                       | no       | —             | The items and groups, in order. A property on the element; without it, the element reads its items from the markup, as Listbox's.                                          |
| getKey              | `(item: Item) => string`                       | `item.key`                 | no       | —             | Unique across the menu, groups included.                                                                                                                                   |
| getTextValue        | `(item: Item) => string`                       | `item.textValue`           | no       | —             | What typeahead matches.                                                                                                                                                    |
| isItemDisabled      | `(item: Item) => boolean`                      | `item.isDisabled === true` | no       | —             | A disabled item still takes focus, so its name and description are read (Resolved questions 4).                                                                            |
| getChildren         | `(item: Item) => readonly Item[] \| undefined` | `item.items`               | no       | —             | An item with children is a group.                                                                                                                                          |
| getHref             | `(item: Item) => string \| undefined`          | `item.href`                | no       | —             | An item with an `href` is a link: render an `<a>`. It is always a `menuitem`, never checkable, even in a selectable group (UI Kit).                                        |
| getShortcut         | `(item: Item) => string \| undefined`          | `item.shortcut`            | no       | —             | The item's shortcut, in `matchesShortcut()`'s form (`'mod+c'`): its `aria-keyshortcuts` and spoken label (Resolved questions 11). Menu never runs it.                      |
| disabledKeys        | `readonly string[]`                            | `[]`                       | no       | —             | Disabled too, as Listbox's.                                                                                                                                                |
| selectionMode       | `'none' \| 'single' \| 'multiple'`             | `'none'`                   | no       | —             | For items outside a group, and groups that don't set their own. `single` items are radios, `multiple` items checkboxes.                                                    |
| getSelectionMode    | `(group: Item) => SelectionMode \| undefined`  | `group.selectionMode`      | no       | —             | A group's own mode, so "Sort by" is radios and "Show" checkboxes in one menu (Resolved questions 5). `undefined` takes `selectionMode`.                                    |
| value               | `readonly string[]`                            | `[]`                       | yes      | `valueChange` | The checked keys, across every group. A radio group holds at most one of its keys.                                                                                         |
| shouldFocusWrap     | `boolean`                                      | `true`                     | no       | —             | The arrows go from the last item to the first and back (React Aria, UI Kit). Attribute `focus-wrap`; `focus-wrap="false"` turns it off.                                    |
| isDisabled          | `boolean`                                      | `false`                    | no       | —             | Every item is disabled.                                                                                                                                                    |
| labelledBy          | `string \| undefined`                          | —                          | no       | —             | Ids that name the list. Menu passes its trigger's.                                                                                                                         |
| pendingAnnouncement | `string`                                       | `'Loading'`                | no       | —             | What screen readers hear, politely, once an item has been pending for a second ([Pending actions](#pending-actions)). `''` says nothing. Attribute `pending-announcement`. |

Menu: MenuList's, Popover's `isOpen` (`defaultOpen`, `openChange`),
`isDismissable`, `isKeyboardDismissDisabled`,
`shouldCloseOnInteractOutside`, `shouldBlockOutsidePress` (new in Popover:
Pointer and touch, Outside), `isDisabled`, `shouldRestoreFocus`,
`positionTryFallbacks` and `labelledBy`, and:

| Prop                | Type                     | Default                       | Bindable | Change event | Notes                                                                                                                                                                                                             |
| ------------------- | ------------------------ | ----------------------------- | -------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| triggerMode         | `'press' \| 'longPress'` | `'press'`                     | no       | —            | `longPress`: a press runs the trigger's own `press`, reported as Menu's `press` event (Resolved questions 17), and a long press (or Alt+ArrowDown) opens the menu (React Aria, UI Kit). Attribute `trigger-mode`. |
| shouldCloseOnSelect | `boolean \| undefined`   | —                             | no       | —            | `undefined` follows React Aria's rules (Pointer and touch); `true` or `false` overrides them for every item. Attribute `close-on-select`.                                                                         |
| positionArea        | `PositionArea`           | `'block-end span-inline-end'` | no       | —            | Below the trigger, from its start edge (UI Kit's `bottom start`). A submenu takes `'inline-end span-block-end'`: beside its item, from its top.                                                                   |

Popover's `isNonModal` and `shouldFocusOnOpen` aren't Menu's: a menu is
modal (Resolved questions 7), and focus always moves into it.

## Events

| Event         | Detail              | When                                                                                                                                                                                                                       |
| ------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`      | `string` (the key)  | An item runs: a press, Enter, or Space on an action item. Not for a link, which navigates, or a disabled or pending item. MenuList's. An action event: it can make the item pending ([Pending actions](#pending-actions)). |
| `valueChange` | `readonly string[]` | A checkable item is pressed. MenuList's; with change details (`reason: 'option'`).                                                                                                                                         |
| `openChange`  | `boolean`           | Popover's: the trigger, an item, a dismissal or a parent menu opens or closes it. Menu's.                                                                                                                                  |
| `dismiss`     | `{ reason }`        | Popover's. Menu adds no reasons: an item closing the menu reports `openChange(false)` with `reason: 'option'`, not a dismiss.                                                                                              |
| `press`       | `PressEvent`        | In `longPress` mode, a press on the trigger that doesn't open the menu, with Button's press detail. Menu's (Resolved questions 17).                                                                                        |

A checkable item reports `action` too, after `valueChange`, so one handler
can hear every item (React Aria's `onAction` runs for every item).

`action` is an action event (change details spec, Action events; owner,
2026-12-08, #362): `onAction(key, details)` gets `{ source, event?,
waitUntil(promise) }` and may return a Promise; on elements the `action`
event carries `source`, `event` and `waitUntil()` as properties. Menu's
`action` is MenuList's, passed on, so a wait on either counts.

## Public state

MenuList:

| Field       | Type                | Meaning                                                                                                                  |
| ----------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| value       | `readonly string[]` | The checked keys.                                                                                                        |
| focusedKey  | `string \| null`    | The item with focus, `null` outside.                                                                                     |
| isDisabled  | `boolean`           |                                                                                                                          |
| pendingKeys | `readonly string[]` | The items whose action is pending, in the order they ran (owner, 2026-12-08, #362; [Pending actions](#pending-actions)). |

Menu: MenuList's, and Popover's `isOpen`, `isExiting` and `placement`.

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

## Links

An item with an `href` is an `<a href role="menuitem">`. It opens as React
Aria's menu links do (Resolved questions 15):

- **Enter** stays native: the browser follows the link, modifiers included
  (a new tab with Ctrl or ⌘, a new window with Shift). UniAria doesn't
  prevent it.
- **A press** opens it through the anchor's native click, so the browser
  handles it as any link click, modifiers included. Press, drag, release
  from the trigger opens it as Space does, with the release's modifiers
  held, since the browser's own click goes to what holds both the trigger
  and the item (#321).
- **Space** opens it too, since menu items take Space: UniAria dispatches a
  click on the anchor with the modifiers held (React Aria's `openLink`).
  Browsers don't follow a link on Space by themselves.
- A link runs no `action` and closes the menu (Pointer and touch,
  Closing). A disabled link has no `href`, so nothing opens it.

Button's link mode (`<a href role="button">`) opens its link by the same
rule, in a change of its own (#266).

## Keyboard

| Key                                  | Where                     | Behavior                                                                                                                |
| ------------------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Enter, Space                         | trigger                   | Opens the menu, focus on the first enabled item. In `longPress` mode they run the trigger's `press`.                    |
| ArrowDown                            | trigger                   | Opens the menu, focus on the first enabled item (React Aria, UI Kit; the APG makes it optional).                        |
| ArrowUp                              | trigger                   | Opens the menu, focus on the last enabled item.                                                                         |
| Alt+ArrowDown, Alt+ArrowUp           | trigger, `longPress` mode | Opens the menu, as ArrowDown and ArrowUp (React Aria).                                                                  |
| ArrowDown, ArrowUp                   | item                      | The next or previous item, disabled ones included; wraps with `shouldFocusWrap`.                                        |
| Home, End                            | item                      | The first or last item.                                                                                                 |
| Page Down, Page Up                   | item                      | By a page of the list, as Listbox's.                                                                                    |
| A printable character                | item                      | Typeahead: the next item whose text starts with what was typed.                                                         |
| Enter                                | item                      | Runs it (Pointer and touch, Closing). A link follows its `href`, natively (Links). A submenu trigger opens its submenu. |
| Space                                | item                      | Runs it, as Enter, except that a checkable item stays open (React Aria). A link opens, through a click (Links).         |
| ArrowRight (ArrowLeft right to left) | submenu trigger           | Opens its submenu, focus on its first enabled item.                                                                     |
| ArrowLeft (ArrowRight right to left) | item in a submenu         | Closes the submenu, focus back on its trigger item.                                                                     |
| Escape                               | item                      | Closes this level, focus back on its trigger (the button, or the parent item for a submenu).                            |
| Tab, Shift+Tab                       | item                      | Closes every level; focus moves on from the trigger, as Select's (its Resolved questions 5). No item runs.              |

Keys with Ctrl, Alt or ⌘ (other than the ones above) are left to the page.

## ARIA and state attributes per state

| State                     | Part         | Attributes                                                                                     |
| ------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| closed                    | trigger      | `aria-haspopup="menu"`, `aria-expanded="false"`                                                |
| open                      | trigger      | `aria-expanded="true"`, `aria-controls` = the list's id, `data-open`                           |
| open                      | list         | `role="menu"`, `aria-labelledby` = the trigger's id                                            |
| any                       | item         | `role="menuitem"`, `tabindex` `0` on the focused item and `-1` on the rest                     |
| checkable, checked        | item         | `role="menuitemcheckbox"` or `"menuitemradio"`, `aria-checked="true"`, `data-selected`         |
| checkable, unchecked      | item         | `aria-checked="false"`                                                                         |
| disabled                  | item         | `aria-disabled="true"`, `data-disabled`, still focusable; a link loses its `href`              |
| pending                   | item         | `aria-disabled="true"`, `aria-busy="true"`, `data-pending`, still focusable; no `data-pressed` |
| link                      | item         | `<a href role="menuitem">`, never `aria-checked`                                               |
| submenu trigger           | item         | `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open                            |
| submenu open              | item         | `aria-expanded="true"`, `data-open`, `tabindex="-1"`, so Shift+Tab leaves (React Aria)         |
| submenu trigger, disabled | item         | no `aria-haspopup` (React Aria): it opens nothing                                              |
| any                       | group        | `role="group"`, `aria-labelledby` = its label's id                                             |
| any                       | itemShortcut | `aria-hidden="true"`; the item has `aria-keyshortcuts`                                         |

`aria-posinset` and `aria-setsize` aren't written: every item is rendered,
so browsers count them (React Aria writes them only while virtualized).

## Focus

- **Opening** moves focus to the first enabled item (the last for ArrowUp),
  for every way of opening, a pointer included (UI Kit, the APG, as
  Select's Resolved questions 4 decided; Resolved questions 3).
  `data-focus-visible` shows only for a keyboard opening, as modality
  decides.
- **With no enabled item**, the first item takes focus; with no item, the
  list does, and the `empty` part is read through `aria-describedby`.
- **Closing** returns focus to the trigger, a task later, unless an item's
  action moved focus elsewhere first, like a "Rename" that focuses a field
  (UI Kit's fix: focus restored over it was a bug). The menu is still open
  while the action runs, so it lets focus leave until the action returns
  (#524). A dialog the action opened returns focus to the trigger when it
  closes (Dialog's Focus, #523), also while the menu still plays its exit
  animation. A context menu returns
  focus to where it was before it opened. A press outside that the menu
  swallows moves no focus, so focus returns as after Escape; one that
  `shouldBlockOutsidePress` lets through leaves focus where the press put
  it (Popover's Resolved questions 5). An app may render the popup only
  while the menu is open: focus returns the same, though the popup left the
  page before the menu heard that it closed.
- **A submenu** opened with a key or a press takes focus to its first item;
  opened by hover, focus stays on its trigger item until Right, Enter or a
  move into the submenu (React Aria; Resolved questions 8). Closing it
  returns focus to its trigger item.
- **Tab** closes every level and focus moves on from the trigger: Popover's
  modal focus handling, with the trigger as the place Tab leaves from.
  While an app that holds `isOpen` hasn't closed the menu, focus stays in it,
  and moves on once it has (#763). Another key or press in between, or focus
  that has left by then, ends that: closing then gives focus back as usual.
  So does a scroll that takes the trigger out of view, and then focus goes
  nowhere (Popover, Resolved questions 10).
- **Hover** moves focus to the item under a mouse or pen, unless focus is
  visible, as React Aria and UI Kit do, so the keyboard and the pointer
  share one focused item. It does only while focus is in the list, always
  so in a popup, so hover over a standalone MenuList never takes focus out
  of a field (Resolved questions 18).

## Pointer and touch

- **Opening.** A mouse or pen opens the menu on press start; touch on
  release (React Aria). A press on the trigger of an open menu closes it.
- **Press, drag, release.** A mouse or pen pressing the trigger, moving
  10 px onto an item and releasing there runs it, as Select's (its Resolved
  questions 6).
- **Long press mode.** A press runs the trigger's own `press`, which Menu
  reports as its `press` event (Resolved questions 17); holding
  500 ms opens the menu (`createPress`'s long press), and a hidden
  description (`createDescription`) tells screen readers ("Long press or press Alt +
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
  - An item whose action is pending keeps the menu open until the action
    resolves, then closes it by these rules ([Pending actions](#pending-actions)).
  - The menu closes after the item's `action` has run (changed on
    2026-12-08, owner, #362; it used to close first), so the action's wait
    can keep it open, as in UI SDK and React Aria. An action that moves
    focus still keeps it: closing returns focus only where nothing else
    took it (Focus).
- **Outside.** The menu is modal: the page is hidden from assistive
  technology but not inert. A press outside closes every level and doesn't
  act on what it hit: the layer stack swallows it, as React Aria's underlay
  and Radix's modal menus do. A press with any button counts, so a right
  click outside closes the menu too, and the browser's menu doesn't open.
  This is the rule for every modal popup (owner, 2026-12-07; Resolved
  questions 7); non-modal popups never block.
- **`shouldBlockOutsidePress`**, a new Popover prop that Menu passes
  through (`boolean | ((target: Element) => boolean)`, default `true`),
  lets presses through: `false` for every target, or a function returning
  `false` for the targets it chooses. A press let through closes the menu
  and acts on what it hit, so a click on another row's "More actions"
  button, or a right click elsewhere on a canvas, opens the new menu at
  once. A press that `shouldCloseOnInteractOutside` keeps the menu open for
  isn't blocked either: it acts, and the menu stays open.
- **Inside the tree.** A press inside a level is outside only the levels
  above it, so it closes those, and a submenu doesn't block presses on its
  own parent menus: a press on a parent menu's item while its submenu is
  open closes the submenu and acts on that item (owner, 2026-12-07). The
  same holds for a menu opened from inside an item (A menu inside an item).
- **Scrolling** the trigger out of view closes the menu (Popover).
- **Touch** gets no hover: a tap on a submenu trigger opens the submenu.

## Pending actions

Phase 4. Added on 2026-12-08 (owner, #362), from UI SDK's menu
(`references/ui-sdk/packages/core/src/components/menu/`, its
`menu-pending.test.ts`) and decision D1 of #362, which Button, Combobox's
create option and Dialog's confirm share through `createPending` in `dom/`.

- **Waiting.** `action` is an action event (change details spec, Action
  events). A Promise that `onAction` returns in React and Vue, or passes to
  `details.waitUntil()`, makes the item pending until it settles; on
  elements, an `action` listener calls `event.waitUntil(promise)` while the
  event dispatches. A checkable item's action can wait too, after its
  `valueChange`. A link runs no action, and an item with a submenu opens
  it, so neither waits.
- **While pending** the item has `aria-disabled="true"`, `aria-busy="true"`
  and `data-pending`, so screen readers say "busy, disabled". It keeps
  focus and stays in the arrows' reach, as a disabled item does. Choosing it
  again does nothing (a press, Enter, Space, the agent bridge's `activate`),
  as UI SDK's, and shows no `data-pressed`. Other items still run.
- **The menu stays open** while the item's action is pending, whatever the
  closing rules say, and closes by them (Pointer and touch, Closing) once
  it resolves: every level, from a submenu's item. It closes only if it
  has stayed open since the item ran. Closed and reopened meanwhile, it
  stays open, so a late answer never closes a menu the person opened again
  (UI SDK's session counter). `shouldCloseOnSelect: false` never closes it;
  `true` closes it once the action resolves.
- **A rejection** ends pending and keeps the menu open, so the person can
  try again. UniAria handles the rejection, so it never surfaces as an
  unhandled one, and development warns with the reason. UniAria keeps no
  error state (UI SDK's item `error`): the handler holds the Promise, so
  the app shows the error.
- **Closing meanwhile.** Escape, a press outside, Tab and another item that
  closes the menu still close it, and the item stays pending until the
  Promise settles, whether the menu is reopened or not; settling then
  closes nothing.
- **Announcement.** Once any item of the list has been pending for
  1000 ms, the live announcer says `pendingAnnouncement` ("Loading") once,
  politely; a wait that settles sooner says nothing, and nothing is said on
  settle (UI SDK). `''` silences it.
- **Opening a popup isn't a wait.** An action that returns the Promise
  Dialog's `openForResult()` gives closes the menu at once, as one that
  opens nothing does (UI SDK's `popupResult`).
- **A closed menu.** The agent bridge's `activate` on a closed menu runs
  the item without opening it (Resolved questions 21): its wait makes the
  item pending all the same, which shows if the menu opens meanwhile, and
  settling closes nothing.
- **Shortcuts.** Menu runs no item shortcuts (Resolved questions 11), so
  nothing goes pending outside the menu: the app's own shortcut handler
  waits for its work. UI SDK's item shortcuts go pending under a key of
  their own, which UniAria has no need of.
- A standalone MenuList has the same pending items and announcement; it
  has no popup to keep open.
- A handler that throws instead of returning a rejected Promise throws, as
  any callback does.

## Context menus

Phase 2.

- The `target` part takes `createContextMenu`: a right click, Shift+F10,
  the Menu key, Control+click on a Mac, a long press on Android and on iOS
  (the 500 ms hold `dom/context-menu.ts` adds).
- The menu opens at the point asked, from a pointer, or at the target's
  center from a key (`createContextMenu`'s `x` and `y`): the center of the
  element focused inside the target, such as a row, else of the target
  itself, as Chromium places a key's `contextmenu`.
- A right click outside the menu, on its target included, closes it and is
  swallowed (Pointer and touch, Outside): neither the browser's menu nor a
  new context menu opens. React Aria lets the browser's menu show; UniAria
  closes and swallows by default.
- With `shouldBlockOutsidePress` off, the next context menu opens at once:
  a context menu asked for on the target while the menu is open moves the
  menu to the new point (UI Kit), and a right click elsewhere closes it and
  opens another target's menu, or the browser's.
- While `isDisabled`, nothing is prevented: the browser's menu opens.
- The target gets no `aria-haspopup`, `aria-expanded` or `aria-controls`
  (React Aria, w3c/aria#1971). The docs ask for a visible "More" button too,
  since a context menu is hard to find for many people.

### Positioning

`createPosition` places a part against an element. A context menu needs a
point (Resolved questions 10):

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
  prop in React and Vue, the key of the item it sits in on elements
  (Resolved questions 1). A `menu` with a `trigger` part of its own is a
  separate menu, not a submenu (A menu inside an item).
  In the implementation, the owner link is the inherited `menu` link key
  (`menu/link.ts`), as Toolbar's is, since a definition can't name itself
  as its owner: the `menu` prop in React and Vue, the `menu` attribute (an
  id) or the nearest `<uni-menu>` on elements. Without `triggerKey`, the
  key of the item its popup sits in names the item in every adapter. A
  `menu` with a `target` is never a submenu either.
  A popup rendered outside its item, as beside the root popup, isn't
  supported: focus is lost when the menu closes. Development warns once as
  such a submenu opens (#768).
- **Trigger item.** The parent writes the item's `aria-haspopup`,
  `aria-expanded` and `aria-controls` (the submenu registers through the
  owner link); the submenu has no `trigger` part, so nothing is bound
  twice to one element. The trigger item runs no action of its own.
  It also takes `aria-label`, its text value: the open submenu sits inside
  it, and Chromium otherwise reads the submenu's items into the item's
  name and, following `aria-labelledby`, into the submenu's ("menu,
  ShareEmail Copy link"). Its `itemLabel`, when rendered, still names the
  item itself.
- **Opening.** Enter, Space, ArrowRight (ArrowLeft right to left) and a
  press open it with focus inside. A mouse or pen resting on the item for
  200 ms opens it with focus on the item (React Aria, UI Kit). An item that a
  render gives another element meanwhile opens it all the same, if the pointer
  still rests on it (#692).
  Focus inside is its first enabled item, visible only from a key. Only a
  pointer that moves onto the item opens it, or closes another item's,
  so an item that comes to lie under a resting pointer, as a list opens,
  does neither. A press on the item of a submenu hover opened moves focus
  in, and closes nothing.
- **One per level.** Opening a submenu closes its open siblings, and focus
  or hover on another item of the parent closes it.
- **Safe area.** A pointer moving from the trigger item toward the open
  submenu crosses other items. While it moves inside the triangle from the
  pointer to the submenu's near edge, those items don't take hover or
  focus, until it rests for 300 ms (UI SDK's method, which needs no
  `pointer-events` changes on the parent, unlike React Aria's). This is a
  new `dom/` primitive, `createSafeArea`.
- **Closing.** Escape and ArrowLeft close one level. Choosing an item
  closes the whole tree. A press outside every level closes them all, and
  is swallowed (Pointer and touch, Outside).
  Closing a menu closes its submenus (the layer stack does this already).
  A submenu still takes a press while it plays its exit animation: an item
  chosen then closes the whole tree too.
  A submenu's `openChange` reports why: `trigger` for a key or a press on
  its item, `hover`, `focus` when focus moves to another item, `escape`
  for Escape and the arrow back (a dismiss, as Escape's), `option` when an
  item ran, and `parent` when the menu it opened from closed.
- **Placing.** Its popup is Popover's, placed with a nested place
  (`isNested`): non-modal, so it neither hides the page nor blocks a press
  on its parents, and focus going back to its item closes nothing. Unless
  set, `positionArea` is `'inline-end span-block-end'` and
  `positionTryFallbacks` `'flip-inline, flip-block'`, so it flips to the
  item's other side first.
- **`action` and `valueChange`** are the submenu's own: a consumer listens
  on each menu, as React Aria's submenus take their own `onAction`.

## A menu inside an item

Later, with inline actions (Resolved questions 12). Extras stay
non-interactive until then, but an inline action can be a menu trigger
(owner, 2026-12-07), and the inline actions spec keeps these rules:

- **A separate menu.** A menu opened from a control inside another menu's
  item is its own Menu instance, not a submenu: its `trigger` part is that
  control, and it names no `triggerKey`. A menu with a `trigger` part of
  its own never takes the menu around it as its owner, so a `<uni-menu>`
  inside an item is a submenu only without one. It opens as a layer above
  the outer menu.
- **Focus** moves into it as it opens, as for any Menu, and returns to its
  trigger, the control in the outer item, when it closes.
- **Choosing** an item in it closes only the inner menu, by its own
  `shouldCloseOnSelect` rules: the action is about the outer item, not a
  choice in the outer menu, which stays open with focus back on the
  control. An action that should close both closes the outer menu itself
  (its `close()`).
- **Escape** closes only the inner menu. **Tab** closes both, as it closes
  every level of a tree. **A press outside both** closes both, and is
  swallowed (Pointer and touch, Outside). A press in the outer menu outside
  the inner one closes the inner one and acts there, as on a submenu's
  parent.
- **What the outer menu must not do.** It doesn't take the inner menu's
  keys (arrows, typeahead, Enter, Space, Escape), even when the inner
  menu's popup sits inside the outer item's markup: keys from inside
  another layer are that layer's. It doesn't treat focus moving into the
  inner menu as focus leaving: focus in a layer above stays there, as the
  layer stack already allows. Hover on its items moves no focus while the
  inner menu is open. A press on the control runs neither the outer item's
  `action` nor its closing.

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
| `data-pending`                               | item             | Its action is pending (Pending actions).                    |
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
| A pending item             | "menuitem, Rename, busy, disabled, …"                  |
| A group                    | "group, Sort by"                                       |
| Radio items                | "menuitemradio, Name, checked, position 1, set size 2" |
| A checkbox item            | "menuitemcheckbox, Show hidden files, not checked"     |
| A submenu trigger          | "menuitem, Share, not expanded, has popup menu, …"     |

The open trigger's phrase isn't checked by the scenarios: while the menu
is open, the page around it, the trigger included, is hidden from
assistive technology (Resolved questions 22).

Without the `itemLabel` part, a description inside the item joins its name
("DuplicateMakes a copy"), which is why the label part exists. A shortcut
marked `aria-hidden` stays out of the name ("Rename", not "RenameF2").

## Agent bridge

| Kind   | State                                        | Actions                               | Items     |
| ------ | -------------------------------------------- | ------------------------------------- | --------- |
| `menu` | `open`; `value` when any group is selectable | `setOpen`, `activate` (an item's key) | its items |

`activate` runs through the function a press calls, so it checks a
checkable item, follows a link (through the item element's `click()`), and
opens a submenu, which lists itself as its own `menu` entry, named by its
trigger item's text without the submenu's (the bridge's names skip a
widget nested in an element). A disabled
item refuses it, and so does a pending one (owner, 2026-12-08, #362). An
action that waits makes the item pending, and `activate` returns without
waiting for it, as a press does. Closed menus list their items from `items`, and
`activate` on a closed menu runs the item without opening it (Resolved
questions 21). A standalone MenuList lists itself as a `menu` too, with
its items, `value` and `activate` only: it has no `open` and no `setOpen`,
since it doesn't open (Resolved questions 20).

## Differences from Cube UI Kit, React Aria and the APG

| #   | Topic                       | Cube UI Kit                                          | React Aria                                                                   | The APG and others                                                                                  | UniAria                                                                                                                     |
| --- | --------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1   | Focus after a pointer opens | First item                                           | The menu itself; first item for keys and long press                          | APG: first item; UI SDK: the menu                                                                   | First enabled item (Resolved questions 3)                                                                                   |
| 2   | Disabled items              | Focusable, read as disabled                          | Skipped                                                                      | APG and UI SDK: focusable                                                                           | Focusable (Resolved questions 4)                                                                                            |
| 3   | Modality                    | Non-modal, one popover open app-wide                 | Modal: page inert, scroll locked, Tab contained                              | UI SDK: modal for a pointer                                                                         | Modal as Select's: page hidden from AT, not inert, scroll free; a press outside is swallowed (Resolved questions 7)         |
| 4   | A press outside             | Swallowed, except UI Kit's own controls              | Swallowed (its underlay); a right click shows the browser's menu             | Radix: swallowed in modal menus                                                                     | Closes and is swallowed, any button; `shouldBlockOutsidePress` lets it act (Resolved questions 7)                           |
| 5   | Tab                         | Leaves; whether it closes is unverified              | Contained                                                                    | APG: closes every level, moves on                                                                   | Closes every level, moves on                                                                                                |
| 6   | Submenu hover               | 200 ms, focus moves in                               | 200 ms, focus stays on the trigger                                           | UI SDK: 100 ms                                                                                      | 200 ms, focus stays (Resolved questions 8)                                                                                  |
| 7   | Submenu grace               | 300 ms timer                                         | Safe triangle with `pointer-events: none` on the parent                      | UI SDK: triangle, then a 300 ms rest                                                                | UI SDK's triangle (`createSafeArea`)                                                                                        |
| 8   | Submenu keys right to left  | Not flipped (the docs say they flip)                 | Flipped                                                                      | APG: Right opens                                                                                    | Flipped                                                                                                                     |
| 9   | Selection scope             | Menu-wide                                            | Per section too                                                              | APG: radios per group; UI SDK: radio groups                                                         | Per group, one flat `value` (Resolved questions 5)                                                                          |
| 10  | Links in a selectable menu  | Always `menuitem`                                    | Role follows the selection mode                                              | APG: `<a role="menuitem">`                                                                          | Always `menuitem`                                                                                                           |
| 11  | Inline actions              | Sibling menuitems, Left and Right                    | None                                                                         | APG: no controls inside a menuitem                                                                  | Later spec; an action may open a menu (A menu inside an item)                                                               |
| 12  | Closing on select           | `closeOnSelect` over React Aria's rules              | Enter closes; Space keeps a checkable open; pointer closes unless `multiple` | APG: Space keeping open is optional                                                                 | React Aria's rules, `shouldCloseOnSelect` overrides                                                                         |
| 13  | Focus after closing         | Trigger, unless the action moved focus               | Focus scope restores                                                         | APG: the button or parent item                                                                      | UI Kit's                                                                                                                    |
| 14  | Context target              | Hook with an invisible anchor node in `body`         | No ARIA on the target; a point rect                                          | APG: Shift+F10                                                                                      | No ARIA on the target; a point rect, the `anchor` part in CSS mode                                                          |
| 15  | Wrapping                    | On                                                   | On                                                                           | APG: optional; UniAria's Listbox: off                                                               | On                                                                                                                          |
| 16  | Press, drag, release        | React Aria's                                         | Any mouse release over an item                                               | UI SDK: after 200 ms or 4 px; Select: 10 px                                                         | Select's 10 px                                                                                                              |
| 17  | Trigger ARIA                | React Aria's                                         | `aria-haspopup="true"`, `aria-controls` while open                           | APG: `menu` or `true`, `aria-controls` optional                                                     | `aria-haspopup="menu"`, `aria-controls` while open                                                                          |
| 18  | Shortcuts                   | Run while the menu is open                           | Shown only (`Keyboard` slot)                                                 | UI SDK: shown only                                                                                  | Shown only; the app runs them                                                                                               |
| 19  | Opening a link item         | React Aria's                                         | Enter native; a press clicks; Space clicks (`openLink`)                      | —                                                                                                   | React Aria's (Links)                                                                                                        |
| 20  | Pending actions             | A controlled `isLoading` per item, which disables it | None                                                                         | UI SDK: a Promise from `onAction` or an item's `onSelect`; open until it resolves; an `error` state | A Promise from `onAction` or `waitUntil()`; open until it resolves; no error state (Pending actions; Resolved questions 23) |

Bugs in UI Kit not carried over: a submenu's trigger props are never applied
(no `aria-controls`, and the submenu's `aria-labelledby` likely points at a
missing id); right-to-left submenu keys; hover moving focus into a submenu,
which makes screen readers talk and sends typed keys there.

UI Kit fixes kept: Escape during the closing animation doesn't close a
second layer; a menu opened from a dialog stays inside the dialog's focus
handling; reopening during the closing phase keeps focus in the menu.

## Deviations from the WAI-ARIA pattern

- **A press outside** only closes the menu by default, as the APG says,
  and the layer stack swallows it, with any button (Resolved questions 7).
  With `shouldBlockOutsidePress` off it also acts on what it hit, which the
  APG doesn't cover.
- **Context menus** aren't in the APG beyond Shift+F10. The target has no
  ARIA (w3c/aria#1971), as React Aria.
- **Hover moves focus** to the item under the pointer (React Aria, UI Kit);
  the APG doesn't cover hover.

## Changes outside this spec

- **Root AGENTS.md, Overlays and positioning:** a press outside a modal
  popup closes it and is swallowed, with any button, unless
  `shouldBlockOutsidePress` lets it through; non-modal popups never block
  (owner, 2026-12-07). It replaces "one click outside a popover both closes
  it and acts on what it hit".
- **Popover spec:** the `shouldBlockOutsidePress` prop. Its Pointer and
  Focus sections, its Differences row 3 and its Resolved questions 4
  ("never for the pointer") and 5 follow the new rule.
- **Select spec:** its list is a modal popover, so its Pointer section's
  "a press outside closes the list and acts" and its Resolved questions 7
  follow the rule too. Combobox's list is non-modal and doesn't change.
- **The layer stack** (`dom/layers.ts`): it swallows a press outside a
  modal layer, its `contextmenu` included, and lets through a press inside
  the menus a submenu, or a menu inside an item, was opened from.
- **Conformance:** the Popover and Select scenarios that expect a press
  outside to act change with the rule, in a change of their own.
- **Select and Combobox:** their popover root becomes `presentation` too,
  in a change of their own (Resolved questions 13).
- **Button's link mode:** opens its link as Links says (#266), in a change
  of its own.
- **Popover:** a nested place (`isNested`) for a composer that opens it
  from inside another popup, as a submenu from its item (Submenus,
  Placing). Popover's own props don't change.
- **`dom/`:** `createSafeArea`, the safe area (Submenus).
- **The agent bridge:** an element's name leaves out a widget nested in it
  (a menu, a listbox, a tree, a grid, tabs, a dialog), and on elements an
  item's adopted text leaves out a UniAria host inside it, so a trigger
  item is named by its own text.

## Resolved questions

Decided by @tenphi on 2026-12-07, each as recommended, with additions to
questions 7, 12 and 13, question 15 from #266, and questions 16 to 22 from
the conformance scenarios (#307).

1. **Submenu model.** (a) A nested `menu` instance inside its item, linked
   with `ctx.owner(menu)` and naming its trigger item by key, as above.
   (b) One instance over a tree of items, with a popover per open branch
   (React Aria's `expandedKeysStack`, UI SDK). Decided: (a): it keeps one
   definition per popup and matches the APG's DOM.
2. **A standalone list.** (a) MenuList, a control that Menu composes, as
   Listbox under Select. (b) One definition whose popover parts are
   optional. Decided: (a): it matches the controls and composites split,
   and gives a command palette its list.
3. **Focus when a pointer opens it.** (a) The first enabled item for every
   opening, `data-focus-visible` only from keys (UI Kit, the APG, Select).
   (b) The list itself, so nothing looks focused under the mouse (React
   Aria, UI SDK). Decided: (a), as Select decided.
4. **Disabled items.** (a) Focusable and read as disabled (UI Kit, the APG,
   UI SDK). (b) Skipped (React Aria). Decided: (a): a screen reader hears
   the item and its description of why.
5. **Selection.** (a) Per group, with the menu's mode as the default, and
   one flat `value` of keys (React Aria's sections, the APG, UI SDK). (b)
   Menu-wide (UI Kit). (c) Per group with `Record<group, string[]>`.
   Decided: (a): one bindable, and a radio group and a checkbox group in
   one menu.
6. **Closing on select.** React Aria's rules, with `shouldCloseOnSelect` on
   the menu overriding them. A per-item override (UI Kit has none) can come
   later. Decided: as written.
7. **Modality and Tab.** (a) Modal as Select's (its Resolved questions 7),
   and Tab closes every level and moves on (the APG). (b) Non-modal, as UI
   Kit's. Decided: (a), and a new rule for every modal popup (owner,
   2026-12-07): a press outside closes it and doesn't act on what it hit,
   with any button, as React Aria's underlay and Radix's modal menus. A new
   Popover prop, `shouldBlockOutsidePress`, which Menu passes through, lets
   presses through for every target or chosen ones; a submenu doesn't
   block presses on its parents; non-modal popups never block (Pointer and
   touch, Outside).
8. **Submenu hover.** 200 ms, focus staying on the trigger item after a
   hover opening (React Aria), keys and presses moving it in, and UI SDK's
   safe triangle rather than UI Kit's 300 ms timer. Decided: as written.
9. **Right to left.** The arrows that open and close submenus follow the
   reading direction (React Aria; UI Kit's docs say so, its code doesn't).
   Decided: as written.
10. **Anchoring to a point.** (a) A point rect in script mode, and the
    consumer's `anchor` part moved to the point in CSS mode. (b) Always the
    consumer's `anchor` part, moved in both modes. (c) A node UniAria adds
    to `body` (UI Kit), which breaks "the element never creates nodes".
    Decided: (a). A keyboard context menu opens at the target's center. A
    right click outside closes the menu and is swallowed, unless
    `shouldBlockOutsidePress` lets it through (question 7).
11. **Shortcuts.** The `itemShortcut` part shows the keys, hidden from
    screen readers; the item gets `aria-keyshortcuts` and the spoken label
    (`shortcutLabel()`, "Command C") in its description. Menu never runs a
    shortcut: the app does, with `matchesShortcut()`, so it works with the
    menu closed (UI Kit's shortcuts work only while open, a trap).
    Needs a `shortcut` accessor (`getShortcut(item)`) to fill both.
    Decided: as written.
12. **Inline actions.** (a) Later, in their own spec with a grid mode for
    lists; extras non-interactive now. (b) UI Kit's: extra menuitems beside
    the label, Left and Right along the row (`createRovingFocus`'s
    `hasItemControls` covers the keys). Decided: (a), to keep this spec
    buildable; (b) fits on top later. The owner adds that an action there
    can be a menu trigger: A menu inside an item holds the rules the
    inline actions spec keeps.
13. **The popup's role.** `role="presentation"` on the popover root, with
    `role="menu"` on the list inside, so header and footer fit and Chromium
    exposes no unnamed group. Select and Combobox have the same unnamed
    group today, and their conformance scenarios assert a popover "with no
    role", so moving them to `presentation` changes conformance too.
    Decided: as written, and Select and Combobox move to the same, in a
    change of their own.
14. **Out of scope:** a menubar, a command palette, a small-screen tray,
    pending actions and unavailable items (Not part of Menu). Decided:
    agreed. Changed on 2026-12-08 (owner, #362): pending actions are in
    scope ([Pending actions](#pending-actions); question 23); the rest stay
    out.
15. **Opening a link item** (#266, settled with link opening). (a) React
    Aria's: Enter stays native, a press opens it through the anchor's
    native click, and Space opens it too, through a click with its
    modifiers (`openLink`), since menu items take Space. (b) Enter and a
    press only; Space does nothing on a link, as on a link outside a menu.
    Decided: (a) (owner, 2026-12-07), and Button's link mode follows the
    same rule (Links).
16. **Two suites.** The scenarios are two suites, `menu-list` and `menu`,
    as Listbox's and Select's are. Decided: as written (owner, 2026-12-07,
    #307).
17. **Long press mode's short press.** A press on the trigger that doesn't
    open the menu is Menu's `press` event, with Button's press detail
    (`{ type: 'press', pointerType, … }`): Popover's trigger reports no
    press, so without it nothing could hear one. Decided: as written
    (owner, 2026-12-07, #307).
18. **Hover and focus.** Hover moves focus only while focus is already in
    the list, and isn't visible, as Listbox's `shouldFocusOnHover`. In a
    popup that always holds; on a standalone MenuList, it keeps hover from
    taking focus out of a field. Decided: as written (owner, 2026-12-07,
    #307).
19. **Menu's `empty` part.** Menu has MenuList's `empty` part, in the
    popup, since Focus reads it when there are no items. Decided: as
    written (owner, 2026-12-07, #307).
20. **A standalone MenuList for agents** is a `menu` with its items, its
    `value` while an item can be checked, and `activate` only: no `open`
    state and no `setOpen`, since it doesn't open. Decided: as written
    (owner, 2026-12-07, #307).
21. **`activate` on a closed menu** runs the item without opening the
    menu. Decided: as written (owner, 2026-12-07, #307).
22. **The open trigger's spoken phrase** isn't checked: while the menu is
    open, the page, the trigger included, is hidden from assistive
    technology. Decided: as written (owner, 2026-12-07, #307).
23. **Pending actions** (owner, 2026-12-08, #362; decision D1, made for
    the owner under its blanket approval). UI SDK's behavior is the target,
    with these choices:
    - **Source:** a Promise from `onAction` or `waitUntil()`, as Button's
      press (change details spec, Action events). UI Kit's controlled
      per-item `isLoading` isn't added: the action already holds the
      Promise, and an app that wants an item unavailable has
      `disabledKeys`. UI SDK's per-item `onSelect`, which can also wait and
      keep the menu open with `preventDefault()`, has no counterpart: items
      are data, and `shouldCloseOnSelect` sets closing.
    - **While pending:** focusable, `aria-disabled` and `aria-busy`, as a
      disabled item stays focusable (question 4) and as UI SDK's.
    - **Closing:** on resolve, by the closing rules, only within the
      opening the item ran in (UI SDK's session counter); on rejection the
      menu stays open, so the person can try again.
    - **No error state:** the handler holds the Promise; UniAria warns in
      development and keeps nothing.
    - **Order:** the menu closes after `action` runs, not before (Pointer
      and touch, Closing), so the wait can keep it open; focus after closing
      is unchanged, since it returns only where nothing else took it.
