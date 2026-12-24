# FileField spec

Status: draft

## Summary

A person chooses files, drops them or pastes them. The field checks them, lists
them, and submits them with its form.

The main idea: **the control is the browser's own `<input type="file">`**, laid
invisibly over your button. So it opens the dialog, takes the keyboard and submits
before any script runs. FileField adds what the native input doesn't do.

- **WAI-ARIA pattern:** none. A native input needs none.
- **Builds on:** Field with `ctx.use()`, and `createFileDrop`, a new block in
  `@uniaria/core/dom` ([Dropping files on anything](#dropping-files-on-anything)).
- **Owner:** none.
- **Custom element:** yes, `<uni-file-field>`, hosting consumer markup.
- **Level:** a field, with a form value.

### What the native input doesn't do

| Missing                                                                 | Here                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------- |
| A second choice adds to the first: it replaces it                       | [Choosing again](#choosing-again)                 |
| Removing one file                                                       | [The list](#the-list)                             |
| A check of size and count, and of the type of a dropped file            | [Checks](#checks)                                 |
| A drop area that is larger than the input, and says that it takes files | [Dropping](#dropping)                             |
| Pasting a screenshot                                                    | [Pasting](#pasting)                               |
| A page that stays when a file is dropped beside the area                | [A drop beside the area](#a-drop-beside-the-area) |
| Its text in the page's language: "No file chosen" is in the browser's   | [The text](#the-text)                             |

### Not part of it

- **Uploading.** The app does it, and keeps the state of each file
  ([Uploads](#uploads-that-the-app-does)).
- **Files that are on the server already.** They aren't `File`s. The app shows them in
  rows of its own.
- **The files inside a folder.** A dropped folder is refused with a message
  (Resolved questions 9).
- **Previews of images.** The docs show one with `URL.createObjectURL()`.
- **Dragging files out of the page,** or into another order.

## How the facts are marked

- **Measured** means Chromium 159, on 2026-12-24, headless on Linux: real files, sent
  through the browser's own file dialog hook and its drag-and-drop protocol.
- **Heard** means VoiceOver and NVDA in Chromium, on plain HTML with this markup
  ([the run](https://github.com/tenphi/uniaria/actions/runs/51678586048)).
- **Read** means a source that is named. Nothing here was measured in Firefox or
  Safari. The scenarios run there on CI.

## Anatomy

```html
<div data-uni="file-field">
  <label data-element="Label">Attachments</label>
  <div data-element="DropZone">
    <label data-element="Trigger">
      Choose files
      <input data-element="Input" type="file" name="files" multiple />
    </label>
    <span data-element="Value">No file chosen</span>
  </div>
  <ul data-element="List">
    <li data-element="Item" data-key="file-1">
      report.pdf <button data-element="Remove"></button>
    </li>
  </ul>
  <p data-element="Description">Up to 5 MB each</p>
  <p data-element="Error"><span data-element="ErrorText"></span></p>
</div>
```

| Part                          | Element             | Attributes UniAria owns                                                                                                                                   | Notes                                                                                                |
| ----------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`  | state attributes                                                                                                                                          | Around the others.                                                                                   |
| label                         | `label`             | Field's                                                                                                                                                   | A press on it opens the dialog, as the browser does.                                                 |
| trigger                       | `label`             | `id`, state attributes, inline `position: relative`                                                                                                       | What looks like the button. It is around the input. Content is yours: a text, an icon with a text.   |
| input                         | `input type="file"` | Field's control attributes, `accept`, `multiple`, `aria-disabled` while read-only, the inline styles of [Before the scripts run](#before-the-scripts-run) | Required. It takes the focus. `capture` is yours to write.                                           |
| value                         | any; usually `span` | **element-owned content**: [the text](#the-text)                                                                                                          | Optional.                                                                                            |
| dropZone                      | any; usually `div`  | state attributes                                                                                                                                          | Optional. Without it, the root takes drops. No role and no tab stop.                                 |
| list                          | `ul`                | `role="list"`, `aria-labelledby` (the label), state attributes                                                                                            | Optional. You render the items. `role` is written since Safari drops it from a list without bullets. |
| item                          | `li`                | state attributes                                                                                                                                          | An item part. Its key is `getFileKey(file)`. Anything of yours goes in it.                           |
| remove                        | `button`            | `type="button"`, `aria-label`, `disabled`, state attributes                                                                                               | An item part in its item.                                                                            |
| description, error, errorText | any                 | Field's                                                                                                                                                   | Optional.                                                                                            |

- **A large drop area that opens the dialog too:** stretch the trigger over it with CSS.
  The docs and the default styles show it.
- **An icon button:** give the trigger a text for screen readers.

## Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`,
`isReadOnly`, and:

| Prop                | Type                                                          | Default               | Bindable | Change event  | Notes                                                                                               |
| ------------------- | ------------------------------------------------------------- | --------------------- | -------- | ------------- | --------------------------------------------------------------------------------------------------- |
| value               | `readonly File[]`                                             | `[]`                  | yes      | `valueChange` | [The value](#the-value). Property only.                                                             |
| allowsMultiple      | `boolean`                                                     | `false`               | no       | —             | More than one file. Attribute `multiple`. An element adopts the input's.                            |
| accept              | `string`                                                      | —                     | no       | —             | As HTML's: `"image/*,.pdf"`. Written on the input, and checked. An element adopts the input's.      |
| maxFiles            | `number`                                                      | `Infinity`            | no       | —             | How many files the field holds, with `allowsMultiple`. Attribute `max-files`.                       |
| maxSize             | `number`                                                      | `Infinity`            | no       | —             | The largest file, in bytes. Attribute `max-size`.                                                   |
| validateFile        | `(file, { files }) => boolean \| string \| null \| undefined` | —                     | no       | —             | A check of your own, as TagField's `validateTag`. `files` are the ones held already. Property only. |
| fileScope           | `'field' \| 'page'`                                           | `'field'`             | no       | —             | Where files can be dropped and pasted. Attribute `file-scope`.                                      |
| getValueText        | `(files) => string`                                           | English               | no       | —             | [The text](#the-text). Property only.                                                               |
| removeLabel         | `(file) => string`                                            | `'Remove report.pdf'` | no       | —             | The name of a `remove` button. Property only.                                                       |
| rejectionMessage    | `(rejections) => string`                                      | English               | no       | —             | [Refused files](#refused-files). Property only.                                                     |
| requiredDescription | `string`                                                      | `'Required'`          | no       | —             | What a screen reader hears of `isRequired` ([Required](#required)). `''` says nothing.              |
| changeAnnouncement  | `({ added, removed }) => string`                              | English               | no       | —             | [What is announced](#what-is-announced). `''` says nothing. Property only.                          |
| locale              | `string`                                                      | the page's            | no       | —             | For the size in a message.                                                                          |

Exported beside the behavior:

- `getFileKey(file)`: a key that stays with a `File` object, for your list. It isn't
  made from the name: two files can share one.
- `formatFileSize(bytes, locale)`: "5 MB".

## Events

| Event         | Detail                     | When                                                                           |
| ------------- | -------------------------- | ------------------------------------------------------------------------------ |
| `valueChange` | `readonly File[]`          | The files changed. `details.cancel()` refuses it.                              |
| `filesReject` | `readonly FileRejection[]` | Files were refused. After `valueChange`, when the same choice also added some. |

Reasons: `input` (the dialog), `drop`, `paste`, `clear` (a removal), `reset`, `action`.

**What is new in a change?** Files that stay are the same objects, so
`value.filter((file) => !before.includes(file))` gives the added ones.

## Actions

| Action               | What it does                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `open({ capture }?)` | Opens the dialog, for a button elsewhere: a menu item, a toolbar. Call it in a press: browsers refuse it otherwise. |
| `addFiles(files)`    | Takes files as a drop does, with every check.                                                                       |
| `removeFile(key)`    | Removes one.                                                                                                        |
| `clear()`            | Removes all.                                                                                                        |

### The camera

`capture` on an input asks a phone for its camera instead of its files:
`"environment"` for the back one, `"user"` for the front one. A desktop ignores it.

- **Only the camera:** write `capture` on the input.
- **Both, a "Choose files" and a "Take a photo" button:** the second one calls
  `open({ capture: 'environment' })`. It sets the attribute for that one dialog. Both
  add to the same files.
- Without `capture`, phones usually offer the camera in the dialog as well.

## The value

**`readonly File[]`, always a list,** also for a single file. As Select's value is.

- **In a Form** it is `File | null` for a single file, and `File[]` with
  `allowsMultiple`. Select converts the same way.
- **What is submitted:** the files, natively, under `name`. UniAria writes the value
  into the input (`input.files`, from a `DataTransfer`), so the browser posts it.
  Files made by a script are posted too (measured).
- **Controlled:** the app holds the files. After each choice the field asks with
  `valueChange`, and goes back to `value` if it didn't change. The input follows.
- **`value={[]}` for a plain upload button:** the field never keeps a file. Take each
  choice from `valueChange`, and start its upload. The same file can then be chosen
  again.
- **Reset** goes back to `defaultValue`, which is usually empty.
- **A value from props isn't checked.**

### Choosing again

| What happens                  | A single file                                 | `allowsMultiple`                         |
| ----------------------------- | --------------------------------------------- | ---------------------------------------- |
| A second choice               | Replaces the first.                           | Adds to them. The native input replaces. |
| Only refused files            | The file it has stays.                        | They stay.                               |
| Several files dropped at once | All refused: nobody knows which one is meant. | Added.                                   |
| The same file again           | Nothing.                                      | It is skipped, without an error.         |
| The dialog is cancelled       | Nothing changes.                              | Nothing changes.                         |

- **"The same file"** has the same name, type, size and time of its last change. The
  `File` object is a new one each time (measured), so comparing objects never matches.
- **Chromium does the same for a single one:** it reports `cancel`, not `change`, when
  the chosen files are the ones the input holds (measured). After a removal, the same
  file is reported again, since UniAria writes the input (measured).
- **A cancelled dialog** fires `cancel`. HTML also lets a browser empty the input
  instead ([read](<https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)>)).
  So an empty `change` never removes files.
- **On a single file input, Chromium ignores a drop of two files** (measured). FileField
  also says why.

### Files that are there before the scripts

Files a person chose before the page was interactive, and files the browser put back
after Back (measured), are in the input when the field starts. The field takes them as
a choice: they are checked, and `valueChange` is reported.

## Checks

In this order. The first one that fails is the reason.

| Reason    | When                                       | Default message                       |
| --------- | ------------------------------------------ | ------------------------------------- |
| `folder`  | It is a folder.                            | `"photos" is a folder`                |
| `type`    | `accept` doesn't have it.                  | `"b.exe" is not an accepted type`     |
| `size`    | It is larger than `maxSize`.               | `"a.png" is larger than 5 MB`         |
| `invalid` | `validateFile` returned `false` or a text. | `"a.png" can't be added`, or the text |
| `limit`   | No room is left.                           | `You can add up to 3 files`           |

- **`accept` is only a hint for the dialog**
  ([read](https://html.spec.whatwg.org/multipage/input.html#attr-input-accept)), and a
  drop goes around it. So every file is checked here.
- **How it matches:** `.pdf` is compared with the end of the name, `image/png` and
  `image/*` with the file's type, in any letter case.
- **A file without a type:** the browser knows no type for a rare extension (measured:
  `d.xyzq` has `''`). It matches only an extension. So list both: `image/*,.heic`.
- **The limit** takes the first files that fit, and refuses the rest.
- **All sizes together:** check them in `validateFile`, with `files`.
- **A slow check,** such as reading the content: Form's `validate`, or the app's upload.
- **The server has to check again.** Nothing here is protection.

### Refused files

A refused file never joins the value.

```ts
interface FileRejection {
  readonly key: string;
  readonly file: File;
  readonly reason: 'folder' | 'type' | 'size' | 'invalid' | 'limit';
  readonly message: string;
}
```

- **`rejections`** in the public state has one entry per file of the last choice, with
  its message. Render them as you like: rows in the list, or a list of their own.
- **The error part** shows them without any code: `errorText` has the message of one
  file, or "2 files weren't added: …" with the first message. `rejectionMessage` gets
  the whole list, so one function translates both. For one entry's `message` it gets a
  list of one.
- **It clears** with the next choice, removal, reset or submit, and when the field is
  disabled or read-only.
- **It doesn't stop a submit.** Nothing wrong is in the field, and there would be
  nothing for the person to fix. TagField differs: its refused text is still in the
  input.

## Dropping

| Question                               | Answer                                                                                                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which drags count?                     | Those with files from outside the page. An image or a text dragged within the page is ignored.                                                                                                            |
| What is known during a drag?           | In Chromium the number of files and their types, no names and no sizes (measured). In Safari possibly nothing but "there are files" ([read](https://bugs.webkit.org/show_bug.cgi?id=223517), still open). |
| So does the area say "not this one"?   | Only when it is sure: a known type that `accept` rules out, or too many files. A file without a type, and an extension in `accept`, count as fine.                                                        |
| What if such a file is dropped anyway? | It is taken and refused with its message. A `dropEffect` of `none` would send no `drop` event at all (measured), so nobody would learn why.                                                               |
| Children inside the area               | `dragenter` of the child comes before `dragleave` of the area (measured), so counting naively flickers. The block keeps the set of entered elements, as React Aria and UI SDK do.                         |
| A child removed during the drag        | It sends no `dragleave` (measured). It is dropped from the set.                                                                                                                                           |
| Folders                                | A folder arrives as a file without a type that can't be read (measured: `NotFoundError`). `webkitGetAsEntry()` tells it apart, only in the `drop` event.                                                  |
| Nested areas                           | The innermost one takes the drop.                                                                                                                                                                         |
| Focus                                  | Stays where it is.                                                                                                                                                                                        |

### The whole page

With `fileScope="page"` a drop anywhere on the page is taken, and `data-drop-target`
is set wherever the files are. Style the `dropZone` as an overlay that shows with it.

- A smaller area inside the page still wins, and so does a native file input.
- An open modal dialog that doesn't hold the field stops it: the page is inert.
- With two page-wide fields, the last one mounted takes the files, and development warns.

### A drop beside the area

By default the browser opens a file that is dropped beside the area. In Chromium that
was a new tab (measured); the page itself can be left as well, with everything typed
in it. So **while a drop area is on the page, a file dropped elsewhere does nothing**.

- A handler of yours that already prevented the event keeps its drop.
- It works for a disabled field's area too.

## Pasting

- **`field`:** a paste while the focus is in the root. So put a chat's text field inside
  the root, and a screenshot pasted into it is attached.
- **`page`:** a paste anywhere, unless something else took it.
- **Text wins in a text field.** Cells copied from a spreadsheet hold text, HTML and a
  picture of themselves (measured with the same clipboard content). Pasting them into a
  text field stays a text paste.
- **A pasted screenshot** is always called `image.png` (measured in Chromium). Each
  paste has a new time, so pasting twice adds two.

## Dropping files on anything

`createFileDrop` in `@uniaria/core/dom` is what the field uses, for a component of your
own: a tree's folder, a canvas, an editor.

```ts
const drop = createFileDrop(ctx, {
  part: 'root',
  accept: () => props.accept(),
  isDisabled: () => props.isDisabled(),
  getTarget: (event) => keyOfRowAt(event), // optional
  onDrop: ({ files, folders, target, event }) => {},
});
// drop.handlers, drop.isDropTarget(), drop.isRejecting(), drop.target()
```

- **`getTarget`** names what is under the pointer, such as a tree's row. `target()`
  follows it.
- **`readPastedFiles(event)`** is exported too, with the rule about text.
- **It isn't `createDrag`:** that one follows a pointer in the page. Files from outside
  only come through the browser's drag events.
- **No DropZone component.** An area alone would be a way that only a mouse has. For a
  field, FileField has the button. For anything else, the block.
- Tree and Listbox get no prop for it here.

## The list

Parts of the component, optional, in markup of yours.

- **You render the items,** from `value`: `value.map((file) => getFileKey(file))`. That
  renders only when the files change. A component that doesn't read `value` renders
  nothing, and the `value` part still shows the text.
- **A plain list with real buttons.** Each `remove` button is a tab stop. A row often
  holds more: a progress bar, "Try again", a link.
- **TagGroup instead,** when the files should look like tags and the arrow keys should
  move between them: give it the files as `items`, and call `removeFile` in its
  `onRemove`. The docs show it.
- **A custom element** renders its items in `valuechange`, as every list of ours.

### Uploads that the app does

The app keeps a state per key, and draws it in the item: Progress for the amount, a
toast at the end. FileField knows nothing of it. The docs have a full example, with
failing and trying again.

## The text

`value` shows what is chosen: "No file chosen", "report.pdf" or "3 files". UniAria
writes it, so choosing renders nothing. It is one more element-owned part, as Select's
displayed value.

It has `aria-hidden="true"`: the input itself says the same to a screen reader
(heard: "No file chosen", "report.pdf", "3 files"), in the browser's language.

## Public state

| Field                                                       | Type                       | Meaning                                                            |
| ----------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------ |
| value                                                       | `readonly File[]`          | The files.                                                         |
| rejections                                                  | `readonly FileRejection[]` | The refused files of the last choice.                              |
| isFull                                                      | `boolean`                  | `maxFiles` files are there.                                        |
| isDropTarget                                                | `boolean`                  | Files are over the area, or over the page with `fileScope="page"`. |
| isDropRejecting                                             | `boolean`                  | And some of them won't be taken.                                   |
| isFileDragActive                                            | `boolean`                  | Files are over the page, wherever.                                 |
| isDisabled, isReadOnly, isRequired, isInvalid, isErrorShown | `boolean`                  | Field's. `isInvalid` also while refused files show.                |
| isFocused, isFocusVisible                                   | `boolean`                  | The focus is on the input.                                         |

## Styling tokens

| Token                                                             | On                         | Meaning                                          |
| ----------------------------------------------------------------- | -------------------------- | ------------------------------------------------ |
| `data-drop-target`                                                | every part, not an item    | `isDropTarget`                                   |
| `data-drop-rejecting`                                             | every part, not an item    | `isDropRejecting`                                |
| `data-file-drag`                                                  | every part, not an item    | `isFileDragActive`: show where the files can go. |
| `data-empty`                                                      | every part, not an item    | No files.                                        |
| `data-full`                                                       | every part, not an item    | `isFull`                                         |
| `data-focused`, `data-focus-visible`                              | root, trigger              | The focus is on the input, which can't be seen.  |
| `data-focused`, `data-focus-visible`                              | a `remove` button          | Its own focus.                                   |
| `data-hovered`                                                    | trigger, a `remove` button |                                                  |
| `data-pressed`                                                    | a `remove` button          | For the trigger, use `:active`.                  |
| `data-invalid`, `data-required`, `data-disabled`, `data-readonly` | every part                 | Field's.                                         |

## Keyboard

| Key          | Where             | Behavior                                                                    |
| ------------ | ----------------- | --------------------------------------------------------------------------- |
| Enter, Space | input             | Opens the dialog, by the browser (measured). Enter doesn't submit the form. |
| Ctrl/Cmd + V | in the root       | [Pastes files](#pasting).                                                   |
| Enter, Space | a `remove` button | Removes the file.                                                           |

There is no Backspace on the input. It would remove a file nobody sees selected.

## Focus

- **After the dialog** the browser gives it back to the input. UniAria moves nothing.
- **After a press on the trigger** the input has the focus, without `:focus-visible`
  (measured).
- **After a file was removed:** the next `remove` button, else the previous one, else
  the input. When the app refuses the removal, it stays.
- **A failed submit** focuses the input.

## Screen readers

**Why the input is the control, and not a button beside a hidden input,** as in UI Kit,
UI SDK and React Aria:

|                        | The native input                                                                                | A button                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The chosen file        | Its value, read by both (heard)                                                                 | Has to go into its name or its description |
| "Invalid"              | Allowed ([read](https://www.w3.org/TR/html-aria/), `input type=file`), and read by both (heard) | ARIA has none for a button                 |
| "Required"             | Allowed, but not read: [below](#required)                                                       | ARIA has none for a button                 |
| Before the scripts run | Works                                                                                           | Does nothing                               |

- **The name** is the label and the trigger's text: "Attachments Choose files".
- **It isn't shrunk to one pixel** but covers the trigger, so a finger that explores the
  screen finds it where the button is. Firefox also loses the input's button for
  assistive technology with some collapsing styles
  ([read](https://bugzilla.mozilla.org/show_bug.cgi?id=1655552), still open).
- **Firefox** hands the focus to the "Browse…" button inside the input
  ([read](https://bugzilla.mozilla.org/show_bug.cgi?id=1582323)). What a reader says of
  our name there isn't known yet.

### Required

`aria-required`, which Field writes, isn't read on this input: both readers leave it out
(heard), and Chromium's accessibility tree doesn't have it (measured).

- **So the field says it in the description,** as its last word: "Up to 5 MB each
  Required". Both read it (heard). The text is `requiredDescription`, in a hidden element
  of UniAria's, as TagGroup's hint is.
- **The browser's own `required`** is read by both, but an empty field is then "invalid"
  before anyone touched it (heard). `aria-invalid="false"` takes that away again (heard).
  Still, Field never writes it: it starts the browser's own validation in a plain form
  (Resolved questions 13).

### What is announced

Politely, through the live announcer, and the error as Field does it:

| After                                                     | Said                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Files added                                               | Up to three by name: "report.pdf, photo.png added". More as a number: "5 files added" |
| A file removed                                            | "report.pdf removed"                                                                  |
| Files refused                                             | The error's text                                                                      |
| The same file again                                       | Nothing. The dialog closes and the input is read again.                               |
| A drag over the area                                      | Nothing: whoever drags sees it.                                                       |
| A value from props, a reset                               | Nothing.                                                                              |
| The page loads, also with files chosen before the scripts | Nothing.                                                                              |

**Why the added files are said:** when a file arrives while the input has the focus,
VoiceOver says nothing (heard). NVDA says the new value by itself, so there it is said
twice.

**Why by name:** for several files the input's value is only "3 files" (heard). So the
names are in the list and in this announcement. With `allowsMultiple`, render the list:
the docs say so.

## Expected spoken output

Heard on plain HTML with this markup:

| State                  | VoiceOver                                                       | NVDA                                                              |
| ---------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| No file                | Attachments Choose files: No file chosen Up to 5 MB each button | Attachments Choose files: No file chosen, button, Up to 5 MB each |
| One file               | Attachments Choose files: report.pdf Up to 5 MB each button     | Attachments Choose files: report dot pdf, button, Up to 5 MB each |
| Three files            | Attachments Choose files: 3 files Up to 5 MB each button        | Attachments Choose files: 3 files, button, Up to 5 MB each        |
| Required               | … Up to 5 MB each Required button                               | … button, Up to 5 MB each Required                                |
| Invalid, with an error | … Up to 5 MB each Add a file invalid data button                | … button, invalid entry, Up to 5 MB each Add a file               |

The scenarios settle the phrases of the virtual screen reader.

## Pointer and touch

- **A press on the trigger** is a press on a `label`: the browser opens the dialog.
- **The input takes no pointer events** (`pointer-events: none`), so its own tooltip
  and cursor don't get in the way of yours.
- **Read-only:** the press opens nothing, a drop and a paste are ignored, and the files
  are still submitted. The input keeps its focus, and is read as unavailable
  (`aria-disabled`, which HTML allows here).
- **Disabled:** as a native input, and nothing is submitted.

## Before the scripts run

| Where                      | What a person sees and can use                                                                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React's and Vue's HTML     | The trigger with the input over it, `accept`, `multiple`, `name` and "No file chosen". The dialog opens and a native form submits.                                                                         |
| An element not defined yet | The page's own markup: the same, once `accept` and `multiple` are on the input. The default styles lay the input over the trigger with `:not(:defined)`. Without styles the native input shows, and works. |

What waits for the scripts: dropping, pasting, the checks, the list, and the name of the
chosen file in the `value` part. A file dropped before them is opened by the browser.

The input's inline styles: `position: absolute`, `inset: 0`, `width: 100%`,
`height: 100%`, `opacity: 0`, `pointer-events: none`. Each yields to an inline value of
yours.

## Agents

- **Kind** `file-input`, UI SDK's name. **State:** `value`, the names of the files,
  `multiple` and `accept`. Names are hidden under `data-agent-secret`.
- **Actions:** `removeFile`, by name, and `clear`.
- **No `open` and no `addFiles`.** A dialog needs a person's press, and what an agent
  sends is JSON, which holds no `File`. UI SDK lists both, and they can't work from
  there. So the agent sees the field, its state and its errors, and asks the person.
- **An agent that drives the browser** (Playwright, DevTools) sets the files on the
  native input. That is a choice like any other.
- **A script in the page** calls `actions.addFiles(files)`.

## Idle cost

- One set of drag listeners on the window, shared by all drop areas, while there is one.
  They run only during a drag.
- One `paste` listener on the document for a field with `fileScope="page"`.
- Nothing else until a drag, a choice or a focus.

## Deviations from the WAI-ARIA pattern

None: there is no pattern.

## Changes outside this spec

- **Field, internal only:** a composer's own error can say that it doesn't fail a
  submit.
- **Form:** the browser's message for an empty required file input ("Please select a
  file" in Chromium, measured) joins the ones it reads. A row for FileField in "Fields
  in a form".
- **The runtime's change reasons:** `drop` and `paste` join the list. Nothing else in the
  runtime changes.
- **`@uniaria/core/dom`:** `createFileDrop` and `readPastedFiles` are public.
- **`docs/_internal/interaction-layer.md`:** a section on file drops.

## Build steps

Two, each with a pull request for its scenarios and one for its code, docs and styles:

1. **Choosing:** the field, the value, checks, the list, form, camera, agents.
2. **Dropping and pasting:** `createFileDrop`, `dropZone`, `fileScope`.

## Compared

| Topic                  | UniAria                | Cube UI Kit (`FileInput`)  | UI SDK (`FileInput`)   | React Aria (`FileTrigger`, `DropZone`) |
| ---------------------- | ---------------------- | -------------------------- | ---------------------- | -------------------------------------- |
| Takes the focus        | the native input       | a button                   | a button               | a button                               |
| Several files          | yes, they add up       | no                         | yes, they add up       | the last choice                        |
| Value                  | `File[]`               | a path, or the file's text | `File[]`               | none                                   |
| Checks                 | type, size, count, own | none                       | type, size, count, own | none                                   |
| The same file twice    | skipped                | —                          | added                  | —                                      |
| Dropping               | the area or the page   | the native input           | the area or the page   | the area                               |
| Pasting                | the field or the page  | none                       | a target of its own    | on the area's hidden button            |
| A drop beside the area | does nothing           | the browser opens it       | does nothing           | the browser opens it                   |
| Folders                | refused                | —                          | read, up to 1000 files | read by the app                        |
| Moving in the list     | Tab                    | no list                    | arrow keys             | no list                                |

- **UI Kit's `type="text"`,** which gives the text of the file, is
  `await file.text()` in the app.
- **UI Kit's one file per field** is the default here.

## Resolved questions

None is decided yet. ✅ marks the recommendation.

1. **What is it called?**
   - ✅ (a) `FileField`, `<uni-file-field>`.
   - (b) `FileInput`, the name in #362 and in HTML.
   - (c) `FileUpload`, as Zag.
   - Why (a): by our naming rule `<Name>Input` is a control without a label, and this
     one has a label, an error and a form value. (c) says something it doesn't do.
     Against it: Rating's spec says that only a text control gets "Field".
2. **Which pieces?**
   - ✅ (a) One component, and the block `createFileDrop`.
   - (b) A field, a trigger and a drop zone, each a component.
   - Why (a): `value={[]}` already makes a plain upload button. A drop zone alone is a
     way that only a mouse has.
3. **What takes the focus?**
   - ✅ (a) The native input, over a `label` that looks like the button.
   - (b) A button, with the input hidden, as the other three libraries.
   - Why (a): it works before the scripts run, and both readers say the chosen
     file and "invalid" (heard).
     The price: the trigger is a `label`, not UniAria's Button, so a design system
     styles it as one.
4. **What is the value for a single file?**
   - ✅ (a) A list as well; in a Form, `File | null`.
   - (b) `File | null` everywhere.
   - Why (a): one type for `value`, as Select.
5. **Does a second choice replace or add?**
   - ✅ (a) Add with `allowsMultiple`, replace without.
   - (b) Always replace, as the native input.
   - Why (a): people collect files from several folders, and there is a list to take one
     out again.
6. **The same file twice?**
   - ✅ (a) Skipped, without an error.
   - (b) Refused with a message, as TagField's duplicate.
   - (c) Added.
   - Why (a): the person wanted the file in the list, and it is there.
7. **Does a refused file stop the submit?**
   - ✅ (a) No. It shows as the field's error until the next step.
   - (b) Yes, as TagField.
   - Why (a): the refused file isn't in the field, so the person can't fix or remove
     it.
8. **Several files on a single-file field?**
   - ✅ (a) All refused, with a message.
   - (b) The first one is taken, as UI SDK.
   - Why (a): the order comes from the system. The wrong contract could be sent.
9. **Folders?**
   - ✅ (a) Refused now. Reading them is a later addition.
   - (b) A third build step: a folder's files, and a dialog that picks a folder.
   - Why (a): none of the cases asked for needs it, and it brings limits, system files
     and paths. The dialog for folders (`webkitdirectory`) is Baseline only since August 2025.
10. **One prop for dropping and pasting?**
    - ✅ (a) `fileScope`, for both.
    - (b) Two props.
    - Why (a): a page that takes drops everywhere wants pastes too. An app that wants
      only one calls `addFiles` for it.
11. **Is the list part of it?**
    - ✅ (a) Optional parts, a plain list with buttons.
    - (b) Compose TagGroup.
    - (c) The app's alone.
    - Why (a): with (b) a row can't hold a progress bar and "Try again" well: it is a
      grid with one stop. With (c) everybody writes the focus after a removal again.
12. **Does the page stay when a file is dropped beside the area?**
    - ✅ (a) Yes, always while there is an area.
    - (b) With a prop.
    - Why (a): losing a filled form is never wanted.

13. **How does a screen reader hear "required"?**
    - ✅ (a) From the description, with a text that can be translated.
    - (b) From the browser's `required` with `aria-invalid="false"`.
    - Why (a): (b) sounds a little better, in the reader's own language. But in a plain
      form the browser then blocks the submit and shows its own message, which no other
      field of ours does.

## Open questions

What nobody could measure here. None of it breaks the field:

1. **What a reader says in Firefox and Safari.** Both runs were in Chromium.
2. **What Firefox and Safari show of the types** during a drag. The area then says less.
3. **Whether `open({ capture })` works on a real phone.** Otherwise it offers its usual
   dialog.
