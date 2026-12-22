# @uniaria/styles

## 0.20.1

No changes in this release.

## 0.20.0

No changes in this release.

## 0.19.1

No changes in this release.

## 0.19.0

### Minor Changes

- [#411](https://github.com/tenphi/uniaria/pull/411) [`c55703c`](https://github.com/tenphi/uniaria/commit/c55703ce8f8dda1bfc3016b8722d0014d78d08ae) Thanks [@tenphi](https://github.com/tenphi)! - Slider takes any number of thumbs: an array value gives one thumb per entry, rendered on the new `indexedThumb` and `indexedInput` item parts keyed by the thumb's index (`data-key` on the element), while one thumb and a pair keep their named parts. Each thumb is bounded by its neighbours less `minStepsBetweenThumbs`, the output joins three values and more with " – ", and the root also gets `--slider-position-<index>` for every thumb. `thumbLabels` (attribute `thumb-labels`, JSON) names each thumb by index and wins over `startThumbLabel` and `endThumbLabel`; with three thumbs or more, a thumb without a name is labelled by the label alone and a development warning says so. An array of one (`[40]`) is now one thumb reported as an array, an empty array one thumb at the minimum, and `focusedThumb` is the focused thumb's index, a `number`. The default styles style `IndexedThumb` as every thumb. The agent bridge takes a slider's list in any order, and says whether a value landed elsewhere because of the steps or the distance its thumbs keep. An input that stops being a part, or a thumb's, loses every overlay style the slider gave it, `inset` and `margin` included.

- [#424](https://github.com/tenphi/uniaria/pull/424) [`61c9999`](https://github.com/tenphi/uniaria/commit/61c9999d54969c357eef0de6aaa4ff972538913f) Thanks [@tenphi](https://github.com/tenphi)! - `@uniaria/styles` styles Fieldset: `fieldsetStyles` from `@uniaria/styles/fieldset`, `@uniaria/styles/css/fieldset.css`, and the prebuilt CSS and `buildCss()` include it. The browser's border, padding, margin and minimum width go, the fields stack 16 pixels apart under the legend, a 16/22 heading at weight 600 that sits 8 pixels above what follows it, whether it is a `<legend>` or another element, and the description takes a field's description text. A disabled set fades its legend and description. TextField's `clear` button is a quiet 24-pixel button at the end of the box, in the box's text color, shown only while UniAria shows it. A tag's `tagDescription`, in TagGroup and TagField, is small text beside its label. A disabled field's placeholder now fades with its text, in Field, TextField, NumberField, Autocomplete, Combobox and TagField, where it read darker than the text it stands for.

- [#421](https://github.com/tenphi/uniaria/pull/421) [`c26cf5a`](https://github.com/tenphi/uniaria/commit/c26cf5ae1fde91596f1c33601f6fdc2e6f6db78d) Thanks [@tenphi](https://github.com/tenphi)! - TagField suggests options: with `hasSuggestions`, its input is a combo box whose list, in a popover, takes Combobox's `items`, filter, `popoverTrigger`, button, loading and option count. Picking an option toggles its key and keeps the list open; typed text that names an option by its text or key adds the option (an enabled one not picked yet, where options share a text), and text that leaves one enabled match adds it on Enter, a delimiter or blur. Text that names no option is refused as `unlisted`, or added as typed with `allowsCustomValue`, and dropped without a message when focus leaves the field. Enter on a picked option while text is typed refuses it as already added. A tag keeps its option's text, and its lock, after the option leaves `items`, a full field disables the options that aren't picked, and `open()` and `close()` join `clear()`. The agent bridge lists the options, then the other values, takes `setOpen`, and reads a `setValue` value that is an option's key as that option, unsplit. `@uniaria/styles` gives the button and the popover Combobox's look.

- [#402](https://github.com/tenphi/uniaria/pull/402) [`1160a1a`](https://github.com/tenphi/uniaria/commit/1160a1a2cb26ed2109ffece9e10a61e90a5e80d8) Thanks [@tenphi](https://github.com/tenphi)! - TagField (`@uniaria/core/tag-field`, `<uni-tag-field>`, `useTagField`): a text input whose values show as tags. Enter, a delimiter (`,` by default), a paste of several parts, Tab to the tags and leaving the field add the typed text, split at the delimiters, through `normalizeTag`, the locked values (`disabledKeys`), duplicates, `maxTags` and `validateTag`; a refused text stays in the input with its message as the field's error, and editing it adds nothing until it gets a new delimiter or Enter. Tags are TagGroup's: one tab stop, Delete and the remove button take a value out, and Backspace in the empty input reaches the last tag. A form gets the values as a list, and a disabled fieldset disables the field. `<uni-tag-field>` starts from the tags in its markup: while neither `defaultValue` nor `value` is set, their `data-key`s are its `defaultValue`, since in `@uniaria/elements` a bindable that adopts items takes their keys as its default. `@uniaria/styles` styles it (`@uniaria/styles/tag-field`), with the tags below the input's box or inside it, and shares TagGroup's chips. Autocomplete takes `hasList: false` for a composer that needs no list, TagGroup takes `allowsTypeahead` and `getFocusFallback` for composers, Field shows a composer's own error ahead of the form's, and a form counts that error only while the field is enabled and editable. `checkPattern` takes a `tag-field` pattern.

### Patch Changes

- [#388](https://github.com/tenphi/uniaria/pull/388) [`2bdd445`](https://github.com/tenphi/uniaria/commit/2bdd4459cc6915020cf6d73cdc31e2fde495cd16) Thanks [@tenphi](https://github.com/tenphi)! - DisclosureGroup takes `isCollapsible` (attribute `collapsible="false"`): `false` keeps the expanded disclosure of a group that expands one at a time from collapsing. Its trigger gets `aria-disabled="true"`, stays focusable, and ignores presses, Enter, Space, `collapse()` and an agent's `setOpen(false)`; expanding another disclosure replaces it. The group expands none by itself, so pair it with `defaultValue`. `@uniaria/styles` gives that trigger the default cursor.

- [#410](https://github.com/tenphi/uniaria/pull/410) [`ad4b829`](https://github.com/tenphi/uniaria/commit/ad4b829783219a1801b1dbfeaab7b853b806fa10) Thanks [@tenphi](https://github.com/tenphi)! - NumberField and NumberInput take a scrub area: a `scrubArea` part, such as the label's text or a "W" beside the input, that steps the value when dragged, as in a design tool. A drag of 3 pixels starts a scrub; every `pixelsPerStep` pixels (attribute `pixels-per-step`, 2 by default) along `scrubOrientation` (attribute `scrub-orientation`: `horizontal`, the default, where right increases, left in right-to-left text, or `vertical`, where up does) is one step, and Shift steps by `pageStep`. Each change reports `valueChange` with the new reason `scrub`. Escape and the window losing focus put back the value the scrub started from, and its end announces the new text once. A click without a drag focuses the input with its text selected. Where the browser allows it, a mouse scrub locks the pointer, so it goes on past the screen's edge, and the optional `scrubCursor` part is drawn in place of the hidden cursor. `isScrubbing` and `data-scrubbing` mark a scrub under way, and the area carries `data-orientation`.
  
  `createDrag` in `@uniaria/core/dom` takes `shouldLockPointer()`: a mouse drag then asks for pointer lock once it starts, reads its moves from `movementX` and `movementY` while locked, reports `isPointerLocked`, and releases the lock when it ends. `supportsPointerLock()` tells whether the browser has it, and the fallbacks switch's `{ pointerLock: false }` turns it off. A drag's end that Escape caused now carries the key's `keydown` as its `event`, so Splitter's layout put back by Escape reports the source `keyboard`.
  
  `@uniaria/styles` gives the scrub area a resize cursor along its orientation and centers the drawn cursor on the pointer.

- [#420](https://github.com/tenphi/uniaria/pull/420) [`ee02d99`](https://github.com/tenphi/uniaria/commit/ee02d99bbfd44488cc5ce4f440902366a190df48) Thanks [@tenphi](https://github.com/tenphi)! - Splitter saves its layout with `storageKey` (attribute `storage-key`): each time a change is done it saves the layout under that key, in `localStorage` or the `storage` you pass from `@uniaria/core/preferences` (a cookie storage renders it from the server), and starts from it, before `defaultLayout`. One entry per set of panels, so a panel that comes back gets its size back, for the last eight sets saved, so a cookie stays small; a key with a comma or a backslash in it gets an entry of its own, and a storage that refuses a save (a cookie past the browser's 4 KB) gets it again with fewer entries, first those it never took, then the oldest. Text that isn't JSON, an entry that misses a panel and a storage that throws read as nothing saved, and what a blocked storage refuses is kept for the visit. A `storageKey` or `storage` that changes while nothing has changed the layout is read, so `<uni-splitter>` starts from a storage set after it connects; a storage from `@uniaria/core/preferences` made again on a render isn't read again unless its kind changed.
  
  Splitter takes `disabledHandleKeys` (attribute `disabled-handle-keys`): the handles people can't move, by the key of the panel before each. A disabled handle leaves the tab order, gets `aria-disabled="true"` and `data-disabled`, keeps its values and takes no press, drag, key, double-click or hover; moves from the other handles stop at it. `collapse()`, `expand()` and a `layout` you pass still move panels across it, and an agent's `setLayout`, `collapse` and `expand` don't. Disabling the handle being dragged ends the drag, as finished. A focused handle that is disabled loses `data-focused`, and gets it back once enabled if it still holds focus, as Firefox and WebKit leave it. `@uniaria/styles` gives a disabled handle no pointer area beyond its line.
  
  React: an item part whose element blurs while React commits a render (as a focused handle does when the render removes its `tabindex`) no longer keeps the state attributes of that render, and a focused splitter handle that a render disables, alone or with its splitter, no longer keeps `data-focused`.

- [#428](https://github.com/tenphi/uniaria/pull/428) [`c42f29a`](https://github.com/tenphi/uniaria/commit/c42f29a99b912ac48f5551a33d5fdff5b3e5ec79) Thanks [@tenphi](https://github.com/tenphi)! - The small buttons inside a field's box (NumberField's steppers, Combobox's button, TextField's clear button) and a tag's remove button get a line height of `1`, as meant, where they had `1px`.

## 0.18.1

No changes in this release.

## 0.18.0

### Minor Changes

- [#348](https://github.com/tenphi/uniaria/pull/348) [`6fcbb64`](https://github.com/tenphi/uniaria/commit/6fcbb643290445b313493bb1a282d23f040551cb) Thanks [@tenphi](https://github.com/tenphi)! - Menu's default styles draw submenus: an item that opens one (`aria-haspopup="menu"`) ends in a chevron that points to the inline end, mirrored right to left, and keeps the hover fill while its submenu is open (`data-open`). A menu placed beside its trigger, as a submenu is, sits a padding's width off it with its first item level with it, after UI Kit's submenus, instead of 8 pixels lower.

### Patch Changes

- [#351](https://github.com/tenphi/uniaria/pull/351) [`dcb127e`](https://github.com/tenphi/uniaria/commit/dcb127e64e44856facb1b0399a3e5405bf265578) Thanks [@tenphi](https://github.com/tenphi)! - Under forced colors, the row that shows the hover fill (an option of Listbox, Select, Autocomplete or Combobox, a menu item, a tree row) takes the system's `Highlight` with `HighlightText`, as native lists and menus do, so the row under the focus or the pointer, and a menu item whose submenu is open, stay marked. Before, the system painted that fill as the canvas, and only a keyboard focus ring showed the row. Its focus ring is drawn in `HighlightText` inside the highlight, and a checked tree checkbox in a highlighted row keeps an edge.

## 0.17.0

### Minor Changes

- [#308](https://github.com/tenphi/uniaria/pull/308) [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55) Thanks [@tenphi](https://github.com/tenphi)! - New Disclosure and DisclosureGroup components (`@uniaria/core/disclosure` and `@uniaria/core/disclosure-group`, `useDisclosure` and `useDisclosureGroup` in `@uniaria/react` and `@uniaria/vue` at the same subpaths, `<uni-disclosure>` and `<uni-disclosure-group>` in `@uniaria/elements`, and their default look in `@uniaria/styles`), after the WAI-ARIA disclosure and accordion patterns. A disclosure is a trigger button and the panel it shows and hides: a closed panel is `hidden="until-found"` where the browser has it, so find in page opens it, and the panel's `--panel-height` and `--panel-width` animate its size. A group holds which of its disclosures are expanded, one at a time or several with `allowsMultipleExpanded`; a disclosure finds its group around it, through `OwnerProvider` or its `group` attribute. `expand()` and `collapse()` are actions, and the agent bridge lists a disclosure as a `collapsible`. A child instance now reads its owner's new props as soon as the owner renders, before the owner's sync, so a group re-enabled in the same render enables its disclosures' triggers. The elements' editor metadata reads a group's docs from its members' page, and a page's tables only for its own component.

- [#314](https://github.com/tenphi/uniaria/pull/314) [`353e3bc`](https://github.com/tenphi/uniaria/commit/353e3bcd02c3a08892d7f61e035b007ff795c1d1) Thanks [@tenphi](https://github.com/tenphi)! - New MenuList and Menu components (`@uniaria/core/menu-list` and `@uniaria/core/menu`, `useMenuList` and `useMenu` in `@uniaria/react` and `@uniaria/vue`, `<uni-menu-list>` and `<uni-menu>` in `@uniaria/elements`, and their default styles in `@uniaria/styles`), after the WAI-ARIA menu and menu button. MenuList is a `role="menu"` list with no popup: action items, checkbox and radio items in groups that each have their own selection mode with one `value`, links (Enter stays the browser's, Space opens one through a click), shortcuts shown on items with `aria-keyshortcuts` and their spoken form, focusable disabled items, typeahead and wrapping arrows, and hover that moves focus. Menu puts it in a modal popover opened from a button: Enter, Space and the arrows open it on the first or last item, a mouse opens it on press and runs the item a drag is released over, `triggerMode: 'longPress'` keeps the button's own press, it closes after an item runs by React Aria's rules unless `shouldCloseOnSelect` says otherwise, and focus goes back to the trigger unless an action moved it. Its `open()` and `close()` actions open and close it. The agent bridge lists both as `menu`, with their items and `activate`, and leaves out a state reader that returns `undefined`. `@uniaria/core/dom` adds `createTextDescriptions()`, `setTabStop()` on roving focus and `activeKey()` on an item press.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - New TagGroup component (`@uniaria/core/tag-group`, `useTagGroup` in `@uniaria/react/tag-group` and `@uniaria/vue/tag-group`, `<uni-tag-group>` in `@uniaria/elements/tag-group`, and its default look in `@uniaria/styles`), after the WAI-ARIA layout grid and React Aria's TagGroup: a list of tags in one tab stop, a `role="grid"` of rows that each hold a cell, with an optional label, description, error and empty part. The arrow keys move between tags in reading order, as they wrap onto lines, with Home, End, typeahead and focusable disabled tags. Tags may be selected (`selectionMode` `'single'` or `'multiple'`, a `value`, `allowsEmptySelection`) with Enter, Space or a press, which also reports `action`. With `allowsRemoving`, Delete, Backspace or a press on a tag's remove part reports `remove` with the keys and the change's details; TagGroup never removes a tag itself, and once its item is gone it moves focus to the next tag and announces the removal politely. A removable tag describes the keys after a keyboard focus only. The agent bridge lists it as `tag-group`, with its tags, `setValue` and `clear` while they are selectable and `remove` while they are removable.

- [#310](https://github.com/tenphi/uniaria/pull/310) [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3) Thanks [@tenphi](https://github.com/tenphi)! - New Toolbar component (`@uniaria/core/toolbar`, `useToolbar` in `@uniaria/react/toolbar` and `@uniaria/vue/toolbar`, `<uni-toolbar>` in `@uniaria/elements/toolbar`, and its default layout in `@uniaria/styles`), after the WAI-ARIA toolbar: controls of any kind in one tab stop, with the arrow keys, Home and End between them, wrapping by default (`shouldFocusWrap`). It manages focus from its root and writes nothing on the controls: Tab leaves from its end, focus coming back by keyboard returns to the control focused last, text fields keep the keys that move their caret, and focus moves on when the focused control goes away. A toolbar inside another becomes a group of it, through the inherited `toolbar` link. The `focus()` action moves focus into it, as Tab does. The agent bridge lists it as `toolbar`, with its buttons and `press`. `checkPattern` now requires a toolbar's name, checks that its separators run across it, and accepts a toolbar whose controls stay in the tab order when Tab leaves it from either end. An instance that provides an inherited link it also takes no longer answers its own request.

- [#332](https://github.com/tenphi/uniaria/pull/332) [`7893675`](https://github.com/tenphi/uniaria/commit/78936754cca8963c34a81b982cbeded316709d44) Thanks [@tenphi](https://github.com/tenphi)! - New Tree component (`@uniaria/core/tree`, `useTree` in `@uniaria/react` and `@uniaria/vue`, `<uni-tree>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`), after the WAI-ARIA tree view. It is a `role="tree"` list of flat `treeitem` rows that carry their level, position and set size, with the rows under a closed branch `hidden`, so opening and closing renders nothing. Branches open and close with Right, Left, `*`, a press on the row (`shouldExpandOnPress`) or on its `itemToggle`, and the `expand()`, `collapse()`, `expandAll()` and `collapseAll()` actions, through the `expandedKeys` bindable. Rows can be selected (`selectionMode`, `none` by default, with ranges in `multiple`), or be checkboxes (`isCheckable`, with `mixed` branches and the `leaf`, `trunk`, `branch` and `independent` strategies), or links that open by Menu's rules, with `currentKey` for the current page. Disabled rows keep focus and open and close; `loadingKeys` marks a branch whose children you load; typeahead and the page keys work on the rows on screen. A row reports `action` when pressed. `<uni-tree>` reads its rows from flat markup nested by `data-level`, and the agent bridge lists a tree as `tree` with UI SDK's actions. `@uniaria/elements`' items from markup can nest by a level attribute (`ItemsAdoption`'s `level`), and `createRovingFocus` in `@uniaria/core/dom` asks its `fallback` for the tab stop when the item focused last leaves while focus is elsewhere, so a tree that closes a branch from a button outside it keeps its tab stop on that branch.

### Patch Changes

- [#329](https://github.com/tenphi/uniaria/pull/329) [`ad5b62e`](https://github.com/tenphi/uniaria/commit/ad5b62ed20cda4812ad28221f8c21a89454a3d7c) Thanks [@tenphi](https://github.com/tenphi)! - `import '@uniaria/styles/css'` type-checks: every CSS entry has a `types` condition, so TypeScript's `noUncheckedSideEffectImports` (on by default since TypeScript 6) finds a declaration for it.

## 0.16.0

No changes in this release.

## 0.15.9

### Patch Changes

- [#292](https://github.com/tenphi/uniaria/pull/292) [`e8ef2fe`](https://github.com/tenphi/uniaria/commit/e8ef2fe3f4210e4454d9687587a66cec9f949907) Thanks [@tenphi](https://github.com/tenphi)! - Default styles for states they left undrawn:
  
  - Slider: a thumb's focus ring sits 2 pixels off it, so the page shows between the ring and the thumb, against which the ring had no contrast; under forced colors the ring is `Highlight`, as every other ring.
  - Splitter: a disabled handle takes the disabled theme's border (`GrayText` under forced colors) and keeps the default cursor.
  - Autocomplete and Combobox: the `<mark>`s in an `optionText` are bold (weight 600) while it has `data-matched`, in the option's own colors, and plain text without it, so a selected option's fill and forced colors no longer show the browser's yellow mark.
  - A read-only TextField, NumberField, Autocomplete or Combobox takes a fill a step off the surface (`#uni-surface-hover`), as UI Kit's read-only fields, unless its placeholder shows. Its border is unchanged. Combobox's button, which still opens the list, steps on to the pressed fill under the pointer.
  - While its overlay is open, Popover's trigger looks pressed, Combobox's button too, and Select's and Combobox's chevron flips to point up. Dialog's trigger is unchanged.
  - `@uniaria/styles` exports the style objects of the parts outside a root: `buttonFrameStyles` and `buttonExtrasStyles`, ToggleButton's, and `popoverTriggerStyles` with its label, description, frame and extras (`dialogTriggerStyles`, …).
  - Loading (`data-loading`), validating (`data-validating`) and a collapsed Splitter panel (`data-collapsed`) stay unstyled, for you to draw.

## 0.15.8

### Patch Changes

- [#283](https://github.com/tenphi/uniaria/pull/283) [`5ff07b6`](https://github.com/tenphi/uniaria/commit/5ff07b6be99dbb34cb827e94698661e34643e64c) Thanks [@tenphi](https://github.com/tenphi)! - Fixes in the default styles:
  
  - TextField, NumberField and Combobox rendered without their wrapper part show the focus ring on the input itself. The input used to show no focus at all, since only the wrapper drew the ring.
  - Under forced colors, a disabled TextField, NumberField, Combobox, Autocomplete, Field control or Select trigger draws its border and text in the system's disabled color, as the other controls do. It used to look enabled except for its label.
  - Button, ToggleButton and the Dialog and Popover triggers and close buttons no longer carry a focus-ring rule for an invalid state they never have.
  - Field and Select no longer look for a disabled `Input` part they don't have. That rule could also find a disabled input of another component inside them and make them look disabled.
  - `buildCss()` with `palette: false` places your tokens the same way whatever their order. A quiet button step such as `$uni-quiet-hover` given before a token with a value per scheme used to lose to the default steps.

## 0.15.7

No changes in this release.

## 0.15.6

No changes in this release.

## 0.15.5

No changes in this release.

## 0.15.4

No changes in this release.

## 0.15.3

No changes in this release.

## 0.15.2

No changes in this release.

## 0.15.1

No changes in this release.

## 0.15.0

No changes in this release.

## 0.14.0

No changes in this release.

## 0.13.0

### Minor Changes

- [#212](https://github.com/tenphi/uniaria/pull/212) [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398) Thanks [@tenphi](https://github.com/tenphi)! - New Splitter component (`@uniaria/core/splitter`, `useSplitter` in `@uniaria/react/splitter` and `@uniaria/vue/splitter`, `<uni-splitter>` in `@uniaria/elements/splitter`, and its default look in `@uniaria/styles`): two or more panels side by side or stacked, with a focusable separator between each pair that resizes them by dragging or with the arrow keys, after the WAI-ARIA window splitter. Sizes are percent, `px` or `rem`; a panel can keep its pixels when the space changes, and collapse by a drag, Enter, a double-click or the `collapse(key)` and `expand(key)` actions. `layoutCommit` reports the layout to save. An event can now carry change details (`event({ hasDetails: true })`), and an element reads more item fields from its markup (`adopt.items.fields`).

### Patch Changes

- [#217](https://github.com/tenphi/uniaria/pull/217) [`9ff6560`](https://github.com/tenphi/uniaria/commit/9ff6560a4a4c69ca7385544f73bfbfa6af17e2fa) Thanks [@tenphi](https://github.com/tenphi)! - Tabs nested in a panel of tabs of the other orientation keep their own layout. Each part read the outer root's `orientation`, so horizontal tabs inside vertical ones laid out as a column with the line at their side. The parts now read their own orientation, and the line under the tab shown takes its place from the tab, as Splitter's handle does.

## 0.12.0

### Minor Changes

- [#203](https://github.com/tenphi/uniaria/pull/203) [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea) Thanks [@tenphi](https://github.com/tenphi)! - Combobox's box around the input and the button is now the `wrapper` part (`data-element="Wrapper"`), as in TextField and NumberField: rename `parts.anchor` to `parts.wrapper` and `data-element="Anchor"` to `data-element="Wrapper"` in your markup and CSS. A press on the wrapper outside the input and the button now focuses the input. Autocomplete gains the same optional `wrapper` part, with its state attributes.

- [#209](https://github.com/tenphi/uniaria/pull/209) [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03) Thanks [@tenphi](https://github.com/tenphi)! - New component: Slider (`@uniaria/core/slider`, `useSlider` in `@uniaria/react/slider` and `@uniaria/vue/slider`, `<uni-slider>` in `@uniaria/elements/slider`, and default styles in `@uniaria/styles/slider`). It picks a number, or a range with a pair, by dragging thumbs along a track. Each thumb holds a native range input that takes focus and the keys, submits the value and lets a phone's screen reader adjust it. UniAria writes `--slider-position` on each thumb and `--slider-start` and `--slider-end` on the root, so a drag renders nothing. `valueChange` reports every change with its reason (`drag`, `press`, `step`, `input`, `reset`, `action`), and `valueCommit` reports once the change is done. It also has read-only, a gap between a range's thumbs, Escape to undo a drag, and an agent bridge `slider` with `setValue`.

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

### Minor Changes

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

## 0.5.1

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

### Minor Changes

- [#65](https://github.com/tenphi/uniaria/pull/65) [`aa23750`](https://github.com/tenphi/uniaria/commit/aa2375095e3e50ce421cbed70bd7a2352832a8cc) Thanks [@tenphi](https://github.com/tenphi)! - Support Glaze 3 alongside Glaze 2 and build the default palette with Glaze 3.
  The palette's contrast-solved colors and shadows change with Glaze's new tone
  solver. Keep the backdrop below 60% opacity, dim white pages in high contrast,
  and avoid unreachable shadows on high-contrast black. Existing color roles,
  scheme selectors and component styles stay compatible.

## 0.3.0

### Minor Changes

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete's look (`@uniaria/styles/autocomplete`): the input drawn as a
  field's, with the list under it, and the empty text inside the list's box.

- [#16](https://github.com/tenphi/uniaria/pull/16) [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813) Thanks [@tenphi](https://github.com/tenphi)! - The item look: a button or trigger with a label part, and an option with an
  `optionLabel`, lays out its icon, label, description and hint on a grid, one
  line each with an ellipsis; a frame holds its extras over the button's end.
  Options without a label part cut their text to one line too. Quiet buttons
  take the text color around them and mix their hover and press fills from it
  (`--uni-quiet-hover` and `--uni-quiet-pressed`), so they read on any fill.

### Patch Changes

- [#28](https://github.com/tenphi/uniaria/pull/28) [`f76495e`](https://github.com/tenphi/uniaria/commit/f76495e703b6cb1575144c9041f254674f470c9f) Thanks [@tenphi](https://github.com/tenphi)! - A checkbox no longer moves down a pixel or two as it is checked or
  mixed: its check and dash are out of the flow, so they don't set the
  row's baseline.

- [#40](https://github.com/tenphi/uniaria/pull/40) [`e7d3224`](https://github.com/tenphi/uniaria/commit/e7d3224efe53b5c4cd4711845097f99968267b56) Thanks [@tenphi](https://github.com/tenphi)! - Checkbox, Switch and Radio hang from the top of their line instead of sitting on the font's baseline, so a group's items are 8 pixels apart in custom elements too, whatever the page's font. The line under a custom element's host used to make each row taller than its 24 pixels.

## 0.2.0

### Patch Changes

- [#7](https://github.com/tenphi/uniaria/pull/7) [`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353) Thanks [@tenphi](https://github.com/tenphi)! - The package READMEs link to their pages on https://uniaria.tenphi.me.

## 0.1.0

### Minor Changes

- [`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01) Thanks [@tenphi](https://github.com/tenphi)! - The first release: framework-agnostic headless behavior for Button,
  ToggleButton, Field, TextField, NumberField, Checkbox, CheckboxGroup,
  Switch, Radio, RadioGroup, Dialog, Popover, Tooltip, Listbox, Select and
  Combobox, with a React adapter, light-DOM custom elements, the conformance
  suites and testing tools both adapters pass, and optional default styles:
  prebuilt CSS, a CSS builder and Tasty style objects.
