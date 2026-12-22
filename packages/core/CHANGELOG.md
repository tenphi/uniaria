# @uniaria/core

## 0.20.1

### Patch Changes

- [#469](https://github.com/tenphi/uniaria/pull/469) [`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4) Thanks [@tenphi](https://github.com/tenphi)! - A mouse press or a tap that loads UniAria no longer leaves `data-focus-visible` on the button it pressed. UniAria had seen no input yet, so it took that focus for the keyboard's. Now, until it sees any input, it asks the browser whether focus is visible.

- [#469](https://github.com/tenphi/uniaria/pull/469) [`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4) Thanks [@tenphi](https://github.com/tenphi)! - A press that is still held when UniAria starts now works. The button had not seen it begin, so it ignored the click, and a popover's or a menu's trigger with `popovertarget` did nothing on the first tap.

## 0.20.0

### Patch Changes

- [#460](https://github.com/tenphi/uniaria/pull/460) [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d) Thanks [@tenphi](https://github.com/tenphi)! - Buttons without a long-press description no longer run again when the user switches between the mouse and the keyboard. On a page with 1,000 buttons, pressing Tab takes a third of the script time it did, and a component that reads all of a button's state renders only when that button changes.

- [#463](https://github.com/tenphi/uniaria/pull/463) [`c672ba1`](https://github.com/tenphi/uniaria/commit/c672ba112141f875fb60786d840f7776b49506ae) Thanks [@tenphi](https://github.com/tenphi)! - Components mount faster and take less memory. A thousand buttons in React take a third less time to mount and a third less memory: the props of a part are built when a render reads them, so the parts you don't render cost nothing, and a component keeps no empty collections for features it doesn't use.
  
  In Vue, a part that a later render adds now starts with the value from the first render as its default, as in React, so a form reset goes back to it.

- [#460](https://github.com/tenphi/uniaria/pull/460) [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d) Thanks [@tenphi](https://github.com/tenphi)! - Combobox, TagField, Select, Autocomplete, Menu and the text and number fields read each prop once instead of all of them for every one read. A closed Combobox with 10 options used to read its props 448,000 times each time its state changed, about 43 ms; it now takes 1,000 reads and about 1.4 ms, and TagField is as much faster.

- [#465](https://github.com/tenphi/uniaria/pull/465) [`69f46fc`](https://github.com/tenphi/uniaria/commit/69f46fc8c2de4e5db457e5598bc04a1b5bd0667e) Thanks [@tenphi](https://github.com/tenphi)! - Pressing a component with a mouse, pen or touch no longer turns on the browser's `:focus-visible`. It did when nothing on the page had focus, as on the first press, so CSS that draws its focus ring with `:focus-visible` showed one, though `data-focus-visible` was off. It needs Chrome 145, Firefox 104 or Safari 18.4; older browsers behave as before. `data-focus-visible` stays the one to style: in Chromium, a key pressed right after such a press turns it on, but not `:focus-visible`, until focus moves.

- [#460](https://github.com/tenphi/uniaria/pull/460) [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d) Thanks [@tenphi](https://github.com/tenphi)! - A component that reads all of a behavior's state (`useBehaviorState(ui, (state) => state)`) no longer renders when only internal state changed: `getState()` returns the same object until a value in it changes. Opening a Select renders such a component once instead of four times, and expanding a Disclosure twice instead of five.

## 0.19.1

### Patch Changes

- [#456](https://github.com/tenphi/uniaria/pull/456) [`150f3ac`](https://github.com/tenphi/uniaria/commit/150f3acfede7faf157dd82c78f6cb79a93abe32d) Thanks [@tenphi](https://github.com/tenphi)! - A popover that is inline from the start no longer keeps the `popover` attribute its markup had, so the browser shows the root as plain content instead of hiding it. The markup's value still comes back when UniAria stops. A root the browser had already opened keeps focus inside when it becomes inline this way.

## 0.19.0

### Minor Changes

- [#394](https://github.com/tenphi/uniaria/pull/394) [`71d353d`](https://github.com/tenphi/uniaria/commit/71d353d31788a569517522b8131eb58ff64cde3b) Thanks [@tenphi](https://github.com/tenphi)! - Checkbox takes `isParent` (attribute `parent`): in a CheckboxGroup it is the group's "select all" checkbox. It shows checked while every other checkbox it can change is selected, unchecked while none is, and mixed otherwise (the `indeterminate` property, `data-indeterminate` and `isIndeterminate`). A press on an unchecked or mixed parent selects them all and a press on a checked one clears them, in one `valuechange`; disabled and read-only checkboxes keep their state. Its input's `aria-controls` lists the other checkboxes' inputs, and it is never in the group's value or submitted. CheckboxGroup takes `allValues`, every value the parent stands for, for checkboxes not rendered and for server HTML.

- [#453](https://github.com/tenphi/uniaria/pull/453) [`cd8294f`](https://github.com/tenphi/uniaria/commit/cd8294f534f733274ece7053b3786b55911d1736) Thanks [@tenphi](https://github.com/tenphi)! - Production builds drop UniAria's development checks and warnings. A bundler that resolves the `production` condition, as Vite and webpack do in a production build, gets a version of `@uniaria/core`'s development module (`#dev` in its package.json `imports`) whose `isDevelopmentMode` is the literal `false`, so it removes every check behind it and every `warn()` call with its message: 3 to 7% of each entry point, brotlied. Other bundlers keep the checks and skip them at run time, as before. `@uniaria/core/dom` exports `isDevelopmentMode`, the constant to put a costly check of your own behind; `isDevelopment()` stays. A page that loads UniAria's files through an import map maps `#dev` too.

- [#388](https://github.com/tenphi/uniaria/pull/388) [`2bdd445`](https://github.com/tenphi/uniaria/commit/2bdd4459cc6915020cf6d73cdc31e2fde495cd16) Thanks [@tenphi](https://github.com/tenphi)! - DisclosureGroup takes `isCollapsible` (attribute `collapsible="false"`): `false` keeps the expanded disclosure of a group that expands one at a time from collapsing. Its trigger gets `aria-disabled="true"`, stays focusable, and ignores presses, Enter, Space, `collapse()` and an agent's `setOpen(false)`; expanding another disclosure replaces it. The group expands none by itself, so pair it with `defaultValue`. `@uniaria/styles` gives that trigger the default cursor.

- [#409](https://github.com/tenphi/uniaria/pull/409) [`f3c6797`](https://github.com/tenphi/uniaria/commit/f3c679766cd68a55943da4c676665a207984f9da) Thanks [@tenphi](https://github.com/tenphi)! - The controls now follow a disabled `<fieldset>` around them, as the fields do, whether Fieldset renders it or not, except inside the set's first `<legend>`: Button and ToggleButton (and so the triggers of Popover, Dialog and Menu), Listbox, Tabs, Tree, TagGroup, Splitter, Disclosure, DisclosureGroup, MenuList, Menu, and TextInput and NumberInput used on their own. Each one reports `isDisabled`, shows `data-disabled` and refuses presses, keys, hover and an agent's steps, as with its own `isDisabled`; a custom widget, such as an option, a tab, a row or a splitter handle, gets `aria-disabled` and leaves the tab order. The browser disables their native controls, so UniAria writes no `disabled` on them for the set. Menu follows a set around its trigger, or a context menu's target, wherever its popup is rendered. A Toolbar's buttons each follow the set, and a Tooltip still opens on a control it disables.

- [#403](https://github.com/tenphi/uniaria/pull/403) [`e2ee12d`](https://github.com/tenphi/uniaria/commit/e2ee12d74420afa625515a03f07918614a854a40) Thanks [@tenphi](https://github.com/tenphi)! - Add Fieldset: `@uniaria/core/fieldset`, `useFieldset` and `useFieldsetState` in `@uniaria/react/fieldset` and `@uniaria/vue/fieldset`, and `<uni-fieldset>` in `@uniaria/elements/fieldset`. Its root is a native `<fieldset>` that groups fields under its `legend` part, links its `description` part to the group, and disables every field in it with `isDisabled` (attribute `disabled`). Fieldset follows a disabled set around it too, and its `data-disabled` and `isDisabled` state show it.
  
  Every field and control now follows a disabled `<fieldset>` around it, whether Fieldset renders it or not, except inside the set's first `<legend>`, as the browser's rule goes: Field, TextField, NumberField, Select, Combobox, Slider, Checkbox, CheckboxGroup, Switch, RadioGroup and Radio show `data-disabled`, report `isDisabled`, hide their error and ignore input. The browser disables their native controls, so UniAria writes no `disabled` on them for the set, and a field enabled again takes focus and validates at once. Form's `handleSubmit` keeps such a field's value, as it does any disabled field's; a native post leaves its controls out.
  
  `createFieldsetDisabled(ctx, read)` in `@uniaria/core/dom` gives a definition of your own the same reading for the element `read` returns.

- [#373](https://github.com/tenphi/uniaria/pull/373) [`88253af`](https://github.com/tenphi/uniaria/commit/88253af19d75f194dc83d66281b6b4d7f87cfe2d) Thanks [@tenphi](https://github.com/tenphi)! - Fuzzy filtering for Autocomplete and Combobox:
  
  - `filter: 'fuzzy'` (`filter="fuzzy"` on the elements) keeps the options whose text, or a keyword, holds the typed letters in order, so "gp" finds "Git push". It ignores case and accents, as the other filters do. The best matches come first: an exact match, then a match at the start, at a word start, anywhere, and last the letters spread apart. Groups follow their best option. The order shows in the `renderedKeys` and `renderedSections` state, so render the options from them; the arrow keys follow it. While the list shows every option, the items keep your order.
  - `fuzzyScore(text, query, collator)` from `@uniaria/core/collections` scores one text from 0 (no match) to 1 (the same text), for your own ranking.
  - `matchRanges()` and `matchSegments()` take `{ mode: 'fuzzy' }`: they mark the typed text where the text contains it, and the letters it matched otherwise.

- [#385](https://github.com/tenphi/uniaria/pull/385) [`2892de6`](https://github.com/tenphi/uniaria/commit/2892de630dca9f5c5933298a6cdff2e32e5b1168) Thanks [@tenphi](https://github.com/tenphi)! - `createInputHistory()` in `@uniaria/core/dom` brings back earlier values with the arrow keys, as a terminal or a chat box does. ArrowUp brings back the previous value, ArrowDown the next one, and ArrowDown past the newest brings back what was being typed.
  
  - In a text input, both arrows reach the earlier values. In a textarea, they move between lines first: a value comes back only from the first row going up and the last going down, counting the rows a long line wraps onto.
  - Edits to a value brought back stay while the arrows move on, until the entries change, as after a message is sent.
  - `write(value, change)` gets the change's details, for your bindable's `set()`. Cancelling them refuses the value.
  - Keys with a modifier, an input method's keys, read-only fields, open popups, and number, email and password inputs are left alone.

- [#369](https://github.com/tenphi/uniaria/pull/369) [`6e99221`](https://github.com/tenphi/uniaria/commit/6e99221c55639389cb2a0a6173b173648e13e567) Thanks [@tenphi](https://github.com/tenphi)! - Add `keepFocus(target)` to `@uniaria/core/dom`: it keeps focus on an element while your own code moves it, such as a list you sort again, a keyed diff that moves a row, or an item rendered anew under the same key. It puts lost focus back after the render, and after later renders too, until the person acts again. `createReorder`, `createTransfer`, `createTreeReorder` and `createSpans` now use it, so:
  
  - A span moved to another track with the keyboard keeps focus when the app applies the change later, as a reordered item already did.
  - Focus left on a disabled control (a "Move up" button that turned disabled) or on the list around the item is put back on the item too, not only focus lost to the body.
  - Focus put back on a moved item no longer opens its tooltip.

- [#410](https://github.com/tenphi/uniaria/pull/410) [`ad4b829`](https://github.com/tenphi/uniaria/commit/ad4b829783219a1801b1dbfeaab7b853b806fa10) Thanks [@tenphi](https://github.com/tenphi)! - NumberField and NumberInput take a scrub area: a `scrubArea` part, such as the label's text or a "W" beside the input, that steps the value when dragged, as in a design tool. A drag of 3 pixels starts a scrub; every `pixelsPerStep` pixels (attribute `pixels-per-step`, 2 by default) along `scrubOrientation` (attribute `scrub-orientation`: `horizontal`, the default, where right increases, left in right-to-left text, or `vertical`, where up does) is one step, and Shift steps by `pageStep`. Each change reports `valueChange` with the new reason `scrub`. Escape and the window losing focus put back the value the scrub started from, and its end announces the new text once. A click without a drag focuses the input with its text selected. Where the browser allows it, a mouse scrub locks the pointer, so it goes on past the screen's edge, and the optional `scrubCursor` part is drawn in place of the hidden cursor. `isScrubbing` and `data-scrubbing` mark a scrub under way, and the area carries `data-orientation`.
  
  `createDrag` in `@uniaria/core/dom` takes `shouldLockPointer()`: a mouse drag then asks for pointer lock once it starts, reads its moves from `movementX` and `movementY` while locked, reports `isPointerLocked`, and releases the lock when it ends. `supportsPointerLock()` tells whether the browser has it, and the fallbacks switch's `{ pointerLock: false }` turns it off. A drag's end that Escape caused now carries the key's `keydown` as its `event`, so Splitter's layout put back by Escape reports the source `keyboard`.
  
  `@uniaria/styles` gives the scrub area a resize cursor along its orientation and centers the drawn cursor on the pointer.

- [#396](https://github.com/tenphi/uniaria/pull/396) [`8122e02`](https://github.com/tenphi/uniaria/commit/8122e02b8af1671f483a6c6e7951622d38cbb603) Thanks [@tenphi](https://github.com/tenphi)! - Pending actions for Button, MenuList and Menu:
  
  - A Promise that `onPress` or `onAction` returns, or passes to `waitUntil()`, keeps the button or the menu item pending until it settles. On the custom elements, a `press` or `action` listener calls `event.waitUntil(promise)`. Button also takes `isPending` (attribute `pending`) for state you already hold.
  - While pending it carries `aria-disabled="true"`, `aria-busy="true"` and `data-pending`, keeps focus and its place in the tab order, and refuses presses: a submit button doesn't submit its form again and a link doesn't navigate again. Screen readers hear "Loading" once it has been pending for a second; `pendingAnnouncement` (attribute `pending-announcement`) changes the text, `''` silences it. A rejected Promise ends pending without an unhandled rejection.
  - A menu stays open while an item's action is pending, and closes by its usual rules once it resolves, unless it was closed meanwhile. A rejection keeps it open. The menu now reports `action` before it closes, not after.
  - Button's state has `isPending`, and MenuList's and Menu's `pendingKeys`.
  - `event<Detail>({ isAction: true })` declares an action event in your own definitions: its callback gets `(detail, { source, event, waitUntil })`, `ctx.emit()` returns the wait, and `createPending()` from `@uniaria/core/dom` keeps the component or one of its items pending. `popupResult()` marks a Promise that isn't a wait, as Dialog's `openForResult()` now does.
  - `createPress` no longer prevents the click of a keyboard press that made its part disabled, so Space on a submit button submits once, and Space on a link button opens it once, when the press disables the button.

- [#383](https://github.com/tenphi/uniaria/pull/383) [`8b28fd6`](https://github.com/tenphi/uniaria/commit/8b28fd6897eebaa084950979dccb371be02247ab) Thanks [@tenphi](https://github.com/tenphi)! - Add `bindPersistentLayer(element)` and `isInPersistentLayer(node)` to `@uniaria/core/dom`. A bound region, such as a toast region, stays live above every layer:
  
  - A press inside it closes no popover, menu or dialog, and is never blocked. A layer inside the region, or opened from it, still closes for a press elsewhere in it.
  - Focus may move into it: a popover that closes on blur stays open, and a modal popover doesn't pull focus back.
  - `hideOutside` leaves it exposed, and `interactOutside` ignores presses in it.
  - Shown as a manual popover, it is shown again above each popover a layer opens.
  
  A modal `<dialog>` still makes everything outside it inert, a bound region included.

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Add `isInline` to Popover (`inline` on `<uni-popover>`), for a responsive drawer: a sidebar on wide screens and a modal popover on narrow ones, from one root. While inline, the root is plain content: UniAria writes no `popover`, `role` or ARIA on it, nothing opens it, and every part carries `data-inline`. Turning it on while open closes the popover at once and keeps focus inside; turning it off with focus inside moves focus to the trigger. The public state has `isInline` too.

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Popover takes over native popover markup, so a page can ship popovers that work without JavaScript and load UniAria later:
  
  - The root's `popover` is `manual` while UniAria runs, whatever the markup says, and goes back to the markup's value when `<uni-popover>` disconnects. Development builds no longer warn about it.
  - A button whose `popovertarget` names the root acts through the open state instead of toggling the popover behind it: `toggle` opens and closes it (reason `'trigger'`), `show` only opens it, `hide` closes it (reason `'close'`). Controlled, it only reports `openChange`; `isDisabled` keeps it from opening the popover. Focus returns to the button that opened it, and a non-modal popover follows it in the Tab order.
  - A root already open when the element is defined stays open, reports `openChange(true)` and keeps focus where it is.
  - A script's `showPopover()` is asked of the open state; a script's `hidePopover()` closes it with reason `'browser'`, and a controlled popover the consumer keeps open is shown again.
  - React maps `popovertarget` and `popovertargetaction` part attributes to `popoverTarget` and `popoverTargetAction`.

- [#370](https://github.com/tenphi/uniaria/pull/370) [`c1e91f2`](https://github.com/tenphi/uniaria/commit/c1e91f2b4647170f89f6e09beb689853dee90315) Thanks [@tenphi](https://github.com/tenphi)! - New entry `@uniaria/core/preferences`: `createLocalStorage`, `createSessionStorage` and `createCookieStorage` keep text under keys between visits, safe on the server and where storage is blocked, and in step across tabs. `createPreference` keeps a typed value in one, with a default, parsing, validation and subscribers. `createColorScheme` keeps a choice of light, dark or the system's, follows `prefers-color-scheme`, and writes the scheme on `<html>` as an attribute, a class or `color-scheme`, with an inline script that does so before the first paint. `createPointerKind` tells a finger from a mouse, and whether it can hover.

- [#397](https://github.com/tenphi/uniaria/pull/397) [`d50e803`](https://github.com/tenphi/uniaria/commit/d50e803505ec4de62e1ef334cedaa5c5b8915744) Thanks [@tenphi](https://github.com/tenphi)! - Add `createPreview` to `@uniaria/core/dom`, for options people try before they choose one: a hover, a press that slides across the options or the arrow keys show an option, Enter or letting go keeps it, and Escape or moving away puts the page back. Add `createStagedPreview` to `@uniaria/core/history`, which shows such options on the page's controls through the agent bridge, one at a time, and keeps the chosen one.

- [#386](https://github.com/tenphi/uniaria/pull/386) [`af087e6`](https://github.com/tenphi/uniaria/commit/af087e6ef464f042904b90ede1345d5cc0d3d18a) Thanks [@tenphi](https://github.com/tenphi)! - New `bindScrollPicker` in `@uniaria/core/dom`: a wheel picker, like the hour and minute drums of a time picker. Bound to a listbox that scrolls and snaps, it makes the option at the center the value: scrolling, a flick, a mouse drag, the page keys and the keys that move focus in a Listbox select it, and a selection the list makes glides to the center. Each option gets `--picker-offset`, its distance from the center, for CSS to draw the wheel.

- [#391](https://github.com/tenphi/uniaria/pull/391) [`32886e1`](https://github.com/tenphi/uniaria/commit/32886e196dbcd6662a8f792712bf72fbd5f9e8a8) Thanks [@tenphi](https://github.com/tenphi)! - `registerShortcut()` in `@uniaria/core/dom` registers a page shortcut in one registry, with one key listener, and returns the function that removes it.
  
  - Keys are `matchesShortcut()`'s, like `"mod+k"`. An array is a sequence pressed one key after another, like `['g', 'i']`.
  - A shortcut can belong to a named scope (`setShortcutScope()`), run only for keys pressed `within` an element, or check `isEnabled()` on every press.
  - In a text field, only keys with Command, Control or Alt run, unless `allowsInTextField` says otherwise. Focus inside a closed shadow root counts as a text field.
  - A held key runs a shortcut once, unless `allowsRepeat`, and every repeat's default stays prevented.
  - When several match, the one within the innermost element runs, then the longest sequence, then the newest.
  - Escape closes an open layer first, and a modal dialog pauses every shortcut but its own.
  - `event: 'keyup'` runs a shortcut when its keys are released.
  - `listShortcuts()` lists them for a help screen, with each one's hint for the platform and whether it could run now.

- [#411](https://github.com/tenphi/uniaria/pull/411) [`c55703c`](https://github.com/tenphi/uniaria/commit/c55703ce8f8dda1bfc3016b8722d0014d78d08ae) Thanks [@tenphi](https://github.com/tenphi)! - Slider takes any number of thumbs: an array value gives one thumb per entry, rendered on the new `indexedThumb` and `indexedInput` item parts keyed by the thumb's index (`data-key` on the element), while one thumb and a pair keep their named parts. Each thumb is bounded by its neighbours less `minStepsBetweenThumbs`, the output joins three values and more with " – ", and the root also gets `--slider-position-<index>` for every thumb. `thumbLabels` (attribute `thumb-labels`, JSON) names each thumb by index and wins over `startThumbLabel` and `endThumbLabel`; with three thumbs or more, a thumb without a name is labelled by the label alone and a development warning says so. An array of one (`[40]`) is now one thumb reported as an array, an empty array one thumb at the minimum, and `focusedThumb` is the focused thumb's index, a `number`. The default styles style `IndexedThumb` as every thumb. The agent bridge takes a slider's list in any order, and says whether a value landed elsewhere because of the steps or the distance its thumbs keep. An input that stops being a part, or a thumb's, loses every overlay style the slider gave it, `inset` and `margin` included.

- [#420](https://github.com/tenphi/uniaria/pull/420) [`ee02d99`](https://github.com/tenphi/uniaria/commit/ee02d99bbfd44488cc5ce4f440902366a190df48) Thanks [@tenphi](https://github.com/tenphi)! - Splitter saves its layout with `storageKey` (attribute `storage-key`): each time a change is done it saves the layout under that key, in `localStorage` or the `storage` you pass from `@uniaria/core/preferences` (a cookie storage renders it from the server), and starts from it, before `defaultLayout`. One entry per set of panels, so a panel that comes back gets its size back, for the last eight sets saved, so a cookie stays small; a key with a comma or a backslash in it gets an entry of its own, and a storage that refuses a save (a cookie past the browser's 4 KB) gets it again with fewer entries, first those it never took, then the oldest. Text that isn't JSON, an entry that misses a panel and a storage that throws read as nothing saved, and what a blocked storage refuses is kept for the visit. A `storageKey` or `storage` that changes while nothing has changed the layout is read, so `<uni-splitter>` starts from a storage set after it connects; a storage from `@uniaria/core/preferences` made again on a render isn't read again unless its kind changed.
  
  Splitter takes `disabledHandleKeys` (attribute `disabled-handle-keys`): the handles people can't move, by the key of the panel before each. A disabled handle leaves the tab order, gets `aria-disabled="true"` and `data-disabled`, keeps its values and takes no press, drag, key, double-click or hover; moves from the other handles stop at it. `collapse()`, `expand()` and a `layout` you pass still move panels across it, and an agent's `setLayout`, `collapse` and `expand` don't. Disabling the handle being dragged ends the drag, as finished. A focused handle that is disabled loses `data-focused`, and gets it back once enabled if it still holds focus, as Firefox and WebKit leave it. `@uniaria/styles` gives a disabled handle no pointer area beyond its line.
  
  React: an item part whose element blurs while React commits a render (as a focused handle does when the render removes its `tabindex`) no longer keeps the state attributes of that render, and a focused splitter handle that a render disables, alone or with its splitter, no longer keeps `data-focused`.

- [#418](https://github.com/tenphi/uniaria/pull/418) [`eb2faff`](https://github.com/tenphi/uniaria/commit/eb2faffdcfd9e608ea827484e21680ca83c3ec3a) Thanks [@tenphi](https://github.com/tenphi)! - Tabs measures its selection indicator: the list carries `--tabs-indicator-start`, `-end`, `-top`, `-bottom`, `-width` and `-height`, the shown tab's box against the list's padding box (start and end follow right-to-left text, the list's scroll and a scale around it), with `data-measured` once they hold one. They update on a selection, a resize, a `dir` change and a change in the tabs, and keep their last value while the list isn't rendered. `shouldIndicatorFollowHover` (attribute `indicator-follow-hover`) measures the tab under a mouse or pen instead, and `data-activation-direction` on the root and the list says which way the selection last moved (`left`, `right`, `up`, `down` or `none`). `isFindable` (attribute `findable`) hides closed panels with `hidden="until-found"` where the browser supports it, so find in page shows the panel that holds a match and selects its tab, reporting the `browser` reason. A tab rendered as `<a>` with an item `href` (`getHref`; `data-href` on `<uni-tabs>`) is a link tab: Enter, Space, an arrow or a click selects it and follows the link, a click with a modifier key, a `download` or another `target` follows it without selecting, and a disabled link tab has no `href`.

- [#421](https://github.com/tenphi/uniaria/pull/421) [`c26cf5a`](https://github.com/tenphi/uniaria/commit/c26cf5ae1fde91596f1c33601f6fdc2e6f6db78d) Thanks [@tenphi](https://github.com/tenphi)! - TagField suggests options: with `hasSuggestions`, its input is a combo box whose list, in a popover, takes Combobox's `items`, filter, `popoverTrigger`, button, loading and option count. Picking an option toggles its key and keeps the list open; typed text that names an option by its text or key adds the option (an enabled one not picked yet, where options share a text), and text that leaves one enabled match adds it on Enter, a delimiter or blur. Text that names no option is refused as `unlisted`, or added as typed with `allowsCustomValue`, and dropped without a message when focus leaves the field. Enter on a picked option while text is typed refuses it as already added. A tag keeps its option's text, and its lock, after the option leaves `items`, a full field disables the options that aren't picked, and `open()` and `close()` join `clear()`. The agent bridge lists the options, then the other values, takes `setOpen`, and reads a `setValue` value that is an option's key as that option, unsplit. `@uniaria/styles` gives the button and the popover Combobox's look.

- [#402](https://github.com/tenphi/uniaria/pull/402) [`1160a1a`](https://github.com/tenphi/uniaria/commit/1160a1a2cb26ed2109ffece9e10a61e90a5e80d8) Thanks [@tenphi](https://github.com/tenphi)! - TagField (`@uniaria/core/tag-field`, `<uni-tag-field>`, `useTagField`): a text input whose values show as tags. Enter, a delimiter (`,` by default), a paste of several parts, Tab to the tags and leaving the field add the typed text, split at the delimiters, through `normalizeTag`, the locked values (`disabledKeys`), duplicates, `maxTags` and `validateTag`; a refused text stays in the input with its message as the field's error, and editing it adds nothing until it gets a new delimiter or Enter. Tags are TagGroup's: one tab stop, Delete and the remove button take a value out, and Backspace in the empty input reaches the last tag. A form gets the values as a list, and a disabled fieldset disables the field. `<uni-tag-field>` starts from the tags in its markup: while neither `defaultValue` nor `value` is set, their `data-key`s are its `defaultValue`, since in `@uniaria/elements` a bindable that adopts items takes their keys as its default. `@uniaria/styles` styles it (`@uniaria/styles/tag-field`), with the tags below the input's box or inside it, and shares TagGroup's chips. Autocomplete takes `hasList: false` for a composer that needs no list, TagGroup takes `allowsTypeahead` and `getFocusFallback` for composers, Field shows a composer's own error ahead of the form's, and a form counts that error only while the field is enabled and editable. `checkPattern` takes a `tag-field` pattern.

- [#398](https://github.com/tenphi/uniaria/pull/398) [`1551803`](https://github.com/tenphi/uniaria/commit/15518035964b3ba724799258779a7809608b935f) Thanks [@tenphi](https://github.com/tenphi)! - TextField catches up with UI SDK's text input:
  
  - A `clear` part: a `<button type="button">` that empties the field and leaves focus in the input. UniAria keeps it `hidden` while there is nothing to clear, or the field is disabled or read-only, and out of the Tab order. With it, Escape in a filled input clears it too and is prevented, so a dialog around the field closes only once the field is empty. A clear reports `valueChange` with `''` and the reason `clear`.
  - `data-filled` on every part while the input shows text, so a floating label or a counter can follow it.
  - Cancelling a typed edit (`details.cancel()`, or `preventDefault()` on the element's `valuechange`) puts back the text and the caret from before it, controlled or not; while an input method composes, once the composition ends. An `input` event that leaves the text as it was reports nothing.
  - `shouldAutoResize` (`auto-resize`) grows a `<textarea>` with its text, within its CSS `min-height` and `max-height`: `field-sizing: content` where the browser has it, an off-screen copy that measures it elsewhere. An inline `height` or `field-sizing` you set wins.
  - `submitShortcut: 'enter' | 'mod+enter'` (`submit-shortcut`) makes the keys submit a `<textarea>`'s form with `requestSubmit()`, or report the new `valueSubmit` event, with the reason `submit`, outside a form. Mod is ⌘ on Apple's platforms and Ctrl elsewhere; the Enter that commits an input method's text never submits.
  - TextInput holds the filtering, `shouldAutoResize`, `submitShortcut` and `valueSubmit`, so a definition of your own that composes it gets them too. `@uniaria/core/dom` exports `createAutoResize()` and `supportsFieldSizing()`, and `ChangeReason` adds `'submit'`.

### Patch Changes

- [#425](https://github.com/tenphi/uniaria/pull/425) [`89bc110`](https://github.com/tenphi/uniaria/commit/89bc11023b11c4f3fadee7e034560d4b5ef66227) Thanks [@tenphi](https://github.com/tenphi)! - A Disclosure's panel listens for find in page's `beforematch` only while it is findable: with `isFindable` off, or while disabled, a `beforematch` event no longer expands it. `createPanel` from `@uniaria/core/dom` binds its panel the same way. TagField's development warning about `items` or a list part without `hasSuggestions` now also comes when they arrive after the field starts, once per field.

- [#399](https://github.com/tenphi/uniaria/pull/399) [`5525b20`](https://github.com/tenphi/uniaria/commit/5525b20183d42fa9da62c4408e3cadcc5a3a4b99) Thanks [@tenphi](https://github.com/tenphi)! - `createInputHistory()` goes back to its place when a controlled owner keeps the old value instead of the one brought back, without cancelling the change. The next key the field gets notices it, so the arrows no longer skip a value or bring back the edits and the draft in the wrong places.

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Escape in a native `auto` or `hint` popover, or a modal `<dialog>`, open inside a dialog, popover or menu now closes only that one: the layer stack leaves the key to the browser, and the next Escape closes the layer ([#447](https://github.com/tenphi/uniaria/issues/447)).

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Shift+Tab from the first element of a non-modal popover goes to its trigger, which keeps it open, as the Popover spec says and the browser orders a popover shown with a `source`. It went to the element before the trigger and closed the popover. `createFocusScope`'s Tab-out with `shouldRestoreFocus` follows: Shift+Tab goes to the element focus came from when Tab reaches it.

- [#442](https://github.com/tenphi/uniaria/pull/442) [`5cef5cc`](https://github.com/tenphi/uniaria/commit/5cef5cc7d5aea4b49d6665a499dbc55b3fc5539b) Thanks [@tenphi](https://github.com/tenphi)! - A Toolbar brings focus back to the control focused last after Tab or Shift+Tab out of an `<iframe>` next to it, where focus stayed on the control it landed on. A Tab inside a frame never reaches the page, so the modality tracker from `@uniaria/core/dom` now tells such focus apart: `isFocusFromOutside(element)` says whether the element took the latest focus as the window got it back, with no input on the page.

## 0.18.1

### Patch Changes

- [#368](https://github.com/tenphi/uniaria/pull/368) [`571b30d`](https://github.com/tenphi/uniaria/commit/571b30d5518985e9a66eb4c648902450701b39e0) Thanks [@tenphi](https://github.com/tenphi)! - With `shouldFocusOnHover` (Select, Combobox, Autocomplete's popup), an option that opens or scrolls under a mouse that isn't moving no longer takes the highlight or focus: only the pointer's next real move does, as in MenuList. Before, typing in a combo box with the mouse resting where its list opens highlighted the option that landed under the pointer, so Enter picked an option the user never pointed at. The option under the pointer still gets `data-hovered` at once.

## 0.18.0

### Minor Changes

- [#359](https://github.com/tenphi/uniaria/pull/359) [`6f4dd54`](https://github.com/tenphi/uniaria/commit/6f4dd545f77bef299d87aeec1742fc4c9e0e768c) Thanks [@tenphi](https://github.com/tenphi)! - `details.event` is typed `Event` in React's and Vue's change and commit callbacks, so reading the row a context menu was asked on, or the key that closed a popover, needs no cast. `ChangeDetails` and `PropsOf` take the event's type as an optional parameter (`unknown` by default, as the DOM-free runtime has it), and `@uniaria/react` exports `BehaviorProps<D>`, what `useBehavior` takes, as `@uniaria/vue` does.

- [#349](https://github.com/tenphi/uniaria/pull/349) [`a118a68`](https://github.com/tenphi/uniaria/commit/a118a6815cefe3cf065bcd8f341c37fec94e86bd) Thanks [@tenphi](https://github.com/tenphi)! - Tree reorders: with `allowsReordering`, Alt+Enter picks a row up with the rows under it (Enter and Space still press it), the arrows, Home and End move it, and Enter, Space or Alt+Enter drop it, while Escape or Tab put it back; a mouse or pen drags a row, with a copy following the pointer. A row goes to the top level or into an open branch, `maxLevel` caps the depth, and the tree shows the move in `renderedKeys` and every row's level and position until the drop reports `treeReorder` (`treereorder` on `<uni-tree>`) with `{ key, parent, index, rows }` for you to apply to `items`. Moving rows get `data-moving`, dragged ones `data-dragging`, and `reorderAnnouncement` words what screen readers hear. `createTreeReorder` in `@uniaria/core/dom` now passes rows whose element is `hidden` as rows it has none.

- [#346](https://github.com/tenphi/uniaria/pull/346) [`9e80519`](https://github.com/tenphi/uniaria/commit/9e80519ebc985e3429547c8f0a27efbe144257f4) Thanks [@tenphi](https://github.com/tenphi)! - Tree virtualizes: pass `virtualizer` from `@uniaria/core/virtual`, wrap the root in the new `scroller` part (`data-uni-part="tree-scroller"`), and render the `renderedKeys` state, reported with `renderedKeysChange` (`renderedkeyschange` on `<uni-tree>`), instead of every row. It takes Listbox's `itemSize`, `shouldMeasureItems`, `overscan` and `initialItemCount`, keeps the focused row, the tab stop and the branches around them rendered, and Home, End, the page keys and typeahead reach rows that aren't rendered, scroll them in and focus them. `isVirtualized` joins its state, and `data-virtualized` marks the root and the scroller. `createRovingFocus` in `@uniaria/core/dom` takes a `layout()` for a virtualized list: the page keys measure by it, and focus scrolls to an item by its position, before it renders.

### Patch Changes

- [#344](https://github.com/tenphi/uniaria/pull/344) [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c) Thanks [@tenphi](https://github.com/tenphi)! - A disclosure that its DisclosureGroup expands renders its panel shown on the first render and in server HTML, in React (inside `OwnerProvider`) and Vue: the panel was `hidden`, at `--panel-height: 0px`, until hydration. `createPresence` and `createPanel` follow `isOpen()` until they first start, so an owner linked after setup counts.

- [#352](https://github.com/tenphi/uniaria/pull/352) [`5f1503c`](https://github.com/tenphi/uniaria/commit/5f1503cc13ee371fee6e3be0463c899de2b0b9be) Thanks [@tenphi](https://github.com/tenphi)! - A `<uni-disclosure>` whose group links only after it started (a `<uni-disclosure-group>` defined later, or a `group` id of an element further down the page) no longer animates its panel on page load: the group's state is its starting state, shown at once, as a disclosure that starts expanded shows it. Later changes animate as before. `createPanel` takes `shouldSkipEnter()` for this, as it takes `shouldSkipExit()`.

- [#344](https://github.com/tenphi/uniaria/pull/344) [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c) Thanks [@tenphi](https://github.com/tenphi)! - A DisclosureGroup change reports `expandedChange` on the disclosures it collapsed before the ones it expanded, as the docs say, wherever each sits: opening a section above the open one reported the expanded section first, so a consumer that followed the open section by these reports ended on none.

- [#355](https://github.com/tenphi/uniaria/pull/355) [`93446df`](https://github.com/tenphi/uniaria/commit/93446dfe856aac96e98f11c637fc9b5fd603e0e0) Thanks [@tenphi](https://github.com/tenphi)! - In Chromium, removing a focused item no longer reports focus leaving its list and coming back. Chromium fires `focusout` as the focused element is removed, so TagGroup, Listbox, Tabs, Tree, MenuList and Select reported `focusChange` (and `isFocusWithin`, `data-focus-within`) as `false`, then `true` once focus moved to the next item. Focus within now waits for such an item's list to move focus back, and still ends, once, when nothing does.

- [#342](https://github.com/tenphi/uniaria/pull/342) [`911d7f4`](https://github.com/tenphi/uniaria/commit/911d7f4ff2496fced866ee2683a9fc149417885e) Thanks [@tenphi](https://github.com/tenphi)! - Menu's press, drag and release reaches into submenus: with a mouse or pen held from the trigger, resting on an item with a submenu opens it, and releasing on one of its items, at any level, runs that item and closes every level, as a release on the menu's own items does.

- [#350](https://github.com/tenphi/uniaria/pull/350) [`2d4df84`](https://github.com/tenphi/uniaria/commit/2d4df84ef277a2ac9c42309d64fab276a772ed56) Thanks [@tenphi](https://github.com/tenphi)! - A Menu open from the start (`defaultOpen`, or `isOpen` on mount) is placed as `open()` places it: a submenu beside its item, and a context menu at its target's center. Before, only a menu with a trigger was, since Popover falls back to the trigger; a submenu or a context menu open on mount was never placed and showed at the viewport's top-left.

- [#358](https://github.com/tenphi/uniaria/pull/358) [`e1c59df`](https://github.com/tenphi/uniaria/commit/e1c59df6ea1d5e9aa7ea2c75e124a33e600cbf89) Thanks [@tenphi](https://github.com/tenphi)! - Menu: Escape with a submenu the pointer opened closes only that submenu, as it does for one the keyboard opened, and leaves focus where it was. An item the pointer crosses on its way to an open submenu no longer shows as hovered once the pointer rests beside it.

- [#353](https://github.com/tenphi/uniaria/pull/353) [`653b823`](https://github.com/tenphi/uniaria/commit/653b8239443ed04eacb2a899c5cee5bca3915d03) Thanks [@tenphi](https://github.com/tenphi)! - TagGroup's agent bridge no longer empties a selection that `allowsEmptySelection: false` keeps: `clear` isn't offered then, and `setValue` with no tags is refused, as React Aria's `clearSelection` keeps the selection.

- [#344](https://github.com/tenphi/uniaria/pull/344) [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c) Thanks [@tenphi](https://github.com/tenphi)! - Toolbar no longer takes focus back from the page: after focus left a control for the page itself (a click on its text, `blur()`), that control leaving the page or being disabled later moved focus to the next control.

- [#363](https://github.com/tenphi/uniaria/pull/363) [`f059660`](https://github.com/tenphi/uniaria/commit/f05966003c5d18d24a62430cbcb9e84f84ca0ef1) Thanks [@tenphi](https://github.com/tenphi)! - Focus fixes from the Tree review, in every composite built on roving focus:
  
  - Removing the focused row of a virtualized list (Tree, or your own with `createRovingFocus` and a `layout`) while it is scrolled away now moves focus to the next row of the old order, scrolled into view, rather than to the first row that happens to be rendered.
  - An empty list that has focus moves it to the first item once items arrive, so the arrow keys work without tabbing out and back.
  - A row dropped with the keyboard keeps focus when the app applies the new order later, after a server answers, and a keyed diff (Vue's) moves its node.
  - Tree's spec now says what the code does: Tab enters at the first enabled row, not at a disabled first row.

## 0.17.0

### Minor Changes

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - An agent action in a definition's `agent` field takes `isShown(api)`. While it returns false, the agent bridge neither lists the action nor runs it, as TagGroup takes `remove` only while its tags can be removed.

- [#308](https://github.com/tenphi/uniaria/pull/308) [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55) Thanks [@tenphi](https://github.com/tenphi)! - New Disclosure and DisclosureGroup components (`@uniaria/core/disclosure` and `@uniaria/core/disclosure-group`, `useDisclosure` and `useDisclosureGroup` in `@uniaria/react` and `@uniaria/vue` at the same subpaths, `<uni-disclosure>` and `<uni-disclosure-group>` in `@uniaria/elements`, and their default look in `@uniaria/styles`), after the WAI-ARIA disclosure and accordion patterns. A disclosure is a trigger button and the panel it shows and hides: a closed panel is `hidden="until-found"` where the browser has it, so find in page opens it, and the panel's `--panel-height` and `--panel-width` animate its size. A group holds which of its disclosures are expanded, one at a time or several with `allowsMultipleExpanded`; a disclosure finds its group around it, through `OwnerProvider` or its `group` attribute. `expand()` and `collapse()` are actions, and the agent bridge lists a disclosure as a `collapsible`. A child instance now reads its owner's new props as soon as the owner renders, before the owner's sync, so a group re-enabled in the same render enables its disclosures' triggers. The elements' editor metadata reads a group's docs from its members' page, and a page's tables only for its own component.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - An `items` adoption takes `textPart`, an item part whose text is the item's while it is rendered, and `textExcludes`, item parts left out of the item's text. A custom element reading a TagGroup's tags from its markup takes a tag's text from its label, else from the tag without its remove button.

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - Setting a custom element's bindable property back to `undefined` (`el.value = undefined`) keeps the value it shows, the last one you set, as its uncontrolled value, rather than going back to the value it had before you took control ([#266](https://github.com/tenphi/uniaria/issues/266)). `createInstance` takes the new `shouldKeepControlledValue` option for it; React and Vue keep the old behavior.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - `createDescription` from `@uniaria/core/dom` takes `isKeyboardOnly`, for a hint about a key such as "Press Delete to remove tag.". The part names the description only while the last input was a keyboard, or a screen reader on a device without touch.

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - Pressable `<a href>` parts open their link the way React Aria does ([#266](https://github.com/tenphi/uniaria/issues/266)): Enter keeps its default whatever the role, so `<a href role="button">` follows its link again, modifiers included, and Space, which such a role makes press, opens the link as it comes up through the anchor's own click. `openLink(link, modifiers)` in `@uniaria/core/dom` does the same for your own components.

- [#330](https://github.com/tenphi/uniaria/pull/330) [`09f6044`](https://github.com/tenphi/uniaria/commit/09f6044bf93cfa5a5f9ec0409d334e8b71216f37) Thanks [@tenphi](https://github.com/tenphi)! - Menu opens as a context menu: render a `target` part in place of the trigger, and a right click, Control+click on a Mac, Shift+F10, the Menu key or a long press on it opens the menu where it was asked, from a key at the center of the element focused in the target. Focus goes back to where it was when the menu closes. In CSS positioning mode, the `anchor` part is moved to the point while the menu is open. `createContextMenu`'s event now carries the DOM `event` that asked, and from a key the center of the element focused in the part, and `createPosition` places a part against a point (`AnchorPoint`) as well as an element.

- [#336](https://github.com/tenphi/uniaria/pull/336) [`0823815`](https://github.com/tenphi/uniaria/commit/0823815cfbbed3439138bbc95857fd09b1a10aac) Thanks [@tenphi](https://github.com/tenphi)! - Menu opens submenus: a menu inside an item of another, with no trigger or target of its own, is that item's submenu, named by `triggerKey` or the item it sits in, and linked to the menu around it through the inherited `menu` link. Enter, Space, ArrowRight (ArrowLeft right to left) and a press open it with focus inside, a mouse or pen resting 200 ms on the item opens it with focus staying there, and ArrowLeft or Escape closes one level. Hover or focus on another item closes it, except while a pointer crosses other items toward it (`createSafeArea`, new in `@uniaria/core/dom`). An item that runs closes every level, and Tab closes them all. The submenu goes beside its item and flips to its other side. On elements, an item's text read from the markup leaves out a UniAria element inside it, such as its submenu.

- [#314](https://github.com/tenphi/uniaria/pull/314) [`353e3bc`](https://github.com/tenphi/uniaria/commit/353e3bcd02c3a08892d7f61e035b007ff795c1d1) Thanks [@tenphi](https://github.com/tenphi)! - New MenuList and Menu components (`@uniaria/core/menu-list` and `@uniaria/core/menu`, `useMenuList` and `useMenu` in `@uniaria/react` and `@uniaria/vue`, `<uni-menu-list>` and `<uni-menu>` in `@uniaria/elements`, and their default styles in `@uniaria/styles`), after the WAI-ARIA menu and menu button. MenuList is a `role="menu"` list with no popup: action items, checkbox and radio items in groups that each have their own selection mode with one `value`, links (Enter stays the browser's, Space opens one through a click), shortcuts shown on items with `aria-keyshortcuts` and their spoken form, focusable disabled items, typeahead and wrapping arrows, and hover that moves focus. Menu puts it in a modal popover opened from a button: Enter, Space and the arrows open it on the first or last item, a mouse opens it on press and runs the item a drag is released over, `triggerMode: 'longPress'` keeps the button's own press, it closes after an item runs by React Aria's rules unless `shouldCloseOnSelect` says otherwise, and focus goes back to the trigger unless an action moved it. Its `open()` and `close()` actions open and close it. The agent bridge lists both as `menu`, with their items and `activate`, and leaves out a state reader that returns `undefined`. `@uniaria/core/dom` adds `createTextDescriptions()`, `setTabStop()` on roving focus and `activeKey()` on an item press.

- [#306](https://github.com/tenphi/uniaria/pull/306) [`7293901`](https://github.com/tenphi/uniaria/commit/7293901ef42f321f450736e4af66487b1dd05bb9) Thanks [@tenphi](https://github.com/tenphi)! - A press outside a modal popover, or a Select's list, now closes it and reaches nothing else: no handler on what it hit runs, focus stays and returns to the trigger, and no link, control, text selection or native `<select>` acts. Any mouse button closes it, and a right click no longer opens the browser's menu; a touch that scrolls still scrolls and closes nothing. The new `shouldBlockOutsidePress` prop on Popover and Select (`block-outside-press="false"` on the element, or a function of the target as a property) lets chosen presses close it and act, as before. Non-modal popovers, such as Combobox's list, still let a press outside act. The popovers of Select and Combobox get `role="presentation"`.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - `createItemPress` from `@uniaria/core/dom` takes the item `part` it presses. Given it, each item element joins the registry of nested pressables as it attaches, so a press on an item part inside another, such as a remove button inside a tag, presses only the inner one, as a part `createPress` handles does.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - `createSelection` from `@uniaria/core/collections` takes `allowsEmptySelection`. While it is true, single mode deselects the selected item when it is chosen again. While it is false, the last selected item stays selected in either mode. Left out, selection works as before.

- [#333](https://github.com/tenphi/uniaria/pull/333) [`93c724a`](https://github.com/tenphi/uniaria/commit/93c724ad2afaeed502eb7987ebc44e0cb92382c4) Thanks [@tenphi](https://github.com/tenphi)! - Shorter behaviors of your own. `createListCollection` and `createTreeCollection` take every accessor as optional: the defaults read `DefaultItem` (`key`, `textValue`, `isDisabled`, and `items` for a section's or a branch's children), the shape Listbox reads, exported with `defaultAccessors` from `@uniaria/core/collections`. A tree's items with `isDisabled: true` are disabled now when you pass no `isDisabled` accessor. `createRovingFocus` takes `part`, the item part, in place of `element`, with the `root` part as its root, and `items()`, read with the default accessors, in place of `collection`. `mergePartProps()` in `@uniaria/core/dom` merges part props, handlers through `mergeHandlers`, so `rootProps()` and the root's own role go together. `expose` is optional in `defineBehavior`: without it a definition has no public state.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - New TagGroup component (`@uniaria/core/tag-group`, `useTagGroup` in `@uniaria/react/tag-group` and `@uniaria/vue/tag-group`, `<uni-tag-group>` in `@uniaria/elements/tag-group`, and its default look in `@uniaria/styles`), after the WAI-ARIA layout grid and React Aria's TagGroup: a list of tags in one tab stop, a `role="grid"` of rows that each hold a cell, with an optional label, description, error and empty part. The arrow keys move between tags in reading order, as they wrap onto lines, with Home, End, typeahead and focusable disabled tags. Tags may be selected (`selectionMode` `'single'` or `'multiple'`, a `value`, `allowsEmptySelection`) with Enter, Space or a press, which also reports `action`. With `allowsRemoving`, Delete, Backspace or a press on a tag's remove part reports `remove` with the keys and the change's details; TagGroup never removes a tag itself, and once its item is gone it moves focus to the next tag and announces the removal politely. A removable tag describes the keys after a keyboard focus only. The agent bridge lists it as `tag-group`, with its tags, `setValue` and `clear` while they are selectable and `remove` while they are removable.

- [#310](https://github.com/tenphi/uniaria/pull/310) [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3) Thanks [@tenphi](https://github.com/tenphi)! - New Toolbar component (`@uniaria/core/toolbar`, `useToolbar` in `@uniaria/react/toolbar` and `@uniaria/vue/toolbar`, `<uni-toolbar>` in `@uniaria/elements/toolbar`, and its default layout in `@uniaria/styles`), after the WAI-ARIA toolbar: controls of any kind in one tab stop, with the arrow keys, Home and End between them, wrapping by default (`shouldFocusWrap`). It manages focus from its root and writes nothing on the controls: Tab leaves from its end, focus coming back by keyboard returns to the control focused last, text fields keep the keys that move their caret, and focus moves on when the focused control goes away. A toolbar inside another becomes a group of it, through the inherited `toolbar` link. The `focus()` action moves focus into it, as Tab does. The agent bridge lists it as `toolbar`, with its buttons and `press`. `checkPattern` now requires a toolbar's name, checks that its separators run across it, and accepts a toolbar whose controls stay in the tab order when Tab leaves it from either end. An instance that provides an inherited link it also takes no longer answers its own request.

- [#301](https://github.com/tenphi/uniaria/pull/301) [`0b2c912`](https://github.com/tenphi/uniaria/commit/0b2c91204ab66190d0d2fa64b4f67623b253accc) Thanks [@tenphi](https://github.com/tenphi)! - Tooltip waits 500ms, up from 250ms, before hover opens it while no tooltip is warm ([#259](https://github.com/tenphi/uniaria/issues/259)). Set `delay` (`delay="250"` on `<uni-tooltip>`) to keep the old wait. The close delay and warm-up are unchanged.

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - A touch focuses what it presses only as it is released over it, as iOS does natively: `createPress`, `createItemPress` and the components on them (Button, ToggleButton, the overlay triggers, Listbox options, Tabs, NumberField's steppers) no longer blur a focused text field, and close its keyboard, for a touch that turns into a scroll ([#266](https://github.com/tenphi/uniaria/issues/266)). A mouse or pen still focuses as it goes down.

- [#332](https://github.com/tenphi/uniaria/pull/332) [`7893675`](https://github.com/tenphi/uniaria/commit/78936754cca8963c34a81b982cbeded316709d44) Thanks [@tenphi](https://github.com/tenphi)! - New Tree component (`@uniaria/core/tree`, `useTree` in `@uniaria/react` and `@uniaria/vue`, `<uni-tree>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`), after the WAI-ARIA tree view. It is a `role="tree"` list of flat `treeitem` rows that carry their level, position and set size, with the rows under a closed branch `hidden`, so opening and closing renders nothing. Branches open and close with Right, Left, `*`, a press on the row (`shouldExpandOnPress`) or on its `itemToggle`, and the `expand()`, `collapse()`, `expandAll()` and `collapseAll()` actions, through the `expandedKeys` bindable. Rows can be selected (`selectionMode`, `none` by default, with ranges in `multiple`), or be checkboxes (`isCheckable`, with `mixed` branches and the `leaf`, `trunk`, `branch` and `independent` strategies), or links that open by Menu's rules, with `currentKey` for the current page. Disabled rows keep focus and open and close; `loadingKeys` marks a branch whose children you load; typeahead and the page keys work on the rows on screen. A row reports `action` when pressed. `<uni-tree>` reads its rows from flat markup nested by `data-level`, and the agent bridge lists a tree as `tree` with UI SDK's actions. `@uniaria/elements`' items from markup can nest by a level attribute (`ItemsAdoption`'s `level`), and `createRovingFocus` in `@uniaria/core/dom` asks its `fallback` for the tab stop when the item focused last leaves while focus is elsewhere, so a tree that closes a branch from a button outside it keeps its tab stop on that branch.

### Patch Changes

- [#76](https://github.com/tenphi/uniaria/pull/76) [`064caeb`](https://github.com/tenphi/uniaria/commit/064caebe795868bf2e2aa694b8da29610e16ca40) Thanks [@dependabot](https://github.com/apps/dependabot)! - Dependency updates. `@uniaria/core/virtual` bundles `@tanstack/virtual-core` 3.19.13 (was 3.19.6), and `@uniaria/core` asks for `@internationalized/number` `^3.6.9`. `@uniaria/testing`'s optional peer `@guidepup/guidepup`, for real screen readers, is now `^0.40.0`.

- [#313](https://github.com/tenphi/uniaria/pull/313) [`790bdcb`](https://github.com/tenphi/uniaria/commit/790bdcbc171a6fefbf2210c648e9613b9e5f4b30) Thanks [@tenphi](https://github.com/tenphi)! - A change that a key sets off, such as Space on a checkbox, reports `keyboard` as its source on a busy page too. It used to report `virtual`, as a screen reader's click, when the page handled the key more than 50 ms after the key was made. `lastKeyTime()` on the modality tracker is now when the page handled the last key, on `performance.now()`'s clock, instead of that key's `timeStamp`.

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - `trackViewport` and `avoidKeyboard` report an on-screen keyboard only while the primary pointer is coarse, so resizing a desktop window or docking the developer tools with a field focused no longer sets `data-keyboard` or lifts an element ([#266](https://github.com/tenphi/uniaria/issues/266)).

- [#324](https://github.com/tenphi/uniaria/pull/324) [`510e4ff`](https://github.com/tenphi/uniaria/commit/510e4ffe0545d5a12ec23ad64dfaab2d9111c04e) Thanks [@tenphi](https://github.com/tenphi)! - Menu: pressing the trigger, dragging onto a link item and releasing there opens the link, with the modifiers held as you release, and then closes the menu ([#321](https://github.com/tenphi/uniaria/issues/321)). Before, the menu closed and the link didn't open, since the browser's own click goes to what holds both the trigger and the item.

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - `createStickToBottom` lets go when a finger drags the content up slowly while it grows, even within `threshold` of the end, instead of following again every frame ([#266](https://github.com/tenphi/uniaria/issues/266)).

## 0.16.0

### Minor Changes

- [#296](https://github.com/tenphi/uniaria/pull/296) [`fd34397`](https://github.com/tenphi/uniaria/commit/fd343971e15ec70aa9ab631e4467a44ec26ccd9b) Thanks [@tenphi](https://github.com/tenphi)! - Fields and groups handle a form reset once every listener has seen it: a `preventDefault()` above the form, or in React's `onReset`, keeps their values again ([#293](https://github.com/tenphi/uniaria/issues/293)), and a listener that stops the event at the form still can't keep them from resetting ([#288](https://github.com/tenphi/uniaria/issues/288)). `onFormReset` in `@uniaria/core/dom` does it for your own definitions.

## 0.15.9

No changes in this release.

## 0.15.8

### Patch Changes

- [#288](https://github.com/tenphi/uniaria/pull/288) [`3560bbc`](https://github.com/tenphi/uniaria/commit/3560bbc5a93b550630f128639687fa14085a5ed0) Thanks [@tenphi](https://github.com/tenphi)! - CheckboxGroup and RadioGroup handle a form reset at the form itself, as the other fields do, so a consumer's `stopPropagation()` in a `reset` listener on the form no longer keeps the group from going back to its default. A `preventDefault()` there still keeps the value.

- [#285](https://github.com/tenphi/uniaria/pull/285) [`ad74a4e`](https://github.com/tenphi/uniaria/commit/ad74a4ef74d58d5db839ef6fa5a02629822db7e5) Thanks [@tenphi](https://github.com/tenphi)! - Reduced motion, drag endings and keys on controls inside a pressable:
  
  - `createStickToBottom`: `scrollToBottom({ behavior: 'smooth' })` scrolls at once when the reader prefers reduced motion (the page's window matches `(prefers-reduced-motion: reduce)` at the call). So does scroll lock's scroll into view on iOS, the other smooth scroll UniAria starts.
  - Slider and `createArea`: the window losing focus during a drag puts the value back where the press found it, as Escape does, with no commit, even before the pointer moved. A drag the browser cancels (`pointercancel`, from a touch that turns into a scroll or a system gesture) still commits what it reached.
  - Splitter now ends drags as Slider and `createArea` do: Escape and the window losing focus put the layout back, while a drag the browser cancels (`pointercancel`) commits the layout it reached (`layoutCommit`) instead of putting it back.
  - `createDrag`: `dragend` says what ended the drag in a new `cause` field: `release`, `pointercancel`, `press`, `escape`, `blur`, `cancel`, `disabled` or `stop`. `isCanceled` is unchanged.
  - Slider and Splitter: unmounting or stopping one commits what a drag, a held key or (Slider) a track press not yet released reached, as `createArea` does. Splitter used to commit nothing for a drag or a held key, though `layoutChange` had already reported the layout. A Slider stopped while a track press waited kept listening and committed on the release that came after; it now lets the press go.
  - `createPress` and Button: a native control inside the pressable part (a link, a button, a checkbox or other input, a `<select>`, a `<textarea>`, a `<summary>`, editable content) keeps its own Enter and Space. The part no longer prevents them or presses, so the link follows, the checkbox toggles and a text field types its space; the click the control's own activation causes presses nothing either, nor does a click with no pointer behind it (a screen reader, `element.click()`) on the control. A pointer press on the control still presses the part.

## 0.15.7

### Patch Changes

- [#281](https://github.com/tenphi/uniaria/pull/281) [`8eb524a`](https://github.com/tenphi/uniaria/commit/8eb524aeb88ec4ae6bf609e6f0badb45de9a4ac5) Thanks [@tenphi](https://github.com/tenphi)! - `createCellRange`: a short last row is now part of every cell (Ctrl+A or Command+A, `selectAll()`), whole rows (Shift+Space, `selectRows()`) and whole columns (Ctrl+Space, `selectColumns()`). Their range runs from the top right corner to the bottom left one, the rectangle that holds every cell.

- [#274](https://github.com/tenphi/uniaria/pull/274) [`a118c82`](https://github.com/tenphi/uniaria/commit/a118c823f854bcdc8150102b2759088a3dd1c1d5) Thanks [@tenphi](https://github.com/tenphi)! - Focus and navigation fixes:
  
  - `createRovingFocus`: with `allowsPageKeys()` on a horizontal list that reads right to left, Page Down and Page Up move by the root's visible width, as they do left to right. They used to jump to the last or first item.
  - `createRovingFocus`: `focus(key)` on an item that can't take focus yet, such as a disabled one, waits until it can, as documented. It used to focus the disabled item at once.
  - `createRovingFocus` and `createFocusRecovery` in a shadow root: focus moves on when the focused item is disabled, or when the item holding focus in one of its controls goes. It used to stay on the disabled item, or fall to the page. A move that waits for an item to render no longer takes focus back from another element in the same shadow root.
  - `createPanel`: a panel opened or closed while its instance was stopped, such as a custom element opened before it is on the page, starts with `--panel-height` and `--panel-width` at `auto` or `0px`. An open panel used to keep `0px` until it closed and opened again.
  - `isInView`: the scrolling boxes around a shadow host, and the slot an element shows in, clip it. An element inside a shadow root used to read as in view while scrolled out of a box around its host.

- [#277](https://github.com/tenphi/uniaria/pull/277) [`0c727ad`](https://github.com/tenphi/uniaria/commit/0c727ad84dae202dfe45c2451a39c9b3a699b0d8) Thanks [@tenphi](https://github.com/tenphi)! - Fixes in the direct-manipulation interactions:
  
  - `createMove`: a `step()` of 0 lands on whole units, as `createResize` and `createSpans` do. It used to put every dropped or nudged item at `NaN`.
  - `createMove`: Alt with an arrow nudges only the group's keys that `positions()` has, as a drop does. A key the group still named after it was deleted, like a selected one, used to come back at 0, 0.
  - `createMove`: a drag near a scroller's edge scrolls the scroller around the item the pointer holds. When the first key of its `group()` had no element, such as a selected item off the board, the drag used not to scroll at all, and when that item sat in another scroller, it used to scroll and follow that one.
  - `createResize`: a drop no longer brings back a box that `boxes()` lost during the drag, like one another person deleted.
  - `createResize`: a box drawn with `draw()` on a surface that scrolls itself grows with that scroll, so its corner stays under the pointer. It used to fall behind by how far the surface scrolled.
  - `createConnect`: a port that left the page during a connection, with its node, takes nothing. A drop onto it or from it, or Enter onto it, used to connect it anyway; now nothing connects, and the arrows go on from the start.
  - `createArea`: Escape puts back a value that was off the step grid exactly, such as a color's saturation, rather than snapped to the grid.
  - `createArea`: stopping the instance during a press ends it as a release would. The press used to keep its document listeners and commit on a release after the stop.

- [#276](https://github.com/tenphi/uniaria/pull/276) [`4caae4f`](https://github.com/tenphi/uniaria/commit/4caae4f2502544c552c1d3ebbd8226e4ff63a276) Thanks [@tenphi](https://github.com/tenphi)! - Text matching, shortcuts and navigation keys:
  
  - `startsWith()` and `endsWith()` never match a query longer than the text. A letter the collator expands made the whole text equal the query (`'Straße'` started with `'strasse'`), so a `startsWith` filter kept an item `matchRanges()` couldn't highlight, and `contains()` didn't match it.
  - `matchesShortcut()` no longer takes a character typed with AltGr for a shortcut with Ctrl and Alt off Apple platforms. Windows reports AltGr as Control and Alt, so a German keyboard typing "€" (AltGr+E) fired `"ctrl+alt+e"`, in a text field too under `allowsInTextField: 'modifier'`.
  - `navigationIntent()` leaves Ctrl with Page Up or Page Down to the browser, which switches tabs with them (and moves tabs with Shift). Roving focus, `gridMove` and `treeKeyAction` used to take them.

- [#272](https://github.com/tenphi/uniaria/pull/272) [`a56ca91`](https://github.com/tenphi/uniaria/commit/a56ca91eb14dd021c0629c18b2c083bb9b18275c) Thanks [@tenphi](https://github.com/tenphi)! - Press, focus and focus-within fixes, which every pressable component (Button and the components built on it, Listbox's options, Tabs) and focusable component shares:
  
  - Components inside a shadow root work. A pointer or key press on a part there ended without `press`, focus within never started, a part already focused when it attached read as unfocused, and typing into a text field there showed its focus ring, since the document sees all of them as the shadow root's host.
  - A click that a listener stops before it reaches the pressable part ends the press without `press`. It used to click the part again 80 ms later, which pressed anyway and repeated the native activation (a second form submission). When the element adapter never hears the click because an ancestor stops it, the part also stayed pressed, and keys and pointers did nothing on it from then on.
  - Releasing the left mouse button while the right one is held presses, as on a native button. The part used to stay pressed until the next release, and keys did nothing on it meanwhile.
  - `createItemPress` cancels a press whose item becomes disabled. The item used to stay pressed, and no other item could be pressed after it.

- [#278](https://github.com/tenphi/uniaria/pull/278) [`02caf35`](https://github.com/tenphi/uniaria/commit/02caf35dfe06b6ba8234f996da8bc7b71485752f) Thanks [@tenphi](https://github.com/tenphi)! - Direction and keys in `createReorder`, `createTransfer` and `createTreeReorder`:
  
  - New `isReversed` option on `createReorder` and `createTransfer`, for a list you lay out in reverse with `flex-direction: column-reverse` or `row-reverse`. The drop under the pointer and the arrow keys then follow the screen: Up in a `column-reverse` list moves an item up on screen. Home and End still go to the first and last place. Without it, both followed the order of the elements, so a drag dropped on the wrong side and the arrows moved the other way.
  - Left and Right follow the list's reading direction, from the list in `createTransfer` and from the items' parent in the others. An item or row with a `dir` of its own used to swap them, and a drag could read another item's direction.
  - While a pointer drags an item, the arrows, Home, End, Page Up, Page Down, Enter, Space and the keys from `grabKeys` are prevented and no longer reach the item's other handlers, so roving focus and selection don't move or change under the drag.
  - The docs now say what `grabKeys` does: it sets the keys that pick an item up. Enter and Space drop it, whichever keys picked it up.

- [#275](https://github.com/tenphi/uniaria/pull/275) [`8399479`](https://github.com/tenphi/uniaria/commit/8399479d2a7b229b4a84b822863227f7791e33b8) Thanks [@tenphi](https://github.com/tenphi)! - Reordering fixes in `createReorder`, `createTreeReorder`, `createTransfer` and `bindDragPreview`:
  
  - A pointer drag ends when the dragged item leaves the list mid-drag (or, in a transfer, the list it moved to goes). Its copy, its auto scroll and its `--drag-x` and `--drag-y` used to stay until the pointer was released.
  - Focus goes back to the item after a pointer drop, as it does after a key. A framework that moved the item's node during the drag left focus on the page.
  - Focus goes back to the handle or button in the item that had it, not the item itself. A list whose handle is a button on an item that takes no focus lost focus on the first keyboard move, so the keys stopped, and `move()` called from a "Move up" button in the item lost focus too.
  - An item that was moved keeps its place after the same item when items come in before it, and one picked up but not moved yet follows the owner's order, so dropping it without a move no longer undoes a change someone else made meanwhile.
  - In a grid, items of different heights in one row count as one row, for where a dragged item drops and for how far Up and Down move. A pointer below a short item, still in its row, used to drop the dragged item after it even on its left, and Up and Down moved one place instead of a row when the row's items weren't aligned to its top.
  - A drag preview keeps a list item's marker hidden when its list hides it, and keeps the wrapping. Fields in the copy no longer join the form they name with a `form` attribute, where they submitted and validated twice.

- [#279](https://github.com/tenphi/uniaria/pull/279) [`54baba6`](https://github.com/tenphi/uniaria/commit/54baba65f1f52926414cd52df6c13736ff081d34) Thanks [@tenphi](https://github.com/tenphi)! - `createRovingFocus` without `root()` follows the focused item's reading direction, so Left and Right swap between right-to-left items, as they already did between controls inside an item.

- [#273](https://github.com/tenphi/uniaria/pull/273) [`ca1d3a8`](https://github.com/tenphi/uniaria/commit/ca1d3a897c209f47a79253c87089b673aecf3b31) Thanks [@tenphi](https://github.com/tenphi)! - Slider and Splitter fixes from a review:
  
  - Splitter: a handle leaves keys with Alt, Control or Meta to the browser, so Alt with ArrowLeft goes back instead of resizing the panels. Shift still takes a page step.
  - Splitter: hidden with `display: none` (a closed tab), it keeps its layout. A panel collapsed below a pixel minimum no longer reads as open while hidden, the handles keep their place in the tab order, `collapse()` and `expand()` still work, and a panel with `shouldKeepSizeOnResize` keeps its pixels when the space changed while it was hidden.
  - Splitter: with sizes in `px` or `rem`, server HTML and the first paint show the `layout` or `defaultLayout` you pass, such as one saved in a cookie, rather than the panels' default sizes.
  - Slider: compact notation (`formatOptions: { notation: 'compact' }`) reads "1.5M" rather than "2M".
  - Slider: a tap on the track commits with the pointer as its source, as its change reports, rather than `programmatic`.
  - Slider: a press while an arrow key is held commits the key's move first; the key no longer commits the pointer's value as a step, twice, and `isDragging` stays on while the pointer drags.
  - Slider and NumberField: a step written with an exponent, 1e-7 or smaller, moves the value with the arrow keys and the steppers.

## 0.15.6

### Patch Changes

- [#267](https://github.com/tenphi/uniaria/pull/267) [`6464fac`](https://github.com/tenphi/uniaria/commit/6464fac58998a4a9fe1a01e913283dd4d8a468b4) Thanks [@tenphi](https://github.com/tenphi)! - `createDrag`: a drag that Escape or `cancel()` ended before its release (disabled or stopped mid-drag too) now prevents the click that release causes, as a drag that ends on its release does. It used to click what the drag ended on, such as a row's action after an Escape-cancelled reorder.

- [#269](https://github.com/tenphi/uniaria/pull/269) [`2a25a9e`](https://github.com/tenphi/uniaria/commit/2a25a9e1ece1494f54cca90acf6f5ba1b8baa7ac) Thanks [@tenphi](https://github.com/tenphi)! - Drags follow a scroll they didn't cause, and end when the window loses focus. `createAutoScroll` reports a scroll of the page, or of an element that was under the pointer as the drag began, through `onScroll`, whoever scrolled it: the wheel, the keyboard or a script. So `createReorder`, `createTreeReorder`, `createTransfer`, `createMove`, `createResize`, `createSpans`, `createLasso` and `createCellRange` find the place under a pointer at rest again, and keep a dragged item under it, as they did only for auto-scroll's own scrolling. `createDrag` cancels a pointer drag when the window loses focus, and still prevents the click its release causes.

- [#270](https://github.com/tenphi/uniaria/pull/270) [`40805d1`](https://github.com/tenphi/uniaria/commit/40805d16efce7e8b714adbada2311174d4851bfc) Thanks [@tenphi](https://github.com/tenphi)! - Runtime and selection fixes:
  
  - `ctx.link(key, select)` compares what `select` returns afresh after the link moves to another instance and after the instance restarts. A change on the new instance, or one made after a restart, that selected what the last one did used to go unseen, so `connect()`, `expose()` and watchers kept the old state.
  - In a composition of three levels, the innermost definition gives a part the id the middle one sets with its `idOf` prop. A definition composing NumberField and passing it `inputId` used to get steppers whose `aria-controls` named the generated id instead.
  - A watcher callback that stops its instance (a consumer that removes a custom element when it reports a change) ends the round of watchers: the rest used to run after `stop()`.
  - `createSelection()`'s `selectAll()` selects nothing in single mode, as its docs say. It used to select every enabled item.
  - A store listener that throws no longer keeps the listeners after it, the DOM binder included, from that version, nor `afterFlush` callbacks from running. Every listener runs, and the first error is thrown once the store has settled.

## 0.15.5

### Patch Changes

- [#264](https://github.com/tenphi/uniaria/pull/264) [`4b59449`](https://github.com/tenphi/uniaria/commit/4b5944923b64bae1770e2fe2472da79e68eda6fa) Thanks [@tenphi](https://github.com/tenphi)! - Fix interaction bugs in `@uniaria/core/dom`. `createInlineEdit` fills
  an input that stays from one key to the next with the new key's text
  instead of saving the old text under the new key, starts the next key when
  the one being edited ends empty, and calls `onCommit` once when it renders
  without the input. `createStickToBottom` follows again when the scrollbar
  comes back to the end, and keeps following when a wheel or key scrolls a
  scroller inside a row. `createContextMenu` no longer opens on a Mac's
  Control+Enter that a handler prevented. `avoidKeyboard` lifts the element
  again when bound again while a transition takes it back down.

- [#265](https://github.com/tenphi/uniaria/pull/265) [`036967a`](https://github.com/tenphi/uniaria/commit/036967aa677b2794f5665a47a4824dbbd7cda7f9) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete and Combobox no longer announce the old option count when typing opens the list in React or Vue while the next options load. React and Vue pass the `isLoading` that typing starts in a render after the input event, which had already opened the list and announced the count of the items still in it. A count is now announced a task after it changes, and loading that starts before then drops it.

- [#262](https://github.com/tenphi/uniaria/pull/262) [`1f5c62b`](https://github.com/tenphi/uniaria/commit/1f5c62b31c1827a50ac1012000819c26482f0c3c) Thanks [@tenphi](https://github.com/tenphi)! - Positioning fixes for popovers, tooltips and the lists of Select and Combobox:
  
  - Under a CSS `zoom` on the part or around it (`body { zoom: 0.8 }`), script mode places the part next to its anchor. It used to place it at the zoomed distance from the viewport's corner, and both modes wrote `--anchor-width` and `--available-*` in screen pixels, which the zoom scaled again.
  - A part whose content grows while it is open next to the viewport's edge widens and moves over, as CSS anchor positioning does. It used to wrap its content in the room left of where it was.
  - Logical areas (`block-end span-inline-end`, Select's and Combobox's default) follow the page's direction when only `<body>` sets `dir`, as CSS does.
  - `flip-start` swaps sides in the page's direction, as CSS does, not in the part's own.
  - In CSS mode, the anchor keeps the `anchor-name` values its style sheets give it while the part is open. The inline name UniAria adds used to replace them.

- [#263](https://github.com/tenphi/uniaria/pull/263) [`f003324`](https://github.com/tenphi/uniaria/commit/f003324b5a1e15ce80880a1770c6e280b4640ef2) Thanks [@tenphi](https://github.com/tenphi)! - Fix cell ranges in a grid whose last row is short, and ranges that lost a corner. `createCellRange`: Shift with Right, End or Ctrl+Right on a short last row stops at its last cell instead of jumping the range to the row above; Shift+Space and `selectRows()` on that row take it alone instead of two rows. A range whose corner left the layout counts as none: Shift with an arrow or a press grows one from the active cell again, `text()` copies the active cell, and Escape is left alone. `cellRange().edges()` puts `bottom` and `right` beside a short last row's missing cells, so the outline closes.

## 0.15.4

### Patch Changes

- [#254](https://github.com/tenphi/uniaria/pull/254) [`9462482`](https://github.com/tenphi/uniaria/commit/94624823a6cbb901bcc5ac0b6052f72024a41b9b) Thanks [@tenphi](https://github.com/tenphi)! - Fix adapter edge cases:
  
  - The DOM binder keeps dispatching events to both elements after two parts, or two item rows, swap their elements.
  - A Vue part that moves to another element and back reaches the binder again, instead of staying on the element it left.
  - An owner (a radio group, a checkbox group) rendered with React or Vue answers a custom element's request on a root part rendered after mount, or moved to another element.
  - A Vue `<textarea>` part starts with its value: in server HTML as its content, and on the client as its `defaultValue`, never as an attribute it ignores.

- [#260](https://github.com/tenphi/uniaria/pull/260) [`168f31b`](https://github.com/tenphi/uniaria/commit/168f31bfcaee83bb94b62f01968ea5f9d00a1267) Thanks [@tenphi](https://github.com/tenphi)! - A stopped binder no longer claims the attributes it wrote on its part elements. A custom element taken off the page keeps its parts, and its claims used to keep another component's `aria-expanded` and `aria-controls` on an element it handed on, after that component let the element go.

- [#256](https://github.com/tenphi/uniaria/pull/256) [`31225aa`](https://github.com/tenphi/uniaria/commit/31225aa52a71f43791a6d2ac66f58c11dffeb757) Thanks [@tenphi](https://github.com/tenphi)! - Checkbox, radio and toggle fixes:
  
  - A radio checked in the markup, or clicked before upgrade, keeps its state when it upgrades before its group: `<uni-radio>` defined before `<uni-radio-group>`, or a radio linked by `group` that comes before its group in the document. The group used to start at `null` with nothing checked.
  - A cancelled change in a RadioGroup or a CheckboxGroup keeps the selection that came from the markup's `checked`. It used to clear it.
  - A RadioGroup or a CheckboxGroup whose inputs join a form through their `form` attribute goes back to its default when that form resets, as a standalone Checkbox does.
  - A touch on the label of a Checkbox, a Switch or a Radio focuses the input once. It used to focus, blur and focus again, so `focusChange` and `data-focused` flickered.
  - A controlled `null` value selects nothing in a CheckboxGroup instead of throwing, a controlled `null` `isSelected` reads as not pressed in a ToggleButton instead of writing `aria-pressed="null"`, and as not selected in a Checkbox and a Switch, whose state reported `null`.

- [#257](https://github.com/tenphi/uniaria/pull/257) [`9ba3230`](https://github.com/tenphi/uniaria/commit/9ba3230de2e4f02698ca623087668b89e7452538) Thanks [@tenphi](https://github.com/tenphi)! - Fix two form edge cases:
  
  - In React, a part's `change` handler listens for the DOM's `change` event on the element instead of React's `onChange`, which fires on a checkbox's click before a cancelled click is undone, and skips a change a script made. Field around a native checkbox no longer reports a value its cancelled click never took.
  - Select's hidden `<select>` holds a selected key that has no item, such as a value set before its items load, so the form submits it and `required` counts it as a value.

## 0.15.3

### Patch Changes

- [#251](https://github.com/tenphi/uniaria/pull/251) [`19680ce`](https://github.com/tenphi/uniaria/commit/19680cee353d7db9a01bddc28d05af4233196cb8) Thanks [@tenphi](https://github.com/tenphi)! - Dialog and NumberField fixes:
  
  - A dialog inside another dialog's markup, or a popover's, closes with it, with the new dismiss reason `'parent'` and no closing phase, and focus goes back to the outer dialog's trigger. It used to stay modal and invisible, which left the page inert. A dialog only opened from inside (a menu item's) still stays.
  - A close the dialog's owner refused, by cancelling the change or by leaving `isOpen` true until the user's next press or key in the dialog, is forgotten. `openForResult()` and the native `returnValue` used to report it as the reason for a later close.
  - An overlay's closing phase waits only for animations the close started inside it, and for the part's own. A progress bar or other finite animation already running inside no longer keeps a closed dialog, popover or tooltip shown and modal until it ends.
  - NumberField and NumberInput let word and line deletions through (Ctrl or Option with Backspace or Delete). They used to refuse them.
  - A NumberField commit rounded to the format's precision stays within `minValue` and `maxValue`: with a 10.5 maximum and whole numbers shown, 20 commits 10, not 11.

- [#252](https://github.com/tenphi/uniaria/pull/252) [`c63b2ab`](https://github.com/tenphi/uniaria/commit/c63b2abf212b22f676f76fa38e0bfccd9f89f7c2) Thanks [@tenphi](https://github.com/tenphi)! - Overlay fixes:
  
  - Escape inside a dialog or a modal popover reaches the widget that handles it first: a Combobox closes its list or puts its text back, and the dialog stays open.
  - A Select closed by scrolling the page no longer scrolls back to its trigger.
  - Removing the focused option moves focus to the next one, in a Listbox and in an open Select.
  - `value = null` selects nothing in a Listbox, a Select, a Combobox and an Autocomplete, instead of throwing.
  - Tab from an open Select inside a dialog or a modal popover wraps there.
  - A press on a Combobox's wrapper leaves its open list open.

## 0.15.2

### Patch Changes

- [#249](https://github.com/tenphi/uniaria/pull/249) [`3ce56c6`](https://github.com/tenphi/uniaria/commit/3ce56c6f5d33db8fabe42995d7992a3d68bf56c8) Thanks [@tenphi](https://github.com/tenphi)! - Form checks:
  
  - A press on a submit button outside the `<form>` that names it (`form="signup"`) holds the blur's check until the press ends, as one inside does, so its click isn't lost to an error moving the button.
  - A field whose control the browser bars from validation (a native control's own `disabled` or `readonly`, or a disabled `<fieldset>` around it) isn't checked, so `required` no longer blocks a submit the user can't fix.
  - A write to a name's parent (`setValues({ address })`) checks `address.city` again, or clears its last result, as a change to it would. Its old errors used to stay.

- [#247](https://github.com/tenphi/uniaria/pull/247) [`dab60b4`](https://github.com/tenphi/uniaria/commit/dab60b43d6df57658f215f7e6775ecc0a54f1b6e) Thanks [@tenphi](https://github.com/tenphi)! - Form, Field and Tabs fixes:
  
  - A group's checked radios and checkboxes, and the `value`, `checked` or selected option of a native control in a Field, are the form's default when nothing else gives one, as in a native form. They used to be dropped, leaving every radio unchecked and a select with no option.
  - A RadioGroup whose value differs from its checked markup checks the right radio: a checked radio joining the group no longer unchecks it.
  - TextField and Checkbox take text typed or a click made before the page's script ran, or before the form was found, as the user's change, as Field alone did. The default the field wrote itself no longer counts as one.
  - A native `<select>` in a Field keeps the form's default as it binds, and isn't dirty or touched on mount.
  - A field that binds again (moved, restarted or renamed) no longer writes its old value over the form's.
  - A form that restarts keeps the defaults `setDefaultValues()` or `reset({ values })` gave it.
  - An email input with `multiple` accepts a comma-separated list.
  - Removing the focused tab moves focus to the tab shown next in Chromium too.

- [#248](https://github.com/tenphi/uniaria/pull/248) [`9ce11a8`](https://github.com/tenphi/uniaria/commit/9ce11a8f98c82676dac044296187d4d192e89533) Thanks [@tenphi](https://github.com/tenphi)! - NumberField in a form: the markup's `value` is the form's default as a number, read for the field's locale. It used to reach the form as text, which left the input empty. Digits typed before the page's script ran, or before the form was found, are the user's change, as in TextField.

## 0.15.1

### Patch Changes

- [#245](https://github.com/tenphi/uniaria/pull/245) [`2b1fdc1`](https://github.com/tenphi/uniaria/commit/2b1fdc1292d6a52b59162199362fbe9e6373c366) Thanks [@tenphi](https://github.com/tenphi)! - Agent bridge and history fixes: `observe()` and `agent.subscribe()` report keys derived from a change (the tab Tabs shows, a Splitter's `collapsed`), an autocomplete's `query`, the real value before a change (a Slider without a default, an empty NumberField's `null`), and a component that mounts and changes before the code waits. History and `stageChanges` put a value back exactly (letter case and spaces) and can empty a NumberField again (`setValue(null)`), and history's `within` finds a component by its ref, not its id. A component moved off the page and back keeps its ref without sharing it, and a `data-agent-secret` list's item labels and secret text inside labels and dialogs stay out of `query`, errors and the snapshot.

## 0.15.0

### Minor Changes

- [#242](https://github.com/tenphi/uniaria/pull/242) [`05e6f97`](https://github.com/tenphi/uniaria/commit/05e6f97d64db4d2d4898125d308290f903f63cf4) Thanks [@tenphi](https://github.com/tenphi)! - The agent bridge reports a drag once, as UI SDK does, and `@uniaria/core/agent` gains `observe` and `elementOf`.
  
  - **`agent.subscribe()`:** a person's steps on a key a component commits, like a Slider's drag or a Splitter's resize, now come once, when the drag commits, with the value from before it. A drag put back with Escape reports nothing. Changes from code or an agent still come at once. `createHistory` and `stageChanges` hear changes through it, so one undo now takes back a whole drag.
  - **`observe(listener, { within, isLive })`:** the same change stream without creating an agent, for activity logs and analytics. `within` limits it to one part of the page, and `isLive` hears every step of a drag instead.
  - **`elementOf(ref)`:** the element of a component by the ref a change or a snapshot gives it.
  - A definition's `<key>Commit` event with details (Slider's `valueCommit`, Splitter's `layoutCommit`) now reports the commit of `key` to the bridge.

- [#241](https://github.com/tenphi/uniaria/pull/241) [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11) Thanks [@tenphi](https://github.com/tenphi)! - Interactions that ask for a change now refuse it only when it is cancelled. `onReorder`, `onTransfer`, `onTreeReorder` (`createReorder`, `createTransfer`, `createTreeReorder`), `onMove` (`createMove`), `onResize` (`createResize`), `onSpansChange` (`createSpans`), `onViewChange` (`createViewport`), `onChange` (`createArea`, `createCellRange`) and `onConnect` (`createConnect`) get full `ChangeDetails` and return nothing.
  
  - **Refusing:** call `change.cancel()` in the callback, or pass `change` on to a bindable's `set()`, whose owner can cancel the details it gets.
  - **Controlled values:** a value that arrives with the next render is no longer taken for a refusal. A controlled reorder used to snap back and announce a cancel; it now drops and announces the drop.
  - **Breaking:** returning `false` no longer refuses. Call `change.cancel()` instead.
  - `createArea` commits a drag on a controlled value with the reason `drag`, and commits typed input once the controlled value arrives.

- [#233](https://github.com/tenphi/uniaria/pull/233) [`48283c8`](https://github.com/tenphi/uniaria/commit/48283c84e326421818fbed7307c6563b1d1ab2f0) Thanks [@tenphi](https://github.com/tenphi)! - Add `createVirtualizer` to `@uniaria/core/dom`: render only the rows of any long list in and near the view (a log, a table's rows, a horizontal strip), with exact or measured sizes, kept rows, `scrollTo(key, { align })`, a scroll margin for a sticky header and `onEnd` for loading more. Listbox, Select and Combobox virtualize through it. The `Virtualizer` engine interface gains an optional `scrollMargin` and an `align` argument to `scrollTo`.

### Patch Changes

- [#236](https://github.com/tenphi/uniaria/pull/236) [`3289f99`](https://github.com/tenphi/uniaria/commit/3289f9904f54d2ded294a9d8d6c7e9e03c8dbc7d) Thanks [@tenphi](https://github.com/tenphi)! - Fix four bugs in the direct-manipulation interactions:
  
  - `createSpans` and `createConnect` follow only the press a drag started from: a second finger, or another pointer, no longer takes over a drag or draws a span.
  - `fitSpan` keeps a slid span inside its size limits and the range, and moves the kept edge back when the shortest span from it would leave the range. `createSpans`' `update()` puts a span on the grid too.
  - `createViewport` lets a smooth `scrollIntoView()` finish before it turns the scroll into a pan, and with `revealsFocus()` false a focus scroll no longer pans.
  - `createViewport`'s zoom keys announce the zoom asked for, which a controlled view shows a render later.

- [#239](https://github.com/tenphi/uniaria/pull/239) [`fa002c1`](https://github.com/tenphi/uniaria/commit/fa002c1c8a1d66962dde6441ee7c4ad1826cb0b3) Thanks [@tenphi](https://github.com/tenphi)! - Fix direct manipulation in `@uniaria/core/dom` and `@uniaria/core/gesture`:
  
  - A swipe in `createSwipeActions`, and moving or resizing a box in `createResize`, now end a press you passed in (such as `createItemPress`), so the row or box isn't also pressed.
  - `createArea` commits a screen reader's swipe on a controlled value once the value comes back, and keeps tiny steps such as `1e-7` instead of rounding them away.
  - `createResize`'s `draw()` leaves a press that a box or a handle took, so a surface that calls it for every press no longer draws a new box when you drag an existing one. `resizeTo()` keeps `aspect()`.
  - `createMove`'s Alt+arrow nudge stops a whole group at a bound, keeping the gaps between its items.
  - `sectorOf` gives the right wedge for any `start`, including more than a whole turn.

- [#237](https://github.com/tenphi/uniaria/pull/237) [`993aba3`](https://github.com/tenphi/uniaria/commit/993aba38aa71859cacf68ca304d0d6af3aa6646f) Thanks [@tenphi](https://github.com/tenphi)! - Auto scroll in `@uniaria/core/dom` no longer scrolls on past the end of a list when the dragged item follows the pointer without a preview (`translate: var(--drag-x) var(--drag-y)`): a scroller now goes no further than the end it had when the drag began scrolling it. This fixes `createReorder`, `createTreeReorder`, `createMove` and every other drag that scrolls.
  
  `createTreeReorder` no longer moves a row into a collapsed item with the keyboard, where the row disappeared, focus fell to the page and Escape or Enter could no longer reach it. Right next to a collapsed item now does nothing, and Up and Down go past it.
  
  `bindDragPreview`, and the drag previews of `createReorder`, `createTransfer` and `createTreeReorder`, keep other libraries' custom elements in the copy, such as an icon that draws itself in a shadow root, which used to show blank. Only UniAria's own elements become plain ones.
  
  Stopping an instance in the middle of a pointer drag no longer tells screen readers that the item moved back, in `createReorder`, `createTransfer` and `createTreeReorder`.

- [#241](https://github.com/tenphi/uniaria/pull/241) [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11) Thanks [@tenphi](https://github.com/tenphi)! - A second finger or pen no longer takes over a drag. While one pointer drags in `createReorder`, `createTransfer`, `createTreeReorder`, `createMove`, `createResize` or `createSwipeActions`, a second pointer that presses another item used to move or swipe that item instead. The first pointer's item now keeps the drag, and a second finger never taps an open swipe row closed.

- [#241](https://github.com/tenphi/uniaria/pull/241) [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11) Thanks [@tenphi](https://github.com/tenphi)! - `createSwipeActions`: a tap that closes an open row no longer presses the row about 80 ms later. The row's press waited for the click the swipe kept, then clicked by itself; it now ends without pressing, as when a swipe starts.

- [#243](https://github.com/tenphi/uniaria/pull/243) [`a397b6e`](https://github.com/tenphi/uniaria/commit/a397b6e920653c003da10b65ee582befdab136d5) Thanks [@tenphi](https://github.com/tenphi)! - `createVirtualizer` and the `@uniaria/core/virtual` engine fixes:
  
  - `scrollTo` works in a right-to-left horizontal list; the browser clamped the unsigned offset to the start.
  - The scroll offset stays when the engine starts again: an instance stopped and started (React's Activity and Suspense), or a virtualizer set while the list is scrolled.
  - A row growing above the view at the end of the list no longer moves the view: the engine's correction lands once the list's new length is written.
  - Rows rendered before measuring turned on (a virtualizer set later) are measured; switching to an exact `itemSize` drops the measured sizes.
  - Rows stay where they are while the engine holds a correction during an overscroll bounce or an iOS fling.
  - No "ResizeObserver loop" error with a `list` part: only what comes before the list is observed for the scroll margin.
  - `onEnd` counts from the last row in view, without the overscan, as its docs say.
  - The `Virtualizer` interface's `VirtualRows` takes two optional methods, `committed()` and `inView()`.

## 0.14.0

### Minor Changes

- [#226](https://github.com/tenphi/uniaria/pull/226) [`57558f7`](https://github.com/tenphi/uniaria/commit/57558f7934936665d28863415069c7a4e56e5edf) Thanks [@tenphi](https://github.com/tenphi)! - `createArea` in `@uniaria/core/dom` picks a value in two dimensions on a surface, like a color's saturation and brightness: a press moves the thumb under the pointer and a drag follows, the arrows step each axis, and two native range inputs, one per axis, tell screen readers both values, as React Aria's color area does.

- [#221](https://github.com/tenphi/uniaria/pull/221) [`855cecb`](https://github.com/tenphi/uniaria/commit/855cecb736ff748a84af28892fe4503a0f0ff314) Thanks [@tenphi](https://github.com/tenphi)! - Add `createAutoScroll` to `@uniaria/core/dom`: a drag held near a scroller's edge scrolls it, the faster the closer, the innermost scroller first and then the page. `createReorder`, `createMove`, `createLasso` and `createCellRange` use it (their new `autoScroll` option, `false` to turn it off): a reorder keeps its item under a pointer at rest and moves it on to the rows that come into view, a move grows its draft, a lasso grows its rectangle, and a cell range paints to the cells that scroll into view. `scrolledAround()` sums how far the scrollers around an element went.

- [#229](https://github.com/tenphi/uniaria/pull/229) [`9e8cf4f`](https://github.com/tenphi/uniaria/commit/9e8cf4f371f462dfa1f18a021e82cae6f5fccdb0) Thanks [@tenphi](https://github.com/tenphi)! - `createViewport` in `@uniaria/core/dom` pans and zooms a canvas larger than the screen, like a node editor or a whiteboard: one transform on a world part moves every item, the wheel pans and zooms at the pointer with Ctrl or ⌘ (and with a trackpad pinch), a press on empty space pans, two fingers pinch, the middle button or Space held pans from anywhere, `+`, `-` and `0` zoom, keyboard focus pans to the item it reaches, and `toCanvas`, `toScreen`, `rectOf`, `visible`, `fit` and `reveal` convert and frame canvas boxes.

- [#230](https://github.com/tenphi/uniaria/pull/230) [`000ef23`](https://github.com/tenphi/uniaria/commit/000ef232dd129212ecaa92d9588e7b27ff228778) Thanks [@tenphi](https://github.com/tenphi)! - `createConnect` in `@uniaria/core/dom` draws connections from one port to another, like wiring nodes in an editor: a pointer drags a loose line out of a port that snaps onto the nearest port that can take it and connects on release, the keyboard starts at a port from a key on the focused node and arrows through the ports that can take it, Enter connects, every step is announced, and ports carry `data-connect` (`source`, `target`, `candidate`) while a connection is drawn.

- [#222](https://github.com/tenphi/uniaria/pull/222) [`adf5152`](https://github.com/tenphi/uniaria/commit/adf5152bd2a8208a9e2ae85ff2b7942d4bc9c994) Thanks [@tenphi](https://github.com/tenphi)! - Add `bindDragPreview` to `@uniaria/core/dom`: a copy of a dragged element that follows the pointer above the page, in the top layer, with `data-drag-preview`. `createReorder` takes `hasPreview()` to drag that copy while the item itself shows where it would drop, so a list that scrolls neither clips it nor grows under it; a group's copy gets `data-drag-count` and `--drag-count`. UniAria elements inside the copy become plain elements, so a copy never joins a group or a form.

- [#220](https://github.com/tenphi/uniaria/pull/220) [`dedef84`](https://github.com/tenphi/uniaria/commit/dedef8455be43f55a4157e1fe3d5803dc53d6251) Thanks [@tenphi](https://github.com/tenphi)! - New `@uniaria/core/gesture` entry ([#123](https://github.com/tenphi/uniaria/issues/123)): `createVelocityTracker`, `projectDistance`, `solveSpring`, `rubberBand` and `sectorOf`, the math that turns a drag into a throw, a spring, a stretch past an edge or a direction, as UI SDK's `/gesture`. A spring's `isSettled(time)` says when to stop the frames, and invalid arguments throw instead of returning `NaN`.

- [#227](https://github.com/tenphi/uniaria/pull/227) [`7efdcf2`](https://github.com/tenphi/uniaria/commit/7efdcf2ab04755a2d61aad9ffee1fcef28452ba2) Thanks [@tenphi](https://github.com/tenphi)! - `createResize` in `@uniaria/core/dom` resizes boxes by handles on their edges and corners and moves them by dragging, like a crop on an image or a widget on a dashboard: a drag changes a draft box written straight to the element as `--resize-*` custom properties, the drop asks for the boxes once, the arrows on a focused handle move its edges, handles are sliders for screen readers, and `draw()` pulls a new box out of a press on empty space. `resizeBox` is its math on its own.

- [#228](https://github.com/tenphi/uniaria/pull/228) [`a809d0f`](https://github.com/tenphi/uniaria/commit/a809d0f1a03fbbc8819155fc003b6c08c71d9eea) Thanks [@tenphi](https://github.com/tenphi)! - `createSpans` in `@uniaria/core/dom` draws, moves and resizes spans on tracks, like events in a week calendar's days or bars in a Gantt chart's rows: a drag changes a draft the definition renders and the drop asks for the spans once, the arrows on a focused span move it along its track or to the next one, Delete removes it, and every span carries `--span-*` custom properties that place it and its lane beside the spans it overlaps. `@uniaria/core/collections` adds the span math on its own: `spanValueOnGrid`, `fitSpan`, `isSpanFree` and `stackSpans`.

- [#223](https://github.com/tenphi/uniaria/pull/223) [`bdb654e`](https://github.com/tenphi/uniaria/commit/bdb654edd2a1ee4fbd6ff081f3b0eb8bcdeaa0b6) Thanks [@tenphi](https://github.com/tenphi)! - New `createSwipeActions` in `@uniaria/core/dom` ([#123](https://github.com/tenphi/uniaria/issues/123)): buttons behind a list's rows that a swipe shows, or a long swipe runs, as mail apps have, after UI SDK's. The row's content follows the pointer through `--swipe-x` without renders; a release past half the actions or a flick opens them; Left and Right open them from the keyboard and Escape closes them; a closed side is `inert`.

- [#224](https://github.com/tenphi/uniaria/pull/224) [`ee5cf06`](https://github.com/tenphi/uniaria/commit/ee5cf067b064abb9922e596562294fe4c4894783) Thanks [@tenphi](https://github.com/tenphi)! - Add `createTransfer` to `@uniaria/core/dom`: moving items between lists, like cards across a board's columns, with the keyboard or by dragging them. The arrows along a list move an item in it and the arrows across move it to the next list that takes it (`accepts`); a pointer drag floats a copy of the item to the list under the pointer; and the drop asks for every list once through `onTransfer(lists, change, move)`. `listProps()` marks the list the item is in with `data-drop-target`.

- [#225](https://github.com/tenphi/uniaria/pull/225) [`5fabd62`](https://github.com/tenphi/uniaria/commit/5fabd628f4d7b58d7f8731c5ec70e7ee4a684889) Thanks [@tenphi](https://github.com/tenphi)! - `createTreeReorder` in `@uniaria/core/dom` reorders and nests a tree's rows with the keyboard or by dragging: Up and Down between the rows on screen, Left and Right out and in a level, a level per `indent()` sideways for a pointer. An item moves with the rows under it, never adopts the rows below, and goes only where `maxLevel()` and `accepts(key, parent)` allow. `@uniaria/core/collections` adds the math under it: `moveTreeRows`, `placeTreeRows`, `treeLevelRange`, `treeRowPlace` and `subtreeEnd`.

## 0.13.0

### Minor Changes

- [#212](https://github.com/tenphi/uniaria/pull/212) [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398) Thanks [@tenphi](https://github.com/tenphi)! - New Splitter component (`@uniaria/core/splitter`, `useSplitter` in `@uniaria/react/splitter` and `@uniaria/vue/splitter`, `<uni-splitter>` in `@uniaria/elements/splitter`, and its default look in `@uniaria/styles`): two or more panels side by side or stacked, with a focusable separator between each pair that resizes them by dragging or with the arrow keys, after the WAI-ARIA window splitter. Sizes are percent, `px` or `rem`; a panel can keep its pixels when the space changes, and collapse by a drag, Enter, a double-click or the `collapse(key)` and `expand(key)` actions. `layoutCommit` reports the layout to save. An event can now carry change details (`event({ hasDetails: true })`), and an element reads more item fields from its markup (`adopt.items.fields`).

### Patch Changes

- [#216](https://github.com/tenphi/uniaria/pull/216) [`2fde052`](https://github.com/tenphi/uniaria/commit/2fde0521ce50fa16e6966a38bc4e5b1897034e5f) Thanks [@tenphi](https://github.com/tenphi)! - `createAsyncOptions` no longer mixes two texts' pages ([#213](https://github.com/tenphi/uniaria/issues/213)). `hasMore` turns false as soon as the text changes and stays false until that text's first page loads, so `loadMore()` after a `cancel()` before the debounce fired no longer asks for the new text's next page and appends it to the old text's items.

- [#215](https://github.com/tenphi/uniaria/pull/215) [`45a9794`](https://github.com/tenphi/uniaria/commit/45a979437ceef160f9d3da1dc54bb05757eba808) Thanks [@tenphi](https://github.com/tenphi)! - Slider's `valueCommit` now carries its change details, as `valueChange` does: `onValueCommit(value, details)` gets the reason of the change that ended (`drag`, `press`, `step`, `input` or `action`), and the element's `valuecommit` event has `reason` and `source` as properties.

- [#218](https://github.com/tenphi/uniaria/pull/218) [`18f38a5`](https://github.com/tenphi/uniaria/commit/18f38a59f9974e74c4c4c4b439f5335fd6f88ad7) Thanks [@tenphi](https://github.com/tenphi)! - Slider and Splitter commit only a change that took. A controlled `valueCommit` or `layoutCommit` for a change that ends at once (a screen reader's adjustment, Enter, a double-click, a collapse, an action) now waits until the consumer passes the value back, and a change that is cancelled, refused or answered with another value commits nothing. Splitter's `setLayout` takes every panel's size and throws, changing nothing, when a panel is missing or the bounds would change the layout. A panel with a pixel `defaultSize` keeps its share when the space changes before anyone moved it, reported with `resize`. A drag whose release was missed ends before the next press starts.

## 0.12.0

### Minor Changes

- [#206](https://github.com/tenphi/uniaria/pull/206) [`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6) Thanks [@tenphi](https://github.com/tenphi)! - Load options from a server ([#126](https://github.com/tenphi/uniaria/issues/126)). Autocomplete and Combobox take `isLoading` and `loadingDelay` (`loading` and `loading-delay` on the elements): the list is `aria-busy` while loading, `data-loading` appears once a load has lasted `loadingDelay` (1 s), the option count is announced once the load ends, and a Combobox keeps its list open while the matches load. `createAsyncOptions` (`@uniaria/core/async-options`) and `useAsyncOptions` (`@uniaria/react/async-options`, `@uniaria/vue/async-options`) load options for the typed text once typing pauses, latest first, with pages.

- [#203](https://github.com/tenphi/uniaria/pull/203) [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea) Thanks [@tenphi](https://github.com/tenphi)! - Combobox's box around the input and the button is now the `wrapper` part (`data-element="Wrapper"`), as in TextField and NumberField: rename `parts.anchor` to `parts.wrapper` and `data-element="Anchor"` to `data-element="Wrapper"` in your markup and CSS. A press on the wrapper outside the input and the button now focuses the input. Autocomplete gains the same optional `wrapper` part, with its state attributes.

- [#209](https://github.com/tenphi/uniaria/pull/209) [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03) Thanks [@tenphi](https://github.com/tenphi)! - New component: Slider (`@uniaria/core/slider`, `useSlider` in `@uniaria/react/slider` and `@uniaria/vue/slider`, `<uni-slider>` in `@uniaria/elements/slider`, and default styles in `@uniaria/styles/slider`). It picks a number, or a range with a pair, by dragging thumbs along a track. Each thumb holds a native range input that takes focus and the keys, submits the value and lets a phone's screen reader adjust it. UniAria writes `--slider-position` on each thumb and `--slider-start` and `--slider-end` on the root, so a drag renders nothing. `valueChange` reports every change with its reason (`drag`, `press`, `step`, `input`, `reset`, `action`), and `valueCommit` reports once the change is done. It also has read-only, a gap between a range's thumbs, Escape to undo a drag, and an agent bridge `slider` with `setValue`.

### Patch Changes

- [#207](https://github.com/tenphi/uniaria/pull/207) [`3225147`](https://github.com/tenphi/uniaria/commit/322514792f50d34ec0934cae8e5e4e746b7cbd7a) Thanks [@tenphi](https://github.com/tenphi)! - `stageChanges()`: `accept()` called while `revert()` waits on `allow` no longer stops the listening that keeps a person's later edit ([#205](https://github.com/tenphi/uniaria/issues/205)). The first decision wins: once `revert()` began, `accept()` does nothing.

## 0.11.0

### Minor Changes

- [#197](https://github.com/tenphi/uniaria/pull/197) [`d449b88`](https://github.com/tenphi/uniaria/commit/d449b88152a1bb141e0930d2920c01c01015a1d3) Thanks [@tenphi](https://github.com/tenphi)! - `stageChanges`: `revert()` no longer overwrites a field someone edited after staging began. Even an edit typed and deleted back to the staged value counts, and so does one made while the value waits on `allow` to go back. That field keeps the edit and is reported among the changes `revert()` didn't put back. The new `staged.accept()` keeps the values and stops listening for those edits.

### Patch Changes

- [#196](https://github.com/tenphi/uniaria/pull/196) [`1f6ef71`](https://github.com/tenphi/uniaria/commit/1f6ef71caf91d01f53264532da3ed4ed3b93581a) Thanks [@tenphi](https://github.com/tenphi)! - `createPanel`: a fragment link or a find-in-page match inside closed findable panels nested in each other now opens every one of them. After the browser's own `beforematch`, a panel leaves `hidden="until-found"` for the browser to remove, since the browser goes on to the next panel out only if the attribute is still there.

- [#198](https://github.com/tenphi/uniaria/pull/198) [`663c0ba`](https://github.com/tenphi/uniaria/commit/663c0ba3cb633c6b423ecea852f576248028053e) Thanks [@tenphi](https://github.com/tenphi)! - Select: after a submit blocked by a required select with no value, Firefox's validation message no longer stays over the page, taking the presses under it until a click. Focus now moves to the trigger a task after the browser's report, so the message closes as the hidden `<select>` loses focus. Focus that the page moved elsewhere meanwhile stays where it went.

## 0.10.0

### Minor Changes

- [#188](https://github.com/tenphi/uniaria/pull/188) [`644f44f`](https://github.com/tenphi/uniaria/commit/644f44ff7cec8833b1bbbdac6739639a8805b241) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete's and Combobox's public state has `isFiltered`, whether the filter narrows the options now, and `query`, the trimmed text it matches, or `''` while it shows every option (after `showAll()`, with `filter: false`, or in a combo box after a choice). Highlight matched text from `query`, and the marks go away whenever the filter does.

- [#190](https://github.com/tenphi/uniaria/pull/190) [`53c34c6`](https://github.com/tenphi/uniaria/commit/53c34c6b94b54f9a98573085f0dff9029b36de00) Thanks [@tenphi](https://github.com/tenphi)! - NumberInput (`@uniaria/core/number-input`, `useNumberInput` in `@uniaria/react/number-input` and `@uniaria/vue/number-input`): NumberField without Field. The box, the input and its two buttons, with every bit of NumberField's number behavior and no label, description, error or form value. Use it inside a design system's own field layout, with `labelledBy` naming the layout's label, or compose it in a definition of your own. NumberField is now Field and NumberInput, with no change to its API or behavior.

## 0.9.0

### Minor Changes

- [#178](https://github.com/tenphi/uniaria/pull/178) [`134a77a`](https://github.com/tenphi/uniaria/commit/134a77a7b19d8af1e3d87f23e562df857a380d07) Thanks [@tenphi](https://github.com/tenphi)! - `createPress` holds from keys on request, for a hold-to-confirm button: add `keyboard` to `longPressPointerTypes` and holding Space or Enter long presses (never on a link or a submit button). After the long press, the key's repeats and keyup do nothing, and focus leaving gives the hold up. New `isHolding()` and `isHeld()` readers give a hold its state attributes (`data-holding`, `data-held`).

- [#180](https://github.com/tenphi/uniaria/pull/180) [`6a87538`](https://github.com/tenphi/uniaria/commit/6a8753800baaba903ec40ffddb44bdaa88514ba5) Thanks [@tenphi](https://github.com/tenphi)! - `matchRanges()` and `matchSegments()` trim the query first, as Autocomplete filters with it, so a space typed after a word keeps its match. `{ shouldMatchFirstOnly: true }` finds only the first match; every match is still the default.

- [#179](https://github.com/tenphi/uniaria/pull/179) [`2acda64`](https://github.com/tenphi/uniaria/commit/2acda64f18d5464c69fc6195a593a07747893e4d) Thanks [@tenphi](https://github.com/tenphi)! - Tree checkboxes take `{ strategy, checkable }`: `checkable(key)` marks a node whose checkbox can't change apart from a disabled row. A node that can't change is looked through, as in Cube UI Kit: checking its parent still checks the rows under it, a row under a disabled branch can be checked on its own, and a branch is checked when every leaf under it that can change is. `trunk` lists a checked leaf that can't change beside its folder. A plain strategy string still works.

## 0.8.0

### Minor Changes

- [#171](https://github.com/tenphi/uniaria/pull/171) [`207d259`](https://github.com/tenphi/uniaria/commit/207d2592eff47a1d91a99d69a7d5d2276ebe74b6) Thanks [@tenphi](https://github.com/tenphi)! - `createContextMenu` and `createItemContextMenu` in `@uniaria/core/dom`: one callback for every way a person asks for a context menu, after React Aria's `useContextMenu`. They cover a right click, Control+click, Shift+F10, the Menu key, Android's long press and VoiceOver, plus Control+Enter on a Mac and a long touch on iOS, where browsers send no `contextmenu`. The click after an iOS hold is consumed: `createPress` and `createItemPress` don't press, and `isConsumedClick(event)` lets your own click handler skip it.

- [#175](https://github.com/tenphi/uniaria/pull/175) [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6) Thanks [@tenphi](https://github.com/tenphi)! - Add `createMove` to `@uniaria/core/dom`: items the user moves in two dimensions, like cards on a board or nodes on a canvas, by dragging them or with Alt and the arrows. A drag moves a draft offset written straight to the elements as `--move-x` and `--move-y`, and the drop asks for every new position once, on a grid and inside bounds, with snapping, groups and a zoom scale.

- [#169](https://github.com/tenphi/uniaria/pull/169) [`0aef22a`](https://github.com/tenphi/uniaria/commit/0aef22a73631dd9d96f7794f5d37756eaaa62945) Thanks [@tenphi](https://github.com/tenphi)! - A custom Autocomplete or Combobox `filter` gets a fourth argument, `{ collator, locale }`: the collator and language the default filter uses, so it can match by the same rules (React Aria's `useFilter`). `startsWith()` and `endsWith()` join `contains()` in `@uniaria/core/collections`, and `searchCollator(locale, options)` takes `Intl.Collator` options, such as `{ sensitivity: 'accent' }`.

- [#170](https://github.com/tenphi/uniaria/pull/170) [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete and Combobox filter by name and by keywords, and mark what matched:
  
  - `filter: 'startsWith'` keeps the options whose text starts with the typed text; `'contains'` is the default. The element's `filter` attribute takes the name.
  - `getKeywords(item)` gives each option more words the built-in filters match.
  - An `optionText` item part with `data-matched` when the option's own text matched, for marking matches with `matchSegments()` without rendering the list again. It has none while the filter shows every option.

- [#173](https://github.com/tenphi/uniaria/pull/173) [`68beef8`](https://github.com/tenphi/uniaria/commit/68beef893148cb19f02d5efd7f8b04d12f3ecd6b) Thanks [@tenphi](https://github.com/tenphi)! - New entry `@uniaria/core/history`: `createHistory(agent)` records every change on the page, a person's or an agent's, steps back through them with `seek()` and undoes only what one source did with `undoSource('agent')`; `stageChanges()` tries values on the page and takes them back; `describeEntry()` says a change in words; and `createUndoStack()` keeps the history of any state for components you write. Values go back through the agent bridge, so `allow` is asked and a private field's value is never put back.

- [#166](https://github.com/tenphi/uniaria/pull/166) [`93d0882`](https://github.com/tenphi/uniaria/commit/93d0882d528c89b359523606b96b0c1c7ac1a193) Thanks [@tenphi](https://github.com/tenphi)! - `createPress` takes `longPressDescription()`, text that tells assistive technology a long press is there ("Long press for more options"), as React Aria's `accessibilityDescription`. It goes in a hidden element that the new `descriptionId()` names for the part's `aria-describedby` while long press is enabled, and is left off while the user is on a keyboard. The new `createDescription(ctx, { part, text, isHiddenFromKeyboard })` in `@uniaria/core/dom` gives any part such a description: one shared element per text, in the body or the part's shadow root, removed with the last part that uses it.

- [#174](https://github.com/tenphi/uniaria/pull/174) [`40ddee6`](https://github.com/tenphi/uniaria/commit/40ddee6d7720be1aa64e15460d0615a285cdcfee) Thanks [@tenphi](https://github.com/tenphi)! - Add mobile viewport helpers to `@uniaria/core/dom`: `trackViewport()` writes the on-screen keyboard's inset and the visual viewport as CSS variables, `avoidKeyboard()` lifts an element above the keyboard, `isSmallTouchScreen()` says whether the screen is a phone's, and `inputHints()` gives a kind of field its mobile keys, Return key, autofill and corrections.

- [#167](https://github.com/tenphi/uniaria/pull/167) [`12b1b0d`](https://github.com/tenphi/uniaria/commit/12b1b0dea109419f2499a9e18332d67602b699e6) Thanks [@tenphi](https://github.com/tenphi)! - `createRovingFocus` takes `allowsPageKeys()`: Page Up and Page Down move focus by the visible height of the root, as in React Aria's lists, or to the first or last item when the root doesn't scroll. A `move` that leaves them alone, such as `treeKeyAction`, gets them too, so a tree pages through its visible rows. `treeKeyAction` takes `shouldToggleOnEnter`, so Enter opens and closes a branch in a tree whose rows have no action of their own.

- [#172](https://github.com/tenphi/uniaria/pull/172) [`fb9432e`](https://github.com/tenphi/uniaria/commit/fb9432eb09d5973e38355d0228e0029ae6a3a7ec) Thanks [@tenphi](https://github.com/tenphi)! - `createRovingFocus` takes `hasItemControls()` for items that hold controls of their own, such as a row's buttons: Left and Right move focus through them, Tab and Shift+Tab leave the composite past them, and focus the keyboard brings in onto one lands on the tab stop, as in React Aria's grid list.

### Patch Changes

- [#175](https://github.com/tenphi/uniaria/pull/175) [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6) Thanks [@tenphi](https://github.com/tenphi)! - `createReorder` no longer leaves an item marked as picked up when its instance stops in the middle of a move and starts again, as Vue's `<KeepAlive>` does.

## 0.7.0

### Minor Changes

- [#162](https://github.com/tenphi/uniaria/pull/162) [`2be212a`](https://github.com/tenphi/uniaria/commit/2be212a61ccaa64b96c11d9b24f3c24187fe2b18) Thanks [@tenphi](https://github.com/tenphi)! - Add `createCellRange` to `@uniaria/core/dom`, for selecting a rectangle of cells in a grid, as a spreadsheet does. Shift with the arrows, Home and End grows the range from the active cell, with Ctrl or Command to the edge; Shift+Space takes rows, Ctrl+Space columns, Ctrl+A every cell, and Escape drops it. A mouse or pen drag paints a range, and Shift with a press stretches it. Cells get `aria-selected`, `data-selected` and `data-range-edge`, ranges the keyboard changes are announced, and `text()` reads the range as spreadsheets copy it.

- [#160](https://github.com/tenphi/uniaria/pull/160) [`e137890`](https://github.com/tenphi/uniaria/commit/e137890a67efbab2630c8fe52c67bec30c259c0d) Thanks [@tenphi](https://github.com/tenphi)! - Add `createReorder` to `@uniaria/core/dom`, for lists, rows and grids whose items the user puts in a new order. Enter or Space picks the focused item up, the arrows, Home and End move it, Enter or Space drops it, and Escape, Tab or focus leaving put it back. A mouse or pen drags an item, and touch drags from a handle; the dragged item gets `--drag-x` and `--drag-y` to follow the pointer. Each step is announced, groups move as one block, focus stays on the moved item, and the new order is asked for once, at the drop, with the new change reason `drag`. `allowsAltArrows` adds Alt with an arrow to move an item at once. `createDrag` takes an `element()` in place of `part`, for an element that changes, like the item a press landed on.

- [#164](https://github.com/tenphi/uniaria/pull/164) [`a99e6b7`](https://github.com/tenphi/uniaria/commit/a99e6b7dfe10381cf3030f37543194556ea50ad8) Thanks [@tenphi](https://github.com/tenphi)! - Dialog has a new `openForResult()` action: it opens the dialog as `open()` does and returns a promise that settles when the dialog closes, with its `reason` and `returnValue`, so code can `await` a confirmation. `close(returnValue)` takes the value the promise settles with, which also becomes the native dialog's `returnValue`. The reason is the user's (`escape`, `outside`, `close`, `submit`, `browser`), `action` for `close()`, `refused` when `onOpenChange` cancelled the open, or `unmount`.

- [#152](https://github.com/tenphi/uniaria/pull/152) [`def7292`](https://github.com/tenphi/uniaria/commit/def7292ade85dbde8ea31c92f3f71ae4d2315352) Thanks [@tenphi](https://github.com/tenphi)! - Add `createDrag` to `@uniaria/core/dom`, for a part that follows the pointer until it lifts and moves a step per arrow key (splitters, column resizers, thumbs), and the reordering math `moveKeys`, `dropIndex` and `gridDropIndex` to `@uniaria/core/collections`.

- [#144](https://github.com/tenphi/uniaria/pull/144) [`b0dc9e7`](https://github.com/tenphi/uniaria/commit/b0dc9e732306a21993be9101b088091aac68b9f5) Thanks [@tenphi](https://github.com/tenphi)! - `createPanel` in `@uniaria/core/dom`, for a panel that opens and closes in place, such as a disclosure's or an accordion's. With `isFindable`, a closed panel is `hidden="until-found"` where the browser supports it, so find in page reaches its text and a match opens it through `onReveal`; elsewhere it is plain `hidden`. `--panel-height` and `--panel-width` hold its measured size while it opens or closes, `auto` once open and `0px` while closed, so CSS can animate the height. `supportsHiddenUntilFound(view)` is exported too.

- [#139](https://github.com/tenphi/uniaria/pull/139) [`26cb514`](https://github.com/tenphi/uniaria/commit/26cb5146d50651ed0ac63c5a32cd2e953be437bd) Thanks [@tenphi](https://github.com/tenphi)! - Roving focus keeps focus when the focused item goes: it moves to the next item, else the previous one, instead of falling to the page. `createRovingFocus` also takes `isFocusableWhenDisabled()`, which keeps disabled items in the arrow order, `move(key, event)` for a grid or any other layout, and `fallback(lost)`. The same recovery is public as `createFocusRecovery` in `@uniaria/core/dom`.

- [#142](https://github.com/tenphi/uniaria/pull/142) [`e750895`](https://github.com/tenphi/uniaria/commit/e7508959a245d74dfe579f4329f7ec4e611b87f4) Thanks [@tenphi](https://github.com/tenphi)! - Grid and spatial focus, as `move` functions for `createRovingFocus`. `gridMove()` in `@uniaria/core/collections` moves by row and column as the WAI-ARIA grid pattern describes: the arrows, Home and End within a row, Ctrl or Meta with them to the grid's corners, Page Up and Page Down by `pageRows`, skipping disabled cells and swapping Left and Right right to left. `spatialMove()` in `@uniaria/core/dom` moves to the nearest item on screen, for rows that wrap at different widths, on `nearestInDirection()` from `@uniaria/core/collections`.

- [#153](https://github.com/tenphi/uniaria/pull/153) [`7d071bf`](https://github.com/tenphi/uniaria/commit/7d071bf31cada8694becdbe29b73a6a4c47b9b1f) Thanks [@tenphi](https://github.com/tenphi)! - Add `createInlineEdit` to `@uniaria/core/dom`, for a value edited where it shows (a title, a file's name in a list, a table's cell): Enter, F2 or a double click starts it, Enter or leaving saves, Escape puts the text back, and focus comes back to where editing started.

- [#154](https://github.com/tenphi/uniaria/pull/154) [`8128648`](https://github.com/tenphi/uniaria/commit/8128648602fc9d00e78ba0f1115da9a4a44d436d) Thanks [@tenphi](https://github.com/tenphi)! - Add `createLasso` to `@uniaria/core/dom`, for selecting items by drawing a rectangle on empty space, and the cell range helpers `cellRange`, `cellRangeChanges`, `cellsToText` and `textToCells` to `@uniaria/core/collections`. `createDrag` takes `shouldStart` and `pointerTypes`.

- [#165](https://github.com/tenphi/uniaria/pull/165) [`1dfe4bb`](https://github.com/tenphi/uniaria/commit/1dfe4bbc14221d6bcbc3d2a47cabaabd0eb9fc6f) Thanks [@tenphi](https://github.com/tenphi)! - Shift and Ctrl (Alt on Apple devices) with an arrow, Home or End now move focus as the plain key does in `createRovingFocus`, `gridMove`, `treeKeyAction` and `spatialMove`, as in React Aria's collections, so a list or grid that selects can extend its selection or move focus alone. `onMove(key, event, intent)` gets `{ isExtending, isFocusOnly }`, and the new `navigationIntent()` (collections) and `navigationIntentOf(event)` (dom) read it from any key event. Combinations the page keeps stay untouched: Alt off Apple devices (Back and Forward), Meta with an arrow, and Ctrl with an arrow on a Mac. `gridMove` and `treeKeyAction` take an `isApple` option. Roving focus also leaves keys typed in a text field, inside an item or as one, to the field: its arrows move the caret, Shift selects text and letters type.

- [#141](https://github.com/tenphi/uniaria/pull/141) [`a22464f`](https://github.com/tenphi/uniaria/commit/a22464ffcf9b5408512c125ef4d1ba2550ca521f) Thanks [@tenphi](https://github.com/tenphi)! - `createPress` takes `onLongPress` and `longPressDelay`: a mouse, pen or touch press held for 500 ms ends without `press`, its click is prevented, a touch opens no context menu, and the target takes focus. `onLongPressStart` and `onLongPressEnd` bracket the wait, and `longPressPointerTypes` narrows the pointers, such as to touch only. `createRepeatPress` makes NumberField's press and hold public for any button that repeats while held, such as a carousel's arrows: a step at once, then every 60 ms after 400 ms (600 ms on touch).

- [#159](https://github.com/tenphi/uniaria/pull/159) [`e73d192`](https://github.com/tenphi/uniaria/commit/e73d1929e56ec5bae1a47d2b2c94b719db84dc47) Thanks [@tenphi](https://github.com/tenphi)! - `createRepeatPress` passes `onStep` the step's number in the hold, from 1, so a long hold can take bigger steps.

- [#156](https://github.com/tenphi/uniaria/pull/156) [`68ee6f7`](https://github.com/tenphi/uniaria/commit/68ee6f7aaf501a0d238e58ec9aa9b7ea32a13816) Thanks [@tenphi](https://github.com/tenphi)! - `createRovingFocus` focuses an item that renders later, such as a virtualized row or next month's day. `focus(key)` on an item with no element remembers it, and so does a `move` to a key the collection lacks, which still reaches `onMove`. The item takes focus once its element attaches, unless focus went elsewhere meanwhile, for up to `PENDING_MS`. When the item focused last goes while focus is elsewhere, the tab stop moves to its neighbour, not to the first item. Focus recovery prefers an enabled item when disabled ones can take focus.

- [#157](https://github.com/tenphi/uniaria/pull/157) [`e5f72a1`](https://github.com/tenphi/uniaria/commit/e5f72a12a5ba2415428f87005275175489b35341) Thanks [@tenphi](https://github.com/tenphi)! - `createRovingFocus` gains `rootProps()` and an opt-in `allowsTypeahead()`. `rootProps()` gives the root `tabindex="-1"`, or `"0"` while no item can take focus, and sends focus on the root itself on to the tab stop; focus recovery falls back to the root when no item is left. With `allowsTypeahead()`, typing moves focus to the next item whose text starts with what was typed, and `isSearching(timeStamp)` says whether a query is in progress, so Space types a space.

- [#158](https://github.com/tenphi/uniaria/pull/158) [`b5cb562`](https://github.com/tenphi/uniaria/commit/b5cb562eb9c5923bf09abbb6584f08f82a6f0c9e) Thanks [@tenphi](https://github.com/tenphi)! - Shortcut helpers in `@uniaria/core/dom` gain `shortcutLabel()`, what a screen reader should say for a shortcut ("Shift Command Z", with translatable key names), and `isTextEntry()`. `matchesShortcut` takes `allowsInTextField: 'modifier'`, so a document-level shortcut without Command, Control or Alt doesn't fire while the user types. `formatShortcut` and `shortcutLabel` show every shortcut of several, joined by "or", with `shouldShowAll`. The Plus key is written `plus`, and a shortcut with no key warns in development. Off Apple platforms, `formatShortcut` now writes modifiers in Microsoft's order (Win, Ctrl, Alt, Shift) and `meta` as "Win".

- [#151](https://github.com/tenphi/uniaria/pull/151) [`309ce63`](https://github.com/tenphi/uniaria/commit/309ce6321d2708aad4cf4aa26dfc305253dce9a2) Thanks [@tenphi](https://github.com/tenphi)! - `createStickToBottom` in `@uniaria/core/dom` keeps a chat transcript or a log at its end while the reader is there, lets go when they scroll up, reports `hasUnseen` for a "Jump to latest" button, and keeps the rows in view still when content is added above, in every browser.

- [#140](https://github.com/tenphi/uniaria/pull/140) [`95c16fd`](https://github.com/tenphi/uniaria/commit/95c16fd8a4f98b6d4e38fac66fda53196b410f54) Thanks [@tenphi](https://github.com/tenphi)! - Text matching and locale helpers are public. `@uniaria/core/collections` exports `searchCollator(locale)`, `contains()` (Autocomplete's default filter), `matchRanges()` and `matchSegments()`, which find the matches the filter keeps, for highlighting them, and `canonicalLocale(tag)`. `@uniaria/core/dom` exports `localeOf(element)` and `isRtl(element)`, which read an element's language and reading direction the way the components do.

- [#143](https://github.com/tenphi/uniaria/pull/143) [`06d52c2`](https://github.com/tenphi/uniaria/commit/06d52c2ea16d52852586bcf62030fe0a5bf1fbdf) Thanks [@tenphi](https://github.com/tenphi)! - Tree collections in `@uniaria/core/collections`. `createTreeCollection()` reads items with children at any depth (each node's parent, level and place among its siblings), and `visible(expandedKeys)` flattens the open branches into a list collection, so roving focus, selection, typeahead and virtualization work on a tree. `treeKeyAction()` is the WAI-ARIA tree view's keys, as a `move` for `createRovingFocus`. `treeCheckStates()` and `toggleTreeChecked()` are checkboxes that cascade, with a mixed state, under the `leaf`, `trunk`, `branch` or `independent` strategy. A branch whose `getChildren()` returns an empty array is one whose children load later.

### Patch Changes

- [#149](https://github.com/tenphi/uniaria/pull/149) [`9223813`](https://github.com/tenphi/uniaria/commit/9223813480e16aa91bd08fdad30c2904e598ab6f) Thanks [@tenphi](https://github.com/tenphi)! - Grid, tree and focus fixes from the React Aria review:
  
  - `createRovingFocus` scrolls the item it focuses just into view instead of letting Chromium center it, and ignores keys an IME composition owns.
  - A focus recovery `fallback` that returns `undefined` keeps the usual rule, so a tree can send focus to the branch that closed around the focused row.
  - `treeKeyAction` takes `isFocusableWhenDisabled`, and `*` leaves disabled branches closed without it.
  - `toggleTreeChecked` keeps keys the tree doesn't hold, such as rows under a branch whose children aren't loaded.
  - `gridMove` takes `shouldWrapRows`, so Left and Right go on to the next row, as a calendar's days do.

- [#147](https://github.com/tenphi/uniaria/pull/147) [`e7da79f`](https://github.com/tenphi/uniaria/commit/e7da79fad1152c12bec95a905f8924038a961826) Thanks [@tenphi](https://github.com/tenphi)! - Text matching and language fixes, checked against React Aria:
  
  - Listbox's and Select's typeahead match in the page's language, as Autocomplete filters, and compare text in Unicode NFC form.
  - NumberField and Autocomplete follow a `lang` change, or the browser's language changing, without a reload. `watchLanguage(document, callback)` in `@uniaria/core/dom` does it for your own code.
  - `localeOf()` takes a shadow root's language from its host.
  - `canonicalLocale()` reads POSIX locales (`en_US`, `de_DE.UTF-8@euro`, `en-US@posix`).
  - A match from `matchRanges()` and `matchSegments()` takes the combining marks after it, so a highlight never splits a letter from its accent or vowel sign.
  - Autocomplete filters in `en-US` on the server, as NumberField formats.
  - `searchCollator()` returns one collator per language.

- [#148](https://github.com/tenphi/uniaria/pull/148) [`c6e98e5`](https://github.com/tenphi/uniaria/commit/c6e98e5ee5d33fcb59b3196700da64c111d38d2f) Thanks [@tenphi](https://github.com/tenphi)! - Press, hold and shortcut fixes from the React Aria review:
  
  - `createPress` leaves Control+Enter alone on a Mac (the context menu shortcut), gives a long press up after a 10 px move, opens no context menu while a pen is held, keeps text unselectable until the release, and turns off the iOS callout on parts that take a long press.
  - `createRepeatPress` stops when the window loses focus, on Escape, or when a mouse moves with no button down.
  - NumberField keeps a stepper held to its bound enabled until it is released.
  - `matchesShortcut` ignores keys an IME composition owns, and keys held down and repeating unless `allowsRepeat` is set.

## 0.6.0

### Minor Changes

- [#135](https://github.com/tenphi/uniaria/pull/135) [`d8ff7e0`](https://github.com/tenphi/uniaria/commit/d8ff7e0ec651af06b133e66efd5fec2bd1487303) Thanks [@tenphi](https://github.com/tenphi)! - Add keyboard shortcut helpers to `@uniaria/core/dom`: `matchesShortcut(event, 'mod+s')` matches a key press (Command on Apple platforms, Control elsewhere, by physical key where the layout types another letter), `formatShortcut()` shows it ("⌘S", "Ctrl+S") and `ariaKeyshortcuts()` gives its `aria-keyshortcuts` value. Also `isApple(view)`.

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

### Patch Changes

- [#136](https://github.com/tenphi/uniaria/pull/136) [`3800e15`](https://github.com/tenphi/uniaria/commit/3800e15297edfbb3701b82455a3055fd17a6bffd) Thanks [@tenphi](https://github.com/tenphi)! - A change a pointer press sets off, such as a click on a radio, reports `source: 'mouse'` even within 50 ms of a key event. It reported `keyboard`, since a change right after a key was taken for one the key set off, before checking that a pointer was pressed since.

## 0.5.1

### Patch Changes

- [#110](https://github.com/tenphi/uniaria/pull/110) [`1319b80`](https://github.com/tenphi/uniaria/commit/1319b808325c8b5f3d9f6f382a1f165c20d39e9a) Thanks [@tenphi](https://github.com/tenphi)! - The agent bridge reports an empty Select's `placeholder`, as UI SDK's does, so an agent sees what the select asks for.

## 0.5.0

### Minor Changes

- [#101](https://github.com/tenphi/uniaria/pull/101) [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa) Thanks [@tenphi](https://github.com/tenphi)! - The agent bridge reaches what is closed and remembers what left. A definition whose `agent` field says it `reveals` others, like a tab list or a collapsible section, is a closed place: a snapshot ends with a `closed` entry naming them, a step finds a component behind one and opens the way to it first (asking `allow` for each place), a name can carry its place (`"Billing > Auto renew"`), `query({ closed: true })` reads what every closed place holds, and a step that names nothing says what is behind them. A component that left the page, or that a person can't see now, like a field in a dialog that closed, follows in snapshots and `values` with `offPage: true` and the state it had, and takes its ref again when it comes back. `agent.subscribe(listener)` hears every change on the page, a person's or an agent's, with the component's ref, the protocol's key, the value before and after, and the reason and source.

- [#99](https://github.com/tenphi/uniaria/pull/99) [`7a3ddc6`](https://github.com/tenphi/uniaria/commit/7a3ddc60077d8f0f9bd1398bbc4e1c2c1c9771b7) Thanks [@tenphi](https://github.com/tenphi)! - Add the agent bridge, `@uniaria/core/agent`: an AI agent reads and operates the UniAria components on a page through their own definitions, in one call per task, in React, Vue and custom elements alike. `createAgent({ allow })` returns `snapshot()`, which lists the components a person can reach with a ref, a kind, a label, their state, items and actions; `act({ steps })`, which runs a whole task's steps (`setValue` by an item's label, `setChecked`, `press` with a button's text, `expect` and more) and stops at the first that fails; and `query()`, which finds components and list items. Its tools, input, output and messages are UI SDK's agent protocol, so an agent written for UI SDK drives a UniAria page unchanged; `agentTools` holds the tools as JSON Schema, and `registerTools()` hands them to the browser's agent through WebMCP where it exists. A page keeps the person in charge with `data-agent-hidden`, `data-agent-secret` and `data-agent-confirm`, and every change a step makes reports `source: 'agent'` in its change details. `defineBehavior()` takes an optional `agent` field that tells the bridge a definition's kind, state and actions; every component declares one. Checkbox and Switch gain an internal `select()`, ToggleButton `select()`, TextInput `setText()`, NumberField `setNumber()` and `step()`, and the lists `setValue()` or `choose()`, the paths a person's input and an agent's steps share.

- [#102](https://github.com/tenphi/uniaria/pull/102) [`5edf994`](https://github.com/tenphi/uniaria/commit/5edf994a2c6c75c919f1667323bd25681e6f57c8) Thanks [@tenphi](https://github.com/tenphi)! - `@uniaria/core` ships a harness for coding agents, through [harnesspm](https://harnesspm.tenphi.me): a short always-on rule on how to use UniAria's components (the named hooks and elements, styling state through its attributes, controlled values, `checkPattern` for components of your own), and the guide, component and API pages of the installed version as Markdown, with an `llms.txt` index. A project that runs `npx -y @harnesspm/cli init` gets them in its `AGENTS.md`, for the version it installs.

- [#104](https://github.com/tenphi/uniaria/pull/104) [`b1cc799`](https://github.com/tenphi/uniaria/commit/b1cc799781673bac97391522d6a7a198d185368e) Thanks [@tenphi](https://github.com/tenphi)! - The harness for coding agents ships a `uniaria-build` skill: a short routing page with two paths, building an interface from UniAria's components and building a component of your own, which both go on to styling, making it agent-ready and testing, plus the rules agents get wrong most (spread every part, never read state to style, controlled values come back through props, overlays stay mounted, items are data, never hand-roll a shipped widget) and a done checklist. Its references are read on demand, and a check keeps every import, entry, docs page, pattern and state attribute they name in step with the code. The always-on rule now points agents to it.

- [#95](https://github.com/tenphi/uniaria/pull/95) [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd) Thanks [@tenphi](https://github.com/tenphi)! - Every change callback gets the change's details as its second argument: `onOpenChange(isOpen, details)`. `details.reason` says what asked for it (`press`, `input`, `option`, `trigger`, `escape`, `outside`, `reset`, `action` and more), `details.source` who (`keyboard`, `mouse`, `touch`, `pen`, `virtual`, `programmatic` or `agent`), `details.event` the DOM event, and `details.cancel()` vetoes it: an uncontrolled value goes back before anything renders, and so does an element the browser had changed. On custom elements, change events are cancelable and carry `reason` and `source`; `preventDefault()` cancels. `Bindable.set(value, change)` takes the change from `changeOf()` in `@uniaria/core/dom` and returns whether the value took.

- [#97](https://github.com/tenphi/uniaria/pull/97) [`a397790`](https://github.com/tenphi/uniaria/commit/a397790c7d9d7dc996f1c7026d897dd5ad33742f) Thanks [@tenphi](https://github.com/tenphi)! - Add public behaviors for building composites of your own: `createSelection()` and `arrowDirection()` in `@uniaria/core/collections`, and `createRovingFocus()` in `@uniaria/core/dom`. `createSelection` is the selection model Listbox runs on (toggle, Shift ranges from an anchor, select-all), `arrowDirection` the arrow-key rule Listbox and RadioGroup share, and `createRovingFocus` one Tab stop with arrows, Home, End and wrapping for a toolbar or a tab list. The custom components guide builds a toolbar on them.

### Patch Changes

- [#101](https://github.com/tenphi/uniaria/pull/101) [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa) Thanks [@tenphi](https://github.com/tenphi)! - Popover no longer warns in development that it opened while a modal dialog was open when it closed again before the check ran, as it does when an agent's press inside it opens a dialog in the same task.

## 0.4.0

No changes in this release.

## 0.3.0

### Minor Changes

- [#19](https://github.com/tenphi/uniaria/pull/19) [`92ded6e`](https://github.com/tenphi/uniaria/commit/92ded6ea5d6fa02a344cb3082f69dcd673a59043) Thanks [@tenphi](https://github.com/tenphi)! - The functions that define and run a component's behavior are named for it:
  `defineComponent` is now `defineBehavior`, `useComponent` is `useBehavior`
  and `useComponentState` is `useBehaviorState`, in React and in Vue. Their
  types follow: `ComponentHandle` is `BehaviorHandle`, `ComponentConfig` is
  `BehaviorConfig`, and Vue's `ComponentProps` is `BehaviorProps`. A definition
  renders nothing, so the old names read like a framework component, and in Vue
  `defineComponent` clashed with Vue's own. Rename the imports; nothing else
  changes.

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - Composition. TextInput (`@uniaria/core/text-input`) is a native input or
  textarea with TextField's value handling and no labelling, for definitions to
  compose; it has no element. Autocomplete (`@uniaria/core/autocomplete`,
  `<uni-autocomplete>`) is a text input that filters a list always shown below
  it and moves a highlight through it while focus stays in the input, with
  `showAll()` to show every option again. TextField and NumberField are now
  built on TextInput, and Combobox on Autocomplete and Popover: their APIs
  don't change, Combobox's `filter` gets the item as a third argument, and a
  press on Combobox's list or scroller outside an option keeps focus in the
  input. `ctx.use()` returns the composed definition's `actions` and passes
  links on with `links`; a composed part with no part to render on is left
  out, with a warning in development, and a composed bindable its composer
  controls leaves the form reset to the composer.

- [#27](https://github.com/tenphi/uniaria/pull/27) [`ed1ba69`](https://github.com/tenphi/uniaria/commit/ed1ba69507ca58eadf7797359b7f14fab1baafa1) Thanks [@tenphi](https://github.com/tenphi)! - Add Form (`@uniaria/core/form`, `<uni-form>` from `@uniaria/elements/form`):
  the behavior of a `<form>`. It holds the values of the fields bound to it by
  `name`, checks them (`isRequired`, the native constraints on a field's
  input, and a field's `validate`, sync or async) on each field's trigger,
  shows each field's first error, focuses the first invalid field after a
  failed submit, and submits through `handleSubmit` or, without one, posts
  natively once the checks pass. Every field binds to it: TextField,
  NumberField, Checkbox, Switch, CheckboxGroup, RadioGroup, Select, Combobox
  and Field around a control of your own.
  
  Fields take the form props (`name`, `form`, `validate`, `validationTrigger`,
  `validationDelay`, `validationMessages`, `dependsOn`, `isEqual`,
  `shouldPreserve`) and an `errorText` part inside their error part, which a
  form fills with the first error. `isInvalid` is now unset by default, so a
  field in a form shows the form's errors; `true` or `false` still wins. Field
  gains a `setValue` action, follows a native control's value, and reports its
  binding in its state.
  
  The runtime adds inherited links (`LinkKey.isInherited`), which resolve
  from the nearest provider across other UniAria hosts; `ctx.link(key,
  select)`, which follows only what `select` picks from the linked instance;
  `null` for no link; and `Bindable.bind()` and `getDefault()`. React's
  `OwnerProvider` and Vue's provides answer inherited links.

- [#16](https://github.com/tenphi/uniaria/pull/16) [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813) Thanks [@tenphi](https://github.com/tenphi)! - Items. Button and ToggleButton take `label` and `description` parts, which
  name and describe the button while rendered, and a `frame` around the button
  with `extras` beside it: your buttons, badges and counts, with the button's
  states, and hover over the frame counted as the button's. Popover's and
  Dialog's triggers and Select's take the same parts, and a popup is placed
  against its trigger's frame. Listbox, Select and Combobox take an
  `optionExtras` item part and an `optionTooltip`: one Tooltip for all their
  options, following hover and focus. Tooltip opens only for cut-off text with
  `shouldOpenOnlyWhenTruncated`, takes `relation: 'none'`, and writes the text it
  shows into a `text` part; Select takes a `tooltip` too. `isTruncated()` in
  `@uniaria/core/dom` tells whether an element cuts its text off.

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - A press focuses a Checkbox, Switch or Radio in every browser: a pointer
  press on the input, or on a `label` that activates it, focuses the input,
  where Safari and Firefox on macOS left focus where it was. Focus from a
  pointer stays not visible, so rings drawn on `data-focus-visible` don't show.
  `createPressFocus` in `@uniaria/core/dom` does the same for a native control
  in your own definition.

### Patch Changes

- [#41](https://github.com/tenphi/uniaria/pull/41) [`45b9d20`](https://github.com/tenphi/uniaria/commit/45b9d20448d0cdb62e7c2af227aa66b57d68cb74) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete, inline: in Safari, a pointer resting over the list no longer highlights the option under it when the page scrolls, as when a key scrolls the highlighted option into view. Safari sends a resting pointer a move after a scroll; only the pointer's real moves highlight now, as in other browsers.

- [#39](https://github.com/tenphi/uniaria/pull/39) [`d77fb10`](https://github.com/tenphi/uniaria/commit/d77fb10774fa40a29b80c565f3c4b6460929d1e9) Thanks [@tenphi](https://github.com/tenphi)! - Definitions type-check in a project that turns on `exactOptionalPropertyTypes`. A definition without an owner or links (Popover, Dialog, Tooltip, Form) can be passed to `defineElement()`, `useBehavior()` and anything else that takes a definition, with no cast. Types only: nothing changes at runtime.

- [#30](https://github.com/tenphi/uniaria/pull/30) [`f87986d`](https://github.com/tenphi/uniaria/commit/f87986d68f23ed0446849efd97c900eee56cfcaa) Thanks [@tenphi](https://github.com/tenphi)! - Field around a `<select multiple>` now shows the value a form or a
  controlled `value` gives it: a reset, the form's `setValue()` or a new
  `value` selects the matching options. Before, only the user's own
  selection reached the form.

- [#24](https://github.com/tenphi/uniaria/pull/24) [`0233f8e`](https://github.com/tenphi/uniaria/commit/0233f8efc7d00202eef736d499f3066948132a91) Thanks [@tenphi](https://github.com/tenphi)! - Select: a form's validation no longer moves focus through every invalid select. Focus goes to a select's trigger only when the browser reports it as the form's first invalid control, and shows there, and `form.checkValidity()` moves none.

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
