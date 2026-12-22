# TagGroup spec

Status: approved by @tenphi on 2026-12-07

## Summary

A tag group is a list of tags (chips) that the keyboard moves through as one
tab stop: the chosen values of a multi-select, the recipients of a message,
the filters in a filter bar. Tags may be selectable, removable, both or
neither. There is no native element underneath.

TagGroup is a control, as Listbox is: it composes Field for an optional
label, description and error, and holds no form value. The text input that
adds tags is a field of its own, TagField (Not part of TagGroup;
`../tag-field/spec.md`).

Tags are data (`items`, root AGENTS.md → Collections), rendered with item
parts as Listbox's options are. TagGroup never removes a tag itself: it asks
(`remove`), and the consumer takes the item out of `items`.

The structure is the APG's layout grid, as in its pill list example and
React Aria's `useTagGroup`: the list is a `grid`, each tag a `row` with one
`gridcell`, which may hold a remove button. A `listbox` can't hold
a button (Resolved questions 1).

React Aria's `useTagGroup` and `useTag` are the model for most behavior.
Cube UI Kit has no tag group of its own: its field for entering tags
renders its chips on React Aria's hooks and changes a few things (locked
chips stay focusable, a held key doesn't clear the list), which TagGroup
keeps. UI SDK has chips only inside its combobox. Where they differ, the
difference is in
[Differences](#differences-from-cube-ui-kit-react-aria-the-apg-and-ui-sdk)
and the choice in [Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** [Grid, layout grids](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)
  (`references/aria-practices/content/patterns/grid/`, Example 2 of
  `examples/layout-grids.html`, the pill list for message recipients).
- **Builds on:** Field (`labelControl()`, its control part as `list`, label
  `span`), as Listbox; `createRovingFocus` (axis `both`, `isWrapping`,
  `isFocusableWhenDisabled`, `allowsTypeahead`, `initialKey`, and its focus
  recovery, `createFocusRecovery`); `createSelection` and
  `createListCollection` from `collections/`; `createPlainItemPress`,
  `createFocusWithin`, the modality tracker, `createDescription`,
  `announce`, `matchesShortcut` and `changeOf` from `dom/`; item parts
  (Listbox spec, Item parts).
- **Owner:** none.
- **Custom element:** yes, `<uni-tag-group>`, hosting consumer markup. Its
  tags are the consumer's elements, found by `data-element` and keyed by
  `data-key`, as Listbox's options.

Names: definition `tagGroup`, `name: 'tag-group'`, subpath
`@uniaria/core/tag-group`, element `<uni-tag-group>`. `<Item>Group` is
UniAria's name for a set of items (CheckboxGroup, RadioGroup), and React
Aria's name too.

Not part of TagGroup:

- **TagField**, a text input that adds tags, with suggestions (Resolved
  questions 12). It is a field, since it has a label: `<Name>Field`, as
  TextField; `<Name>Input` is for a control without labelling. TagGroup gives
  it what it needs through `ctx.use()`: focus that falls back to the input
  (`getFocusFallback`), no tab stop while empty, no typeahead
  (`allowsTypeahead`). Its spec is `../tag-field/spec.md`.
- **Adding tags.** The consumer adds items.
- **Links.** A tag that is a link (React Aria's `href`) waits (Resolved
  questions 7). `action` reports a press, for a router.
- **Editing and reordering.** Editing a tag in place and dragging tags are
  later additions, on `createInlineEdit` and `createReorder`.
- **Overflow** ("+N more", UI SDK's chips overflow). It is layout the consumer
  measures. A tag the consumer hides leaves `items`, and the "+N more" control
  is the consumer's button outside the list: Vaadin #5412, where tags hidden
  behind an overflow couldn't be removed by keyboard.
- **Per-tag validation** (UI Kit's invalid chips). TagField's; a tag's
  `tagDescription` part can carry the message.
- **Virtualization.** A tag group is short.
- **A chip on its own.** One tag outside a group is plain markup, with a
  Button to remove it.
- **Looks.** Shapes, colors, the remove icon and its hit area are the design
  system's.

## Anatomy

Named parts, one element each:

| Part        | Element                                                   | Attributes UniAria owns                                                                                                                                                                                                                  | Notes                                                                                                                          |
| ----------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| root        | any; usually `div`                                        | as Field: state attributes                                                                                                                                                                                                               | Optional wrapper around label, list, description, error and empty.                                                             |
| label       | `span` by default; any element through `labelElementType` | as Field: `id` (unless it has one), state attributes                                                                                                                                                                                     | No `for`: a grid is not labelable.                                                                                             |
| list        | `div`                                                     | `role="grid"` (`group` while empty), `aria-multiselectable`, `aria-disabled`, `aria-readonly`, `tabindex` (`0` while no tag takes focus, else `-1`); as Field's control: `id` (unless it has one), `aria-labelledby`, `aria-describedby` | Holds the tags. Not a `ul`, which can't take `role="grid"`. No `aria-invalid` or `aria-required` (Resolved questions 11).      |
| description | any                                                       | as Field                                                                                                                                                                                                                                 | Read with the list's name.                                                                                                     |
| error       | any                                                       | as Field                                                                                                                                                                                                                                 | Announced by Field when it appears; describes the list while shown.                                                            |
| empty       | any; outside the list                                     | `id` (unless it has one), `hidden` while there are tags                                                                                                                                                                                  | The consumer's "No tags" text. While the list is empty it describes it, as Listbox's. Outside the list, which holds rows only. |

Item parts, one element per item and part, keyed by the item's key (in
custom elements, the consumer's `data-key` on the element):

| Part           | Element               | Attributes UniAria owns                                                                                                                                                                                                               | Notes                                                                                                                                                                        |
| -------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tag            | any; usually `div`    | `role="row"`, `id`, `tabindex`, `aria-selected` (when selectable), `aria-disabled`, `aria-label` (its text value) or `aria-labelledby` (its `tagLabel`), `aria-describedby`, state attributes                                         | One per item. Named by `aria-label` because a name from its content would take the remove part's in: `row, Apple Remove` (probed).                                           |
| tagCell        | any, the tag's child  | `role="gridcell"`                                                                                                                                                                                                                     | Required: a row holds cells. Everything the tag shows goes in it. Development warns when a tag has none (Resolved questions 2).                                              |
| tagLabel       | any, inside the cell  | `id`                                                                                                                                                                                                                                  | Optional. When rendered, the tag is named by it instead of `aria-label`, so the name is the text shown.                                                                      |
| tagDescription | any, inside the cell  | `id`                                                                                                                                                                                                                                  | Optional. When rendered, it describes the tag: `row, Apple, Picked today`.                                                                                                   |
| tagRemove      | `button`, in the cell | `type="button"` on a `button`, `role="button"` on any other element; `id`, `tabindex="-1"`, `aria-label` (`removeLabel`), `aria-labelledby` (itself, then the tag's label), `hidden` while the tag can't be removed, state attributes | Optional. Removes its tag on a press (Removal). Out of the Tab order and out of the arrows' reach (Resolved questions 5). Development warns when it holds focusable content. |

The root carries `data-uni="tag-group"`; every other part, item parts
included, carries `data-element`, the part name capitalized (`List`,
`Tag`, `TagCell`, `TagRemove`). UniAria writes nothing on an item part the
consumer didn't render. Item ids are made from the list's id and the key
(Listbox spec, Item parts): `<list id>-tag-<encoded key>`.

A part keeps an `id` the consumer gives its element, and every reference to
it follows; item parts always take the ids made from the list's id and the
key (root AGENTS.md → DOM, lifecycle and SSR).

## Props

Boolean props read as predicates. Keys are strings.

| Prop                 | Type                                    | Default                                      | Bindable | Change event  | Notes                                                                                                                                                                                           |
| -------------------- | --------------------------------------- | -------------------------------------------- | -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| items                | `readonly Item[]`                       | `[]`                                         | no       | —             | The tags, in order. A property on the element; without it the element reads them from its markup, as Listbox's (Adapter surface).                                                               |
| getKey               | `(item: Item) => string`                | `item.key`                                   | no       | —             | Unique per group; development warns about duplicates.                                                                                                                                           |
| getTextValue         | `(item: Item) => string`                | `item.textValue`                             | no       | —             | The tag's name (unless its `tagLabel` is rendered), what typeahead matches, what the removal announcement and the agent read. Development warns when a tag has none.                            |
| isItemDisabled       | `(item: Item) => boolean`               | `item.isDisabled === true`                   | no       | —             | As Listbox's.                                                                                                                                                                                   |
| disabledKeys         | `readonly string[]`                     | `[]`                                         | no       | —             | As Listbox's; attribute `disabled-keys`, JSON.                                                                                                                                                  |
| value                | `readonly string[]`                     | `[]`                                         | yes      | `valueChange` | The selected keys, in the order they were selected; at most one in single mode. Listbox's name and type; keys with no item stay in it, as there. Unused while `selectionMode` is `'none'`.      |
| selectionMode        | `'none' \| 'single' \| 'multiple'`      | `'none'`                                     | no       | —             | React Aria's values and default. Listbox has no `'none'`, since an option is for selecting; a tag often isn't.                                                                                  |
| allowsEmptySelection | `boolean`                               | `true`                                       | no       | —             | The user may deselect the last selected tag. With `false`, single mode doesn't deselect, as Listbox's, and multiple mode keeps the last one (Resolved questions 3).                             |
| allowsRemoving       | `boolean`                               | `false`                                      | no       | —             | Delete, Backspace and the `tagRemove` part ask to remove a tag (Removal). React Aria's name, which it reads from whether `onRemove` is passed; an element can't tell whether it has a listener. |
| isDisabled           | `boolean`                               | `false`                                      | no       | —             | `aria-disabled="true"` on the list and every tag; no tab stop; nothing is selected or removed.                                                                                                  |
| isReadOnly           | `boolean`                               | `false`                                      | no       | —             | `aria-readonly="true"` on the list; focus moves, nothing is selected or removed, the remove parts are hidden. Attribute `readonly`. As Listbox's; React Aria's TagGroup has none.               |
| isInvalid            | `boolean`                               | `false`                                      | no       | —             | Field's: shows and announces the error, which describes the list. No `aria-invalid` (Resolved questions 11).                                                                                    |
| shouldFocusWrap      | `boolean`                               | `true`                                       | no       | —             | The arrows go from the last tag to the first and back. Home and End never wrap. Attribute `focus-wrap`; `focus-wrap="false"` turns it off (Resolved questions 10).                              |
| removeLabel          | `string`                                | `'Remove'`                                   | no       | —             | The `tagRemove` part's own name, read with the tag's: "Remove Apple". English, replaced whole by a translation, as Combobox's `buttonLabel`.                                                    |
| removeDescription    | `string`                                | `'Press Delete to remove tag.'`              | no       | —             | Describes a removable tag while the last input was a keyboard or a desktop screen reader (Removal). React Aria's text. English; `''` for none.                                                  |
| removeAnnouncement   | `(labels: readonly string[]) => string` | `'Removed Apple'`, `'Removed Apple, Banana'` | no       | —             | What screen readers hear once removed tags leave `items` (Removal). English, replaced whole by a translation, as Combobox's `optionCountAnnouncement`; `''` says nothing. Property only.        |
| listId               | `string \| undefined`                   | generated                                    | no       | —             | Field's `controlId`: the list's `id` where it has none of its own. Item ids follow the list's id.                                                                                               |
| labelElementType     | `string`                                | `'span'`                                     | no       | —             | Field's. The element reads the label's tag.                                                                                                                                                     |
| labelledBy           | `string \| undefined`                   | —                                            | no       | —             | Field's.                                                                                                                                                                                        |
| describedBy          | `string \| undefined`                   | —                                            | no       | —             | Field's.                                                                                                                                                                                        |
| allowsTypeahead      | `boolean`                               | `true`                                       | no       | —             | For composers, no attribute: `false` turns typeahead off, as TagField does, since typing on a tag belongs to its input.                                                                         |
| getFocusFallback     | `() => HTMLElement \| null`             | —                                            | no       | —             | For composers, no attribute: the element focus goes to when the focused tag leaves and no enabled tag is left (`createRovingFocus`'s `fallback`), as TagField's input.                          |

`Item` is whatever the accessors read. Without accessors it is
`{ key: string; textValue: string; isDisabled?: boolean }`.

A tag is disabled when `isItemDisabled` or `disabledKeys` says so, or the
group is disabled. A disabled tag in an enabled group stays focusable and is
read as disabled, but it is never selected or removed by the user (Resolved
questions 9): UI Kit's locked chips.

A tag can be removed when `allowsRemoving` is set, the tag is enabled, and
the group is neither disabled nor read-only.

Development warns when the list has no name: no label part, no
`labelledBy` and no `aria-label` or `aria-labelledby` from the consumer.

## Events

| Event         | Detail              | When                                                                                                                                                                                                                                                                                                                                   |
| ------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `valueChange` | `readonly string[]` | The user changed the selection: a press, Enter or Space on a tag, reason `option`. Never for a value the consumer sets.                                                                                                                                                                                                                |
| `remove`      | `readonly string[]` | The user asked to remove tags: Delete or Backspace on a tag, or a press on its `tagRemove` part (reason `clear`), or the agent bridge's `remove` (reason `action`, source `agent`). One key for a person. A commit event with details (`event({ hasDetails: true })`), which can't be cancelled: not removing the item is the refusal. |
| `action`      | `string`            | A press, Enter or Space on an enabled tag, after any `valueChange`, in every selection mode. Not while disabled or read-only. As Listbox's, for a tag that opens or filters something.                                                                                                                                                 |
| `focusChange` | `boolean`           | Focus entered or left the list.                                                                                                                                                                                                                                                                                                        |

The callbacks are `onValueChange`, `onRemove`, `onAction` and
`onFocusChange`; the DOM events `valuechange`, `remove`, `action` and
`focuschange`.

## Public state

| Field          | Type                               | Meaning                                                    |
| -------------- | ---------------------------------- | ---------------------------------------------------------- |
| value          | `readonly string[]`                | The selected keys.                                         |
| selectionMode  | `'none' \| 'single' \| 'multiple'` |                                                            |
| focusedKey     | `string \| null`                   | The tag with focus, or the one the list will focus on Tab. |
| isEmpty        | `boolean`                          | No tags.                                                   |
| isDisabled     | `boolean`                          |                                                            |
| isReadOnly     | `boolean`                          |                                                            |
| isInvalid      | `boolean`                          |                                                            |
| isErrorShown   | `boolean`                          | Field's.                                                   |
| isFocusWithin  | `boolean`                          | Focus is on the list, a tag or a remove part.              |
| isFocusVisible | `boolean`                          | That focus came from the keyboard.                         |

Per tag, a selector reads `value` and `focusedKey`
(`useBehaviorState(group, (s) => s.value.includes(key))`), or CSS reads the
tag's state attributes.

## Selection

- **`'none'`** (the default). Tags aren't selectable and carry no
  `aria-selected`. A press, Enter or Space reports `action` only.
- **Single mode.** A press, Enter or Space selects the tag, replacing the
  selection. On the selected tag it deselects it, as React Aria does; with
  `allowsEmptySelection: false` it changes nothing, as Listbox's single mode.
- **Multiple mode.** A press, Enter or Space toggles the tag. With
  `allowsEmptySelection: false`, the last selected tag stays selected.
- **No ranges, no select all.** Shift and Ctrl with an arrow, Home or End move
  focus as the plain key does and select nothing; Ctrl+A passes (Resolved
  questions 3).
- **Selection doesn't follow focus**, as in Listbox.
- **Read-only and disabled.** Focus moves (read-only); nothing is selected. A
  disabled tag is never selected by the user.
- **Removing** a selected tag leaves `value` alone, as Listbox's keys with no
  item: the consumer drops the key with the item if it wants to.

## Removal

- **Who.** A tag that can be removed (Props): `allowsRemoving`, the tag
  enabled, the group neither disabled nor read-only.
- **How.** Delete or Backspace on the focused tag; a press on its
  `tagRemove` part; the agent bridge's `remove`. One tag at a time: the
  focused one, or the one whose part was pressed, even when other tags are
  selected (Resolved questions 4).
- **Held keys.** A repeated `keydown` removes nothing, as in UI Kit: a key
  held down would empty the group (`matchesShortcut` ignores repeats). Delete
  and Backspace with Ctrl, Alt or Meta pass. A key typed in a text field
  inside a tag, or during an IME composition, removes nothing.
- **TagGroup asks; the consumer removes.** The `remove` event names the
  keys. The consumer takes the items out of `items`; on elements, a `remove`
  listener removes the tags' elements, and the element reads its items from
  the markup again. Without a listener nothing is removed. The element never
  removes the consumer's nodes itself (root AGENTS.md → Custom elements (light DOM)).
- **Focus** moves only once the item has left `items`, and only when focus
  was on that tag or inside it: to the next tag in the old order, else the
  previous one, enabled ones first, else the list itself (Focus).
- **Announcement.** Once the keys TagGroup asked to remove are gone from
  `items` at its next change, TagGroup announces
  `removeAnnouncement(labels)` with `announce()`, `polite`, so it comes
  after the name of the tag that took focus: "Removed Apple" (the APG's pill
  list, UI Kit; Resolved questions 6). The request is forgotten at
  that change either way, so a refused request says nothing, and a removal
  the consumer makes on its own isn't announced.
- **Hint.** A removable tag is described by `removeDescription` ("Press
  Delete to remove tag.") while the last input was a keyboard, or a screen
  reader on a device without touch, as React Aria: a touch screen reader
  has no Delete key. One hidden element per root holds the text
  (`createDescription`).

## Keyboard

Keys act on `keydown` of the focused tag and call `preventDefault`; UniAria
never stops propagation. Keys TagGroup doesn't handle stay the browser's and
the page's, Escape and Tab among them.

| Key                                    | Action                                                                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tab, Shift+Tab                         | The list is one tab stop. It enters at the tag focused last; before any, at the first selected tag, else the first enabled tag, else the first tag. With no tag, the list itself takes the tab stop. Leaving is the browser's. |
| ArrowRight, ArrowDown                  | Focuses the next tag. At the end, the first one with `shouldFocusWrap`, else nothing. Right to left, ArrowLeft instead of ArrowRight.                                                                                          |
| ArrowLeft, ArrowUp                     | The same, to the previous tag. Right to left, ArrowRight instead of ArrowLeft.                                                                                                                                                 |
| Home, End                              | Focuses the first or last tag. With Ctrl too. They never wrap.                                                                                                                                                                 |
| PageUp, PageDown                       | Not handled.                                                                                                                                                                                                                   |
| Space                                  | Selects or toggles the focused tag when it is selectable (Selection), then reports `action`. Joins a typeahead query instead within a second of the last typed key.                                                            |
| Enter                                  | The same as Space, never joining a query.                                                                                                                                                                                      |
| Delete, Backspace                      | Asks to remove the focused tag (Removal). Repeats and Ctrl, Alt or Meta pass.                                                                                                                                                  |
| Printable characters                   | Typeahead (`createRovingFocus`, `allowsTypeahead`): focuses the next tag whose text starts with what was typed; selects nothing (Resolved questions 14).                                                                       |
| Shift or Ctrl with an arrow, Home, End | As the plain key; selects nothing.                                                                                                                                                                                             |
| Ctrl+A, Cmd+A                          | Not handled.                                                                                                                                                                                                                   |
| Escape                                 | Not handled, so a popover or dialog around the group closes. React Aria clears the selection.                                                                                                                                  |
| Alt, or Cmd on a Mac, with an arrow    | Not handled: they pass (Alt+ArrowLeft is Back off Apple devices).                                                                                                                                                              |

The arrows run along the tags in reading order, all four of them, since tags
wrap onto lines of any length: Down is the next tag, not the tag below it,
as in the APG's pill list, where each tag is a logical row, and in React
Aria.

## ARIA and state attributes per state

| State            | Part             | Attributes                                                                                                                                                                              |
| ---------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| idle             | list             | `role="grid"`, `tabindex="-1"`; Field's `id`, `aria-labelledby`, `aria-describedby`                                                                                                     |
|                  | tag              | `role="row"`, `id`, `tabindex="-1"`, `aria-label` its text value, or `aria-labelledby` its `tagLabel` while rendered; `aria-describedby` its `tagDescription` while rendered            |
|                  | tagCell          | `role="gridcell"`                                                                                                                                                                       |
|                  | tagRemove        | `type="button"` (or `role="button"`), `id`, `tabindex="-1"`, `aria-label`, `aria-labelledby`, `hidden`                                                                                  |
| the tab stop     | tag              | `tabindex="0"`                                                                                                                                                                          |
| selectable       | tag              | `aria-selected="false"`                                                                                                                                                                 |
| selected         | tag              | `aria-selected="true"`, + `data-selected`                                                                                                                                               |
| multiple mode    | list             | + `aria-multiselectable="true"`; every named part + `data-multiple`                                                                                                                     |
| removable        | tag              | + `data-removable`; `aria-describedby` gains the hint's id while the last input was a keyboard or a desktop screen reader                                                               |
|                  | tagRemove        | no `hidden`                                                                                                                                                                             |
| focused          | tag              | + `data-focused`, + `data-focus-visible` after keyboard focus                                                                                                                           |
|                  | every named part | + `data-focus-within`, + `data-focus-visible` after keyboard focus                                                                                                                      |
| hovered          | tag, tagRemove   | + `data-hovered` (a mouse or pen, not touch; never on a disabled tag)                                                                                                                   |
| pressed          | tag, tagRemove   | + `data-pressed`                                                                                                                                                                        |
| disabled tag     | tag              | + `aria-disabled="true"`, + `data-disabled`; its `tabindex` stays; not removable                                                                                                        |
| disabled group   | list             | + `aria-disabled="true"`; no tag `tabindex`; every part + `data-disabled`; the error hidden (Field)                                                                                     |
|                  | tag              | + `aria-disabled="true"`                                                                                                                                                                |
| read-only        | list             | + `aria-readonly="true"`; every part + `data-readonly`; no tag is removable                                                                                                             |
| invalid          | list             | `aria-describedby` gains the error's id while shown; every named part + `data-invalid`                                                                                                  |
| empty            | list             | `role="group"`, `tabindex="0"`, `aria-describedby` gains the empty part's id; no `aria-multiselectable` or `aria-readonly`, which `group` doesn't take; every named part + `data-empty` |
|                  | empty            | no `hidden`                                                                                                                                                                             |
| no focusable tag | list             | `tabindex="0"`                                                                                                                                                                          |

`aria-selected` is written only when tags are selectable: on a row of a grid
that doesn't select, "not selected" would be noise. Rows carry no
`aria-rowindex`, `aria-posinset` or `aria-setsize`: every tag is in the DOM,
and a grid's rows take no position or set size.

## Focus

Roving tabindex through `createRovingFocus`: DOM focus moves to the tag,
which has `tabindex="0"` while it is the tab stop and `-1` otherwise. The
list holds no `aria-activedescendant`. While a tag is the tab stop the list
has `tabindex="-1"`, as Listbox's; focus on the list itself, from a click or
a script, goes on to the tab stop.

- **Moving** focuses the tag without the browser's scroll, then scrolls it
  just into view (`createRovingFocus`).
- **Tab in** lands on the tab stop (Keyboard). An enabled tag takes it
  before a disabled one.
- **A press** focuses the tag, so the tab stop moves there: a mouse or pen
  on pointer down, a touch on release over the tag (owner, 2026-12-07,
  #266, as Listbox's). A press on a disabled tag focuses it too, since it
  is focusable.
- **A press on `tagRemove`** doesn't move focus: it prevents the
  `mousedown` that would focus the button. Focus stays where it was, on a
  tag or outside the group, such as TagField's input.
- **The focused tag goes away** (its item removed, or it becomes
  unfocusable): focus moves to the next tag in the old order, else the
  previous one, enabled tags first, else the list (React Aria, the APG's
  pill list; `createRovingFocus`'s recovery). Only when focus was on the
  tag or inside it, such as on its `tagRemove` part after a screen reader
  clicked it.
- **The last tag removed**: the list, now a `group` with `tabindex="0"`,
  takes focus and reads its name and the empty part (React Aria focuses its
  container too). A composing component sends focus elsewhere through
  `createRovingFocus`'s `fallback`.
- **The disabled group** has no tab stop and no focusable tag.
- **Focus out** keeps the tab stop on the last focused tag.

## Pointer and touch

- **Selecting on release.** A press selects when it ends on the tag it
  started on (`createPlainItemPress`), for mouse, pen, touch and a screen
  reader's virtual click alike, as Listbox's. A touch that scrolls selects
  nothing. Then `action`.
- **Removing on release.** A press on `tagRemove` asks to remove its tag
  when it ends over the part, for every pointer and a virtual click. It
  doesn't press the tag: no selection, no `action` (Changes outside this
  spec, nested item presses).
- **Other buttons.** Middle and right clicks do nothing.
- **Hover** marks the tag, and the `tagRemove` part under the pointer, with
  `data-hovered`, from a mouse or pen, never touch, never on a disabled tag.
- **No long press, no drag.**

## Agent bridge

| Kind        | State                                           | Actions                                                                                                                  | Items    |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------- |
| `tag-group` | `value` and `multiple` when tags are selectable | `setValue` when selectable; `clear` when selectable and `allowsEmptySelection`; `remove` (`items`) when `allowsRemoving` | its tags |

UI SDK has no kind for it, so the kind is the definition's name (agent
bridge spec, What a definition declares; Resolved questions 13). `setValue` and
`clear` change the selection, as Listbox's. With `allowsEmptySelection:
false` they never empty it, as React Aria's `clearSelection` keeps it:
`clear` isn't offered, and `setValue` with no tags is refused. `remove`
runs through the function Delete calls, so it reports `remove` with reason `action` and
source `agent`, and the consumer removes the items. A disabled tag, a
disabled group and a read-only group refuse every action. Every entry also
reports `disabled`, and `errors` while Field shows one.

## Styling tokens

| Token                | On               | Meaning                                                                    |
| -------------------- | ---------------- | -------------------------------------------------------------------------- |
| `data-selected`      | tag              | Selected.                                                                  |
| `data-removable`     | tag              | It can be removed now.                                                     |
| `data-focused`       | tag              | Has focus.                                                                 |
| `data-focus-visible` | tag, named parts | Keyboard focus.                                                            |
| `data-focus-within`  | named parts      | Focus is in the list.                                                      |
| `data-hovered`       | tag, tagRemove   | A mouse or pen is over it.                                                 |
| `data-pressed`       | tag, tagRemove   | Being pressed.                                                             |
| `data-disabled`      | tag, every part  | The tag, or the whole group.                                               |
| `data-readonly`      | every part       |                                                                            |
| `data-invalid`       | named parts      |                                                                            |
| `data-multiple`      | named parts      | Multiple mode.                                                             |
| `data-empty`         | named parts      | No tags.                                                                   |
| `hidden`             | empty, tagRemove | Written while there are tags, and on a remove part that can't be used now. |

No CSS variables. `hidden` is the only style UniAria owns, as Listbox's
empty part.

## Expected spoken output

Confirmed with `@guidepup/virtual-screen-reader` in Chromium, on markup as
specified.

| State                                                   | Spoken phrase                                          |
| ------------------------------------------------------- | ------------------------------------------------------ |
| the list                                                | `grid, Fruit`                                          |
| multiple mode                                           | `grid, Status, multi-selectable`                       |
| described, or with its error shown                      | `grid, Fruit, Your picks`                              |
| read-only                                               | `grid, Fruit, read only`                               |
| disabled, then its tag                                  | `grid, Fruit, disabled`, `row, Apple, disabled`        |
| a tag                                                   | `row, Apple`                                           |
| a removable tag after a key                             | `row, Apple, Press Delete to remove tag.`              |
| a selected tag                                          | `row, Open, selected`                                  |
| an unselected tag                                       | `row, Closed, not selected`                            |
| a selected removable tag after a key                    | `row, Open, Press Delete to remove tag., selected`     |
| a disabled tag                                          | `row, Cherry, disabled`                                |
| `tagLabel` and `tagDescription`, removable, after a key | `row, Apple, Picked today Press Delete to remove tag.` |
| its `tagRemove` part                                    | `button, Remove Apple`                                 |
| the empty list with an empty part                       | `group, Fruit, No fruit`                               |
| Apple removed with Delete                               | `polite: Removed Apple`, after the next tag's phrase   |

Focus entering the list reads the tag only in the virtual screen reader;
the grid's name and role are read in browse mode.

Probed for the questions decided below: a tag named from its content reads
`row, Apple Remove` (Anatomy); a row without a cell reads `row, Apple`,
but breaks ARIA's required cells; an empty list left as a grid reads
`grid, Fruit, No fruit` (Resolved questions 8); the same tags as a listbox
read `listbox, Status, orientated horizontally, multi-selectable` and
`option, Open, selected, position 1, set size 2` (Resolved questions 1).

## Adapter surface

```tsx
// React
const fruit = useBehavior(tagGroup, {
  items, // [{ key: 'apple', textValue: 'Apple' }, …]
  allowsRemoving: true,
  onRemove: (keys) =>
    setItems((items) => items.filter((item) => !keys.includes(item.key))),
});
return (
  <div {...fruit.parts.root}>
    <span {...fruit.parts.label}>Fruit</span>
    <div {...fruit.parts.list}>
      {items.map((item) => (
        <div key={item.key} {...fruit.getItemProps('tag', item.key)}>
          <div {...fruit.getItemProps('tagCell', item.key)}>
            {item.textValue}
            <button {...fruit.getItemProps('tagRemove', item.key)}>×</button>
          </div>
        </div>
      ))}
    </div>
    <p {...fruit.parts.empty}>No fruit</p>
  </div>
);
```

```html
<!-- Custom elements: tags read from the markup -->
<uni-tag-group id="fruit" allows-removing>
  <span data-element="Label">Fruit</span>
  <div data-element="List">
    <div data-element="Tag" data-key="apple">
      <div data-element="TagCell" data-key="apple">
        <span data-element="TagLabel" data-key="apple">Apple</span>
        <button data-element="TagRemove" data-key="apple">×</button>
      </div>
    </div>
  </div>
  <p data-element="Empty">No fruit</p>
</uni-tag-group>
<script>
  fruit.addEventListener('remove', (event) => {
    for (const key of event.detail) {
      fruit
        .querySelector(`[data-element="Tag"][data-key="${CSS.escape(key)}"]`)
        ?.remove();
    }
  });
</script>
```

Without an `items` property the element reads its tags in document order:
the key from `data-key`, the text from `data-text-value`, else the
`tagLabel`'s text, else the tag's text without its `tagRemove` part's.

`@uniaria/core/tag-group` exports `tagGroup`, and the element registers from
the same subpath of `@uniaria/elements`. Attributes: `selection-mode`,
`disabled-keys`, `allows-empty-selection`, `allows-removing`, `disabled`,
`readonly`, `invalid`, `focus-wrap`, `remove-label`, `remove-description`,
`labelled-by`, `described-by`; properties `items`, `value` (controlled),
`defaultValue` and `removeAnnouncement`; events `valuechange`, `remove`,
`action` and `focuschange`.

## Mapping from Cube UI Kit

UI Kit has no tag group of its own. Its field for entering tags has a text
input, chips and suggestions; its chips are an internal list on React
Aria's `useTagGroup`. TagGroup backs the chips; TagField (Resolved questions 12)
will back the field. UI Kit's names that differ are listed here once, for
the migration:

- **TagInput** becomes TagField (`../tag-field/spec.md`): it has a label, so it is a
  `<Name>Field`; `<Name>Input` is UniAria's name for a control without one.
- Its chip list's entries (`key`, `label`) become `items` with `key` and
  `textValue`, or `getTextValue`.
- A chip's `isDisabled` (locked: focusable, can't be removed) is
  `isItemDisabled` or `disabledKeys`, with the same behavior.
- A chip's `invalidMessage` goes in the tag's `tagDescription` part;
  validating tags is TagField's.
- `onRemove(keys: string[])` keeps its name: `onRemove(keys, details)`.
- `isDisabled` and `isReadOnly` keep their names.
- **Tag**, UI Kit's lone chip: its `isClosable` and `onClose` become
  `allowsRemoving` and `onRemove` on a group. A lone chip isn't a TagGroup;
  Tag's `role="status"` made every chip a live region, and isn't kept.
- `tagProps`, `size`, `tagStyles`, `tagListStyles` and `tagPlacement` are
  the design system's and TagField's.
- **Kept from UI Kit:** a held Delete or Backspace removes one tag; the
  remove part is out of the Tab order and named "Remove" with the tag;
  locked chips stay focusable and read as disabled; a disabled group has no
  tab stop.

## Differences from Cube UI Kit, React Aria, the APG and UI SDK

| #   | Topic                     | Cube UI Kit (its tag field)   | React Aria (`useTagGroup`)                                                      | The APG (pill list) and UI SDK (combobox chips)                          | UniAria                                                                      |
| --- | ------------------------- | ----------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 1   | Roles                     | React Aria's                  | `grid`, `row`, `gridcell`                                                       | APG: the same, two cells per row; UI SDK: a `toolbar` of `group`s        | React Aria's, one cell per row (Resolved questions 1)                        |
| 2   | Empty                     | No tab stop                   | `role="group"`, a tab stop, the consumer's empty content                        | —                                                                        | `group`, a tab stop, an `empty` part describing it (Resolved questions 8)    |
| 3   | Removal keys              | Delete, Backspace, no repeats | Delete, Backspace, repeats; every selected tag when the focused one is selected | APG: none, the arrows reach the remove button; UI SDK: Delete, Backspace | UI Kit's: the focused tag, no repeats (Resolved questions 4)                 |
| 4   | Remove button and focus   | Out of the Tab order          | Tab moves from the row to it                                                    | APG: the arrows reach it; UI SDK: out of the Tab order                   | Out of the Tab order and the arrows' reach (Resolved questions 5)            |
| 5   | Focus after removal       | A neighbour, or the input     | Next, else previous, else the list                                              | APG: next, else previous; UI SDK: previous, else next, else the input    | Next, else previous, else the list; `fallback` for TagField                  |
| 6   | Removal announced         | "Removed …", live region      | No; the grid is a polite live region for additions while focus is in it         | APG: polite, "<name> removed. N recipients total."                       | Polite "Removed Apple" once it's gone; no live region (Resolved questions 6) |
| 7   | Disabled tags             | Focusable, can't be removed   | Skipped                                                                         | —                                                                        | Focusable (Resolved questions 9)                                             |
| 8   | Wrapping                  | Yes                           | Yes, always                                                                     | APG: focus doesn't move at the grid's ends                               | Yes, `shouldFocusWrap` (Resolved questions 10)                               |
| 9   | Home, End                 | React Aria's                  | First and last tag                                                              | APG: first and last cell of the row                                      | First and last tag                                                           |
| 10  | Escape                    | Back to the input             | Clears the selection                                                            | UI SDK: back to the input                                                | Not handled                                                                  |
| 11  | Selection                 | None                          | `none`, `single`, `multiple`; Shift ranges                                      | —                                                                        | `none`, `single`, `multiple`; toggle only (Resolved questions 3)             |
| 12  | Single mode, selected tag | —                             | Deselects, unless `disallowEmptySelection`                                      | —                                                                        | Deselects, unless `allowsEmptySelection` is off                              |
| 13  | Links                     | —                             | `href` on a tag (a synthetic link)                                              | APG: a link in the first cell                                            | Not yet; `action` (Resolved questions 7)                                     |
| 14  | Removal hint              | React Aria's                  | "Press Delete to remove tag.", keyboard and desktop screen readers only         | —                                                                        | React Aria's, `removeDescription`                                            |
| 15  | Who removes               | The field, from its value     | The consumer, in `onRemove`                                                     | UI SDK: the combobox, from its value                                     | The consumer, in `onRemove`                                                  |
| 16  | Typeahead                 | Typing goes to the input      | Yes                                                                             | APG: none                                                                | Yes (Resolved questions 14)                                                  |
| 17  | Invalid                   | Per chip                      | An `errorMessage` describes the grid; no `aria-invalid`                         | —                                                                        | The error describes the list; no `aria-invalid` (Resolved questions 11)      |

Vaadin's accessibility issues that apply: #5412 (tags hidden behind an
overflow couldn't be removed by keyboard: Not part of TagGroup, Overflow)
and #6888 (a remove button with no name and out of reach: `tagRemove` is
named, and Delete reaches every tag). #3711, the selected values announced
on a combobox's input, is TagField's.

## Deviations from the WAI-ARIA pattern

- **The remove button** is out of the arrows' reach, and Delete or
  Backspace removes the focused tag instead, as React Aria, UI Kit and UI
  SDK do. The APG's pill list makes it a second cell the arrows reach. One
  stop per tag keeps the arrows moving tag to tag; pointer users and a
  screen reader's virtual cursor still reach the button.
- **Home and End** go to the first and last tag. In the APG's layout grids
  they go to the first and last cell of the row, which here is the tag
  itself.
- **Wrapping.** The arrows wrap from the last tag to the first. The APG's
  layout grids stop at the grid's ends.
- **The empty list** is a `group`, since a grid needs rows. The APG doesn't
  cover an empty grid.

## Changes outside this spec

- **Root AGENTS.md:** TagGroup joins the components in roadmap order and
  the controls (Behavior lives in definitions).
- **Agent bridge spec:** a `tag-group` row in the Components table.
- **Change details spec:** the `clear` reason also covers Delete or
  Backspace on a tag and a press on its remove part.
- **Nested item presses** (`dom/press.ts`): `createPlainItemPress` registers its
  item elements as pressables, as `createPress` does for named parts, so a
  press on `tagRemove` isn't also a press on its tag. Menu's inline actions
  will need it too.
- **Descriptions by modality** (`dom/description.ts`): `createDescription`
  hides a description only from the keyboard (`isHiddenFromKeyboard`). The
  removal hint needs the opposite: named only while the last input was a
  keyboard, or a screen reader on a device without touch.
- **Selection** (`collections/selection.ts`): `createSelection` never
  deselects in single mode and can't keep the last selected item. It needs
  `allowsEmptySelection()`, with single mode toggling.
- **Field** (`labelControl()`): an option to leave out `aria-invalid` and
  `aria-required` on a control whose role doesn't take them, such as a
  `grid` (Resolved questions 11).
- **`checkPattern`:** a tag group pattern: the list is named, every row is
  named and holds a `gridcell`, and every shown remove part is named.

## Resolved questions

Decided by @tenphi on 2026-12-07, each as recommended.

1. **Roles.** (a) `grid`, `row` and `gridcell` (React Aria, UI Kit through it,
   the APG's pill list): one structure for static, selectable and removable
   tags, and a remove button may sit in the cell. Rows read no position or set
   size. (b) `listbox` and `option`: better spoken output
   (`position 1, set size 2`), and TagGroup could compose Listbox. But an
   option can't hold a button, so a pointer user would have no remove button.
   (c) UI SDK's `toolbar` of `group`s: no selection state at all. Decided
   (owner, 2026-12-07): (a), the only one that holds a remove button.
2. **The cell.** (a) A required `tagCell` part, as above, with a development
   warning. (b) `role="gridcell"` on the tag's only child, found by TagGroup
   without a part. (c) No cell: screen readers read the row the same, but ARIA
   requires cells in a row. Decided (owner, 2026-12-07): (a): UniAria writes
   only on parts, and the warning makes the omission visible.
3. **Selection.** (a) `'none'` (the default), `'single'` and `'multiple'`,
   press, Enter or Space toggling, `allowsEmptySelection` (default `true`) for
   single mode deselecting and for keeping the last selected tag; no ranges,
   no select all. (b) Listbox's model whole: single mode never deselects,
   Shift ranges and Ctrl+A. Decided (owner, 2026-12-07): (a): a filter chip
   toggles off, and ranges over a row of chips are rare. Ranges can come
   later, since `createSelection` has them.
4. **Removal.** (a) Delete or Backspace removes the focused tag only, never on
   a repeat, through a `remove` event the consumer acts on, gated by
   `allowsRemoving` (UI Kit). (b) React Aria's: every selected tag when the
   focused one is selected, repeats allowed, enabled by passing `onRemove`.
   Decided (owner, 2026-12-07): (a): one key removes the one tag the screen
   reader just read, a held key can't empty the group, and an element can't
   know whether it has a listener.
5. **The remove button's reach.** (a) `tabindex="-1"` and out of the arrows'
   reach (UI Kit, UI SDK). (b) Tab from the tag reaches it (React Aria). (c)
   The arrows reach it as a second cell (the APG). Decided (owner,
   2026-12-07): (a): Delete covers the keyboard, one stop per tag keeps the
   arrows simple, and a virtual cursor and a pointer still reach it.
6. **Announcing removal.** (a) A polite "Removed Apple" once the tag has left
   `items` (the APG, UI Kit). (b) Nothing: focus moving to the next tag says
   enough (React Aria). (c) Assertive, as soon as it's asked (`createSpans`).
   Decided (owner, 2026-12-07): (a): the tag that vanished is otherwise never
   named, and a request the consumer refuses says nothing. React Aria's polite
   live region on the grid, for tags added while focus is in it, isn't kept:
   TagField announces what it adds.
7. **Links and actions.** (a) No links yet; `action` reports a press, Enter or
   Space on a tag, as Listbox's, so a router can navigate. (b) A `tagLink`
   part, an `<a>` in the cell that a press or Enter on the tag clicks, as
   Menu's link items. (c) React Aria's `href` on the tag, a synthetic link
   (`data-href`, not built: interaction layer §1.44). Decided (owner,
   2026-12-07): (a), with (b) when a consumer needs it: a row can't be an
   `<a>`, and a list of topic links is a plain list of links.
8. **The empty state.** (a) The list becomes a `group`, keeps a tab stop and
   is described by the `empty` part (React Aria's role, Listbox's part and tab
   stop). (b) It stays a `grid`, as Listbox stays a `listbox`. (c) No tab stop
   while empty (UI Kit). Decided (owner, 2026-12-07): (a): a `grid` needs rows
   (ARIA's required owned elements), and focus has somewhere to go when the
   last tag is removed. TagField takes the tab stop away, since its input is
   next to it.
9. **Disabled tags.** (a) Focusable, read as disabled, never selected or
   removed (UI Kit's locked chips; Menu's decision). (b) Skipped (React Aria,
   Listbox). Decided (owner, 2026-12-07): (a): a locked value is still a
   value, and a screen reader user should hear it.
10. **Wrapping.** (a) `shouldFocusWrap`, default `true` (React Aria, UI Kit,
    UniAria's Toolbar and Tabs). (b) Default `false` (the APG, Listbox).
    Decided (owner, 2026-12-07): (a): a tag group is a short row, like a tab
    list.
11. **Labelling and validity.** (a) Field's label, description and error;
    `isInvalid` shows the error, which describes the list; no `aria-invalid`,
    no `aria-required`, no `isRequired`: ARIA 1.2 deprecates `aria-invalid` on
    a `grid` and doesn't support `aria-required` there. (b) Write
    `aria-invalid` anyway, as Listbox does on its `listbox`. Decided (owner,
    2026-12-07): (a): the error is read either way, and a required set of tags
    is TagField's, which has a form value.
12. **TagField, the text input with tags.** (a) A later spec, after TagGroup:
    Field around a text input (or Autocomplete, for suggestions) and a
    TagGroup, with a form value, named TagField because it has a label
    (`<Name>Field`); `TagInput` stays free for that control without labelling,
    if the composition needs one (as TextInput and NumberInput). UI Kit's
    field maps to it (Mapping from Cube UI Kit). (b) In this spec. Decided
    (owner, 2026-12-07): (a): it needs its own decisions (adding on Enter or a
    delimiter, Backspace in an empty input, the arrows between the input and
    the tags, validation), and TagGroup ships useful without it.
13. **The agent bridge.** (a) Kind `tag-group`, with `value` and `multiple`,
    `setValue` and `clear` when selectable, and `remove` (`items`) when
    removable. (b) Kind `listbox` while selectable, so agents treat it as one.
    Decided (owner, 2026-12-07): (a): an agent needs `remove`, which a listbox
    doesn't have, and one kind for every mode is easier to target.
14. **Typeahead.** (a) On, as React Aria's grid lists and Listbox. (b) Off, as
    the APG's grids. Decided (owner, 2026-12-07): (a): typing a tag's first
    letters is cheap to keep. TagField turns it off, since typing belongs to
    its input.
