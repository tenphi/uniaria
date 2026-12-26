# FileField spec

Status: approved, decided by the coordinating session, delegated by @tenphi on
2026-12-24

## Summary

A person chooses files, drops them or pastes them. The field checks them, lists them,
and submits them with its form.

The main idea: **the control is the browser's own `<input type="file">`**, laid
invisibly over your button. So it opens the dialog, takes the keyboard and submits
before any script runs. FileField adds what the native input doesn't do.

- **WAI-ARIA pattern:** none. A native input needs none.
- **Builds on:** Field with `ctx.use()`, `createPressFocus`, and `createFileDrop`, a new
  block in `@uniaria/core/dom`
  ([Dropping files on anything](#dropping-files-on-anything)).
- **Owner:** none. **Links:** `form` and `tooltip`: an icon button is a natural place
  for a Tooltip.
- **Custom element:** yes, `<uni-file-field>`, hosting consumer markup.
- **Level:** a field, with a form value.

### What the native input doesn't do

| Missing                                                                | Here                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------- |
| Adding to the first choice: a second one replaces it                   | [Choosing again](#choosing-again)                 |
| Removing one file                                                      | [The list](#the-list)                             |
| A check of size and count, and of the type of a dropped file           | [Checks](#checks)                                 |
| A drop area that is larger than the input and says that it takes files | [Dropping](#dropping)                             |
| Pasting a screenshot                                                   | [Pasting](#pasting)                               |
| A page that stays when a file is dropped beside the area               | [A drop beside the area](#a-drop-beside-the-area) |
| "No file chosen" in the page's language, not the browser's             | [The text](#the-text)                             |

### Not part of it

- **Uploading.** The app does it, and keeps the state of each file
  ([Uploads](#uploads-that-the-app-does)).
- **The files inside a folder.** A dropped folder is refused with a message.
- **Previews of images.** The docs show one with `URL.createObjectURL()`.
- **Dragging files out of the page,** or into another order.

### How the facts are marked

- **Measured:** Chromium 159, headless, with real files, on 2026-12-24.
- **Heard:** VoiceOver and NVDA in Chromium, on plain HTML with this markup
  ([the run](https://github.com/tenphi/uniaria/actions/runs/51678586048)).
- **Read:** in a source or in another library's code. Nothing was measured in Firefox or
  Safari: the scenarios run there on CI.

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
      report.pdf
      <button type="button" data-element="Remove" data-key="file-1">×</button>
    </li>
  </ul>
  <button type="button" data-element="Clear">Clear</button>
  <p data-element="Description">Up to 5 MB each</p>
  <p data-element="Error"><span data-element="ErrorText"></span></p>
</div>
```

| Part                          | Element                   | Attributes UniAria owns                                                                                                                         | Notes                                                                              |
| ----------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| root                          | any; usually `div`        | state attributes                                                                                                                                | Around the others.                                                                 |
| label                         | `label`                   | Field's                                                                                                                                         | A press on it opens the dialog, as the browser does.                               |
| trigger                       | `label`, never a `button` | `id`, state attributes, inline `position: relative`                                                                                             | What looks like the button. Around the input. Its content is yours.                |
| input                         | `input type="file"`       | Field's control attributes, `accept`, `multiple`, `title=""` when it has none, `aria-disabled` while read-only, the [inline styles](#the-press) | Required. It takes the focus and the press. `capture` is yours to write.           |
| value                         | any; usually `span`       | `aria-hidden="true"`; **element-owned content**: [the text](#the-text)                                                                          | Optional.                                                                          |
| dropZone                      | any; usually `div`        | state attributes                                                                                                                                | Optional. Without it, the root takes drops. No role and no tab stop.               |
| list                          | `ul`                      | `role="list"`, `aria-labelledby` (the label), state attributes                                                                                  | Optional. You render the items. Safari drops the role from a list without bullets. |
| item                          | `li`                      | state attributes                                                                                                                                | An item part. Its key is `getFileKey(file)`. Put anything of yours in it.          |
| remove                        | `button`                  | `type="button"`, `aria-label`, `disabled`, state attributes                                                                                     | An item part, with a `data-key` of its own.                                        |
| clear                         | `button`                  | Button's, `aria-label` (`clearLabel`), `hidden` while empty, disabled or read-only                                                              | Optional. It stays in the tab order, since no key does the same.                   |
| description, error, errorText | any                       | Field's                                                                                                                                         | Optional.                                                                          |

- **A large area that opens the dialog too:** fill it with the trigger, or write another
  inline `position` on the trigger to stretch it.
- **A button of your own** (a menu item, a toolbar's Button): call `open()`. Development
  warns when the trigger is a `button`, or the input isn't inside the trigger.
- **No trigger at all** (a chat's menu, or only drops on the page): write `hidden` on
  the input. `open()`, drops and pastes work. The app then moves the focus after the
  last removal and after a failed submit.
- **Your `title` goes on the input,** not on the trigger. `title=""` keeps the browser's
  own tooltip away. Safari still shows it (read).

## Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`, `isReadOnly`,
`clearLabel` (`'Clear'`), and:

| Prop                | Type                                                          | Default      | Bindable | Change event  | Notes                                                                                          |
| ------------------- | ------------------------------------------------------------- | ------------ | -------- | ------------- | ---------------------------------------------------------------------------------------------- |
| value               | `readonly File[]`                                             | `[]`         | yes      | `valueChange` | [The value](#the-value). Property only.                                                        |
| allowsMultiple      | `boolean`                                                     | `false`      | no       | —             | Attribute `multiple`. An element adopts the input's.                                           |
| accept              | `string`                                                      | —            | no       | —             | As HTML's: `"image/*,.pdf"`. Written on the input, and checked. An element adopts the input's. |
| maxFiles            | `number`                                                      | `Infinity`   | no       | —             | How many the field holds, with `allowsMultiple`. Attribute `max-files`.                        |
| maxSize             | `number`                                                      | `Infinity`   | no       | —             | The largest file, in bytes. Attribute `max-size`.                                              |
| validateFile        | `(file, { files }) => boolean \| string \| null \| undefined` | —            | no       | —             | A check of your own, as TagField's `validateTag`. Property only.                               |
| fileScope           | `'field' \| 'page'`                                           | `'field'`    | no       | —             | Where files can be dropped and pasted. Attribute `file-scope`.                                 |
| getValueText        | `(files) => string`                                           | English      | no       | —             | [The text](#the-text). Property only.                                                          |
| removeLabel         | `string`                                                      | `'Remove'`   | no       | —             | A `remove` button is named with it, a space and the file's name.                               |
| rejectionMessage    | `(rejections) => string`                                      | English      | no       | —             | [Refused files](#refused-files). Property only.                                                |
| addAnnouncement     | `(names) => string`                                           | English      | no       | —             | [What is announced](#what-is-announced). `''` says nothing. Property only.                     |
| removeAnnouncement  | `(names) => string`                                           | English      | no       | —             | The same.                                                                                      |
| requiredDescription | `string`                                                      | `'Required'` | no       | —             | [Required](#required). `''` says nothing.                                                      |
| locale              | `string`                                                      | the page's   | no       | —             | For the size in a message.                                                                     |

Exported beside the behavior:

- `getFileKey(file)`: a key that stays with a `File` object. Not made from the name: two
  files can share one.
- `formatFileSize(bytes, locale)`: "5 MB". Decimal, so 5 MB is 5,000,000 bytes. One
  decimal below 10.

## Events

| Event         | Detail                                   | When                                                                                                                  |
| ------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `valueChange` | `readonly File[]`                        | A person or an action asks for other files. `details.cancel()` refuses it.                                            |
| `filesChange` | `readonly { key: string; file: File }[]` | The files are others now, whoever changed them: also the app, or a Form's reset. An element renders its list from it. |
| `filesReject` | `readonly FileRejection[]`               | Files were refused, with details. After `valueChange`, when the same choice also added some.                          |
| `focusChange` | `boolean`                                | The input gained or lost focus, as in TextField.                                                                      |

Reasons: `input` (the dialog), `drop`, `paste`, `clear` (a removal), `reset`, `action`.
A drop's source is `mouse`.

## Actions

| Action                       | What it does                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `open({ capture, accept }?)` | Opens the dialog, from a press: browsers refuse it otherwise. The focus stays where it was. |
| `addFiles(files)`            | Takes files as a drop does, with every check.                                               |
| `removeFile(key)`            | Removes a file, or a refusal.                                                               |
| `clear()`                    | Removes all files and refusals.                                                             |

Read-only and disabled refuse them all.

### The camera

`capture` on an input asks a phone for its camera: `"environment"` for the back one,
`"user"` for the front one. A desktop ignores it.

- **Only the camera:** write `capture` on the input, with `accept="image/*"` for
  Chrome on Android.
- **"Choose files" and "Take a photo":** the second button calls
  `open({ capture: 'environment', accept: 'image/*' })`. Both apply to that one dialog.
  Chrome on Android opens the camera only when `accept` is empty or names only images
  (read). The field's own `accept` still checks the result.

## The press

The input lies over the trigger and **takes the press itself**. Its inline styles, each
of which yields to an inline value of yours:

`position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; box-sizing: border-box; padding-inline-start: 100%; overflow: hidden`

- **Why not leave the press to the label:** a press that moves 10 px then selects a
  letter and opens nothing (measured). A finger that explores the screen would find only
  plain text.
- **The padding** moves the browser's own button out of sight, in both directions of
  writing.
- **`position: relative` on the trigger** keeps the input from covering the next
  positioned element.
- **Safari focuses no file input on a press,** so `createPressFocus` does it, as for
  Checkbox.
- **Read-only:** the input's `click` is prevented. So the trigger, the label, Enter,
  Space and `open()` open nothing. A `change` that still comes isn't taken, and the
  input gets the field's files back. The files are still submitted.
- **Disabled:** as a native input, and nothing is submitted.

## The value

**`readonly File[]`, always a list,** as Select's value is.

- **In a Form** it is `File | null` for a single file, and `File[]` with
  `allowsMultiple`. Select converts the same way. Where `allowsMultiple` is turned off
  with two files in it, the form keeps the list until the next choice.
- **What is submitted:** the files, natively, under `name`. UniAria writes the value
  into the input (`input.files`, from a `DataTransfer`). Files made by a script are
  posted too (measured).
- **A form that the browser posts** needs `method="post" enctype="multipart/form-data"`.
  Without it, only the names are sent (measured).
- **How a choice is taken:** on `input`, which comes before `change`. The checked and
  merged files go into the input, then `valueChange` asks. If they aren't taken, the old
  ones go back. The input is written after every choice, and once a form's reset is
  done.
- **A drop, a paste and a removal** fire no native event.
- **A value from props isn't checked.** A single field uses only its first file. What is
  no `File`, such as an address or a draft read from JSON, is left out, with a
  development warning.
- **`value={[]}` for a plain upload button:** the field never keeps a file, and the same
  one can be chosen again. Nothing is announced then: say it with `announce`. In a Form,
  give the field no `name`.
- **Reset** goes back to `defaultValue`, which is usually empty.

### Choosing again

| What happens            | A single file                                                         | `allowsMultiple`                                        |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------------------------- |
| A second choice         | Replaces the first.                                                   | Adds to them.                                           |
| Only refused files      | The file it has stays.                                                | They stay.                                              |
| Several files at once   | All refused, before any other check: nobody knows which one is meant. | Added.                                                  |
| The same file again     | Nothing.                                                              | Skipped before all checks, also when the field is full. |
| The dialog is cancelled | Nothing.                                                              | Nothing.                                                |

- **"The same file"** has the same name, type, size and time of its last change.
  Chromium makes a new object even for the same file (measured), so objects are never
  compared.
- **An empty `change`** never removes files: HTML lets a browser empty the input when
  the dialog is cancelled
  ([read](<https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)>)).
- **A file that changed on disk** and is chosen again: Chromium reports `cancel`, so the
  input is read then too. On a single field it replaces the old one. In a list both
  stay, and the old one can't be read any more: an upload has to handle that error.

### Files that are there before the scripts

- **Chosen before the page was interactive:** they are in the input when the field
  starts.
- **Put back by the browser after Back:** in Chromium they come just after the page is
  parsed, without an event. The field reads its input once more then, as every field
  does ([#583](https://github.com/tenphi/uniaria/issues/583)).
  Files made by a script, such as a pasted picture, don't come back.

- **Chosen while the field is stopped,** as React's `Suspense` or `Activity` hides it with
  its dialog open: taken as it starts again.

All are a choice: checked, and reported once, with reason `input` and no event. Nothing
is announced, except of the last. Several controlled fields ask their owners one after another
([#595](https://github.com/tenphi/uniaria/issues/595)).

## Checks

In this order. The first one that fails is the reason.

| Reason    | When                                                 | Default message                                                 |
| --------- | ---------------------------------------------------- | --------------------------------------------------------------- |
| `limit`   | Several files at once on a single field.             | `You can add only one file`                                     |
| `folder`  | It is a folder.                                      | `"photos" is a folder`                                          |
| `type`    | `accept` doesn't have it.                            | `"b.exe" is not an accepted type`                               |
| `size`    | It is larger than `maxSize`.                         | `"a.png" is larger than 5 MB`                                   |
| `invalid` | `validateFile` returned `false` or a text.           | `"a.png" can't be added`, or the text                           |
| `limit`   | No room is left. The first files that fit are taken. | `You can add up to 3 files`; `No more files can be added` for 0 |

- **`accept` is only a hint for the dialog**
  ([read](https://html.spec.whatwg.org/multipage/input.html#attr-input-accept)), and a
  drop goes around it. So every file is checked here.
- **How it matches:** split at commas, trimmed, in any letter case. `.pdf` is compared
  with the end of the name; `image/png` and `image/*` with the file's type, without its
  parameters. `*` and `*/*` take any file.
- **A token that is neither an extension nor a type** is ignored, and development warns.
  A list with nothing left checks nothing.
- **A file without a type** (measured: a rare extension has `''`) matches only an
  extension. So list both: `image/*,.heic`.
- **`files` in `validateFile`** are the ones that stay, and those of the same choice
  that were accepted before it. Empty on a single field. Check the size of all together
  with it.
- **A slow check,** such as reading the content: Form's `validate`, or the app's upload.
- **The server has to check again.** Nothing here is protection.

### Refused files

A refused file never joins the value.

```ts
interface FileRejection {
  readonly key: string;
  readonly file: File;
  readonly reason: 'folder' | 'type' | 'size' | 'invalid' | 'limit';
  readonly maxSize: number;
  readonly maxFiles: number; // 1 on a single field
  readonly message: string;
}
```

- **`rejections`** in the public state holds those of the last choice. Render them as
  you like. A `remove` part with a refusal's key takes it away.
- **`rejectionMessage(rejections)`** gets a list, where TagField's gets one, because
  several files share one text: "2 files weren't added: …" with the first message. For
  an entry's own `message` it gets a list of one. There, `message` is set only when
  `validateFile` returned a text.
- **The error part shows it** without any code, through `errorText`. With `''` nothing
  is shown or said, and the field isn't invalid.
- **What takes it away:** the next choice, fewer files in the value (whoever removed
  them), `clear()`, a reset, `removeFile(key)` or a `remove` part with its key, and the
  field turning disabled or read-only.
- **It doesn't stop a submit.** Nothing wrong is in the field. TagField differs: its
  refused text is still in the input.
- **It stands in front of the errors it came over,** such as "Add a file" or one from the
  server, and is announced. It gives way once they are others, as a submit finds them.
- **A `validateFile` that throws** changes nothing: the files there were stay, also in
  the input.

## Dropping

| Question                               | Answer                                                                                                                                                                                                |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which drags count?                     | Those with files from outside. A drag that started in this window doesn't, until its `dragend`.                                                                                                       |
| What is known during a drag?           | In Chromium the number of files and their types, no names and no sizes (measured). In Safari possibly only that there are files ([read](https://bugs.webkit.org/show_bug.cgi?id=223517), still open). |
| So does the area say "not this one"?   | Only when it is sure: a type that `accept` rules out, or too many files. A file without a type and an extension in `accept` count as fine.                                                            |
| What if such a file is dropped anyway? | It is taken, and refused with its message. A `dropEffect` of `none` would send no `drop` at all (measured), so nobody would learn why.                                                                |
| Folders                                | A folder arrives as a file without a type that can't be read (measured). `webkitGetAsEntry()` tells it apart, only in the `drop` event.                                                               |
| The effect                             | `copy`, or what the source allows.                                                                                                                                                                    |
| An address without a file              | It isn't taken. Over an area it is prevented, so the page stays, except in a text entry or on an element that takes it.                                                                               |
| The input itself                       | The field prevents a native drop on its own input, also while read-only.                                                                                                                              |
| Focus                                  | Stays where it is.                                                                                                                                                                                    |

### Who gets the files

The same for a drop and a paste, across adapters:

1. **The innermost area** around the event that can take files. For a paste, also the
   root that has the focus.
2. **Else a field with `fileScope="page"`:** one that isn't disabled or read-only, is
   rendered (its input or its trigger, since a root can be `display: contents`), and is
   inside the top modal dialog when one is open and not closing. Of several, the last
   one mounted, and development warns.

- **An event that is already prevented** stays with whoever prevented it. Beside a
  page-wide field, react-dropzone needs `preventDropOnDocument: false`.
- **Any other native file input** keeps its drop.
- **An overlay for the whole page** needs `pointer-events: none`, or it covers the
  smaller areas that should win. So the trigger is outside it.
- **`data-drop-target`** shows only where the field would take the files.

### A drop beside the area

By default the browser opens such a file: in Chromium in a new tab (measured), but the
page can be left as well, with everything typed in it. So **while a drop area is on the
page, a file dropped elsewhere does nothing** (`dropEffect` is `none`), also when the
area is disabled.

An iframe can't be guarded. Turn it off during a drag:
`:root:has([data-file-drag]) iframe { pointer-events: none }`.

### How a drag is followed

- **One tracker per window,** in the capture phase, shared by all areas. An area is the
  target when it is on the event's `composedPath()`, so its children cause no flicker.
- **What ends a drag:** `dragleave` of the last entered element, a drop anywhere, the
  field turning disabled or read-only, or its end. An element that is removed sends no
  `dragleave` (measured). When the last entered one has left the page and nothing
  follows for 1 s, the drag is over.
- **Who listens where:** an area on its own part; a page-wide field on the document and
  the guard on the window, both in the bubble phase. Those two are added as a file drag
  enters, so they run after what the page registered.

## Pasting

- **`field`:** a paste in the root. So put a chat's text field inside the root, and a
  screenshot pasted into it is attached. **`page`:** a paste anywhere.
- **A paste goes to the selected text,** not to the focus. So it is heard on the
  document, and both are checked.
- **Text wins in a text entry** when the clipboard has plain text **and** HTML, such as
  cells with a picture of themselves. Not when the HTML is a lone `<img>` and the text
  its address: that is a copied picture. Everything else with files is files.
- **A paste that is taken** is prevented.
- **A pasted screenshot** is called `image.png` and has a new time each time (measured),
  so pasting twice adds two.

## Dropping files on anything

`createFileDrop` in `@uniaria/core/dom` is what the field uses, for a component of your
own: a tree's folder, a canvas, an editor.

```ts
const drop = createFileDrop(ctx, {
  part: 'root', // or a function
  input: () => fileInput, // the native input it is for, whose own drop it prevents
  accept: () => props.accept(), // optional, as all below but onDrop
  maxFiles: () => props.maxFiles(),
  scope: () => 'field',
  isDisabled: () => props.isDisabled(),
  getTarget: (event) => keyOfRowAt(event), // null: a place that takes nothing
  onDrop: ({ files, folders, target, event }) => {},
});
// handlers, isDropTarget(), isRejecting(), isFileDragActive(), target()
```

- **Rows** are written again with `followItems(ctx, drop.target)`.
- **`readPastedFiles(event)`** is exported too, with the rule about text.
- **It isn't `createDrag`:** that one follows a pointer in the page. Files from outside
  only come through the browser's drag events.
- **No DropZone component.** A drop is only a shortcut that a mouse has, so offer the
  same files another way. FileField does.
- Tree and Listbox get no prop for it here.

## The list

Optional parts, in markup of yours.

- **You render the items** from `value` with `getFileKey`. That renders only when the
  files change. A component that doesn't read `value` renders nothing, and the `value`
  part still shows the text. An element renders in `fileschange`.
- **A plain list with real buttons,** each a tab stop. A row often holds more: a
  progress bar, "Try again", a link.
- **TagGroup instead,** when the files should look like tags: give it the files as
  `items`, and call `removeFile` in its `onRemove`. The docs show it.
- **Files that the server already has** aren't `File`s. Put rows of your own in the same
  list, and count them in `maxFiles` and `isRequired`.

### Uploads that the app does

The app keeps a state per key and draws it in the item, with Progress for example. The
docs have a full example, with failing and trying again.

- **New files:** `value.filter((file) => !uploads.has(getFileKey(file)))`.
- **Keep a file in `value`** until its upload is done.

## The text

`value` shows what is chosen: "No file chosen", "report.pdf" or "3 files". UniAria
writes it, so choosing renders nothing. It is hidden from screen readers: the input
itself says the same (heard), in the browser's language.

## Public state

| Field                                                       | Type                       | Meaning                                                                    |
| ----------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------- |
| value                                                       | `readonly File[]`          | The files.                                                                 |
| rejections                                                  | `readonly FileRejection[]` | The refused files of the last choice.                                      |
| isFull                                                      | `boolean`                  | With `allowsMultiple`, `maxFiles` files or more. Never for a single field. |
| isDropTarget                                                | `boolean`                  | Files are where the field would take them.                                 |
| isDropRejecting                                             | `boolean`                  | And some of them won't be taken.                                           |
| isFileDragActive                                            | `boolean`                  | Files are over the page, wherever.                                         |
| isDisabled, isReadOnly, isRequired, isInvalid, isErrorShown | `boolean`                  | Field's. `isInvalid` also while a refusal shows.                           |
| isFocused, isFocusVisible                                   | `boolean`                  | The focus is on the input.                                                 |

## ARIA and state attributes per state

| State                      | Part                       | Attributes                                                                                     |
| -------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| idle                       | input                      | `aria-labelledby="<label id> <trigger id>"`, `aria-describedby="<description id>"`, `title=""` |
| empty                      | every part but items       | `data-empty`; `clear` is `hidden`                                                              |
| full                       | every part but items       | `data-full`                                                                                    |
| required                   | input                      | `aria-required="true"`; `aria-describedby` ends with the hidden "Required"                     |
|                            | every part but items       | `data-required`                                                                                |
| a refusal, or invalid      | input                      | `aria-invalid="true"`; `aria-describedby` with the error's id                                  |
|                            | every part but items       | `data-invalid`; `error` isn't `hidden`                                                         |
| read-only                  | input                      | `aria-disabled="true"`                                                                         |
|                            | every part                 | `data-readonly`; `remove` is `disabled`, `clear` is `hidden`                                   |
| disabled                   | input, `remove`            | `disabled`                                                                                     |
|                            | every part                 | `data-disabled`; `clear` is `hidden`                                                           |
| focus on the input         | root, trigger              | `data-focused`, `data-focus-visible`                                                           |
| focus on a button          | that `remove` or `clear`   | the same, its own                                                                              |
| pointer over it            | trigger, `remove`, `clear` | `data-hovered`; `data-pressed` on the two buttons. For the trigger, use `:active`.             |
| files over the page        | every part but items       | `data-file-drag`                                                                               |
| files where they are taken | every part but items       | `data-drop-target`, and `data-drop-rejecting`                                                  |

A part's own focus and hover win over the field's. These attributes are the **styling
tokens** too.

## Keyboard

| Key          | Where                    | Behavior                                                                         |
| ------------ | ------------------------ | -------------------------------------------------------------------------------- |
| Enter, Space | input                    | Opens the dialog, by the browser. Enter doesn't submit the form (both measured). |
| Enter, Space | `remove`, `clear`        | Removes the file, or all.                                                        |
| Ctrl/Cmd + V | [in the field](#pasting) | Pastes files.                                                                    |

There is no Backspace on the input: it would remove a file that nobody sees selected.

## Focus

- **After the dialog** the browser gives it back. Opening the dialog doesn't count as
  leaving the field.
- **After a press on a `remove` button:** the next one, else the previous one, else the
  input. After `clear`: the input. When the app refuses it, it stays. Actions move no
  focus.
- **A failed submit** focuses the input.

## Screen readers

**Why the input is the control, and not a button beside a hidden input,** as in UI Kit,
UI SDK and React Aria:

|                        | The native input                                                             | A button                                   |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------ |
| The chosen file        | Its value, read by both (heard)                                              | Has to go into its name or its description |
| "Invalid"              | Allowed ([read](https://www.w3.org/TR/html-aria/)), and read by both (heard) | ARIA has none for a button                 |
| Before the scripts run | Works                                                                        | Does nothing                               |

- **The name** is the label and the trigger's text: "Attachments Choose files".
- **Firefox** adds its own text to it: "Attachments Choose files Browse… No file
  selected." (read).

### Required

Neither reader says `aria-required` on this input (heard), so **the description ends
with "Required"**, from `requiredDescription`, in a hidden element of UniAria's. Both
read it (heard).

It is left out when you write the native `required` on the input, which both say
themselves. They then also call an empty field invalid (heard).

### What is announced

Politely, once the value took it. The error is Field's.

| After                                                                            | Said                                                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Files added                                                                      | Up to three by name: "Added report.pdf, photo.png". More as a number: "Added 5 files" |
| A press on `remove` or `clear`                                                   | "Removed report.pdf"                                                                  |
| A single file replaced                                                           | Only the addition                                                                     |
| Files refused                                                                    | The error's text                                                                      |
| The same file again, a drag, a value from props, a reset, a removal by an action | Nothing                                                                               |
| The page loads, also with files in the input                                     | Nothing                                                                               |

- **Why added files are said:** when a file arrives while the input has the focus,
  VoiceOver is silent (heard). NVDA says the new value by itself, so there it is said
  twice.
- **Why by name:** for several files the input only says "3 files" (heard). So render
  the list with `allowsMultiple`: the docs say so.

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

## Before the scripts run

| Where                             | What a person sees and can use                                                                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React's and Vue's HTML            | The trigger with the input over it, `accept`, `multiple` and `name`. The dialog opens and a native form submits. The `value` part is empty, as Select's, unless you write "No file chosen" in it. |
| An element that isn't defined yet | The page's own markup: the same, with `accept` and `multiple` on the input. The default styles lay the input over the trigger. Without them the native input shows, and works.                    |

What waits for the scripts: dropping, pasting, the checks, the list, and the name of the
chosen file in the `value` part.

## Agents

- **Kind** `file-input`, UI SDK's name. **State:** `value` (the names), `multiple`,
  `accept`. **Items:** the files, by key, since two can share a name.
- **Actions:** `remove`, with items, and `clear`.
- **No `open` and no `addFiles`:** a dialog needs a person's press, and an agent sends
  JSON, which holds no `File`. The agent sees the field and its errors, and asks the
  person.
- **An agent that drives the browser** sets the files on the native input. That is a
  choice like any other. A script in the page calls `actions.addFiles(files)`.

## Idle cost

While nothing is dragged: a `dragstart` and a `dragenter` listener per window while there
is an area, the first to tell the page's own drags apart, and one `paste` listener per
document. No timer, no measuring.

## Deviations from the WAI-ARIA pattern

None: there is no pattern.

## Changes outside this spec

- **Runtime:** the change reasons `drop` and `paste`. **`sourceOf()`:** a drag event is
  `mouse`; today a drop counts as a screen reader's click.
- **Field, internal only:** a composer's own error can say that it doesn't fail a
  submit, and then gives way to an error that a submit finds.
- **Form:** a row for FileField in "Fields in a form" (its value, the input, the trigger
  `change`). The browser's message for an empty required file input, one for a single
  file and one for several. `isTextControl` leaves out `type=file`: today the check
  throws.
- **`@uniaria/core/dom`:** `createFileDrop` and `readPastedFiles`, with a section in
  `docs/_internal/interaction-layer.md`, and the helper of
  [#583](https://github.com/tenphi/uniaria/issues/583), which comes first.
- **The name:** Rating's spec says that only a text control gets "Field". The reason
  becomes that Rating is named after its widget, as Slider and Select. `components.md`
  drops "text" from "Field plus a text control", and the roadmap says FileField.
- **Lists in the rules:** `components.md` (which components exist), `definitions.md`
  (fields, and which have actions), `custom-elements.md` (the element-owned `value`).

## Build steps

Two, each with a pull request for its scenarios and one for its code, docs and styles:

1. **Choosing** (phase 61): the field, the value, checks, the list, form, camera,
   agents.
2. **Dropping and pasting** (phase 62): `createFileDrop`, `dropZone`, `fileScope`.

Scenarios that need every engine:

- a press on the trigger's text that moves 10 px opens the dialog;
- pasting a picture, a picture with HTML, one with its address too, cells, a file with
  its name, and with text selected outside the field.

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

UI Kit's `type="text"`, which gives the text of the file, is `await file.text()` in the
app.

## Resolved questions

Decided by the coordinating session, delegated by @tenphi on 2026-12-24 (✅):

1. **What is it called?**
   - ✅ (a) `FileField`.
   - (b) `FileInput`, the name in #362.
   - Why (a): "`<Name>Field` is Field around a control, with a form value" (composition
     spec).
2. **Which pieces?**
   - ✅ (a) One component, and the block `createFileDrop`.
   - (b) A field, a trigger and a drop zone, each a component.
   - Why (a): `value={[]}` already makes a plain upload button, and a drop zone alone is
     a way that only a mouse has.
3. **What takes the focus and the press?**
   - ✅ (a) The native input, over a `label` that looks like the button.
   - (b) A button, with the input hidden.
   - Why (a): it works before the scripts run, and readers say the chosen file and
     "invalid". The price: a design system styles a `label` as its button.
4. **What is the value for a single file?**
   - ✅ (a) A list as well; in a Form, `File | null`.
   - (b) `File | null` everywhere.
   - Why (a): one type for `value`, as Select.
5. **Does a second choice replace or add?**
   - ✅ (a) Add with `allowsMultiple`, replace without.
   - (b) Always replace, as the native input.
   - Why (a): people collect files from several folders, and can take one out again.
6. **The same file twice?**
   - ✅ (a) Skipped, without an error, before all checks.
   - (b) Refused with a message. (c) Added.
   - Why (a): the person wanted the file in the list, and it is there.
7. **Does a refused file stop the submit?**
   - ✅ (a) No.
   - (b) Yes, as TagField.
   - Why (a): it isn't in the field, so nobody can fix it there.
8. **Several files on a single field?**
   - ✅ (a) All refused, with a message.
   - (b) The first one is taken, as UI SDK.
   - Why (a): the order comes from the system. The wrong contract could be sent.
9. **Folders?**
   - ✅ (a) Refused now.
   - (b) Read, in a third step.
   - Why (a): no case asked for needs it, and it brings limits, system files and paths.
10. **One prop for dropping and pasting?**
    - ✅ (a) `fileScope`, for both.
    - (b) Two props.
    - Why (a): a page that takes drops everywhere wants pastes too.
11. **Is the list part of it?**
    - ✅ (a) Optional parts: a plain list, `remove` and `clear`.
    - (b) Compose TagGroup. (c) The app's alone.
    - Why (a): a tag can't hold a progress bar and "Try again" well. With (c) everybody
      writes the focus after a removal again.
12. **Does a file dropped beside the area do nothing?**
    - ✅ (a) Yes, always while there is an area, except on another native file input and
      for an event that is already prevented.
    - (b) With a prop.
    - Why (a): losing a filled form is never wanted.
13. **How does a screen reader hear "required"?**
    - ✅ (a) From the description, with a text that can be translated.
    - (b) From the browser's `required` with `aria-invalid="false"`.
    - Why (a): with (b) the browser blocks a plain form with its own message, which no
      other field of ours does.

## Not known yet

None of it breaks the field: what a reader says in Firefox and Safari, what those two
show of the types during a drag, and whether `open({ capture })` works on a real phone.
