# TagField spec

Status: approved

Owner: approved by tenphi, 2026-12-08, #362 (blanket approval). Each
[open question](#open-questions) is built as its recommendation says
unless the owner answers it otherwise.

## Summary

A tag field is a field whose value is a list of short texts, typed one at
a time into a text input and shown as tags (chips): the recipients of a
message, labels, allowed hosts, bin boundaries. Enter or a delimiter adds
what was typed, a pasted list adds one tag per entry, Backspace in the
empty input reaches the tags, and Delete removes one. With suggestions,
the input is a combo box whose list picks several options, each picked
option a tag. There is no native element underneath: `<input multiple>`
takes several values only for `type="email"`, with no tags and no way to
remove one.

TagField is a field, as Combobox is: Field around a control, with a form
value (`string[]`). It composes three definitions with `ctx.use()`:
Autocomplete (Field, TextInput and Listbox), Popover, and TagGroup. So
there is one Field (Autocomplete's), one text input, one Listbox and one
TagGroup implementation (root AGENTS.md → Behavior lives in definitions).
Unlike a TagGroup, a TagField owns its tags: they are its value, and it
removes them itself.

The owner decided it (owner, 2026-12-08, #362), answering "several
values in Combobox" from UI SDK's catch-up list: "Several values
in Combobox - that would need a different design like TagGroup, but yes,
build." So Combobox keeps one value, and several values are a field of
their own, built around TagGroup's tags.

Cube UI Kit's tag field is the model, as the component workflow asks for
collections and overlays: its behavior is UI Kit's own, on React Aria's
tag hooks, and it settled most of the questions below in production.
React Aria (`useComboBox` with `selectionMode="multiple"`, `useTagGroup`)
stays the reference for browser and assistive-technology edge cases, and
UI SDK's combobox with `multiple` is the model for its chips, its create
option and its clear button. Every place they differ is in
[Differences](#differences-from-cube-ui-kit-react-aria-the-apg-and-ui-sdk),
with the choice made here or in [Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** none for the whole. The input follows the
  [combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) with list
  autocomplete when it has suggestions, as Combobox's, and is a plain text
  field without them. The tags follow
  [Grid, layout grids](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), the
  pill list for message recipients, as TagGroup's.
- **Builds on:** Autocomplete (`ctx.use`, popup mode, multiple
  selection, with a new `hasList` switch: Changes outside this spec);
  Popover (`ctx.use`, mapped as Combobox maps it: its `root` as
  `popover`, its `trigger` as the input, its `anchor` as the `wrapper`, and
  `arrow`; non-modal, focus left in the input); TagGroup (`ctx.use`, its
  `list` as `tagList`, `selectionMode: 'none'`, `allowsRemoving`, with two
  new props for composers); `createDescription`, `announce`,
  `createPendingCommit`, `isRtl`, `matchesShortcut` and `changeOf` from
  `dom/`.
- **Owner:** none. Field binds the value to a Form, as every field's.
- **Custom element:** yes, `<uni-tag-field>`, hosting consumer markup. Its
  options are read from the markup as Combobox's are. Its tags are the
  consumer's elements, rendered from the `tagschange` event (Open
  questions 7).

Names: definition `tagField`, `name: 'tag-field'`, subpath
`@uniaria/core/tag-field`, element `<uni-tag-field>`, React
`@uniaria/react/tag-field` (`useTagField`, `useTagFieldState`), Vue
`@uniaria/vue/tag-field` (the same two). It has a label, so it is a
`<Name>Field`; a `<Name>Input` stays free for the control without
labelling, should one be needed (TagGroup spec, Resolved questions 12).

Already decided elsewhere, and kept:

- TagGroup's spec reserves TagField and promises it three things through
  `ctx.use()`: focus that falls back to the input, no tab stop while there
  are no tags, and no typeahead (TagGroup spec, Not part of TagGroup and
  Resolved questions 12 and 14). Its tags, their removal keys, their
  removal hint and announcement, and locked tags are TagGroup's, used here
  as they are.
- Multiple selection in a popup is TagField's (Combobox spec, Resolved
  questions 16; composition spec, Not part of this spec), on
  Autocomplete's multiple mode: Enter and a press toggle an option, Space
  types (composition spec, Choosing).
- Combobox's suggestions: its filtering, keys, button, highlight, loading
  and option count are Autocomplete's popup mode, and TagField takes them
  whole. Combobox's first two settle rules (an exact match, then the only
  match) decide which option typed text names.
- Fields bind through Field (Form spec, Fields in a form). A bound value
  with no native control reaches a native post through the `formdata`
  event, and a hidden `<select>` submits several values outside a form
  (Select spec, Resolved questions 11).
- #362 also lists, for Combobox's catch-up with UI SDK, a create option and
  a clear button. TagField builds both in step 3 where Combobox can take
  them later (Clearing and creating).

### Steps

The spec covers TagField's first version. It is built in three steps,
each with its own conformance scenarios and pull requests:

1. **Free-form tags.** The input as a plain text field (Autocomplete with
   `hasList: false`), the tags, adding by Enter, a delimiter, a paste and
   blur, the checks and refusals, removal, Backspace and the arrows
   between the input and the tags, both placements, locked values, the
   input's description, the announcements, forms, `clear()`, the agent
   bridge, `<uni-tag-field>`, the React and Vue entries, the docs page and
   the default styles.
2. **Suggestions.** `hasSuggestions`: the popup list of Autocomplete's
   multiple mode in a Popover, its button, picking and unpicking, typed
   text naming an option, remembered option texts, the limit disabling
   options, the first-match highlight and loading.
3. **Clearing and creating.** The `clear` part, and the create
   option, a row that offers the typed text as a new value (Open questions
   6).

### Not part of TagField

- **Editing a tag in place** and **reordering tags.** TagGroup's later
  additions (`createInlineEdit`, `createReorder`) bring them to both.
- **Overflow** ("+N more"). Layout the consumer measures, as TagGroup's:
  a tag the consumer hides must stay reachable (Vaadin #5412).
- **Custom values in the popup.** UI Kit lists the custom values already
  added among the options, checked, so they can be unpicked there too. A
  custom value has no item, and the tag already removes it.
- **A select-all row.** Select's catch-up (#362) designs it first.
- **Load more** and **inline completion.** Combobox's catch-up (#362);
  Autocomplete brings them to both.
- **Tokens inside editable text** (#362's TokenInput) and a `<textarea>`:
  a different widget, where the tags sit in the text.
- **Sorting** the values. They stay in the order added; the consumer sorts
  a controlled value if it wants to.
- **Values that aren't strings.** Keys are strings, as everywhere in
  UniAria: map numbers or objects at the boundary.
- **Selectable tags.** TagGroup's selection stays `'none'` here.
- **Looks.** Chip shapes, colors, the remove icon, the box growing a row
  at a time and the text's width are the design system's, from the tokens
  in [Styling tokens](#styling-tokens).

## Anatomy

| Part         | Element                    | Attributes UniAria owns                                                                                                                                                                                                                                                                                                                                                                                                                    | Notes                                                                                                                                                                                                          |
| ------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root         | any; usually `div`         | `data-uni="tag-field"`, state attributes                                                                                                                                                                                                                                                                                                                                                                                                   | Field's root, around every other part.                                                                                                                                                                         |
| label        | `label` by default         | Field's: `id` (unless it has one), `for`; state attributes                                                                                                                                                                                                                                                                                                                                                                                 | Names the input, and through it the tag list, the list and the buttons.                                                                                                                                        |
| wrapper      | any; usually `div`         | state attributes                                                                                                                                                                                                                                                                                                                                                                                                                           | Optional. The box around the input and its buttons, and around the tags when they go inside it ([Tag placement](#tag-placement)). Popover's anchor.                                                            |
| tagList      | any; usually `div`         | TagGroup's list attributes (`role="grid"`, `id` (unless it has one), `tabindex`, `aria-disabled`, `aria-readonly`); `aria-label` (`tagListLabel`), `aria-labelledby` (itself, then the label or `labelledBy`); `hidden` while there are no tags; state attributes                                                                                                                                                                          | TagGroup's `list`. Holds the tags, below the wrapper or inside it.                                                                                                                                             |
| input        | `input`                    | Field's control attributes (`id`, `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`), `required` while required and empty, `readonly`, `disabled`; TextInput's `value` property; with suggestions, Combobox's input attributes (`role="combobox"`, `aria-autocomplete`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`); state attributes | The text being typed, never the value: it has no `name`. `type` is the consumer's (`text` or `search`). Without suggestions, `autocomplete`, `autocorrect` and `spellcheck` are the consumer's (`inputHints`). |
| button       | `button`                   | Combobox's button attributes                                                                                                                                                                                                                                                                                                                                                                                                               | Optional; with suggestions (step 2). Opens and closes the list without taking focus.                                                                                                                           |
| clear        | `button`                   | `type="button"` on a `button`, `role="button"` on any other element; `id` (unless it has one), `tabindex="-1"`, `aria-label` (`clearLabel`), `aria-labelledby` (itself, then the label or `labelledBy`), `hidden` while there is nothing to clear; state attributes                                                                                                                                                                        | Optional (step 3). Clears the text and every value that isn't locked ([Clearing and creating](#clearing-and-creating)). Its icon is the consumer's.                                                            |
| popover      | any; usually `div`         | Combobox's                                                                                                                                                                                                                                                                                                                                                                                                                                 | With suggestions (step 2). Render it always, after the input.                                                                                                                                                  |
| arrow        | any                        | Popover's                                                                                                                                                                                                                                                                                                                                                                                                                                  | Optional.                                                                                                                                                                                                      |
| list         | any; usually `ul` or `div` | Autocomplete's list attributes, with `aria-multiselectable="true"`                                                                                                                                                                                                                                                                                                                                                                         | With suggestions (step 2), inside the popover.                                                                                                                                                                 |
| empty        | any                        | Autocomplete's                                                                                                                                                                                                                                                                                                                                                                                                                             | Optional (step 2), inside the popover. Shown while no option matches.                                                                                                                                          |
| create       | any, last in the list      | `role="option"`, `id` (unless it has one), `aria-selected="false"`, `aria-label` (`createLabel(text)`), `hidden` while not offered, `aria-posinset` and `aria-setsize` while virtualized; state attributes, with an option's `data-focused`, `data-focus-visible`, `data-hovered` and `data-pressed`                                                                                                                                       | Optional (step 3). Offers the typed text as a new value (Open questions 6). Its content is the consumer's.                                                                                                     |
| description  | any                        | Field's                                                                                                                                                                                                                                                                                                                                                                                                                                    | Optional. Describes the input.                                                                                                                                                                                 |
| error        | any                        | Field's                                                                                                                                                                                                                                                                                                                                                                                                                                    | Optional. Shows the form's errors, and a refusal ahead of them ([Refusals](#refusals)).                                                                                                                        |
| errorText    | any, inside the error      | Field's: its text (element-owned)                                                                                                                                                                                                                                                                                                                                                                                                          | Optional. Holds the refusal's message, else the form's first error.                                                                                                                                            |
| hiddenSelect | `select`, empty            | its `<option>`s (element-owned): one per value, `selected`, with the key as its value and the tag's text; `multiple`, `disabled`, `aria-hidden="true"`, `tabindex="-1"`, visually hidden styles                                                                                                                                                                                                                                            | Optional, as Select's: the consumer puts `name` and `form` here. Submits the values natively outside a Form ([Forms](#forms)).                                                                                 |

Item parts, keyed by the item's key (on elements, the consumer's
`data-key`):

- **TagGroup's**, one set per value, inside `tagList`: `tag`, `tagCell`,
  `tagLabel`, `tagDescription` and `tagRemove`, with TagGroup's attributes
  and ids (`<tagList id>-tag-<encoded key>`).
- **Autocomplete's**, with suggestions, inside `list`: `option`,
  `optionLabel`, `optionDescription`, `optionExtras`, `optionText`,
  `group` and `groupLabel`, with Autocomplete's attributes.

The root carries `data-uni="tag-field"`; every other part, item parts
included, carries `data-element` with the part's name capitalized
(`TagList`, `Clear`, `Tag`, `TagRemove`, `Option`), as composed
definitions' parts take the outer definition's markers. TagGroup's label,
description, error and empty parts are left out (`null`): TagField labels
its tags with Autocomplete's Field (root AGENTS.md → Behavior lives in definitions: one Field per
control). Autocomplete's `popup` part is the `popover`, as in Combobox.

A part keeps an `id` the consumer gives its element, and every reference
to it follows; item parts take the ids made from their list's id and the
key (root AGENTS.md → DOM, lifecycle and SSR).

State attributes on every named part: Field's `data-disabled`,
`data-readonly`, `data-required` and `data-invalid`; `data-focus-within`
and `data-focus-visible` while focus is anywhere in the field (the input,
a tag, a button or the popup); `data-full` while `maxTags` is reached;
with suggestions, Popover's `data-open`, `data-entering` and
`data-exiting`, `data-empty` while no option matches, and `data-loading`.
TagGroup's own `data-empty` isn't passed on: the tag list is hidden then,
and `data-empty` means what it means in Combobox.

## Props

Boolean props read as predicates. Keys are strings.

Passed on, with their meaning unchanged:

- **From Field:** `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid`,
  `inputId`, `labelElementType`, `labelledBy`, `describedBy`, and Form's
  field props (`name`, `validate`, `validationTrigger` and the rest).
- **From Autocomplete and Combobox**, with suggestions (step 2): `items`,
  `getKey`, `getTextValue`, `isItemDisabled`, `getChildren`, `filter`,
  `getKeywords`, `locale`, `shouldFocusWrap`, `shouldHighlightFirstMatch`,
  `popoverTrigger`, `positionArea`, `positionTryFallbacks`, `isLoading`,
  `loadingDelay`, `buttonLabel` (`'Show suggestions'`),
  `optionCountAnnouncement`, `listId` and the virtualization props.
- **From TagGroup:** `removeLabel`, `removeDescription` and
  `removeAnnouncement`, and its `listId` as `tagListId`.

Its own:

| Prop                 | Type                                                        | Default                                           | Bindable | Change event  | Notes                                                                                                                                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------- | ------------------------------------------------- | -------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value                | `readonly string[]`                                         | `[]`                                              | yes      | `valueChange` | The values in the order added: an option's key, or a custom value's text. Never two alike. A property on the element, which adopts an unset `defaultValue` from the `data-key`s of the tags in its markup (owner, 2026-12-08, #362), again as they change until the value does; never an empty list. |
| inputValue           | `string`                                                    | `''`                                              | yes      | `inputChange` | Autocomplete's: the text being typed. The element adopts the input's `value`.                                                                                                                                                                                                                        |
| isOpen               | `boolean`                                                   | `false`                                           | yes      | `openChange`  | With suggestions: whether the list shows. Without, always `false`.                                                                                                                                                                                                                                   |
| hasSuggestions       | `boolean`                                                   | `false`                                           | no       | —             | The input is a combo box with a list of options (Open questions 1). Development warns when `items` or a list part come without it. Attribute `has-suggestions`.                                                                                                                                      |
| allowsCustomValue    | `boolean`                                                   | `false`                                           | no       | —             | With suggestions: text that names no option is added as typed. Without suggestions every value is custom, and it is ignored.                                                                                                                                                                         |
| disabledKeys         | `readonly string[]`                                         | `[]`                                              | no       | —             | A value in it is a locked tag: it stays, read as disabled. An option in it can't be picked, or unpicked once picked; text naming it is refused. Attribute JSON, as Listbox's.                                                                                                                        |
| delimiters           | `readonly string[]`                                         | `[',']`                                           | no       | —             | Single characters that add the text before them, and split a paste ([Adding tags](#adding-tags)). `[]` for values that hold commas: only Enter and pasted line breaks separate them. Attribute JSON.                                                                                                 |
| normalizeTag         | `(text: string) => string`                                  | as typed                                          | no       | —             | Rewrites a custom value, after trimming and before the checks (`ana@Acme.com` → `ana@acme.com`). `''` drops it. Options keep their keys. Property only.                                                                                                                                              |
| validateTag          | `(value: string) => boolean \| string \| null \| undefined` | —                                                 | no       | —             | Checks a custom value before it is added: `false` refuses it with `rejectionMessage`'s text, a string refuses it with that string. Options aren't checked. Also marks values already there that fail ([Refusals](#refusals)). Property only.                                                         |
| maxTags              | `number`                                                    | `Infinity`                                        | no       | —             | The most values the field holds, locked ones included. Past it, typed and pasted values are refused and unpicked options are disabled. Attribute `max-tags`.                                                                                                                                         |
| shouldCommitOnBlur   | `boolean`                                                   | `true`                                            | no       | —             | Focus leaving the field adds the typed text. Attribute `commit-on-blur`; `commit-on-blur="false"` turns it off.                                                                                                                                                                                      |
| getTagTextValue      | `(key: string) => string \| undefined`                      | —                                                 | no       | —             | A tag's text where it isn't the option's (a value outside the loaded options, a custom value shown otherwise). `undefined` falls back to the option's text, then the key. Property only.                                                                                                             |
| tagListLabel         | `string`                                                    | `'Selected values'`                               | no       | —             | The tag list's own name, read with the field's: "Selected values Recipients". English, replaced whole by a translation.                                                                                                                                                                              |
| valueDescription     | `(labels: readonly string[]) => string`                     | `'Selected: Ana, Bo.'`                            | no       | —             | Describes the input while there are values, so a screen reader hears what is added. `''` for none. Property only.                                                                                                                                                                                    |
| backspaceDescription | `string`                                                    | `'Press Backspace to go to the selected values.'` | no       | —             | Describes the input while a tag can be removed, after a key or on a desktop screen reader, as TagGroup's removal hint. `''` for none.                                                                                                                                                                |
| addAnnouncement      | `(labels: readonly string[]) => string`                     | `'Added Ana'`, `'Added Ana, Bo'`                  | no       | —             | What screen readers hear once values the user added took. `''` says nothing. Property only.                                                                                                                                                                                                          |
| rejectionMessage     | `(rejection: TagFieldRejection) => string`                  | English, per reason (below)                       | no       | —             | The message a refusal shows. Property only.                                                                                                                                                                                                                                                          |
| clearLabel           | `string`                                                    | `'Clear all'`                                     | no       | —             | Step 3: the clear button's own name, read with the field's: "Clear all Recipients".                                                                                                                                                                                                                  |
| createLabel          | `(text: string) => string`                                  | `'Add "Cara"'`                                    | no       | —             | Step 3: the create option's name. Property only.                                                                                                                                                                                                                                                     |

`TagFieldRejection` is `{ reason, text, maxTags }`, where `text` is the
refused text as typed (the option's text when Enter refuses the
highlighted option: [Suggestions](#suggestions)) and `reason` is one of:

| Reason      | When                                                                   | Default message              |
| ----------- | ---------------------------------------------------------------------- | ---------------------------- |
| `duplicate` | The value is there already.                                            | `"Ana" is already added`     |
| `unlisted`  | With suggestions and no custom values, the text names no option.       | `"Ana" is not in the list`   |
| `disabled`  | The text names a disabled option, or a custom value in `disabledKeys`. | `"Ana" is not available`     |
| `limit`     | `maxTags` values are there already.                                    | `You can add up to 3`        |
| `invalid`   | `validateTag` refused it without a message of its own.                 | `"Ana" is not a valid value` |

English, replaced whole by a translation, as Combobox's
`optionCountAnnouncement`.

A tag is locked when its key is in `disabledKeys`, or it is a picked
option that `isItemDisabled` disables: TagGroup's disabled tag, focusable
and read as disabled, never removed by the user or an agent (Resolved
questions 7). The consumer can still remove it from a controlled `value`.

Development warns when the input has no name, when `value` holds a key
twice (the first one counts), and when the input's `type` has no caret
position (`email`, `number`), which the arrows need ([Tag
placement](#tag-placement)): use `inputmode` instead.

## Events

| Event                | Detail                   | When                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `valueChange`        | `readonly string[]`      | The user changed the values: typed text added (reason `commit`), an option picked or unpicked (`option`), a tag removed or the field cleared (`clear`), `clear()` (`action`), or the agent bridge (source `agent`, reason `action`, or `clear` for its `clear`). One event per change, never per keystroke, never for a value the consumer sets. |
| `inputChange`        | `string`                 | Autocomplete's: the text changed by typing, pasting, an IME commit, Escape, or an addition taking the text out or putting refused text back.                                                                                                                                                                                                     |
| `openChange`         | `boolean`                | With suggestions: the user opened or closed the list.                                                                                                                                                                                                                                                                                            |
| `focusChange`        | `boolean`                | Focus entered or left the field: the input, the tags and their remove parts, the buttons and the popup count as one.                                                                                                                                                                                                                             |
| `tagsChange`         | `readonly TagFieldTag[]` | The tags changed: a value, a tag's text, whether it is locked, or its error. For custom elements, which render their tags from it (Open questions 7).                                                                                                                                                                                            |
| `renderedKeysChange` | Listbox's                | Listbox's, when the options are virtualized.                                                                                                                                                                                                                                                                                                     |

TagGroup's `remove` and `action` and Listbox's `action` aren't reported:
a removal is a `valueChange`. The callbacks are `onValueChange`,
`onInputChange`, `onOpenChange`, `onFocusChange`, `onTagsChange` and
`onRenderedKeysChange`; the DOM events are lowercase.

## Public state

| Field            | Type                        | Meaning                                                                                                               |
| ---------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| value            | `readonly string[]`         | The values.                                                                                                           |
| inputValue       | `string`                    | The text on screen.                                                                                                   |
| tags             | `readonly TagFieldTag[]`    | One per value, in order: `{ key, textValue, isDisabled, error }`, where `error` is `validateTag`'s message or `null`. |
| isOpen           | `boolean`                   | With suggestions, the list shows.                                                                                     |
| isExiting        | `boolean`                   | With suggestions, the list closed, but still shows until its exit animations end.                                     |
| focusedKey       | `string \| null`            | The highlighted option, or `null`, also while the create option is highlighted: it has no key.                        |
| isEmpty          | `boolean`                   | No option matches the text, or there are no items. Autocomplete's; not "no values" (`value.length` says that).        |
| isFiltered       | `boolean`                   | Autocomplete's.                                                                                                       |
| query            | `string`                    | Autocomplete's: the trimmed text the filter matches, or `''`.                                                         |
| rejection        | `TagFieldRejection \| null` | The refusal shown now, with `message`, or `null` ([Refusals](#refusals)).                                             |
| isFull           | `boolean`                   | `maxTags` values are there.                                                                                           |
| isDisabled       | `boolean`                   |                                                                                                                       |
| isReadOnly       | `boolean`                   |                                                                                                                       |
| isRequired       | `boolean`                   |                                                                                                                       |
| isInvalid        | `boolean`                   | Field's, or a refusal shows.                                                                                          |
| isErrorShown     | `boolean`                   | Field's, a refusal included.                                                                                          |
| isFocusWithin    | `boolean`                   | Focus is in the field, as `focusChange` counts it.                                                                    |
| isFocusVisible   | `boolean`                   | That focus came from the keyboard.                                                                                    |
| isVirtualized    | `boolean`                   | Listbox's.                                                                                                            |
| renderedKeys     | `readonly string[]`         | Listbox's.                                                                                                            |
| renderedSections | `readonly string[]`         | Listbox's.                                                                                                            |

A component that renders the tags reads `tags`
(`useTagFieldState(field, (s) => s.tags)`): it renders when a tag comes,
goes or changes its text, and never as the user types.

## Actions

Each runs in a batch: `instance.actions`, the React and Vue handles'
`actions`, and methods of the element.

| Action    | Effect                                                                                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open()`  | With suggestions: Combobox's `open()`. Does nothing without suggestions.                                                                                               |
| `close()` | With suggestions: Combobox's `close()`. Does nothing without suggestions.                                                                                              |
| `clear()` | Clears the text and every value that isn't locked, as the clear button does, with reason `action`, and announces nothing. Nothing while disabled or read-only. Step 1. |

## Adding tags

### Where text is added from

- **Enter** in the input with no option highlighted: the whole text. Enter
  on a highlighted option picks it ([Suggestions](#suggestions)).
- **A delimiter typed** (a `keydown` of one of `delimiters`): the text
  before the caret. The text after it stays, and the delimiter is never
  typed.
- **Text with a delimiter in one `input` event** (autocorrect, an IME
  commit, a drop): every part before the last delimiter. The rest stays.
- **A paste** of plain text that splits on delimiters and line breaks
  into two or more non-blank parts: the paste goes into the text at the
  caret, and every part of the result is added. A paste of one part is
  left to the browser, as typed text for the user to finish (UI Kit).
- **Focus leaving the field**, with `shouldCommitOnBlur`: the whole text.
  So does **Tab or Shift+Tab from the input to a tag**; a press on a tag
  keeps the text (UI Kit; Resolved questions 17).
- **The agent bridge's `add`**: the text, as Enter adds it.

An addition during an IME composition, or while disabled or read-only, is
never made.

### The checks

Each part is checked in this order. Accepted values are appended in one
`valueChange`; a part refused goes to [Refusals](#refusals).

1. **Trim.** A blank part is skipped.
2. **Name an option** (with suggestions). The option whose text is the
   part exactly; else one whose text matches it ignoring case and accents,
   in the field's language (Combobox's collator); else the option whose
   key is the part. All of `items` count, filtered out or not. Then, for
   Enter, a delimiter and blur, the only enabled option the filter shows
   (Combobox's settle rule 2: "vio" adds Violet). The option's key is the
   value, and `normalizeTag` and `validateTag` don't apply to it (Resolved
   questions 13).
3. **A custom value** when no option is named: without suggestions, or
   with `allowsCustomValue`, `normalizeTag(part)` is the value, and `''`
   drops the part with no message. With suggestions and no custom values,
   the part is refused as `unlisted`, its text staying, from Enter, a
   delimiter, a paste and Tab into the tags, where focus stays in the
   field. When focus leaves the field it is dropped with no message
   instead, and its text leaves the input, as Combobox reverts unlisted
   text (owner, 2026-12-08, #362).
4. **Disabled.** A disabled option (`isItemDisabled`, `disabledKeys`), or
   a custom value in `disabledKeys` that isn't a value yet: `disabled`.
   An option disabled only because the field is full
   ([Suggestions](#suggestions)) goes on to the limit, whose message says
   why (owner, 2026-12-08, #362).
5. **Duplicate.** The value is there already, or earlier in the same
   paste: `duplicate`.
6. **Limit.** `maxTags` values are there, counting the parts accepted
   before it: `limit`. The parts before the limit are still added.
7. **Valid.** For a custom value, `validateTag(value)`: `false` refuses it
   as `invalid`, a string refuses it with that string as the message, and
   anything else passes.

The text the accepted parts came from leaves the input once the change
takes (`createPendingCommit`: at once uncontrolled, once the value arrives
when controlled); a change that doesn't take (cancelled, or a controlled
value that doesn't follow) leaves the text where it was. The filter then
shows every option (Autocomplete's `showAll()`), and an open list stays
open, as after a pick (owner, 2026-12-08, #362). The values added are
announced politely, once they took, from `addAnnouncement` ("Added Ana").

**A controlled value that comes late** (#712). What the person typed on, the
next tag, stays: the added text leaves the start of the input, refused parts
go back in its place, and the caret or the selection stays where it was in the
rest. The list filters by the rest, and opens again where it closed only
because the two texts together matched nothing. Text put over the added one
stays whole, also in one go (a paste, a correction). An answer that comes while
the next tag is composed waits for the end of the word, since text written
before would come back with it.

A next addition before the answer goes on from the values asked for, and adds
only the text typed since. That holds for a second after the last request, as
for Slider (#699): an owner that refuses in silence looks like one that is
late. `cancel()` refuses at once. Removing, picking and clearing go on from
the values asked for in the same way (#731), so a tag removed before the answer
takes no added one with it.

**An owner that writes tags its own way** (#735; decided by the coordinating
session, delegated by @tenphi on 2026-12-24), such as `RED FIG` for `Red Fig`.
An addition took when the answer:

- holds the tag as asked for, or
- holds more tags than showed right before it, within that second.

Else it is refused, and its text stays. Nothing compares letters, since case,
accents and separators differ per language and per owner.

| Owner                                  | `Kiwi`, then `Red Fig` | Result  |
| -------------------------------------- | ---------------------- | ------- |
| Upper case, a slug, sorted, ids        | `KIWI`, `RED FIG`      | took    |
| Drops the oldest, the tag as asked for | `Red Fig`              | took    |
| Tidies its tags, and refuses           | `KIWI`                 | refused |
| Only sorts, or keeps its value         | `Kiwi`                 | refused |
| Drops the oldest, and rewrites         | `red-fig`              | refused |

- **Several in one change** (a paste): with as many more tags as were asked
  for, all of the text leaves. With fewer, the ones held as asked for leave,
  and the others stay. A pasted list was never in the input, so what is refused
  of it goes in there, also when the change is cancelled.
- **Several changes that wait:** an answer is the oldest one's, and that of
  every change it also holds. A refused text stays in front of the next tag.
- **A removal is answered** once its tag is gone and the answer holds what it
  kept of the tags added before it. Else the owner may have dropped the tag for
  a limit, or written it another way. A clear takes out every tag, whatever the
  owner calls it by then.
- **The same tags again** refuse the oldest change only, also where a later one
  asked for just these.
- **A refused tag that a later change still asked for** leaves the input once
  an answer holds it.

Known limits:

- The last row: an owner that drops a tag and rewrites the new one leaves the
  text. Rewriting in `normalizeTag` avoids it, as the value is then asked for
  as the owner writes it.
- An owner that rewrites, and answers an addition and a removal at once, leaves
  the text too: the number of tags stays the same. Typed text is never lost, so
  where the field can't tell, the addition counts as refused (decided by the
  coordinating session, delegated by @tenphi on 2026-12-24).
- An owner that rewrites, refuses, and skips an answer while several changes
  wait: one more tag counts for the oldest, whichever it was. `cancel()` tells.
- More tags of the owner's own, set while an addition waits, count as its
  answer.

### Refusals

- **What stays in the input.** Refused text, except a duplicate, stays as
  typed (before `normalizeTag`), so the user can fix it. When a paste or
  an input event refused several, they go back joined by the first
  delimiter and a space, so they split the same way again; with no
  delimiters, only the first stays. A duplicate leaves the input: the
  value is there already, as a tag. A refused delimiter typed leaves the
  text as it was, the caret where it was.
- **The message** is the one for the first refused text left in the
  input, else the first duplicate's: `validateTag`'s string, else
  `rejectionMessage`. It is the `rejection` in the public state.
- **It is the field's error** while it shows (Resolved questions 8): the
  input is `aria-invalid`, every part `data-invalid`, the error part shows
  and describes the input, and `errorText` holds the message, ahead of the
  form's own error. Field announces it as it announces an error that
  appears; a later refusal while one shows is announced again, the same
  way, so each attempt is heard (UI Kit). Without an error part, TagField
  announces it through the live announcer, assertively, as Field would.
- **It clears** when the text is edited, on Escape, when a later addition
  refuses nothing, and when focus leaves the field with nothing left in
  the input, so a refused duplicate doesn't leave an empty field invalid.
  It also clears when the field is disabled or made read-only, where the
  user can't fix it, so it never fails a submit there (review of #402).
- **At submit** a refusal that still shows fails the form's check, as an
  error does (Open questions 8): the refused text isn't lost silently.
- **Values already there** that `validateTag` refuses (a controlled value,
  a value loaded from the server) are marked, not refused: their tag gets
  `data-invalid` and is described by the message, through a hidden
  description (`createTextDescriptions`), and `tags` holds it as `error`.
  The field stays valid; checking the whole list is the form's `validate`
  (UI Kit). Options are never marked.

## Removing tags

- **On a tag.** Delete or Backspace on the focused tag, and a press on its
  `tagRemove` part: TagGroup's keys and part, with its rules (one tag, no
  repeats, never a locked tag). TagGroup asks with `remove`; TagField
  takes the key out of `value` (reason `clear`), and TagGroup announces
  "Removed Ana" once it is gone, as it does for any consumer.
- **In the list** (step 2): a press on a picked option, or Enter on it with
  no text typed, unpicks it (reason `option`), unless it is locked.
- **Clearing** (`clear()`, the clear button in step 3): every value but
  the locked ones, and the text, in one change.
- **The agent bridge's** `remove`, `setValue` and `clear`.

Removals TagGroup doesn't make (unpicking, the clear button, the agent)
are announced by TagField the same way, from `removeAnnouncement`, once
they took. The consumer's own changes (a controlled value, `clear()`) say
nothing.

Focus after removing the focused tag is TagGroup's: the next tag in the
old order, else the previous one, enabled tags first. When no enabled tag
is left, focus goes to the input (TagGroup's new fallback for composers),
not to a locked tag or the hidden list (UI Kit). Removals elsewhere leave
focus where it is.

## Suggestions

Step 2. With `hasSuggestions`, the input is Combobox's: `role="combobox"`
with its list in a popover, its button, Autocomplete's filtering,
opening, keys, loading and option count, all as Combobox has them. What
differs is the value:

- **Picking** an option (a press, or Enter on the highlighted one) toggles
  it, as Autocomplete's multiple mode: an unpicked option is added, after
  the disabled and limit checks, and a picked one is removed unless it is
  locked. The list stays open and the highlight stays on the option, so
  the user can pick several in a row (React Aria, UI Kit, UI SDK).
- **Typed text means add** (Resolved questions 16). Enter on a picked
  option while text is typed refuses it as a duplicate and takes the text
  out, rather than removing it: the user typed it to add it. The message
  names the option (`"Bo" is already added`), whatever part of it was
  typed (owner, 2026-12-08, #362). A press, or Enter with no text typed,
  still unpicks it.
- **After a pick** the text leaves the input and the filter shows every
  option (`showAll()`), as after typed text is added.
- **The highlight** clears as the user types, as in Combobox, unless
  `shouldHighlightFirstMatch` is set (Open questions 5).
- **Options are checked** (`aria-selected="true"`) while they are values,
  and the list is `aria-multiselectable="true"`. A value that isn't an
  option (a custom value, or one outside the loaded `items`) is a tag
  only.
- **Option texts are remembered** for their tags: once an option is a
  value, its tag keeps the option's text when the option leaves `items`
  (a server-side filter, `filter: false`), until the value goes or
  `getTagTextValue` names another (UI Kit).
- **While full** (`maxTags`), every option that isn't a value is disabled
  (`aria-disabled`, `data-disabled`), as UI SDK's `maxSelected` does, and
  the picked ones can still be unpicked.
- **Read-only**: Combobox's. The list opens from the button and the
  arrows and the highlight moves, but nothing is picked or unpicked.
- **Focus moving to a tag** closes the list, since the tags aren't
  Autocomplete's parts (Autocomplete's focus rule), and keeps the text.

## Clearing and creating

Step 3. #362 lists both for Combobox's catch-up with UI SDK too: TagField
builds them so Combobox can take them unchanged. Combobox has neither yet.

- **The clear button** (the `clear` part, named as TextField's, Select's
  and Combobox's are: owner, 2026-12-08, #362) clears the text and every
  value that isn't locked, in one `valueChange` with reason `clear` (and an
  `inputChange` when there was text), and closes nothing. Emptying the text
  takes the highlight away. Its removals
  are announced ("Removed Ana, Bo"). It shows while there is text or a
  value that isn't locked, and is hidden while disabled or read-only. It
  is out of the Tab order, as the suggestions button is (UI Kit, React
  Spectrum's search field): Escape and Backspace do its work from the
  keyboard. A mouse or pen press keeps focus in the input, or moves it
  there; a touch press leaves focus where it was, so the virtual keyboard
  doesn't open (Autocomplete's rule for its inline list). A key or a screen
  reader's click moves focus to the input after clearing, since the button
  hides. TextField's `clear` part shares the presses
  (`components/clear-press.ts`), but a touch focuses its input, so a phone's
  keyboard stays open: text is cleared to type other text, while taking out
  every tag is often all the user wanted. Select's and Combobox's
  clear buttons in #362 take its name and attributes, and their own specs
  decide where a tap leaves focus (decided by the coordinating session,
  delegated by @tenphi on 2026-12-24).
- **The create option** (`create`, with suggestions and
  `allowsCustomValue`) is a row after the options offering the typed text
  as a new value, as UI SDK's `ComboboxCreate` and UI Kit's typed-text row.
  It shows while the trimmed text names no option (its text or its key, not
  the filter's only match) and isn't a value already, once normalized, and
  never while disabled or read-only. The arrows and the page keys reach it as
  the last option, the option count includes it, and Enter or a press on it
  adds the text as Enter on unhighlighted text would, without the "only
  match" rule: the same checks and refusals, and reason `commit`. Its name
  is `createLabel(text)`, `Add "Cara"`; its content is the consumer's.
- **It is a row, not an item** (settled while building; decided by the
  coordinating session, delegated by @tenphi on 2026-12-24). It has no key, so
  `focusedKey` is `null` while it is highlighted, `isEmpty` and the `empty`
  part still speak of the options alone, and `shouldHighlightFirstMatch`
  never picks it: Enter then adds the text anyway. With no `empty` part, it
  keeps the list open when nothing matches, and the arrows open the list on
  it when no option can be highlighted. Virtualized, it follows the rows in
  the flow, whose height is then the list's padding, and `aria-setsize`
  counts it.
- **Combobox's switch** (decided by the coordinating session, delegated by
  @tenphi on 2026-12-24). The row's code is `autocomplete/create.ts`, which
  a composer of Autocomplete calls and gives a `create` part. Autocomplete
  itself has no such part: it reports an option by its key and has no value
  to add to, so a part of its own could never show. Its `api.addRow()`
  is all it carries, about 150 bytes; the rest is in TagField's bundle
  only.

## Tag placement

The tags go below the input (the `tagList` outside the `wrapper`, UI
Kit's default) or inside the input's box (the `tagList` inside the
`wrapper`, before the input). TagField reads which from the DOM, as the
parts attach and when they move (Open questions 2); nothing is placed or
moved by UniAria.

- **Below.** The arrows in the input move the caret only. Tab goes from
  the input to the tags, in DOM order.
- **Inside.** ArrowLeft with the caret at the start of the text and
  nothing selected goes to the last tag, as Backspace in the empty input
  does, and closes the list. On the last tag, ArrowRight goes back to the
  input with the caret at the start, and on the first tag ArrowLeft stays
  (no wrapping while inside). Right to left, the two arrows swap
  (`isRtl`). Shift, Alt, Ctrl or Meta with an arrow stays text editing.
  Shift+Tab goes from the input to the tags, which come first in DOM
  order.

The server render has no DOM to read; placement is read when the parts
attach, before a key can reach them.

## Keyboard

On the input. Keys with Ctrl or Meta, keys during an IME composition, and
a `keydown` already prevented (a consumer's handler merged first) are
left alone, as in Autocomplete.

| Key                                   | Behavior                                                                                                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter, with text                      | Adds the text ([Adding tags](#adding-tags)). Prevented.                                                                                                                                                                                 |
| Enter, on a highlighted option        | Toggles it; with text typed, a picked one is refused as a duplicate (Suggestions). Prevented.                                                                                                                                           |
| Enter, empty input                    | Prevented; nothing happens, and a surrounding form doesn't submit (Open questions 3).                                                                                                                                                   |
| A delimiter                           | Adds the text before the caret. Prevented: the delimiter isn't typed.                                                                                                                                                                   |
| Backspace, empty input                | Focuses the last tag that can be removed, without removing it, and closes the list. Prevented. A repeat does nothing, so a held Backspace stops at the empty input. With no such tag, left to the browser (Open questions 4).           |
| Escape                                | List open: closes it, keeping the text (Autocomplete's). Closed with text: clears the text and any refusal, prevented. Closed and empty with a refusal showing: clears it, prevented. Otherwise not handled, so a dialog around closes. |
| ArrowLeft (ArrowRight, right to left) | Inside placement, at the start of the text: the last tag ([Tag placement](#tag-placement)). Otherwise the caret moves.                                                                                                                  |
| ArrowDown, ArrowUp, Alt+Arrows        | With suggestions: Combobox's. Without: left to the browser.                                                                                                                                                                             |
| PageDown, PageUp, Home, End           | With suggestions: Combobox's. Without: left to the browser.                                                                                                                                                                             |
| Tab, Shift+Tab                        | Left to the browser. Moving to a tag adds the text; leaving the field adds it with `shouldCommitOnBlur`. The list closes.                                                                                                               |
| Printable, Delete, paste              | Edit the text, and clear a refusal; a paste may add values (Adding tags). With suggestions, the filter follows and the list opens, as in Combobox.                                                                                      |

On a tag, TagGroup's keys, with typeahead off, and these:

| Key                   | Behavior                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| ArrowLeft, ArrowRight | TagGroup's; inside placement, ArrowRight on the last tag goes to the input, ArrowLeft on the first stays (Tag placement). |
| Delete, Backspace     | TagGroup's: removes the focused tag unless it is locked; repeats do nothing.                                              |
| Escape                | Focuses the input, prevented (UI Kit, UI SDK).                                                                            |
| A printable character | Focuses the input, caret at the end, where the character is typed (UI Kit).                                               |
| Enter, Space          | TagGroup's `action`, which TagField ignores. Never submits.                                                               |
| Tab, Shift+Tab        | Left to the browser: the tags are one tab stop.                                                                           |

## ARIA and state attributes per state

| State                         | Part           | Attributes                                                                                                                                                  |
| ----------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| always                        | input          | Field's control attributes; `aria-describedby` = the description, the error while shown, then the value description and the Backspace hint while they apply |
| without suggestions           | input          | no `role` (a text field)                                                                                                                                    |
| with suggestions              | input          | Combobox's: `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`                                        |
|                               | list           | Autocomplete's, `aria-multiselectable="true"`                                                                                                               |
| no values                     | tagList        | `hidden`                                                                                                                                                    |
| values                        | tagList        | `role="grid"`, `aria-label`, `aria-labelledby`, `tabindex="-1"` (a tag is the tab stop)                                                                     |
|                               | tag            | TagGroup's: `role="row"`, `aria-label`, `tabindex`, `aria-describedby` = its description, its error, the removal hint                                       |
| a locked value                | tag            | `aria-disabled="true"`, `data-disabled`; its `tagRemove` `hidden`                                                                                           |
|                               | option         | `aria-disabled="true"`, `aria-selected="true"`                                                                                                              |
| a value `validateTag` refuses | tag            | `data-invalid`, described by the message                                                                                                                    |
| a refusal shows               | input          | `aria-invalid="true"`; the error part shown, `errorText` holding the message; `data-invalid` on the named parts                                             |
| required, no values           | input          | `aria-required="true"`, `required`                                                                                                                          |
| required, values              | input          | `aria-required="true"`, no `required`                                                                                                                       |
| full                          | named parts    | `data-full`; options that aren't values `aria-disabled="true"`                                                                                              |
| disabled                      | input, buttons | `disabled`; the tags out of the Tab order (TagGroup's disabled group); `clear` `hidden`                                                                     |
| read-only                     | input          | `readonly`; the tag list `aria-readonly="true"`, every `tagRemove` and the `clear` `hidden`                                                                 |
| any                           | hiddenSelect   | `multiple`, `aria-hidden="true"`, `tabindex="-1"`, one `<option value={key} selected>` per value; `disabled` while disabled                                 |

## Focus

DOM focus is in the input or on a tag (or its remove part, after a screen
reader clicks it). The highlighted option is `aria-activedescendant`, as
in Combobox.

- **Focus within** counts the input, the tags and their remove parts, the
  buttons and the popup as one; `focusChange` reports it once. The window
  losing focus isn't leaving, as in Autocomplete.
- **Leaving** adds the text first (with `shouldCommitOnBlur`), then
  reports `focusChange(false)`, so a form that checks on blur and a Save
  button pressed to leave both see the new value (UI Kit).
- **To the tags**: Tab, Shift+Tab, Backspace in the empty input, and the
  arrows when inside. **Back to the input**: Escape and typing on a tag,
  ArrowRight from the last tag when inside, and Shift+Tab or Tab.
- **A tag removed** with focus on it: TagGroup's recovery, then the input
  when no enabled tag is left (Removing tags).
- **A press** on a tag focuses it (TagGroup's) and closes the list,
  keeping the text. A press on `tagRemove` moves no focus (TagGroup's).
  A press on the wrapper outside a control of its own focuses the input
  (Autocomplete's). A press on the clear button: Clearing and creating.
- **Picking** an option keeps focus in the input.
- **A failed submit** focuses the input (Forms).

## Pointer and touch

- **The input, the button, the options and the popup** behave as in
  Combobox. The popover is non-modal: a press outside reaches its target,
  so a Save button outside saves on the first press, after the text was
  added as focus left.
- **The wrapper** is Autocomplete's: a press outside a control of its own
  focuses the input; with the tags inside, a press on a tag is the tag's.
- **Tags** are TagGroup's: a press focuses the tag; a press on
  `tagRemove` removes it, and a press on a locked tag only focuses it.
- **The clear button:** Clearing and creating.

## Descriptions and announcements

- **The input's description** (Resolved questions 10) adds, after Field's
  description and error, two hidden texts (`createDescription`):
  `valueDescription(labels)` while there are values ("Selected: Ana,
  Bo."), so a screen reader hears what is already added, and
  `backspaceDescription` while a tag can be removed, only after a key or
  on a desktop screen reader, as TagGroup's removal hint. A long list
  makes a long description: a `valueDescription` can summarize ("12
  selected").
- **Added and removed**, politely, once the change took: "Added Ana" from
  `addAnnouncement`, "Removed Ana" from `removeAnnouncement` (TagGroup's
  for its own removals). Several values in one change are one
  announcement. The consumer's changes say nothing (Resolved questions 9).
- **Refusals**: [Refusals](#refusals).
- **The option count** (step 2): Autocomplete's, from
  `optionCountAnnouncement`. Only while focus is in the field: the input, a
  tag, a button or the list (#576).

## Forms

| Field    | Form value | Hands Field | Submits natively through               | Focused after a failed submit | Default trigger |
| -------- | ---------- | ----------- | -------------------------------------- | ----------------------------- | --------------- |
| TagField | `string[]` | `value`     | the hidden `<select>`, else `formdata` | the input                     | `change`        |

- **The value** is the form's under the field's `name` while bound, as
  every field's. The input holds only the text being typed, so it has no
  `name` and submits nothing.
- **After Back,** values from the start that the browser leaves unselected in
  the hidden `<select>` go, in one change with the reason `input` (#583). It
  doesn't know the tags a person added, so those are lost (#586).
- **The trigger** is `change`, as for a selection (UI Kit's tag field
  validates on change): a value changes only when a tag is added or
  removed, never per keystroke.
- **Required** means at least one value: `[]` is empty to Form. The input
  carries `aria-required` while required, and native `required` only
  while there are no values, so a native form outside UniAria's Form
  blocks an empty field at the input, which can take focus (Combobox puts
  it on its input too). Text left in the input is added as focus leaves,
  before the submit's click.
- **Native submission**: the `hiddenSelect` part, a `<select multiple>`
  with one selected `<option>` per value, submits them under its `name`
  (Select's approach; an element can't create one hidden input per value
  in the consumer's markup). In a Form without one, the `formdata` event
  adds them.
- **Reset** returns the value to its default (Field's bindable reset), the
  text to `defaultInputValue`, and clears a refusal.
- **A refusal** that shows at submit fails the check (Refusals; Open
  questions 8).

## Agent bridge

| Kind        | State                                                             | Actions                                                                                                            | Items                                            |
| ----------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `tag-field` | `value` (a list), `query` ← `inputValue`; `open` with suggestions | `add` (`text`), `remove` (`items`), `setValue` (`items`), `clear`, `setQuery` (`text`); `setOpen` with suggestions | the options, then the values that aren't options |

UI SDK's combobox with `multiple` is kind `combobox`, but a TagField
without suggestions has no list, and `add` and `remove` are its own, so
the kind is the definition's name, as TagGroup's (Resolved questions 12).

- `add` runs the path Enter runs on the text, with its checks: a refused
  text fails with "changed nothing".
- `remove` runs the path a tag's Delete runs, so locked values refuse it.
- `setValue` adds the keys it gives that aren't values, through the
  checks, and removes the values it leaves out that aren't locked.
- `clear` is the clear button's path, with reason `clear` and source
  `agent`.
- Items list the options and the custom values with their tags' texts,
  so a label resolves to a key for `remove` and `setValue`. The list isn't
  closed: custom values pass the bridge, and TagField's own checks refuse
  what a person couldn't add.

Every entry also reports `disabled`, and `errors` while Field shows one.
Disabled and read-only refuse every action, as for every component.

## Styling tokens

| Token                                                                | On                                | Meaning                                                                                                           |
| -------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `data-focus-within`, `data-focus-visible`                            | named parts                       | Focus is in the field, from the keyboard.                                                                         |
| `data-disabled`, `data-readonly`, `data-required`, `data-invalid`    | named parts                       | Field's; `data-invalid` also while a refusal shows.                                                               |
| `data-full`                                                          | named parts                       | `maxTags` values are there.                                                                                       |
| `data-open`, `data-entering`, `data-exiting`                         | named parts                       | With suggestions: Popover's.                                                                                      |
| `data-empty`                                                         | named parts                       | With suggestions: no option matches.                                                                              |
| `data-loading`                                                       | named parts                       | With suggestions: Autocomplete's.                                                                                 |
| TagGroup's tag tokens                                                | tag, tagRemove                    | `data-focused`, `data-focus-visible`, `data-hovered`, `data-pressed`, `data-disabled` (locked), `data-removable`. |
| `data-invalid`                                                       | tag                               | `validateTag` refuses the value.                                                                                  |
| Listbox's option tokens, `data-matched`                              | option, optionText                | As in Combobox; `data-selected` on the picked options.                                                            |
| `data-focused`, `data-focus-visible`, `data-hovered`, `data-pressed` | create                            | As on an option.                                                                                                  |
| `hidden`                                                             | tagList, clear, create, tagRemove | Written while there are no tags, nothing to clear, nothing to create, or a tag can't be removed.                  |

No CSS variables. `hidden`, the popover's positioning and the hidden
select's visually hidden styles are the only styles UniAria writes.
Whether there are values is the tag list's `hidden`, or `value` read in a
selector (a placeholder shown only for the first value).

## Expected spoken output

Derived from Field's, Combobox's and TagGroup's probed phrases, with a
label "Recipients"; the scenarios will probe them:

| State                                    | Spoken phrase                                                                                                                                              |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the input, no values                     | `textbox, Recipients`                                                                                                                                      |
| two values, after a key                  | `textbox, Recipients, Selected: Ana, Bo. Press Backspace to go to the selected values.`                                                                    |
| required, no values                      | `textbox, Recipients, required`                                                                                                                            |
| a refusal                                | `textbox, Recipients, ana@, "ana@" is not a valid value Selected: Bo. Press Backspace to go to the selected values., invalid`                              |
| with suggestions, closed                 | `combobox, Recipients, Selected: Ana, Bo. Press Backspace to go to the selected values., has popup listbox, not expanded, autocomplete in list, 1 control` |
| the list                                 | `listbox, Recipients, orientated vertically, multi-selectable`                                                                                             |
| the tag list                             | `grid, Selected values Recipients`                                                                                                                         |
| a tag, after a key                       | `row, Ana, Press Delete to remove tag.`                                                                                                                    |
| a locked tag                             | `row, You, disabled`                                                                                                                                       |
| a tag `validateTag` refuses, after a key | `row, ana@, Enter an email address Press Delete to remove tag.`                                                                                            |
| its `tagRemove` part                     | `button, Remove Ana`                                                                                                                                       |
| the clear button                         | `button, Clear all Recipients`                                                                                                                             |
| the create option, highlighted           | `combobox, Recipients, an, …, active descendant Add "an", …`; in the list, `option, Add "an", not selected, position 3, set size 3`                        |
| Ana added                                | `polite: Added Ana`                                                                                                                                        |
| Ana removed with Delete                  | `polite: Removed Ana`, after the phrase of the tag that took focus                                                                                         |
| a refusal shown                          | Field's error announcement: `"ana@" is not a valid value`                                                                                                  |
| the hidden select                        | nothing                                                                                                                                                    |

Heard with the real screen readers on 2026-12-24 (step 3), in React and the
elements alike:

| State                          | VoiceOver                               | NVDA                                       |
| ------------------------------ | --------------------------------------- | ------------------------------------------ |
| the create option, highlighted | `Add "an" (3 of 3)`                     | `Add an, not selected, 3 of 3`             |
| Space on the clear button      | `Recipients edit text. Removed Ana, Bo` | `Removed Ana, Bo. Recipients, edit, blank` |

## Adapter surface

```tsx
// React
const recipients = useTagField({
  validateTag: (value) => EMAIL.test(value) || 'Enter an email address',
  onValueChange: setRecipients,
  value: recipientList,
});
const tags = useTagFieldState(recipients, (s) => s.tags);
return (
  <div {...recipients.parts.root}>
    <label {...recipients.parts.label}>Recipients</label>
    <div {...recipients.parts.wrapper}>
      <input {...recipients.parts.input} />
    </div>
    <div {...recipients.parts.tagList}>
      {tags.map((tag) => (
        <div key={tag.key} {...recipients.getItemProps('tag', tag.key)}>
          <div {...recipients.getItemProps('tagCell', tag.key)}>
            {tag.textValue}
            <button {...recipients.getItemProps('tagRemove', tag.key)}>
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
    <p {...recipients.parts.error}>
      <span {...recipients.parts.errorText} />
    </p>
  </div>
);
```

Vue is the same with `useTagField` and `useTagFieldState` from
`@uniaria/vue/tag-field`, called in `setup()`.

```html
<!-- Custom elements: the consumer renders the tags from tagschange -->
<uni-tag-field id="recipients">
  <label data-element="Label">Recipients</label>
  <div data-element="Wrapper"><input data-element="Input" /></div>
  <div data-element="TagList"></div>
  <p data-element="Error"><span data-element="ErrorText"></span></p>
  <select data-element="HiddenSelect" name="recipients"></select>
</uni-tag-field>
<script>
  const list = recipients.querySelector('[data-element="TagList"]');
  recipients.addEventListener('tagschange', ({ detail: tags }) => {
    const keys = new Set(tags.map((tag) => tag.key));
    for (const row of [...list.children]) {
      if (!keys.has(row.dataset.key)) row.remove();
    }
    for (const tag of tags) {
      const selector = `[data-element="Tag"][data-key="${CSS.escape(tag.key)}"]`;
      if (!list.querySelector(selector)) list.append(renderTag(tag));
    }
  });
</script>
```

`renderTag` builds the `Tag`, `TagCell` and `TagRemove` elements, each
with the tag's `data-key`. The update keeps the rows that stay, since
removing a focused row from the document would blur it; values are only
appended and removed, so order holds unless a controlled value reorders
them. The docs page shows the whole of it.

`@uniaria/core/tag-field` exports `tagField`, and the element registers
from the same subpath of `@uniaria/elements`. Attributes:
`has-suggestions`, `allows-custom-value`, `disabled-keys`, `delimiters`,
`max-tags`, `commit-on-blur`, `disabled`, `readonly`, `required`,
`invalid`, `tag-list-label`, `backspace-description`, `remove-label`,
`remove-description`, `clear-label`, `labelled-by`, `described-by`,
Combobox's suggestion attributes and Form's field attributes; properties
`value` (controlled), `defaultValue`, `inputValue`, `items`,
`normalizeTag`, `validateTag`, `getTagTextValue`, `valueDescription`,
`addAnnouncement`, `removeAnnouncement`, `rejectionMessage`,
`createLabel` and `optionCountAnnouncement`; events `valuechange`,
`inputchange`, `openchange`, `focuschange`, `tagschange` and
`renderedkeyschange`; methods `open()`, `close()` and `clear()`.

## Mapping from Cube UI Kit

UI Kit's names that differ are listed here once, for the migration:

- **TagInput** becomes TagField: it has a label, so it is a `<Name>Field`.
- Options given as children or `items` turn its input into a combo box;
  here `hasSuggestions` does (Open questions 1), and the options are
  `items` with Listbox's accessors.
- `tagProps(value)` splits: a string `children` is `getTagTextValue`,
  `isDisabled` is `disabledKeys`, and a theme or an icon is the consumer's,
  rendered from `tags`.
- `isClearable` is rendering the `clear` part; `onClear` is a
  `valueChange` with reason `clear`.
- `tagPlacement` is where the consumer puts the `tagList` (Open questions
  2); `hidePlaceholderWithTags` is the consumer's, from `value`.
- `emptyLabel` is the `empty` part's content; `hideTrigger` leaves the
  `button` part out.
- `isIdentifier`, `inputMode`, `enterKeyHint` and `autoComplete` are the
  consumer's attributes on the input; `inputHints` gives them.
- `direction`, `shouldFlip`, `overlayOffset` and `containerPadding` are
  `positionArea`, `positionTryFallbacks` and the consumer's margins.
- `onChange` is `onValueChange`; `onFocus` and `onBlur` are
  `onFocusChange`; an `onKeyDown` that prevents a key is the consumer's
  handler merged first.
- **Kept:** `delimiters`, `validateTag`, `normalizeTag`, `maxTags`,
  `shouldCommitOnBlur`, `allowsCustomValue`, `disabledKeys`, `filter`,
  `popoverTrigger`, `isLoading`, `value`, `inputValue` and their
  defaults; Enter never submitting; Backspace reaching the last tag
  without removing it, and a held one stopping at the empty input; Tab
  into the tags adding the text and a press keeping it; Escape and typing
  on a tag going back to the input; refused text staying with its
  message, duplicates leaving the input; values already there marked
  invalid; the input's description; "Added" and "Removed"; locked tags;
  the arrows between the input and the tags inside the box; the remembered
  option texts; the messages' English texts.
- **Not copied:** custom values listed in the popup (Not part of
  TagField); a case-sensitive match once custom values are allowed
  (Resolved questions 13); `normalizeTag` running before options are
  matched (Resolved questions 13); the first match highlighted by default
  (Open questions 5); the button's "Show options", which is Combobox's
  "Show suggestions" here.

## Differences from Cube UI Kit, React Aria, the APG and UI SDK

| #   | Topic                     | Cube UI Kit                                              | React Aria (`useComboBox` multiple, `useTagGroup`)     | The APG and UI SDK                                   | UniAria                                                                    |
| --- | ------------------------- | -------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | Structure                 | Its own field on React Aria's tag hooks                  | A multiple combo box; tags are the consumer's TagGroup | APG: no pattern; UI SDK: chips in a combobox         | A field composing Autocomplete, Popover and TagGroup                       |
| 2   | Free-form values          | Without options                                          | Custom text stays text; no tags from it                | UI SDK: options only                                 | Without suggestions, or with `allowsCustomValue`                           |
| 3   | The input's role          | Text field without options, combo box with               | Combo box                                              | UI SDK: combo box                                    | UI Kit's (Resolved questions 5)                                            |
| 4   | Enter on an empty input   | Never submits                                            | Submits while the list is closed                       | HTML and UI SDK: submits                             | Never submits (Open questions 3)                                           |
| 5   | Delimiters and paste      | `delimiters`, a split paste                              | None                                                   | UI SDK: none                                         | UI Kit's                                                                   |
| 6   | Backspace, empty input    | Focuses the last removable tag                           | —                                                      | UI SDK: removes the last chip                        | UI Kit's (Open questions 4)                                                |
| 7   | Arrows to the tags        | Inside the box only                                      | —                                                      | UI SDK: ArrowLeft at the start, always               | UI Kit's, placement read from the DOM (Open questions 2)                   |
| 8   | Tags in the Tab order     | One tab stop                                             | One tab stop (its TagGroup)                            | UI SDK: none, `tabindex="-1"` chips                  | One tab stop, none while empty (Resolved questions 6)                      |
| 9   | Escape, typing on a tag   | Back to the input                                        | Escape clears the selection                            | UI SDK: Escape back to the input                     | Back to the input                                                          |
| 10  | Picking                   | Toggles; the list stays open                             | Toggles; the list stays open; the text clears          | UI SDK: toggles                                      | Toggles; open; the text clears (Resolved questions 18)                     |
| 11  | Typed text naming options | Exact label, then key; case-sensitive with custom values | —                                                      | UI SDK: the highlighted option                       | Exact, then ignoring case and accents, then key (Resolved questions 13)    |
| 12  | Duplicates                | Refused with a message                                   | Can't happen (a toggle)                                | UI SDK: can't happen                                 | Refused with a message (Resolved questions 4)                              |
| 13  | Per-tag validation        | `validateTag`, invalid chips                             | None                                                   | UI SDK: none                                         | UI Kit's, custom values only                                               |
| 14  | A limit                   | `maxTags`, refused with a message                        | None                                                   | UI SDK: `maxSelected` disables options               | Both: typed text refused, options disabled (Resolved questions 15)         |
| 15  | Announcements             | "Added …", "Removed …"                                   | None of its own                                        | APG pill list: "… removed"; UI SDK: "France removed" | UI Kit's (Resolved questions 9)                                            |
| 16  | The input's description   | "Selected: …" and the Backspace hint                     | The values (`ComboBoxValue`)                           | —                                                    | UI Kit's (Resolved questions 10)                                           |
| 17  | Forms                     | The form holds the array; no native submission           | Hidden inputs per value                                | UI SDK: hidden inputs per value                      | Form's value, a hidden `<select multiple>` outside (Resolved questions 11) |
| 18  | Required                  | A rule                                                   | `required` while the selection is empty                | —                                                    | React Aria's (Forms)                                                       |
| 19  | Clearing                  | A clear button, locked chips stay                        | —                                                      | UI SDK: `ComboboxClear`                              | UI Kit's, as a part (step 3)                                               |
| 20  | Creating                  | The typed text as its own row                            | —                                                      | UI SDK: `ComboboxCreate`                             | A `create` part (step 3, Open questions 6)                                 |
| 21  | Locked values             | `tagProps` `isDisabled`                                  | Disabled keys skipped                                  | —                                                    | `disabledKeys`, focusable (Resolved questions 7)                           |
| 22  | First match highlighted   | Yes                                                      | No                                                     | UI SDK: yes                                          | No, `shouldHighlightFirstMatch` (Open questions 5)                         |
| 23  | Overflow                  | Wraps                                                    | —                                                      | UI SDK: "+N"                                         | The consumer's (Not part of TagField)                                      |

Vaadin's accessibility issue #3711, the selected values announced on a
combo box's input, is met by the input's description.

## Deviations from the WAI-ARIA pattern

- **Multiple selection in a combo box.** The APG's combobox has no keys
  for it. Enter and a press toggle an option and the list stays open, as
  Autocomplete's multiple mode, React Aria and UI SDK do.
- **Enter on an empty input** doesn't submit the form (Open questions 3).
  This departs from HTML's implicit submission, not from an ARIA pattern.
- **Keys between two widgets.** Backspace in the empty input and the
  arrows inside the box move focus from the text field or combo box to
  the grid of tags. No pattern covers a text field and a grid together;
  each keeps its own keys otherwise.
- **The tags** deviate from the layout grid as TagGroup's do (TagGroup
  spec, Deviations).

## Changes outside this spec

- **Root AGENTS.md:** TagField joins the roadmap and the fields (Behavior
  lives in definitions), its actions join the list of actions, and its
  hidden `<select>` joins the element-owned parts.
- **Autocomplete** (composition spec): `hasList` (default `true`, for
  definitions, no attribute). While it is `false` the input is a plain
  text field: no combobox attributes, no `autocomplete`, `autocorrect` or
  `spellcheck`, no keys handled, nothing opens, filters or is announced.
  In step 3, `api.addRow()`, for a row after the options that is no item:
  the create option (Open questions 6; Clearing and creating).
- **TagGroup:** two props for composers, without attributes:
  `allowsTypeahead` (default `true`), and `getFocusFallback()`, the
  element focus goes to when the focused tag leaves and no enabled tag is
  left (`createRovingFocus`'s `fallback`). Its spec's pointers to "a later
  TagField" point here.
- **Field:** a composer's own error, the refusal, shown ahead of the
  form's: `aria-invalid`, `data-invalid`, the error part shown,
  `errorText` holding it, `isErrorShown`, announced as an error that
  appears and again for a repeat; and counted by Form's submit check (Open
  questions 8).
- **Form spec:** a TagField row in Fields in a form.
- **Agent bridge spec:** a `tag-field` row in the Components table.
- **Listbox:** the composer's virtual highlight can be on no option and
  still be the keyboard's, so hover doesn't take it from the create option.
- **TextInput's composition:** text that TagField or Combobox writes for the
  user (a pick, an addition, a clear) ends an input method's composition, as
  TextField's clear does. A phone's keyboard composes every word, so a tap on
  an option used to leave the typed text on screen.
- **Change details spec:** `commit` also covers typed, pasted and blurred
  text added as tags; `clear` already covers the clear button and a tag's
  removal.
- **Combobox's catch-up** (#362): the create option and the clear button
  reuse step 3's, in Combobox's own spec change.
- **`checkPattern`:** a tag field pattern: the input is named, the tag
  list is named and hidden while empty, every tag is named and holds a
  `gridcell`, the tags are one tab stop, and Backspace in the empty input
  reaches the last tag.
- **`@uniaria/styles`:** a TagField style from TextField's box, TagGroup's
  tags and Combobox's list.
- **Docs:** `docs/components/tag-field.mdx` with live demos, in Button's
  shape, and the `uniaria-build` skill's component list.

## Resolved questions

Decided under the owner's blanket approval (owner, 2026-12-08, #362).

1. **Level and name.** (a) A field, TagField: Field around a text input
   and a TagGroup, with a form value (TagGroup spec, Resolved questions
   12). (b) Combobox with a `multiple` mode (UI SDK). Decided: (a), as the
   owner put it: several values need a design like TagGroup's.
2. **Composition.** (a) Always Autocomplete, with `hasList: false`
   without suggestions, plus Popover and TagGroup. (b) TextInput and Field
   without suggestions, Autocomplete with them. Decided: (a): `ctx.use()`
   composes in `setup()`, once, so one definition can't switch between
   two compositions; and one text input that drives a list stays one.
3. **The value.** (a) `readonly string[]` of option keys and custom texts,
   in the order added, never two alike. (b) Items or objects. Decided:
   (a): Listbox's and Select's type, and what a form submits.
4. **Duplicates.** (a) Always refused, with a message, the text leaving
   the input. (b) Allowed. (c) Dropped silently. Decided: (a) (UI Kit): a
   key can't be two tags, and the user hears why nothing was added.
5. **The input's role.** (a) A text field without suggestions, a combo box
   with them (UI Kit). (b) Always a combo box. Decided: (a): a combo box
   with no list announces a popup that never comes.
6. **The tags in the Tab order.** (a) One tab stop after or before the
   input, in DOM order, hidden and out of the order while empty, with
   typeahead off (TagGroup's promise). (b) No tab stop, reached only by
   Backspace and the arrows (UI SDK). Decided: (a): Tab is how most
   keyboard users find them.
7. **Locked values.** (a) `disabledKeys`, one prop for locked tags and
   unpickable options, TagGroup's focusable disabled tags. (b) A separate
   `lockedKeys`. Decided: (a): UI Kit's `isDisabled` chip does both, and a
   locked option is one the user can't toggle.
8. **Refusals.** (a) The field's error while they show, ahead of the
   form's, the text staying (UI Kit). (b) A live announcement only.
   Decided: (a): sighted users see it next to the field, and the input
   reads as invalid.
9. **Announcements.** (a) "Added …" and "Removed …", polite, for the
   user's changes only. (b) The grid as a live region (React Aria).
   Decided: (a): focus is in the input as values are added, so the grid's
   region would say nothing then.
10. **The input's description.** (a) The values and the Backspace hint, as
    hidden descriptions (UI Kit). (b) Nothing; the tags speak for
    themselves. Decided: (a): Vaadin #3711, a screen reader on the input
    otherwise can't tell what is added.
11. **Forms.** (a) `string[]` under the name, trigger `change`, `[]`
    empty, a hidden `<select multiple>` for native posts, the input
    unnamed. (b) Hidden inputs per value (React Aria, UI SDK). Decided:
    (a): an element can't create inputs in the consumer's markup, and
    Select's hidden `<select>` already submits several values.
12. **The agent kind.** (a) `tag-field`, one kind with and without
    suggestions. (b) `combobox` with suggestions and `input` without (UI
    SDK's names). Decided: (a): `add` and `remove` are no combo box's
    actions, and one kind per definition is easier to target (TagGroup
    spec, Resolved questions 13).
13. **Typed text naming an option.** (a) The exact text, then the text
    ignoring case and accents, then the key, then the filter's only match
    for Enter, a delimiter and blur; `normalizeTag` and `validateTag` for
    custom values only. (b) UI Kit's: `normalizeTag` first, and a
    case-sensitive match once custom values are allowed. Decided: (a):
    Combobox's rules, so "production" adds Production in both fields, and
    an option is valid because the consumer listed it.
14. **Escape.** (a) Closes the list, then clears the text, then clears a
    refusal, then passes (UI Kit). (b) Reverts the text, as Combobox.
    Decided: (a): a tag field has no settled text to revert to.
15. **The limit.** (a) `maxTags`: typed and pasted values past it refused
    with a message, unpicked options disabled. (b) A form rule only.
    Decided: (a): UI Kit's message for text and UI SDK's disabled options
    for the list; a limit that only flags the field stays a `validate`.
16. **Typed text means add.** (a) Enter on a picked option while text is
    typed refuses it as a duplicate (UI Kit). (b) It unpicks it, as a
    toggle. Decided: (a): the user typed to add, and removing a value they
    meant to add is the worse mistake.
17. **Tab into the tags.** (a) Adds the text, as leaving does; a press on
    a tag keeps it (UI Kit). (b) Keeps it either way. Decided: (a): Tab is
    how the keyboard leaves the input, and the next Tab leaves the field.
18. **After a pick.** (a) The text clears and the list stays open, the
    highlight on the option (React Aria, UI Kit). (b) The list closes, as
    Combobox. Decided: (a): several picks in a row are the point.

## Open questions

Each is built as recommended under the blanket approval unless the owner
answers otherwise.

1. **What turns suggestions on.** (a) A `hasSuggestions` prop, attribute
   `has-suggestions`. (b) `items` being set (UI Kit). (c) A list part
   being rendered. Recommendation: (a): a server-side search starts with
   no items and must still be a combo box, and the parts aren't known on
   the server render.
2. **How the behavior knows where the tags are.** (a) From the DOM: the
   tag list inside the wrapper is "inside". (b) A `tagPlacement` prop
   (UI Kit). Recommendation: (a): the markup decides the layout, and a
   prop could contradict it.
3. **Enter on an empty input.** (a) Never submits, prevented (UI Kit).
   (b) Submits, as HTML, Combobox, UI SDK and React Aria with the list
   closed do. Recommendation: (a): one Enter too many after the last value
   would send a half-filled form.
4. **Backspace in the empty input.** (a) Focuses the last tag that can be
   removed, and the next Backspace removes it (UI Kit). (b) Removes the
   last value at once (UI SDK). Recommendation: (a): no value is lost to a
   stray key, and the tag is read before it goes.
5. **The first match highlighted by default.** (a) Off, with
   `shouldHighlightFirstMatch` to turn it on (Combobox, Resolved questions
   2). (b) On (UI Kit, UI SDK). Recommendation: (a): Enter then adds what
   was typed, by the same rules with or without a list, and Combobox and
   TagField agree.
6. **The create option.** (a) In step 3, as Autocomplete's `create` part,
   which Combobox's catch-up reuses. (b) Later, with Combobox's catch-up.
   Recommendation: (a): #362 asks for it, and building it once in
   Autocomplete serves both. As built, the code is Autocomplete's and the
   part TagField's (Clearing and creating).
7. **Tags on custom elements.** (a) The consumer renders them from
   `tagschange` (`tags` in the detail), as a virtualized list renders
   from `renderedkeyschange`. (b) UniAria clones a `<template>` into the
   tag list. Recommendation: (a): it keeps the custom-element contract
   (an element never creates nodes in the consumer's tree); (b) would
   change it, for the owner to decide separately.
8. **A refusal at submit.** (a) A refusal still showing fails Form's
   submit check and focuses the input. (b) The form submits the values it
   holds, and the refused text stays behind. Recommendation: (a): a
   recipient silently left out of a sent message is worse than one more
   step.
