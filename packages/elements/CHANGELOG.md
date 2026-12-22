# @uniaria/elements

## 0.20.1

### Patch Changes

- Updated dependencies [[`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4), [`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4)]:
  - @uniaria/core@0.20.1

## 0.20.0

### Patch Changes

- Updated dependencies [[`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d), [`c672ba1`](https://github.com/tenphi/uniaria/commit/c672ba112141f875fb60786d840f7776b49506ae), [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d), [`69f46fc`](https://github.com/tenphi/uniaria/commit/69f46fc8c2de4e5db457e5598bc04a1b5bd0667e), [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d)]:
  - @uniaria/core@0.20.0

## 0.19.1

### Patch Changes

- Updated dependencies [[`150f3ac`](https://github.com/tenphi/uniaria/commit/150f3acfede7faf157dd82c78f6cb79a93abe32d)]:
  - @uniaria/core@0.19.1

## 0.19.0

### Minor Changes

- [#394](https://github.com/tenphi/uniaria/pull/394) [`71d353d`](https://github.com/tenphi/uniaria/commit/71d353d31788a569517522b8131eb58ff64cde3b) Thanks [@tenphi](https://github.com/tenphi)! - Checkbox takes `isParent` (attribute `parent`): in a CheckboxGroup it is the group's "select all" checkbox. It shows checked while every other checkbox it can change is selected, unchecked while none is, and mixed otherwise (the `indeterminate` property, `data-indeterminate` and `isIndeterminate`). A press on an unchecked or mixed parent selects them all and a press on a checked one clears them, in one `valuechange`; disabled and read-only checkboxes keep their state. Its input's `aria-controls` lists the other checkboxes' inputs, and it is never in the group's value or submitted. CheckboxGroup takes `allValues`, every value the parent stands for, for checkboxes not rendered and for server HTML.

- [#388](https://github.com/tenphi/uniaria/pull/388) [`2bdd445`](https://github.com/tenphi/uniaria/commit/2bdd4459cc6915020cf6d73cdc31e2fde495cd16) Thanks [@tenphi](https://github.com/tenphi)! - DisclosureGroup takes `isCollapsible` (attribute `collapsible="false"`): `false` keeps the expanded disclosure of a group that expands one at a time from collapsing. Its trigger gets `aria-disabled="true"`, stays focusable, and ignores presses, Enter, Space, `collapse()` and an agent's `setOpen(false)`; expanding another disclosure replaces it. The group expands none by itself, so pair it with `defaultValue`. `@uniaria/styles` gives that trigger the default cursor.

- [#403](https://github.com/tenphi/uniaria/pull/403) [`e2ee12d`](https://github.com/tenphi/uniaria/commit/e2ee12d74420afa625515a03f07918614a854a40) Thanks [@tenphi](https://github.com/tenphi)! - Add Fieldset: `@uniaria/core/fieldset`, `useFieldset` and `useFieldsetState` in `@uniaria/react/fieldset` and `@uniaria/vue/fieldset`, and `<uni-fieldset>` in `@uniaria/elements/fieldset`. Its root is a native `<fieldset>` that groups fields under its `legend` part, links its `description` part to the group, and disables every field in it with `isDisabled` (attribute `disabled`). Fieldset follows a disabled set around it too, and its `data-disabled` and `isDisabled` state show it.
  
  Every field and control now follows a disabled `<fieldset>` around it, whether Fieldset renders it or not, except inside the set's first `<legend>`, as the browser's rule goes: Field, TextField, NumberField, Select, Combobox, Slider, Checkbox, CheckboxGroup, Switch, RadioGroup and Radio show `data-disabled`, report `isDisabled`, hide their error and ignore input. The browser disables their native controls, so UniAria writes no `disabled` on them for the set, and a field enabled again takes focus and validates at once. Form's `handleSubmit` keeps such a field's value, as it does any disabled field's; a native post leaves its controls out.
  
  `createFieldsetDisabled(ctx, read)` in `@uniaria/core/dom` gives a definition of your own the same reading for the element `read` returns.

- [#373](https://github.com/tenphi/uniaria/pull/373) [`88253af`](https://github.com/tenphi/uniaria/commit/88253af19d75f194dc83d66281b6b4d7f87cfe2d) Thanks [@tenphi](https://github.com/tenphi)! - Fuzzy filtering for Autocomplete and Combobox:
  
  - `filter: 'fuzzy'` (`filter="fuzzy"` on the elements) keeps the options whose text, or a keyword, holds the typed letters in order, so "gp" finds "Git push". It ignores case and accents, as the other filters do. The best matches come first: an exact match, then a match at the start, at a word start, anywhere, and last the letters spread apart. Groups follow their best option. The order shows in the `renderedKeys` and `renderedSections` state, so render the options from them; the arrow keys follow it. While the list shows every option, the items keep your order.
  - `fuzzyScore(text, query, collator)` from `@uniaria/core/collections` scores one text from 0 (no match) to 1 (the same text), for your own ranking.
  - `matchRanges()` and `matchSegments()` take `{ mode: 'fuzzy' }`: they mark the typed text where the text contains it, and the letters it matched otherwise.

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

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Add `isInline` to Popover (`inline` on `<uni-popover>`), for a responsive drawer: a sidebar on wide screens and a modal popover on narrow ones, from one root. While inline, the root is plain content: UniAria writes no `popover`, `role` or ARIA on it, nothing opens it, and every part carries `data-inline`. Turning it on while open closes the popover at once and keeps focus inside; turning it off with focus inside moves focus to the trigger. The public state has `isInline` too.

- [#451](https://github.com/tenphi/uniaria/pull/451) [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc) Thanks [@tenphi](https://github.com/tenphi)! - Popover takes over native popover markup, so a page can ship popovers that work without JavaScript and load UniAria later:
  
  - The root's `popover` is `manual` while UniAria runs, whatever the markup says, and goes back to the markup's value when `<uni-popover>` disconnects. Development builds no longer warn about it.
  - A button whose `popovertarget` names the root acts through the open state instead of toggling the popover behind it: `toggle` opens and closes it (reason `'trigger'`), `show` only opens it, `hide` closes it (reason `'close'`). Controlled, it only reports `openChange`; `isDisabled` keeps it from opening the popover. Focus returns to the button that opened it, and a non-modal popover follows it in the Tab order.
  - A root already open when the element is defined stays open, reports `openChange(true)` and keeps focus where it is.
  - A script's `showPopover()` is asked of the open state; a script's `hidePopover()` closes it with reason `'browser'`, and a controlled popover the consumer keeps open is shown again.
  - React maps `popovertarget` and `popovertargetaction` part attributes to `popoverTarget` and `popoverTargetAction`.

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

- [#453](https://github.com/tenphi/uniaria/pull/453) [`cd8294f`](https://github.com/tenphi/uniaria/commit/cd8294f534f733274ece7053b3786b55911d1736) Thanks [@tenphi](https://github.com/tenphi)! - Production builds drop UniAria's development checks and warnings. A bundler that resolves the `production` condition, as Vite and webpack do in a production build, gets a version of `@uniaria/core`'s development module (`#dev` in its package.json `imports`) whose `isDevelopmentMode` is the literal `false`, so it removes every check behind it and every `warn()` call with its message: 3 to 7% of each entry point, brotlied. Other bundlers keep the checks and skip them at run time, as before. `@uniaria/core/dom` exports `isDevelopmentMode`, the constant to put a costly check of your own behind; `isDevelopment()` stays. A page that loads UniAria's files through an import map maps `#dev` too.

- [#442](https://github.com/tenphi/uniaria/pull/442) [`5cef5cc`](https://github.com/tenphi/uniaria/commit/5cef5cc7d5aea4b49d6665a499dbc55b3fc5539b) Thanks [@tenphi](https://github.com/tenphi)! - The development warnings about part markers no longer report a root's own `data-element`, which names the root in the component around it, or another component's part name inside a part that holds content, such as a `Title` in a tab panel.
- Updated dependencies [[`71d353d`](https://github.com/tenphi/uniaria/commit/71d353d31788a569517522b8131eb58ff64cde3b), [`cd8294f`](https://github.com/tenphi/uniaria/commit/cd8294f534f733274ece7053b3786b55911d1736), [`2bdd445`](https://github.com/tenphi/uniaria/commit/2bdd4459cc6915020cf6d73cdc31e2fde495cd16), [`f3c6797`](https://github.com/tenphi/uniaria/commit/f3c679766cd68a55943da4c676665a207984f9da), [`e2ee12d`](https://github.com/tenphi/uniaria/commit/e2ee12d74420afa625515a03f07918614a854a40), [`89bc110`](https://github.com/tenphi/uniaria/commit/89bc11023b11c4f3fadee7e034560d4b5ef66227), [`88253af`](https://github.com/tenphi/uniaria/commit/88253af19d75f194dc83d66281b6b4d7f87cfe2d), [`5525b20`](https://github.com/tenphi/uniaria/commit/5525b20183d42fa9da62c4408e3cadcc5a3a4b99), [`2892de6`](https://github.com/tenphi/uniaria/commit/2892de630dca9f5c5933298a6cdff2e32e5b1168), [`6e99221`](https://github.com/tenphi/uniaria/commit/6e99221c55639389cb2a0a6173b173648e13e567), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`ad4b829`](https://github.com/tenphi/uniaria/commit/ad4b829783219a1801b1dbfeaab7b853b806fa10), [`8122e02`](https://github.com/tenphi/uniaria/commit/8122e02b8af1671f483a6c6e7951622d38cbb603), [`8b28fd6`](https://github.com/tenphi/uniaria/commit/8b28fd6897eebaa084950979dccb371be02247ab), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c1e91f2`](https://github.com/tenphi/uniaria/commit/c1e91f2b4647170f89f6e09beb689853dee90315), [`d50e803`](https://github.com/tenphi/uniaria/commit/d50e803505ec4de62e1ef334cedaa5c5b8915744), [`af087e6`](https://github.com/tenphi/uniaria/commit/af087e6ef464f042904b90ede1345d5cc0d3d18a), [`32886e1`](https://github.com/tenphi/uniaria/commit/32886e196dbcd6662a8f792712bf72fbd5f9e8a8), [`c55703c`](https://github.com/tenphi/uniaria/commit/c55703ce8f8dda1bfc3016b8722d0014d78d08ae), [`ee02d99`](https://github.com/tenphi/uniaria/commit/ee02d99bbfd44488cc5ce4f440902366a190df48), [`eb2faff`](https://github.com/tenphi/uniaria/commit/eb2faffdcfd9e608ea827484e21680ca83c3ec3a), [`c26cf5a`](https://github.com/tenphi/uniaria/commit/c26cf5ae1fde91596f1c33601f6fdc2e6f6db78d), [`1160a1a`](https://github.com/tenphi/uniaria/commit/1160a1a2cb26ed2109ffece9e10a61e90a5e80d8), [`1551803`](https://github.com/tenphi/uniaria/commit/15518035964b3ba724799258779a7809608b935f), [`5cef5cc`](https://github.com/tenphi/uniaria/commit/5cef5cc7d5aea4b49d6665a499dbc55b3fc5539b)]:
  - @uniaria/core@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [[`571b30d`](https://github.com/tenphi/uniaria/commit/571b30d5518985e9a66eb4c648902450701b39e0)]:
  - @uniaria/core@0.18.1

## 0.18.0

### Minor Changes

- [#356](https://github.com/tenphi/uniaria/pull/356) [`29312a3`](https://github.com/tenphi/uniaria/commit/29312a33a2e4fdbc4173db663c99d3858502506b) Thanks [@tenphi](https://github.com/tenphi)! - A custom element's change and commit events carry the DOM event behind the change as `event.event`, as `details.event` in React and Vue. A menu around a tree reads from it which row its context menu was asked on, including after an iOS long press or Control+Enter on a Mac, which fire no `contextmenu`.

- [#349](https://github.com/tenphi/uniaria/pull/349) [`a118a68`](https://github.com/tenphi/uniaria/commit/a118a6815cefe3cf065bcd8f341c37fec94e86bd) Thanks [@tenphi](https://github.com/tenphi)! - Tree reorders: with `allowsReordering`, Alt+Enter picks a row up with the rows under it (Enter and Space still press it), the arrows, Home and End move it, and Enter, Space or Alt+Enter drop it, while Escape or Tab put it back; a mouse or pen drags a row, with a copy following the pointer. A row goes to the top level or into an open branch, `maxLevel` caps the depth, and the tree shows the move in `renderedKeys` and every row's level and position until the drop reports `treeReorder` (`treereorder` on `<uni-tree>`) with `{ key, parent, index, rows }` for you to apply to `items`. Moving rows get `data-moving`, dragged ones `data-dragging`, and `reorderAnnouncement` words what screen readers hear. `createTreeReorder` in `@uniaria/core/dom` now passes rows whose element is `hidden` as rows it has none.

- [#346](https://github.com/tenphi/uniaria/pull/346) [`9e80519`](https://github.com/tenphi/uniaria/commit/9e80519ebc985e3429547c8f0a27efbe144257f4) Thanks [@tenphi](https://github.com/tenphi)! - Tree virtualizes: pass `virtualizer` from `@uniaria/core/virtual`, wrap the root in the new `scroller` part (`data-uni-part="tree-scroller"`), and render the `renderedKeys` state, reported with `renderedKeysChange` (`renderedkeyschange` on `<uni-tree>`), instead of every row. It takes Listbox's `itemSize`, `shouldMeasureItems`, `overscan` and `initialItemCount`, keeps the focused row, the tab stop and the branches around them rendered, and Home, End, the page keys and typeahead reach rows that aren't rendered, scroll them in and focus them. `isVirtualized` joins its state, and `data-virtualized` marks the root and the scroller. `createRovingFocus` in `@uniaria/core/dom` takes a `layout()` for a virtualized list: the page keys measure by it, and focus scrolls to an item by its position, before it renders.

### Patch Changes

- Updated dependencies [[`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`5f1503c`](https://github.com/tenphi/uniaria/commit/5f1503cc13ee371fee6e3be0463c899de2b0b9be), [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`6f4dd54`](https://github.com/tenphi/uniaria/commit/6f4dd545f77bef299d87aeec1742fc4c9e0e768c), [`93446df`](https://github.com/tenphi/uniaria/commit/93446dfe856aac96e98f11c637fc9b5fd603e0e0), [`911d7f4`](https://github.com/tenphi/uniaria/commit/911d7f4ff2496fced866ee2683a9fc149417885e), [`2d4df84`](https://github.com/tenphi/uniaria/commit/2d4df84ef277a2ac9c42309d64fab276a772ed56), [`e1c59df`](https://github.com/tenphi/uniaria/commit/e1c59df6ea1d5e9aa7ea2c75e124a33e600cbf89), [`653b823`](https://github.com/tenphi/uniaria/commit/653b8239443ed04eacb2a899c5cee5bca3915d03), [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`f059660`](https://github.com/tenphi/uniaria/commit/f05966003c5d18d24a62430cbcb9e84f84ca0ef1), [`a118a68`](https://github.com/tenphi/uniaria/commit/a118a6815cefe3cf065bcd8f341c37fec94e86bd), [`9e80519`](https://github.com/tenphi/uniaria/commit/9e80519ebc985e3429547c8f0a27efbe144257f4)]:
  - @uniaria/core@0.18.0

## 0.17.0

### Minor Changes

- [#308](https://github.com/tenphi/uniaria/pull/308) [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55) Thanks [@tenphi](https://github.com/tenphi)! - New Disclosure and DisclosureGroup components (`@uniaria/core/disclosure` and `@uniaria/core/disclosure-group`, `useDisclosure` and `useDisclosureGroup` in `@uniaria/react` and `@uniaria/vue` at the same subpaths, `<uni-disclosure>` and `<uni-disclosure-group>` in `@uniaria/elements`, and their default look in `@uniaria/styles`), after the WAI-ARIA disclosure and accordion patterns. A disclosure is a trigger button and the panel it shows and hides: a closed panel is `hidden="until-found"` where the browser has it, so find in page opens it, and the panel's `--panel-height` and `--panel-width` animate its size. A group holds which of its disclosures are expanded, one at a time or several with `allowsMultipleExpanded`; a disclosure finds its group around it, through `OwnerProvider` or its `group` attribute. `expand()` and `collapse()` are actions, and the agent bridge lists a disclosure as a `collapsible`. A child instance now reads its owner's new props as soon as the owner renders, before the owner's sync, so a group re-enabled in the same render enables its disclosures' triggers. The elements' editor metadata reads a group's docs from its members' page, and a page's tables only for its own component.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - An `items` adoption takes `textPart`, an item part whose text is the item's while it is rendered, and `textExcludes`, item parts left out of the item's text. A custom element reading a TagGroup's tags from its markup takes a tag's text from its label, else from the tag without its remove button.

- [#314](https://github.com/tenphi/uniaria/pull/314) [`353e3bc`](https://github.com/tenphi/uniaria/commit/353e3bcd02c3a08892d7f61e035b007ff795c1d1) Thanks [@tenphi](https://github.com/tenphi)! - New MenuList and Menu components (`@uniaria/core/menu-list` and `@uniaria/core/menu`, `useMenuList` and `useMenu` in `@uniaria/react` and `@uniaria/vue`, `<uni-menu-list>` and `<uni-menu>` in `@uniaria/elements`, and their default styles in `@uniaria/styles`), after the WAI-ARIA menu and menu button. MenuList is a `role="menu"` list with no popup: action items, checkbox and radio items in groups that each have their own selection mode with one `value`, links (Enter stays the browser's, Space opens one through a click), shortcuts shown on items with `aria-keyshortcuts` and their spoken form, focusable disabled items, typeahead and wrapping arrows, and hover that moves focus. Menu puts it in a modal popover opened from a button: Enter, Space and the arrows open it on the first or last item, a mouse opens it on press and runs the item a drag is released over, `triggerMode: 'longPress'` keeps the button's own press, it closes after an item runs by React Aria's rules unless `shouldCloseOnSelect` says otherwise, and focus goes back to the trigger unless an action moved it. Its `open()` and `close()` actions open and close it. The agent bridge lists both as `menu`, with their items and `activate`, and leaves out a state reader that returns `undefined`. `@uniaria/core/dom` adds `createTextDescriptions()`, `setTabStop()` on roving focus and `activeKey()` on an item press.

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - New TagGroup component (`@uniaria/core/tag-group`, `useTagGroup` in `@uniaria/react/tag-group` and `@uniaria/vue/tag-group`, `<uni-tag-group>` in `@uniaria/elements/tag-group`, and its default look in `@uniaria/styles`), after the WAI-ARIA layout grid and React Aria's TagGroup: a list of tags in one tab stop, a `role="grid"` of rows that each hold a cell, with an optional label, description, error and empty part. The arrow keys move between tags in reading order, as they wrap onto lines, with Home, End, typeahead and focusable disabled tags. Tags may be selected (`selectionMode` `'single'` or `'multiple'`, a `value`, `allowsEmptySelection`) with Enter, Space or a press, which also reports `action`. With `allowsRemoving`, Delete, Backspace or a press on a tag's remove part reports `remove` with the keys and the change's details; TagGroup never removes a tag itself, and once its item is gone it moves focus to the next tag and announces the removal politely. A removable tag describes the keys after a keyboard focus only. The agent bridge lists it as `tag-group`, with its tags, `setValue` and `clear` while they are selectable and `remove` while they are removable.

- [#310](https://github.com/tenphi/uniaria/pull/310) [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3) Thanks [@tenphi](https://github.com/tenphi)! - New Toolbar component (`@uniaria/core/toolbar`, `useToolbar` in `@uniaria/react/toolbar` and `@uniaria/vue/toolbar`, `<uni-toolbar>` in `@uniaria/elements/toolbar`, and its default layout in `@uniaria/styles`), after the WAI-ARIA toolbar: controls of any kind in one tab stop, with the arrow keys, Home and End between them, wrapping by default (`shouldFocusWrap`). It manages focus from its root and writes nothing on the controls: Tab leaves from its end, focus coming back by keyboard returns to the control focused last, text fields keep the keys that move their caret, and focus moves on when the focused control goes away. A toolbar inside another becomes a group of it, through the inherited `toolbar` link. The `focus()` action moves focus into it, as Tab does. The agent bridge lists it as `toolbar`, with its buttons and `press`. `checkPattern` now requires a toolbar's name, checks that its separators run across it, and accepts a toolbar whose controls stay in the tab order when Tab leaves it from either end. An instance that provides an inherited link it also takes no longer answers its own request.

- [#332](https://github.com/tenphi/uniaria/pull/332) [`7893675`](https://github.com/tenphi/uniaria/commit/78936754cca8963c34a81b982cbeded316709d44) Thanks [@tenphi](https://github.com/tenphi)! - New Tree component (`@uniaria/core/tree`, `useTree` in `@uniaria/react` and `@uniaria/vue`, `<uni-tree>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`), after the WAI-ARIA tree view. It is a `role="tree"` list of flat `treeitem` rows that carry their level, position and set size, with the rows under a closed branch `hidden`, so opening and closing renders nothing. Branches open and close with Right, Left, `*`, a press on the row (`shouldExpandOnPress`) or on its `itemToggle`, and the `expand()`, `collapse()`, `expandAll()` and `collapseAll()` actions, through the `expandedKeys` bindable. Rows can be selected (`selectionMode`, `none` by default, with ranges in `multiple`), or be checkboxes (`isCheckable`, with `mixed` branches and the `leaf`, `trunk`, `branch` and `independent` strategies), or links that open by Menu's rules, with `currentKey` for the current page. Disabled rows keep focus and open and close; `loadingKeys` marks a branch whose children you load; typeahead and the page keys work on the rows on screen. A row reports `action` when pressed. `<uni-tree>` reads its rows from flat markup nested by `data-level`, and the agent bridge lists a tree as `tree` with UI SDK's actions. `@uniaria/elements`' items from markup can nest by a level attribute (`ItemsAdoption`'s `level`), and `createRovingFocus` in `@uniaria/core/dom` asks its `fallback` for the tab stop when the item focused last leaves while focus is elsewhere, so a tree that closes a branch from a button outside it keeps its tab stop on that branch.

### Patch Changes

- [#309](https://github.com/tenphi/uniaria/pull/309) [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6) Thanks [@tenphi](https://github.com/tenphi)! - Setting a custom element's bindable property back to `undefined` (`el.value = undefined`) keeps the value it shows, the last one you set, as its uncontrolled value, rather than going back to the value it had before you took control ([#266](https://github.com/tenphi/uniaria/issues/266)). `createInstance` takes the new `shouldKeepControlledValue` option for it; React and Vue keep the old behavior.

- [#336](https://github.com/tenphi/uniaria/pull/336) [`0823815`](https://github.com/tenphi/uniaria/commit/0823815cfbbed3439138bbc95857fd09b1a10aac) Thanks [@tenphi](https://github.com/tenphi)! - Menu opens submenus: a menu inside an item of another, with no trigger or target of its own, is that item's submenu, named by `triggerKey` or the item it sits in, and linked to the menu around it through the inherited `menu` link. Enter, Space, ArrowRight (ArrowLeft right to left) and a press open it with focus inside, a mouse or pen resting 200 ms on the item opens it with focus staying there, and ArrowLeft or Escape closes one level. Hover or focus on another item closes it, except while a pointer crosses other items toward it (`createSafeArea`, new in `@uniaria/core/dom`). An item that runs closes every level, and Tab closes them all. The submenu goes beside its item and flips to its other side. On elements, an item's text read from the markup leaves out a UniAria element inside it, such as its submenu.
- Updated dependencies [[`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`064caeb`](https://github.com/tenphi/uniaria/commit/064caebe795868bf2e2aa694b8da29610e16ca40), [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`790bdcb`](https://github.com/tenphi/uniaria/commit/790bdcbc171a6fefbf2210c648e9613b9e5f4b30), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`09f6044`](https://github.com/tenphi/uniaria/commit/09f6044bf93cfa5a5f9ec0409d334e8b71216f37), [`510e4ff`](https://github.com/tenphi/uniaria/commit/510e4ffe0545d5a12ec23ad64dfaab2d9111c04e), [`0823815`](https://github.com/tenphi/uniaria/commit/0823815cfbbed3439138bbc95857fd09b1a10aac), [`353e3bc`](https://github.com/tenphi/uniaria/commit/353e3bcd02c3a08892d7f61e035b007ff795c1d1), [`7293901`](https://github.com/tenphi/uniaria/commit/7293901ef42f321f450736e4af66487b1dd05bb9), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`93c724a`](https://github.com/tenphi/uniaria/commit/93c724ad2afaeed502eb7987ebc44e0cb92382c4), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3), [`0b2c912`](https://github.com/tenphi/uniaria/commit/0b2c91204ab66190d0d2fa64b4f67623b253accc), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`7893675`](https://github.com/tenphi/uniaria/commit/78936754cca8963c34a81b982cbeded316709d44)]:
  - @uniaria/core@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [[`fd34397`](https://github.com/tenphi/uniaria/commit/fd343971e15ec70aa9ab631e4467a44ec26ccd9b)]:
  - @uniaria/core@0.16.0

## 0.15.9

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.15.9

## 0.15.8

### Patch Changes

- [#286](https://github.com/tenphi/uniaria/pull/286) [`e80ed2c`](https://github.com/tenphi/uniaria/commit/e80ed2c9b33bcb92f467127ee52db13f4a81bd72) Thanks [@tenphi](https://github.com/tenphi)! - In development, an element warns when its markup sets an attribute UniAria writes on a part to another value, as the React and Vue adapters do. A part's markup with `aria-pressed="true"`, `data-state="open"` or `type="submit"` used to be written over or removed without a word; the warning names the component, the part, the attribute and both values, and asks to set the matching attribute or property on the element instead, or to drop it from the markup. Each element is compared once, the first time it becomes a part, before UniAria writes there. A part's own `id`, the part markers, `data-key` and `class` are left out; an option's `id`, which UniAria makes from its key, is compared.
- Updated dependencies [[`3560bbc`](https://github.com/tenphi/uniaria/commit/3560bbc5a93b550630f128639687fa14085a5ed0), [`ad74a4e`](https://github.com/tenphi/uniaria/commit/ad74a4ef74d58d5db839ef6fa5a02629822db7e5)]:
  - @uniaria/core@0.15.8

## 0.15.7

### Patch Changes

- Updated dependencies [[`8eb524a`](https://github.com/tenphi/uniaria/commit/8eb524aeb88ec4ae6bf609e6f0badb45de9a4ac5), [`a118c82`](https://github.com/tenphi/uniaria/commit/a118c823f854bcdc8150102b2759088a3dd1c1d5), [`0c727ad`](https://github.com/tenphi/uniaria/commit/0c727ad84dae202dfe45c2451a39c9b3a699b0d8), [`4caae4f`](https://github.com/tenphi/uniaria/commit/4caae4f2502544c552c1d3ebbd8226e4ff63a276), [`a56ca91`](https://github.com/tenphi/uniaria/commit/a56ca91eb14dd021c0629c18b2c083bb9b18275c), [`02caf35`](https://github.com/tenphi/uniaria/commit/02caf35dfe06b6ba8234f996da8bc7b71485752f), [`8399479`](https://github.com/tenphi/uniaria/commit/8399479d2a7b229b4a84b822863227f7791e33b8), [`54baba6`](https://github.com/tenphi/uniaria/commit/54baba65f1f52926414cd52df6c13736ff081d34), [`ca1d3a8`](https://github.com/tenphi/uniaria/commit/ca1d3a897c209f47a79253c87089b673aecf3b31)]:
  - @uniaria/core@0.15.7

## 0.15.6

### Patch Changes

- Updated dependencies [[`6464fac`](https://github.com/tenphi/uniaria/commit/6464fac58998a4a9fe1a01e913283dd4d8a468b4), [`2a25a9e`](https://github.com/tenphi/uniaria/commit/2a25a9e1ece1494f54cca90acf6f5ba1b8baa7ac), [`40805d1`](https://github.com/tenphi/uniaria/commit/40805d16efce7e8b714adbada2311174d4851bfc)]:
  - @uniaria/core@0.15.6

## 0.15.5

### Patch Changes

- Updated dependencies [[`4b59449`](https://github.com/tenphi/uniaria/commit/4b5944923b64bae1770e2fe2472da79e68eda6fa), [`036967a`](https://github.com/tenphi/uniaria/commit/036967aa677b2794f5665a47a4824dbbd7cda7f9), [`1f5c62b`](https://github.com/tenphi/uniaria/commit/1f5c62b31c1827a50ac1012000819c26482f0c3c), [`f003324`](https://github.com/tenphi/uniaria/commit/f003324b5a1e15ce80880a1770c6e280b4640ef2)]:
  - @uniaria/core@0.15.5

## 0.15.4

### Patch Changes

- Updated dependencies [[`9462482`](https://github.com/tenphi/uniaria/commit/94624823a6cbb901bcc5ac0b6052f72024a41b9b), [`168f31b`](https://github.com/tenphi/uniaria/commit/168f31bfcaee83bb94b62f01968ea5f9d00a1267), [`31225aa`](https://github.com/tenphi/uniaria/commit/31225aa52a71f43791a6d2ac66f58c11dffeb757), [`9ba3230`](https://github.com/tenphi/uniaria/commit/9ba3230de2e4f02698ca623087668b89e7452538)]:
  - @uniaria/core@0.15.4

## 0.15.3

### Patch Changes

- Updated dependencies [[`19680ce`](https://github.com/tenphi/uniaria/commit/19680cee353d7db9a01bddc28d05af4233196cb8), [`c63b2ab`](https://github.com/tenphi/uniaria/commit/c63b2abf212b22f676f76fa38e0bfccd9f89f7c2)]:
  - @uniaria/core@0.15.3

## 0.15.2

### Patch Changes

- Updated dependencies [[`3ce56c6`](https://github.com/tenphi/uniaria/commit/3ce56c6f5d33db8fabe42995d7992a3d68bf56c8), [`dab60b4`](https://github.com/tenphi/uniaria/commit/dab60b43d6df57658f215f7e6775ecc0a54f1b6e), [`9ce11a8`](https://github.com/tenphi/uniaria/commit/9ce11a8f98c82676dac044296187d4d192e89533)]:
  - @uniaria/core@0.15.2

## 0.15.1

### Patch Changes

- Updated dependencies [[`2b1fdc1`](https://github.com/tenphi/uniaria/commit/2b1fdc1292d6a52b59162199362fbe9e6373c366)]:
  - @uniaria/core@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [[`3289f99`](https://github.com/tenphi/uniaria/commit/3289f9904f54d2ded294a9d8d6c7e9e03c8dbc7d), [`fa002c1`](https://github.com/tenphi/uniaria/commit/fa002c1c8a1d66962dde6441ee7c4ad1826cb0b3), [`993aba3`](https://github.com/tenphi/uniaria/commit/993aba38aa71859cacf68ca304d0d6af3aa6646f), [`05e6f97`](https://github.com/tenphi/uniaria/commit/05e6f97d64db4d2d4898125d308290f903f63cf4), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`a397b6e`](https://github.com/tenphi/uniaria/commit/a397b6e920653c003da10b65ee582befdab136d5), [`48283c8`](https://github.com/tenphi/uniaria/commit/48283c84e326421818fbed7307c6563b1d1ab2f0)]:
  - @uniaria/core@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`57558f7`](https://github.com/tenphi/uniaria/commit/57558f7934936665d28863415069c7a4e56e5edf), [`855cecb`](https://github.com/tenphi/uniaria/commit/855cecb736ff748a84af28892fe4503a0f0ff314), [`9e8cf4f`](https://github.com/tenphi/uniaria/commit/9e8cf4f371f462dfa1f18a021e82cae6f5fccdb0), [`000ef23`](https://github.com/tenphi/uniaria/commit/000ef232dd129212ecaa92d9588e7b27ff228778), [`adf5152`](https://github.com/tenphi/uniaria/commit/adf5152bd2a8208a9e2ae85ff2b7942d4bc9c994), [`dedef84`](https://github.com/tenphi/uniaria/commit/dedef8455be43f55a4157e1fe3d5803dc53d6251), [`7efdcf2`](https://github.com/tenphi/uniaria/commit/7efdcf2ab04755a2d61aad9ffee1fcef28452ba2), [`a809d0f`](https://github.com/tenphi/uniaria/commit/a809d0f1a03fbbc8819155fc003b6c08c71d9eea), [`bdb654e`](https://github.com/tenphi/uniaria/commit/bdb654edd2a1ee4fbd6ff081f3b0eb8bcdeaa0b6), [`ee5cf06`](https://github.com/tenphi/uniaria/commit/ee5cf067b064abb9922e596562294fe4c4894783), [`5fabd62`](https://github.com/tenphi/uniaria/commit/5fabd628f4d7b58d7f8731c5ec70e7ee4a684889)]:
  - @uniaria/core@0.14.0

## 0.13.0

### Minor Changes

- [#212](https://github.com/tenphi/uniaria/pull/212) [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398) Thanks [@tenphi](https://github.com/tenphi)! - New Splitter component (`@uniaria/core/splitter`, `useSplitter` in `@uniaria/react/splitter` and `@uniaria/vue/splitter`, `<uni-splitter>` in `@uniaria/elements/splitter`, and its default look in `@uniaria/styles`): two or more panels side by side or stacked, with a focusable separator between each pair that resizes them by dragging or with the arrow keys, after the WAI-ARIA window splitter. Sizes are percent, `px` or `rem`; a panel can keep its pixels when the space changes, and collapse by a drag, Enter, a double-click or the `collapse(key)` and `expand(key)` actions. `layoutCommit` reports the layout to save. An event can now carry change details (`event({ hasDetails: true })`), and an element reads more item fields from its markup (`adopt.items.fields`).

### Patch Changes

- Updated dependencies [[`2fde052`](https://github.com/tenphi/uniaria/commit/2fde0521ce50fa16e6966a38bc4e5b1897034e5f), [`45a9794`](https://github.com/tenphi/uniaria/commit/45a979437ceef160f9d3da1dc54bb05757eba808), [`18f38a5`](https://github.com/tenphi/uniaria/commit/18f38a59f9974e74c4c4c4b439f5335fd6f88ad7), [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398)]:
  - @uniaria/core@0.13.0

## 0.12.0

### Minor Changes

- [#206](https://github.com/tenphi/uniaria/pull/206) [`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6) Thanks [@tenphi](https://github.com/tenphi)! - Load options from a server ([#126](https://github.com/tenphi/uniaria/issues/126)). Autocomplete and Combobox take `isLoading` and `loadingDelay` (`loading` and `loading-delay` on the elements): the list is `aria-busy` while loading, `data-loading` appears once a load has lasted `loadingDelay` (1 s), the option count is announced once the load ends, and a Combobox keeps its list open while the matches load. `createAsyncOptions` (`@uniaria/core/async-options`) and `useAsyncOptions` (`@uniaria/react/async-options`, `@uniaria/vue/async-options`) load options for the typed text once typing pauses, latest first, with pages.

- [#203](https://github.com/tenphi/uniaria/pull/203) [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea) Thanks [@tenphi](https://github.com/tenphi)! - Combobox's box around the input and the button is now the `wrapper` part (`data-element="Wrapper"`), as in TextField and NumberField: rename `parts.anchor` to `parts.wrapper` and `data-element="Anchor"` to `data-element="Wrapper"` in your markup and CSS. A press on the wrapper outside the input and the button now focuses the input. Autocomplete gains the same optional `wrapper` part, with its state attributes.

- [#209](https://github.com/tenphi/uniaria/pull/209) [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03) Thanks [@tenphi](https://github.com/tenphi)! - New component: Slider (`@uniaria/core/slider`, `useSlider` in `@uniaria/react/slider` and `@uniaria/vue/slider`, `<uni-slider>` in `@uniaria/elements/slider`, and default styles in `@uniaria/styles/slider`). It picks a number, or a range with a pair, by dragging thumbs along a track. Each thumb holds a native range input that takes focus and the keys, submits the value and lets a phone's screen reader adjust it. UniAria writes `--slider-position` on each thumb and `--slider-start` and `--slider-end` on the root, so a drag renders nothing. `valueChange` reports every change with its reason (`drag`, `press`, `step`, `input`, `reset`, `action`), and `valueCommit` reports once the change is done. It also has read-only, a gap between a range's thumbs, Escape to undo a drag, and an agent bridge `slider` with `setValue`.

### Patch Changes

- Updated dependencies [[`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6), [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea), [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03), [`3225147`](https://github.com/tenphi/uniaria/commit/322514792f50d34ec0934cae8e5e4e746b7cbd7a)]:
  - @uniaria/core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`1f6ef71`](https://github.com/tenphi/uniaria/commit/1f6ef71caf91d01f53264532da3ed4ed3b93581a), [`663c0ba`](https://github.com/tenphi/uniaria/commit/663c0ba3cb633c6b423ecea852f576248028053e), [`d449b88`](https://github.com/tenphi/uniaria/commit/d449b88152a1bb141e0930d2920c01c01015a1d3)]:
  - @uniaria/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [[`644f44f`](https://github.com/tenphi/uniaria/commit/644f44ff7cec8833b1bbbdac6739639a8805b241), [`53c34c6`](https://github.com/tenphi/uniaria/commit/53c34c6b94b54f9a98573085f0dff9029b36de00)]:
  - @uniaria/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`134a77a`](https://github.com/tenphi/uniaria/commit/134a77a7b19d8af1e3d87f23e562df857a380d07), [`6a87538`](https://github.com/tenphi/uniaria/commit/6a8753800baaba903ec40ffddb44bdaa88514ba5), [`2acda64`](https://github.com/tenphi/uniaria/commit/2acda64f18d5464c69fc6195a593a07747893e4d)]:
  - @uniaria/core@0.9.0

## 0.8.0

### Minor Changes

- [#176](https://github.com/tenphi/uniaria/pull/176) [`a01bc68`](https://github.com/tenphi/uniaria/commit/a01bc687745341b970eb5bc7a146ec3626b54b17) Thanks [@tenphi](https://github.com/tenphi)! - Ship editor metadata for the elements: a Custom Elements Manifest (`custom-elements.json`, linked from the `customElements` field) and VS Code HTML custom data (`html-custom-data.json`) with every `<uni-*>` tag, its attributes and their values, and the valid part markers (`data-uni`, `data-uni-part`, `data-element`). Both are written from the definitions, so they can't drift. The elements page explains how to turn them on.

- [#170](https://github.com/tenphi/uniaria/pull/170) [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete and Combobox filter by name and by keywords, and mark what matched:
  
  - `filter: 'startsWith'` keeps the options whose text starts with the typed text; `'contains'` is the default. The element's `filter` attribute takes the name.
  - `getKeywords(item)` gives each option more words the built-in filters match.
  - An `optionText` item part with `data-matched` when the option's own text matched, for marking matches with `matchSegments()` without rendering the list again. It has none while the filter shows every option.

### Patch Changes

- Updated dependencies [[`207d259`](https://github.com/tenphi/uniaria/commit/207d2592eff47a1d91a99d69a7d5d2276ebe74b6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`0aef22a`](https://github.com/tenphi/uniaria/commit/0aef22a73631dd9d96f7794f5d37756eaaa62945), [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f), [`68beef8`](https://github.com/tenphi/uniaria/commit/68beef893148cb19f02d5efd7f8b04d12f3ecd6b), [`93d0882`](https://github.com/tenphi/uniaria/commit/93d0882d528c89b359523606b96b0c1c7ac1a193), [`40ddee6`](https://github.com/tenphi/uniaria/commit/40ddee6d7720be1aa64e15460d0615a285cdcfee), [`12b1b0d`](https://github.com/tenphi/uniaria/commit/12b1b0dea109419f2499a9e18332d67602b699e6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`fb9432e`](https://github.com/tenphi/uniaria/commit/fb9432eb09d5973e38355d0228e0029ae6a3a7ec)]:
  - @uniaria/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`2be212a`](https://github.com/tenphi/uniaria/commit/2be212a61ccaa64b96c11d9b24f3c24187fe2b18), [`e137890`](https://github.com/tenphi/uniaria/commit/e137890a67efbab2630c8fe52c67bec30c259c0d), [`a99e6b7`](https://github.com/tenphi/uniaria/commit/a99e6b7dfe10381cf3030f37543194556ea50ad8), [`def7292`](https://github.com/tenphi/uniaria/commit/def7292ade85dbde8ea31c92f3f71ae4d2315352), [`b0dc9e7`](https://github.com/tenphi/uniaria/commit/b0dc9e732306a21993be9101b088091aac68b9f5), [`26cb514`](https://github.com/tenphi/uniaria/commit/26cb5146d50651ed0ac63c5a32cd2e953be437bd), [`e750895`](https://github.com/tenphi/uniaria/commit/e7508959a245d74dfe579f4329f7ec4e611b87f4), [`9223813`](https://github.com/tenphi/uniaria/commit/9223813480e16aa91bd08fdad30c2904e598ab6f), [`7d071bf`](https://github.com/tenphi/uniaria/commit/7d071bf31cada8694becdbe29b73a6a4c47b9b1f), [`8128648`](https://github.com/tenphi/uniaria/commit/8128648602fc9d00e78ba0f1115da9a4a44d436d), [`e7da79f`](https://github.com/tenphi/uniaria/commit/e7da79fad1152c12bec95a905f8924038a961826), [`1dfe4bb`](https://github.com/tenphi/uniaria/commit/1dfe4bbc14221d6bcbc3d2a47cabaabd0eb9fc6f), [`a22464f`](https://github.com/tenphi/uniaria/commit/a22464ffcf9b5408512c125ef4d1ba2550ca521f), [`c6e98e5`](https://github.com/tenphi/uniaria/commit/c6e98e5ee5d33fcb59b3196700da64c111d38d2f), [`e73d192`](https://github.com/tenphi/uniaria/commit/e73d1929e56ec5bae1a47d2b2c94b719db84dc47), [`68ee6f7`](https://github.com/tenphi/uniaria/commit/68ee6f7aaf501a0d238e58ec9aa9b7ea32a13816), [`e5f72a1`](https://github.com/tenphi/uniaria/commit/e5f72a12a5ba2415428f87005275175489b35341), [`b5cb562`](https://github.com/tenphi/uniaria/commit/b5cb562eb9c5923bf09abbb6584f08f82a6f0c9e), [`309ce63`](https://github.com/tenphi/uniaria/commit/309ce6321d2708aad4cf4aa26dfc305253dce9a2), [`95c16fd`](https://github.com/tenphi/uniaria/commit/95c16fd8a4f98b6d4e38fac66fda53196b410f54), [`06d52c2`](https://github.com/tenphi/uniaria/commit/06d52c2ea16d52852586bcf62030fe0a5bf1fbdf)]:
  - @uniaria/core@0.7.0

## 0.6.0

### Minor Changes

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

### Patch Changes

- [#134](https://github.com/tenphi/uniaria/pull/134) [`2a0a4d6`](https://github.com/tenphi/uniaria/commit/2a0a4d64dff4a536bb5b52c585f90ced993899d2) Thanks [@tenphi](https://github.com/tenphi)! - In development, an element warns once per page about part markers that look like mistakes, since it ignores a marker it doesn't know: a `data-element` close to one of its parts (`Optoin`, `option`), another component's part (`Tab` in `<uni-select>`), a part outside the root marked with `data-element`, a misspelled `data-uni` or `data-uni-part`, and an item part without a `data-key`. Your own sub-elements, nested elements and other components' roots aren't reported.
- Updated dependencies [[`3800e15`](https://github.com/tenphi/uniaria/commit/3800e15297edfbb3701b82455a3055fd17a6bffd), [`d8ff7e0`](https://github.com/tenphi/uniaria/commit/d8ff7e0ec651af06b133e66efd5fec2bd1487303), [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395)]:
  - @uniaria/core@0.6.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`1319b80`](https://github.com/tenphi/uniaria/commit/1319b808325c8b5f3d9f6f382a1f165c20d39e9a)]:
  - @uniaria/core@0.5.1

## 0.5.0

### Minor Changes

- [#95](https://github.com/tenphi/uniaria/pull/95) [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd) Thanks [@tenphi](https://github.com/tenphi)! - Every change callback gets the change's details as its second argument: `onOpenChange(isOpen, details)`. `details.reason` says what asked for it (`press`, `input`, `option`, `trigger`, `escape`, `outside`, `reset`, `action` and more), `details.source` who (`keyboard`, `mouse`, `touch`, `pen`, `virtual`, `programmatic` or `agent`), `details.event` the DOM event, and `details.cancel()` vetoes it: an uncontrolled value goes back before anything renders, and so does an element the browser had changed. On custom elements, change events are cancelable and carry `reason` and `source`; `preventDefault()` cancels. `Bindable.set(value, change)` takes the change from `changeOf()` in `@uniaria/core/dom` and returns whether the value took.

### Patch Changes

- Updated dependencies [[`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`7a3ddc6`](https://github.com/tenphi/uniaria/commit/7a3ddc60077d8f0f9bd1398bbc4e1c2c1c9771b7), [`5edf994`](https://github.com/tenphi/uniaria/commit/5edf994a2c6c75c919f1667323bd25681e6f57c8), [`b1cc799`](https://github.com/tenphi/uniaria/commit/b1cc799781673bac97391522d6a7a198d185368e), [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd), [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`a397790`](https://github.com/tenphi/uniaria/commit/a397790c7d9d7dc996f1c7026d897dd5ad33742f)]:
  - @uniaria/core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.4.0

## 0.3.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`45b9d20`](https://github.com/tenphi/uniaria/commit/45b9d20448d0cdb62e7c2af227aa66b57d68cb74), [`92ded6e`](https://github.com/tenphi/uniaria/commit/92ded6ea5d6fa02a344cb3082f69dcd673a59043), [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122), [`d77fb10`](https://github.com/tenphi/uniaria/commit/d77fb10774fa40a29b80c565f3c4b6460929d1e9), [`f87986d`](https://github.com/tenphi/uniaria/commit/f87986d68f23ed0446849efd97c900eee56cfcaa), [`ed1ba69`](https://github.com/tenphi/uniaria/commit/ed1ba69507ca58eadf7797359b7f14fab1baafa1), [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813), [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122), [`0233f8e`](https://github.com/tenphi/uniaria/commit/0233f8efc7d00202eef736d499f3066948132a91)]:
  - @uniaria/core@0.3.0

## 0.2.0

### Patch Changes

- [#7](https://github.com/tenphi/uniaria/pull/7) [`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353) Thanks [@tenphi](https://github.com/tenphi)! - The package READMEs link to their pages on https://uniaria.tenphi.me.
- Updated dependencies [[`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353)]:
  - @uniaria/core@0.2.0

## 0.1.0

### Minor Changes

- [`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01) Thanks [@tenphi](https://github.com/tenphi)! - The first release: framework-agnostic headless behavior for Button,
  ToggleButton, Field, TextField, NumberField, Checkbox, CheckboxGroup,
  Switch, Radio, RadioGroup, Dialog, Popover, Tooltip, Listbox, Select and
  Combobox, with a React adapter, light-DOM custom elements, the conformance
  suites and testing tools both adapters pass, and optional default styles:
  prebuilt CSS, a CSS builder and Tasty style objects.

### Patch Changes

- Updated dependencies [[`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01)]:
  - @uniaria/core@0.1.0
