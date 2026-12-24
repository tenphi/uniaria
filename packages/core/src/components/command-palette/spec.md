# CommandPalette spec

Status: approved by @tenphi on 2026-12-24

The spec of two components:

- **CommandList** (`commandList`, `name: 'command-list'`) is the control: a
  search field over a list of commands. It has no popup, so it can stand on a
  page, or in a Dialog or a Popover of your own.
- **CommandPalette** (`commandPalette`, `name: 'command-palette'`) is the
  composite: CommandList in a Dialog, with a button and a keyboard shortcut that
  open it.

This follows MenuList and Menu.

## Summary

A person presses ⌘K, types a few letters, and presses Enter. The best match is
always highlighted, so Enter runs it. A command can be:

- **an action:** it reports `action`, and may take a while;
- **a link:** it goes to its address;
- **a way to more commands:** "Change theme" shows "Light" and "Dark" in place of
  the first list. That second list is called a page.

How it is made:

- **WAI-ARIA pattern:** a [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)
  driven from a search field with `aria-activedescendant`. The APG has no command
  palette.
- **Builds on:** Field and TextInput with `ctx.use()`; what Autocomplete does
  with its text (the filter, the count, the loading delay, the presses) and how
  MenuList names an item, as code they share; Dialog; `registerShortcut`. Why not
  Autocomplete itself: [Settled while building](#settled-while-building).
- **Owner:** none.
- **Custom elements:** yes, `<uni-command-list>` and `<uni-command-palette>`,
  hosting consumer markup.
- **Level:** controls, not fields: neither has a form value.

### What is new

Autocomplete in a Dialog already filters and highlights. These are missing, and
each one is easy to get wrong by hand:

| Missing today                                                                 | Here                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------- |
| Commands are read as options, so a screen reader says "not selected"          | [Read as commands](#read-as-commands)       |
| Running a command selects it                                                  | Nothing is selected                         |
| Nothing is highlighted before typing or after deleting, so Enter does nothing | [The highlight](#the-highlight)             |
| Links, shortcuts and pending actions                                          | [Running a command](#running-a-command)     |
| Pages                                                                         | [Pages](#pages)                             |
| Closing after a command, starting over the next time                          | [Opening and closing](#opening-and-closing) |

### Build steps

Each with its own scenarios and pull requests:

1. **CommandList:** actions, links, shortcuts, pending actions.
2. **CommandPalette:** the dialog, its shortcut, closing and starting over.
3. **Pages,** in both.

### Not part of it

- **Running a command's shortcut.** The list shows it; the app runs it with
  `registerShortcut()`, so it works while the palette is closed. As Menu's.
- **A palette in a popover.** Put CommandList in a Popover and close it in
  `onAction`. The docs show how.
- **Commands to choose from** (radios, checkboxes). Use Autocomplete, which has a
  selection.
- **Recent commands, and one that always shows** ("Ask the assistant"). `items`
  and a `filter` function do both. The docs show how.
- **Searching every page at once.** Later, if somebody needs it.

## Anatomy

CommandList:

| Part     | Element            | Attributes UniAria owns                                                                                                                                   | Notes                                                                                   |
| -------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| root     | any; usually `div` | state attributes                                                                                                                                          | Optional. Around the others.                                                            |
| label    | `label`            | Field's                                                                                                                                                   | Optional. Names the field and the list.                                                 |
| wrapper  | any; usually `div` | state attributes                                                                                                                                          | Optional. The box around the field and the back button.                                 |
| back     | `button`           | Button's; `tabindex="-1"`, `hidden` on the first page                                                                                                     | Optional, for a mouse or a finger. A press keeps focus in the field. Its name is yours. |
| input    | `input`            | `aria-autocomplete="list"`, `aria-controls`, `aria-activedescendant`, `enterkeyhint="go"`, and Autocomplete's `autocomplete`, `autocorrect`, `spellcheck` | Use `type="search"`. No `role="combobox"` ([Read as commands](#read-as-commands)).      |
| scroller | any                | Autocomplete's                                                                                                                                            | Optional.                                                                               |
| list     | any; usually `div` | `role="menu"` ([in a palette](#read-as-commands), from a moment after it opens), `aria-labelledby`, `aria-busy`, `tabindex="-1"`                          | Named like the field, and by the open page's command.                                   |
| empty    | any                | Autocomplete's                                                                                                                                            | Optional. Shown while no command matches.                                               |

The item parts are MenuList's: `item` (`role="menuitem"`), `itemLabel`,
`itemDescription`, `itemShortcut`, `itemExtras`, `group` and `groupLabel`. So a
command's markup is the same in a menu and in a palette. Two more:

- **`itemText`**, Autocomplete's `optionText`: the text you mark the matches in.
- **`page`**, optional: an element around the commands of one page. Its key is the
  command that opens it. `hidden` while the page isn't open.

CommandPalette has Dialog's `trigger`, `title`, `description` and `close`, and its
root is the `<dialog>`. CommandList's parts go inside, without its root. Without
a `label`, the dialog's title names the field and the list too.

Render every command, or only `renderedKeys`, as in Autocomplete. A command that
doesn't match, or is on another page, is `hidden`.

## Props

CommandList has these from the components it is made of, unchanged:

- **Autocomplete's** `items`, `getKey`, `getTextValue`, `isItemDisabled`,
  `getChildren`, `disabledKeys`, `inputValue`, `filter`, `getKeywords`, `locale`,
  `isLoading`, `loadingDelay`, `optionCountAnnouncement`, `isDisabled`,
  `labelledBy`, `inputId`, `listId` and the virtualization props.
- **MenuList's** `getHref`, `getShortcut`, `pendingAnnouncement` and
  `shouldFocusWrap` (`true`).

Its own:

| Prop             | Type                                           | Default                             | Bindable | Change event | Notes                                                              |
| ---------------- | ---------------------------------------------- | ----------------------------------- | -------- | ------------ | ------------------------------------------------------------------ |
| getPageItems     | `(item: Item) => readonly Item[] \| undefined` | `item.pageItems`                    | no       | —            | A command with these opens a page. `[]` is an empty page.          |
| page             | `string \| null`                               | `null`                              | yes      | `pageChange` | The key of the command whose page shows. `null` is the first page. |
| pageAnnouncement | `(name: string, count: number) => string`      | "Change theme, 2 options available" | no       | —            | Property only on the element.                                      |

CommandPalette adds Dialog's `isOpen`, `isDismissable`,
`isKeyboardDismissDisabled` and `shouldRestoreFocus`, and:

| Prop                | Type             | Default | Notes                                                                       |
| ------------------- | ---------------- | ------- | --------------------------------------------------------------------------- |
| shortcut            | `string \| null` | `null`  | Opens and closes the palette from anywhere on the page. Use `'mod+k'`.      |
| shouldCloseOnSelect | `boolean`        | `true`  | Whether a command that ran closes the palette. Attribute `close-on-select`. |

## Events and actions

- **`action`** with the command's key, as MenuList's: an action event, so a
  Promise from `onAction` makes the command pending. Not for a link or a page.
- **`inputChange`**, **`focusChange`**, **`renderedKeysChange`**: Autocomplete's.
- **`pageChange`** with the key, or `null`.
- CommandPalette: Dialog's `openChange` and `dismiss`.

Actions: `openPage(key)` and `back()`; on CommandPalette also `open()` and
`close()`.

## Public state

`inputValue`, `query`, `isFiltered`, `focusedKey` (the highlighted command),
`isEmpty`, `isDisabled`, `isFocusWithin`, `isFocusVisible`, `isVirtualized`,
`renderedKeys` and `renderedSections`, as Autocomplete's; `pendingKeys`, as
MenuList's; `page` and `pageName` (the text of the command that opened it, or
`null`). CommandPalette: also `isOpen` and `isExiting`.

A component that reads none of them renders once. Typing, moving the highlight
and going to another page change only attributes.

## Read as commands

The list is a menu and its commands are menu items, not a combo box with options.
This is what VoiceOver and NVDA say for the second command, on plain HTML
([run 1](https://github.com/tenphi/uniaria/actions/runs/51476452139)):

| Markup                                | NVDA                                 | VoiceOver                        |
| ------------------------------------- | ------------------------------------ | -------------------------------- |
| Options with `aria-selected="false"`  | New folder, **not selected**, 2 of 6 | New folder (2 of 6)              |
| Options without `aria-selected`       | New folder, 2 of 6                   | New folder **selected** (2 of 6) |
| Options, the highlighted one selected | New folder, 2 of 6                   | New folder **selected** (2 of 6) |
| **Menu items**                        | New folder, 2 of 6                   | New folder menu item (2 of 6)    |

Options need a rule per platform to be read right. Menu items don't, and "menu
item" is what a command is: something to run, not a value to pick. Cube UI Kit and
React Aria do the same.

**A palette's list becomes a menu 100 ms after it opens,** or at once if a screen
reader is told of a command sooner. It is none while the palette is closed. Chromium
reports a hidden menu that shows as a menu that opened, and NVDA then often leaves
out the search field ([measured](#settled-while-building)).

## The highlight

Enter must always do what the person sees. So:

- **At first** the first enabled command is highlighted, before any key.
- **It shows while focus is in the component,** and comes back with the focus.
- **Typing, deleting and pasting** highlight the best match.
- **The arrow keys, Page Up and Page Down** move it, and wrap around. They reach a
  disabled command too, so a person hears why it can't run, as in Menu.
- **The mouse** moves it while focus is in the field, and only as the mouse moves.
  A resting mouse never takes it.
- **Home, End and the caret keys** move the caret, and leave it where it is.
- **New results** keep it on a command the person moved to, else highlight the
  first one.
- **Old results never run.** With `filter: false`, what shows doesn't answer the
  typed text while `isLoading`. Nothing is highlighted then, until the results
  are there or the person moves to a command.

A screen reader hears the highlight later than it shows, so it can finish what it
is saying (measured, [run 2](https://github.com/tenphi/uniaria/actions/runs/51478042258)):

- **On opening, or when focus comes in: one second.** Told at once, neither
  VoiceOver nor NVDA says that there is a search field. With half a second,
  VoiceOver still skips it.
- **When a page opens or closes: one second.** The page's name is announced at
  once. With half a second, VoiceOver often skips it
  ([measured](#settled-while-building)).
- **After typing: half a second,** Autocomplete's rule already.
- **An arrow key ends the wait.**

## Running a command

A press runs a command, and Enter runs the highlighted one. A disabled or pending
one does nothing.

- **An action** reports `action`. Pending actions work as Menu's
  ([Pending actions](../menu/spec.md#pending-actions)).
- **A link** is an `<a>`. Enter opens it with the modifiers held, so ⌘ or Ctrl
  with Enter opens a new tab. It reports no `action`.
- **A page** opens.
- The text stays, so a list that stays open can run the next command.
- **Enter alone is always taken,** also when nothing matches, so a form around the list
  is never submitted by accident. Holding Enter runs a command once.

## Pages

A command with `pageItems` opens a page in place of the list. Pages nest.

```ts
const items = [
  { key: 'new-file', textValue: 'New file', shortcut: 'mod+n' },
  {
    key: 'theme',
    textValue: 'Change theme…',
    pageItems: [
      { key: 'light', textValue: 'Light' },
      { key: 'dark', textValue: 'Dark' },
    ],
  },
];
```

- **`page` is one key,** and the way back follows from `items`. A key without a
  page shows the first page.
- **Opening** empties the text, and the first command is highlighted.
- **Going back** brings the text back, and highlights the command that opened the
  page. Backspace in an empty field, Escape and the `back` button go back.
- **Loading a page:** give it `[]`, set `isLoading`, and pass its items later.
- A screen reader hears the page's name and how many commands it has, then the
  highlighted command. Back on the first page, it hears the count only.
- On the elements, a page is an element in the markup:
  `<div data-element="Page" data-key="theme">` around its commands.

## Opening and closing

CommandPalette:

- **Opens** from the trigger, `shortcut`, `open()` or `isOpen`. Focus goes to the
  field, whatever comes before it in the dialog.
- **`shortcut`** is registered with `registerShortcut()`, so another modal dialog
  on top pauses it. Pressed again, it closes the palette. The trigger gets
  `aria-keyshortcuts`.
- **Closes** after a command ran, and on Escape, the `close` button and a press
  outside. A command that waits keeps it open until it is done, and a failed one
  keeps it open, as in Menu.
- **Starts over** once it is closed and its exit animation is over: the text and
  the page go back to their defaults. A controlled one is asked for through its
  change event.

## Keyboard

Focus stays in the field.

| Key                              | Behavior                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| Arrow Down, Arrow Up             | Move the highlight, and wrap around.                                                           |
| Page Down, Page Up               | Move it by a page.                                                                             |
| Enter                            | Runs the highlighted command.                                                                  |
| ⌘, Ctrl or Shift with Enter      | On a link, opens it as a click with that key would. Else left to the app.                      |
| Escape                           | One step at a time: clears the text, goes back a page, closes the palette.                     |
| Backspace                        | In an empty field, goes back a page. Not while held, so clearing the text never leaves a page. |
| Home, End, arrows left and right | Move the caret.                                                                                |
| Tab                              | Moves on, as anywhere. In the palette, it stays inside.                                        |

Keys that belong to an input method (IME) are left alone.

## Pointer and touch

- A press on a command keeps focus in the field. A touch on the list doesn't move
  focus into it, so no virtual keyboard opens.
- iOS and Android screen readers ignore `aria-activedescendant`. A person swipes
  through the commands and double-taps one, which runs it.

## State attributes

Autocomplete's on the parts and MenuList's on the commands: `data-focused`,
`data-focus-visible`, `data-hovered`, `data-pressed`, `data-disabled`,
`data-pending`, `data-link`, `data-empty`, `data-loading`. New: `data-page` on a
command that opens one, for an arrow, and on the root and the list while a page is
open. CommandPalette adds Dialog's `data-open`, `data-entering` and
`data-exiting`.

## Expected spoken output

What both said on plain HTML with this markup and these delays:

| Step                           | VoiceOver                                                                       | NVDA                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Opening                        | Commands dialog. Search commands search text field. New file menu item (1 of 6) | Commands, dialog. Search commands, edit. New file, 1 of 6                         |
| Arrow Down                     | New folder menu item (2 of 6)                                                   | New folder, 2 of 6                                                                |
| Arrow Down, a disabled command | Print dimmed menu item (5 of 6)                                                 | Print, unavailable, 5 of 6                                                        |
| Typing the "l" of "bil"        | bil. Search commands search text field. Billing menu item (1 of 1)              | Search commands, edit, bil. Billing, 1 of 1                                       |
| Enter on "Change theme"        | Change theme, 2 options available. Light menu item (1 of 2)                     | Change theme, 2 options available. Search commands, edit, blank. Light, 1 of 2    |
| Backspace                      | Commands, 6 options available. Change theme menu item (6 of 6)                  | Commands, 6 options available. Search commands, edit, blank. Change theme, 6 of 6 |

- **CommandList says the same on the real component,** in React and the elements
  ([run 3](https://github.com/tenphi/uniaria/actions/runs/51556920575)). Both named
  the search field each of the six times focus came in.
- **NVDA left out the search field once in four openings,** as long as the list was a
  menu from the start. That is why it becomes one later
  ([Read as commands](#read-as-commands)).
- **VoiceOver said the search field on each of four openings** in React, with the
  real component: "Commands dialog with 6 items Search commands search text field.
  New file menu item (1 of 6)". Its run ended before the palette's element.
- On going back, the test page said the list's name before the count. The
  component says the count only ([Pages](#pages)).
- JAWS, Narrator, and Safari with VoiceOver are not tested.

## Agent bridge

Kind `command-list`. State: `open` (CommandPalette), `page`. Actions: `activate`
(a command's key) and `setOpen` (CommandPalette). Items: every command, those on
other pages too. `activate` on a closed palette runs the command without opening
it, as Menu's.

## Deviations from the WAI-ARIA pattern

- **A menu is always shown and never takes focus.** The search field drives it
  with `aria-activedescendant`, which ARIA allows on a text field that controls the
  list.

## Changes outside this spec

- **Autocomplete, Listbox and MenuList, internal only:** the code CommandList
  shares moves into files of its own. Nothing they do changes.
- **Dialog, internal only:** the part that gets focus on opening.
- **`checkPattern('menu')`** accepts a menu driven from a search field.
- **`composition.md`** said a command palette waits for Menu: it points here now.

## Compared

| Topic                                    | UniAria                  | UI SDK                        | React Aria            | Cube UI Kit (CommandMenu)     |
| ---------------------------------------- | ------------------------ | ----------------------------- | --------------------- | ----------------------------- |
| Roles                                    | search field and menu    | combo box and options         | search field and menu | search field and menu         |
| Highlighted at first                     | yes, told after a second | yes, told at once             | no                    | no                            |
| Default filter                           | contains                 | fuzzy                         | the app's             | every word contained          |
| Disabled commands                        | arrows reach them        | skipped                       | skipped               | arrows reach them             |
| Pages                                    | yes                      | yes                           | submenus              | no                            |
| Back to the command that opened the page | yes                      | no, the best match            | yes, from a submenu   | —                             |
| Old results while loading                | never run by themselves  | Enter runs one                | waits                 | the list is hidden            |
| Pending actions                          | yes, from a Promise      | yes, from a Promise           | no                    | `isLoading` on an item        |
| The dialog                               | CommandPalette           | composed by the app           | composed by the app   | composed by the app           |
| Command shortcuts                        | shown; the app runs them | run while the list is mounted | no                    | run while the list is mounted |

## Settled while building

Details the spec left open, agreed with the coordinating session on 2026-12-24.
The scenarios rely on them.

How it is made:

- **CommandList shares Autocomplete's parts instead of composing it.** Inside
  Autocomplete, Listbox owns the options, the press and a highlight that skips
  what is disabled. CommandList would need a switch for each, which Combobox,
  TagField and Select would carry too.

The highlight:

- **It is computed:** the command the person moved to, while it is in the list and
  the text is the same. Otherwise the first enabled one.
- **A command that leaves** loses it for good, also if it comes back.
- **One that turns disabled** keeps it if the person moved to it. The first command
  passes it on. One that was run and is pending keeps it.
- **With every command disabled,** nothing is highlighted, and the arrows reach them.
- **`focusedKey` is `null`** while focus is elsewhere.
- **`data-focus-visible` on a command** shows after an arrow or page key only.
- **The page keys** stop at the ends. Only the arrows wrap.
- **The mouse** never highlights a disabled command, and leaving the list leaves the
  highlight.

What a screen reader is told:

- **Only `aria-activedescendant` waits.** The highlight shows at once, and Enter runs
  it.
- **A mouse move** changes the highlight and doesn't end the wait.
- **After new results,** half a second, so the count comes first.
- **After a page change,** one second instead of the half second first approved.
  Out of 48 page changes each, VoiceOver got the announcement and then the command
  ([measured](https://github.com/tenphi/uniaria/actions/runs/51620506528)):

  | Announced after | Command told after | Both, in order |
  | --------------- | ------------------ | -------------- |
  | 0 ms            | 1000 ms            | 47 or 48       |
  | 300 ms          | 1000 ms            | 44 or 46       |
  | 400 ms          | 900 ms             | 27 or 33       |
  | 300 ms          | 800 ms             | 11 or 13       |

  The two numbers are two ways to record it. With 0 and 500 ms, the first
  design, the announcement was recorded for 11 of 48
  ([run](https://github.com/tenphi/uniaria/actions/runs/51615086467)). NVDA said
  the announcement and the command every time in all four rows. This shows what VoiceOver
  gets and in which order, not that a person hears each phrase to its end.
  The reader scenarios for a page change pass with VoiceOver and NVDA, in React and
  in the elements
  ([run](https://github.com/tenphi/uniaria/actions/runs/51627824405)).

- **When a palette's list becomes a menu** ([#536](https://github.com/tenphi/uniaria/issues/536)).
  NVDA said the search field in 77 of 100 openings with a list that is always a menu,
  and in 100 of 100 with each later moment
  ([run](https://github.com/tenphi/uniaria/actions/runs/51656533936)). On a slow page
  two frames were too few: Chromium still reported a menu that opened in 18 of 60
  openings, and in none with 100 ms
  ([run](https://github.com/tenphi/uniaria/actions/runs/51659579631)).
  The real component said the field in 8 of 8 openings with NVDA and with VoiceOver,
  in React and the elements, and NVDA no longer named the menu
  ([run](https://github.com/tenphi/uniaria/actions/runs/51666770029)).
  **100 ms is measured, not guaranteed.** Chromium sends accessibility changes in
  batches, and a menu that shows and gets its role in one batch still counts as one
  that opened. Moving focus sends a batch at once, but not while another one is on
  its way: then a change can wait up to 150 ms, and 350 ms while the page loads
  ([source](https://chromium.googlesource.com/chromium/src/+/HEAD/third_party/blink/renderer/modules/accessibility/ax_object_cache_impl.cc)).
- **Known gaps:** a CommandList in a dialog of the app's own is a menu from the start,
  since it doesn't know when the dialog shows, so NVDA may leave out its field. And
  NVDA doesn't say the field of a palette that is open while its page loads, whatever
  the list is. JAWS isn't tested.

The rest:

- **Old results** means `filter: false`, `isLoading`, and a text that changed since
  the last load ended. An app that delays its request sets `isLoading` as the text
  changes. A press on an old command, or an arrow key to it, still runs it.
- **Enter with a modifier** on something that isn't a link, and with Alt, is left to
  the app.
- **A held Escape** does one step.
- **On the server** nothing is highlighted. Text typed before the page hydrates is
  taken as typed.

CommandPalette:

- **The shortcut is registered twice:** on the page, and within the palette, since a
  modal dialog pauses the page's. Held down, it toggles once. Another dialog that
  only plays its exit animation pauses it no longer.
- **The shortcut closes it with `isDismissable: false` too.** It reports
  `openChange` and no `dismiss`, as a command and `close()` do.
- **Focus after closing:** opened by its shortcut, focus goes back to where it was,
  else to the trigger. Opened any other way, as Dialog does. The shortcut counts
  for one opening, while focus is still where it was: an owner that refuses it may
  open the palette later from somewhere else.
- **It starts over once it is hidden,** after the exit animation. Opened again
  before that, it keeps its text.
- **An owner of the text that answers late** sees the default text at once.
- **An action from an earlier opening** that ends late doesn't close the palette.
- **The field takes focus** on opening, whatever comes before it. The consumer's own
  `data-autofocus` wins.

Pages, in both:

- **The page changes first, then the text.** `page` is only asked for, and the text
  follows once the open page really changed. An owner that refuses keeps both.
- **Opening a page empties the text,** also the second time. Only the texts of the
  pages the person came from are kept, for the way back.
- **A page is open while its command exists.** Else the first page shows and `page` is
  `null` in the state. It is back with the command.
- **Keys are unique over all pages.** The first command with a key has it, and
  development warns.
- **A command with both a page and an address** opens the page.
- **The announcement** is the page's name and what `optionCountAnnouncement` says,
  unless `pageAnnouncement` is given, so one translation does for both.
- **The list's name** has the page's command text, whether its element is rendered or
  not.
- **Back is a Button,** which is most of what pages add to CommandList's bundle.
- **In the markup,** pages may sit side by side or inside each other, but not in a
  group.

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **Two components, and their names?**
   - ✅ (a) CommandList and CommandPalette, as MenuList and Menu.
   - (b) CommandList only, and a docs page that puts it in a Dialog, as UI SDK.
   - Why (a): closing, starting over and the shortcut are the parts people get
     wrong. And a static page, such as a Cookbook one, gets a palette of links
     from `<uni-command-palette>` without a script of its own.
   - Why not just "Command": HTML has a `command` attribute of its own.
2. **How is the list read?**
   - ✅ (a) As a menu ([Read as commands](#read-as-commands)).
   - (b) As a combo box with options, as UI SDK, with a rule per platform for
     "selected".
3. **Is a command highlighted before typing?**
   - ✅ (a) Yes, the first one, so Enter always runs what is highlighted.
   - (b) No, only after typing or an arrow key, as UI Kit and React Aria.
4. **Which filter by default?**
   - ✅ (a) `'contains'`, as Autocomplete: your list renders once. `'fuzzy'` is one
     prop away.
   - (b) `'fuzzy'`, as UI SDK: "nf" finds "New file". It sorts the matches, so the
     list has to render again on every letter.
5. **What does Escape do?**
   - ✅ (a) One step at a time: clears the text, goes back, closes.
   - (b) Closes at once, as in VS Code.
6. **How is a page written?**
   - ✅ (a) Inside the command that opens it (`pageItems`), with one key for the open
     page.
   - (b) Apart from it, by name, with a stack of open pages, as UI SDK. Two
     commands could open the same page.
