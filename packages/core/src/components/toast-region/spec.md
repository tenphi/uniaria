# ToastRegion spec

Status: approved by @tenphi on 2026-12-22

## Summary

A toast is a short message about something that just happened: "Saved",
"Message deleted, Undo", "Upload failed". It appears without taking focus,
is read once to screen reader users, and goes away on its own or when the
user dismisses it. There is no native element for it.

Two things make it up:

- **A toast queue** (`createToastQueue()`): plain data. Any code can add a
  toast to it, also outside a component.
- **A toast region** (`toastRegion`): the component that shows a queue's
  toasts. It decides what is on screen, for how long, what is announced and
  where focus goes.

The consumer renders the toasts from the region's `toasts` and styles them,
as with every collection. UniAria creates no toast markup.

- **WAI-ARIA pattern:** [Alert](https://www.w3.org/WAI/ARIA/apg/patterns/alert/),
  and [landmark regions](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)
  for the region. The APG has no toast pattern.
- **Builds on:** `bindPersistentLayer`, `announce`, `createPresence`,
  `createPlainItemPress`, `createHover`, `createFocusWithin`, `createPending`,
  `createDrag` with the gesture math (`@uniaria/core/gesture`),
  `registerShortcut` and the modality tracker from `dom/`; item parts
  (Listbox spec, Item parts).
- **Owner:** none. A region finds its toasts through its `queue` prop.
- **Custom element:** yes, `<uni-toast-region>`, hosting consumer markup.

Names: definition `toastRegion`, `name: 'toast-region'`, subpath
`@uniaria/core/toast-region`, which also exports `createToastQueue`. Both are
React Aria's names (`ToastRegion`, `ToastQueue`). Cube UI Kit calls the region
its Notifications container.

It is built in three steps, each a pull request that works on its own:

1. **Toasts:** the queue, the region, timers, announcements, focus, keyboard,
   buttons and modal dialogs.
2. **Swipe to dismiss.**
3. **Stacks:** the CSS variables a collapsed stack needs.

Not part of ToastRegion:

- **Looks.** The place on the screen, colors, icons and animations are the
  consumer's CSS. `@uniaria/styles` gets a default look with step 1.
- **A notification center** (UI Kit's persistent list with an unread count).
  It keeps toasts after they close: a list of its own, built on the queue's
  `dismiss` event.
- **A Promise helper** (`toast.promise()`). `add()` then `update()` do it in a
  few lines, which the docs show.
- **Merging equal toasts.** UI Kit replaces a toast that has the same text. An
  `id` does it here, on purpose rather than by comparing content.
- **Banners and inline alerts.** They stay in the page and need no queue.

## The queue

```ts
export const toasts = createToastQueue();

toasts.add({ title: 'Saved', type: 'success' });
```

| Member                | What it does                                                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add(toast)`          | Adds a toast and returns its id. With the `id` of a toast still in the queue, updates that one instead.                                                                       |
| `update(id, changes)` | Changes a toast, starts its time again and announces it again if its title, description or type changed. Returns `false` when it is gone, so a late result adds nothing back. |
| `close(id)`           | Closes one toast. Reason `action`.                                                                                                                                            |
| `closeAll()`          | Closes every toast.                                                                                                                                                           |
| `toasts()`            | The toasts in the queue, newest first. The same array until something changes.                                                                                                |
| `subscribe(listener)` | Runs `listener` after each change. Returns a function that stops it.                                                                                                          |

A toast:

| Field           | Type                      | Default                                      | Meaning                                                                                                                                             |
| --------------- | ------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | `string`                  | generated                                    | Unique in its queue.                                                                                                                                |
| `title`         | `Content`                 | —                                            | The message. `Content` is `string` by default; `createToastQueue<ReactNode>()` takes what the consumer renders.                                     |
| `description`   | `Content`                 | —                                            | More detail.                                                                                                                                        |
| `type`          | `string`                  | —                                            | What it is about: `'success'`, `'error'`, or a name of the design system's. Written as `data-type`. Only `'error'` changes behavior (`politeness`). |
| `duration`      | `number \| null`          | 5000; `null` with an `action`                | How long it shows, in ms. `null` keeps it until it is dismissed (Resolved questions 2).                                                             |
| `politeness`    | `'polite' \| 'assertive'` | `'assertive'` for `'error'`, else `'polite'` | How it is announced: `announce()`'s option.                                                                                                         |
| `action`        | `{ label, onAction }`     | —                                            | One button that does something, such as Undo (Buttons).                                                                                             |
| `isDismissable` | `boolean`                 | `true`                                       | Escape and a swipe close it. Dialog's name. With `false`, the `toastClose` part, time and `close()` still do.                                       |
| `onDismiss`     | `(details) => void`       | —                                            | Runs when it closes, with the reason (Events).                                                                                                      |
| `data`          | `unknown`                 | —                                            | Anything else the consumer renders, such as an avatar.                                                                                              |

- The queue is DOM-free and starts no timer: a toast's time runs only while a
  region shows it.
- Creating one at module scope is safe on the server. A region renders no
  toast on the server, so a queue shared between requests never leaks into
  HTML.

## Anatomy

| Part | Element            | Attributes UniAria owns                                                                                                       | Notes                                                                                                      |
| ---- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| root | any; usually `div` | `popover="manual"`; while it has toasts, `role="region"`, `aria-label` (`regionLabel`), `aria-keyshortcuts`; state attributes | Render it always, empty or not. Shown in the top layer while it has toasts, so no portal and no `z-index`. |

Item parts, one element per toast and part, keyed by the toast's id (in
custom elements, the consumer's `data-key` on the element):

| Part             | Element            | Attributes UniAria owns                                                                                                     | Notes                                                                |
| ---------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| toast            | any; usually `div` | `role="group"`, `id`, `tabindex="0"`, `aria-labelledby` (its title), `aria-describedby` (its description), state attributes | One per toast.                                                       |
| toastTitle       | any                | `id`                                                                                                                        | Names the toast. Development warns when a toast has none.            |
| toastDescription | any                | `id`                                                                                                                        | Optional.                                                            |
| toastAction      | `button` or `a`    | Button's; `aria-disabled`, `aria-busy` and `data-pending` while pending                                                     | Optional. Runs the toast's `action`.                                 |
| toastClose       | `button`           | Button's; `aria-label` (`closeLabel`), `aria-labelledby` (itself, then the title)                                           | Optional, and recommended: the only way out for touch before step 2. |

- More buttons are the consumer's own, calling `queue.close(id)`.
- Why `group`: a toast takes focus, so it needs a role that has a name. A
  `dialog` or `alertdialog` (React Aria) promises that focus moves in. An
  `alert` or `status` is announced by the browser, which UniAria does itself
  (Announcements).

## Props

| Prop                    | Type                                                  | Default                      | Notes                                                                                                             |
| ----------------------- | ----------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| queue                   | `ToastQueue`                                          | —                            | The queue it shows. Property only. Required; development warns without one.                                       |
| maxVisible              | `number`                                              | `3`                          | How many toasts show at once. Older ones wait (Showing toasts).                                                   |
| shortcut                | `string \| null`                                      | `'F8'`                       | Moves focus to the newest toast, and back. `null` for none.                                                       |
| shouldPauseOnHover      | `boolean`                                             | `true`                       | The pointer over the region stops the timers. Keyboard focus always does.                                         |
| shouldPauseOnWindowBlur | `boolean`                                             | `true`                       | Another window or app in front stops the timers. A hidden page always does.                                       |
| swipeDirections         | `readonly ('start' \| 'end' \| 'up' \| 'down')[]`     | `['end']`                    | Step 2. Where a toast can be swiped to dismiss it. `[]` for none. `start` and `end` follow the writing direction. |
| isStacked               | `boolean`                                             | `false`                      | Step 3. Measures the toasts and writes the variables a collapsed stack needs (Styling tokens).                    |
| regionLabel             | `string`                                              | `'Notifications'`            | The region's name.                                                                                                |
| closeLabel              | `string`                                              | `'Dismiss'`                  | The `toastClose` part's own name, read with the title: "Dismiss Saved".                                           |
| actionAnnouncement      | `(label: string, shortcut: string \| null) => string` | `'Undo available, press F8'` | Read after a toast that has an action, since a screen reader user can't see the button. `''` says nothing.        |
| pendingAnnouncement     | `string`                                              | `'Loading'`                  | As Button's: read once an action has been pending for a second.                                                   |

- **`queue`, not `items`** as other collections take: any code on the page
  must be able to add a toast, and the region closes toasts itself.
- **No prop is bindable:** the queue holds the toasts.

The texts are English and
replaced whole by a translation, as TagGroup's.

## Events

| Event          | Detail             | When                                                                                       |
| -------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `toastsChange` | `readonly Toast[]` | The toasts to render changed. For custom elements and plain scripts, which render from it. |
| `dismiss`      | `{ id, reason }`   | A toast closed. A commit event: it can't be cancelled.                                     |

`dismiss` reasons, all from the shared vocabulary (`../change-details.md`)
but one:

| Reason    | What closed it                                                          |
| --------- | ----------------------------------------------------------------------- |
| `timeout` | Its time ran out. **New** in the vocabulary.                            |
| `close`   | Its `toastClose` part.                                                  |
| `escape`  | Escape, with focus in it.                                               |
| `drag`    | A swipe (step 2).                                                       |
| `press`   | Its `toastAction` part.                                                 |
| `action`  | `queue.close()` or `closeAll()`; with source `agent`, the agent bridge. |

The toast's own `onDismiss` gets the same details.

## Public state

| Field      | Type               | Meaning                                                                                 |
| ---------- | ------------------ | --------------------------------------------------------------------------------------- |
| toasts     | `readonly Toast[]` | The toasts to render, newest first, including those still playing their exit animation. |
| isEmpty    | `boolean`          | No toast to render.                                                                     |
| isPaused   | `boolean`          | The timers stand still.                                                                 |
| isExpanded | `boolean`          | The pointer or keyboard focus is in the region.                                         |

A component that reads `toasts` renders when the list changes, and only
then: hover, pause, focus, swipe and exit write to the DOM.

## Showing toasts

- **Order.** Newest first in the DOM, so Tab reaches the newest first. CSS can
  turn the stack around (`flex-direction: column-reverse`).
- **More than `maxVisible`.** The newest show; the older ones wait, with
  their time stopped, and come back when there is room. Nothing is lost
  unseen (Resolved questions 4).
- **Time.** Each toast counts down only while it is shown and nothing pauses
  it. A pause keeps the time left; it never starts over. An update starts it
  again.
- **Pauses:** the pointer over the region (not touch); keyboard or screen
  reader focus in it; the window losing focus; a hidden page; a swipe; that
  toast's own pending action. Each reason ends on its own. A mouse press on a
  button in a toast focuses it, but doesn't pause, or the toasts would stay
  until the next press elsewhere (UI SDK).
- **Closing.** A closed toast plays its exit animation (`createPresence`),
  inert, then leaves `toasts`. The others can move up meanwhile.
- **Moved in the page** while it has toasts, the region is shown again at once,
  above what is open (#762). A toast that had focus has it again; focus
  elsewhere stays there. Its time goes on, and nothing is announced again. The
  same goes for a custom element whose host is moved. A region that comes back
  later, as in a `<KeepAlive>`, is shown again and takes no focus.
- **Out of the page,** a region shows nobody anything, so it has no toasts (#762):
  an app may render it into an element that it appends later. They wait with
  their time stopped, unannounced, or are in another region of the queue that is
  in the page. The region gets them as it arrives, above what is open, and takes
  no focus.
- **Without the Popover API** the region isn't in the top layer: it stays
  where the consumer's CSS puts it (`position: fixed`).
- **An empty region costs nothing:** no listener, timer or measuring, and the
  shortcut is free for the page. It only creates the page's live regions as it
  connects: on a page that had just opened, VoiceOver and NVDA missed a toast
  when the regions were made with it.
- **Layers.** The region is a persistent layer: a press or focus in it closes
  no popover, and it is shown again above a popover that opens.

## Over a modal dialog

A modal `<dialog>` makes everything outside it inert, also what is in the top
layer above it. No script can lift that. Probed in Chromium with a region as
a manual popover:

| Where the region is     | Can be pressed                              | Takes focus | Escape in it                                             |
| ----------------------- | ------------------------------------------- | ----------- | -------------------------------------------------------- |
| Outside the open dialog | No: the press goes to the dialog's backdrop | No          | —                                                        |
| Inside the open dialog  | Yes                                         | Yes         | Closes the dialog, unless the toast prevents the default |

Inside the dialog it still sits against the viewport, even when the dialog
has a `transform` or clips its content.

So **a page has more than one region for the same queue** (Resolved questions 1):
one in the page, and one inside each modal dialog, which a design system
renders once, in its Dialog component. Only one of them shows the toasts:

1. the one inside the topmost open modal dialog;
2. else the one outside every dialog.

- When a dialog opens or closes, the toasts move to the other region. Their
  time goes on, they aren't announced again, and they play no animation.
- A dialog without a region of its own: a toast is still announced, since
  the announcer works inside dialogs. It waits in the page's region with its
  time stopped until the dialog closes. Development says once how to fix it.
- Two regions outside dialogs with one queue: the last mounted shows it, and
  development warns.

## Announcements

- A toast is read once when it is first shown, and again when an update
  changes its title, description or type. A toast that waits is read when it
  shows.
- What is read: the text of its title, then its description, as rendered,
  then `actionAnnouncement` if it has an action: "Message deleted. Undo
  available, press F8".
- It goes through `announce()` with the toast's `politeness`. That gives
  what a live role on the toast can't: it is heard while a modal dialog is
  open, Safari and NVDA need no workaround, and an update is read whole.
- Coming back after waiting, or moving to another region, reads nothing.

## Buttons

- **`toastAction`** runs `action.onAction(details)`, with the details of an
  action event (`source`, `event`, `waitUntil()`), then closes the toast.
  Returning `false` keeps it open (UI Kit).
- **A Promise** from `onAction` keeps the toast open and the button pending
  until it settles, as Button's: then the toast closes. It stays open when the
  Promise rejects or resolves with `false`.
- **`toastClose`** closes the toast at once.

## Keyboard

| Key            | Where            | Behavior                                                                                                                               |
| -------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| F8             | anywhere         | Focuses the newest toast. In the region, goes back to where focus was. Nothing without toasts. Works in text fields: it types nothing. |
| Tab, Shift+Tab | a toast          | The browser's order: a toast, its buttons, the next toast. Leaving either end after F8 goes back to where focus was.                   |
| Escape         | a toast          | Closes it if it is dismissable. The dialog or popover below stays open.                                                                |
| Enter, Space   | a toast's button | Button's.                                                                                                                              |

F6 is React Aria's and UI SDK's key. In Chrome and Firefox it moves focus
between the page and the toolbar, which keyboard users need, so F8 it is
(Radix's key).

## ARIA and state attributes per state

| State          | Part        | Attributes                                                                         |
| -------------- | ----------- | ---------------------------------------------------------------------------------- |
| no toasts      | root        | `data-empty`; no role and no name, so it is no empty landmark                      |
| toasts         | root        | `role="region"`, `aria-label="Notifications"`, `aria-keyshortcuts="F8"`            |
| shown          | toast       | `role="group"`, `tabindex="0"`, `aria-labelledby`, `aria-describedby`, `data-type` |
| closing        | toast       | `data-exiting`, `inert`                                                            |
| action pending | toastAction | `aria-disabled="true"`, `aria-busy="true"`, `data-pending`                         |

## Focus

- **A new toast never takes focus.**
- **The focused toast closes:** focus goes to the next toast, else the one
  before, else back to where it was before it entered the region. After a
  mouse press it goes straight back, so the timers don't stay paused (React
  Aria).
- **Focus had nowhere to go back to:** it leaves the region, never lands on a
  removed element.
- **A move to another region** (Over a modal dialog) doesn't carry focus: the
  dialog places it, as it does without toasts.

## Pointer and touch

- **Hover** (mouse and pen) stops the timers and sets `data-expanded`. A tap
  does neither.
- **A toast that closes under the pointer** keeps the region hovered until its
  exit ends, so the next one doesn't slide away from the pointer.
- **Swipe** (step 2). A drag of 8 px in an allowed direction moves the toast
  with the pointer, through `--swipe-x` and `--swipe-y`. Letting go past half
  its size, or with a flick, closes it; else it goes back. Against the
  allowed directions it resists. A swipe starts on no button or text field,
  and a mouse drag on text selects it. Escape or a cancelled pointer puts it
  back.

## Agent bridge

| Kind           | State | Actions                                                                          | Items      |
| -------------- | ----- | -------------------------------------------------------------------------------- | ---------- |
| `toast-region` | —     | `close` (`items`) for dismissable toasts; `press` (`items`) for a toast's action | its toasts |

Listed only while it has toasts. `press` runs what a press on `toastAction`
runs.

## Styling tokens

| Token                                    | On                | Meaning                                                                            |
| ---------------------------------------- | ----------------- | ---------------------------------------------------------------------------------- |
| `data-empty`                             | root              | No toasts.                                                                         |
| `data-expanded`                          | root, toast       | The pointer or keyboard focus is in the region.                                    |
| `data-paused`                            | root, toast       | Its time stands still. Not on a toast without one.                                 |
| `data-type`                              | toast, every part | The toast's `type`.                                                                |
| `data-front`                             | toast             | The newest one shown.                                                              |
| `data-entering`, `data-exiting`          | toast             | The first two frames; closing.                                                     |
| `data-focused`, `data-focus-visible`     | toast, buttons    | Has focus; from the keyboard.                                                      |
| `--toast-duration`                       | toast             | How long it shows, for a CSS progress bar with `data-paused`. Not set without one. |
| `data-swiping`, `data-swipe`             | toast (step 2)    | A pointer moves it; the direction it left in, for the exit animation.              |
| `--swipe-x`, `--swipe-y`                 | toast (step 2)    | How far it was moved.                                                              |
| `data-stacked`                           | root (step 3)     | `isStacked` is on.                                                                 |
| `--toast-index`                          | toast (step 3)    | Its place, 0 for the newest.                                                       |
| `--toast-offset`, `--toast-height`       | toast (step 3)    | The height of the toasts in front of it; its own height.                           |
| `--toast-front-height`, `--stack-height` | root (step 3)     | The newest toast's height; all of them together.                                   |

Styles UniAria writes: `touch-action` on a toast that can be swiped (step 2),
which yields to an inline value. The variables of step 3 need the toasts'
sizes, so UniAria measures only with `isStacked`. A toast's height is its
natural one, whatever height the CSS gives it in a pile. Offsets and the
stack's height leave out the gaps, which are the CSS's. A closing toast keeps
its place while the others close up. Touch never sets `data-expanded`, so a
pile needs `(hover: hover)`.

## Expected spoken output

Confirmed with `@guidepup/virtual-screen-reader` in Chromium, on markup as
specified:

| State                      | Spoken phrase                                 |
| -------------------------- | --------------------------------------------- |
| the region                 | `region, Notifications, key shortcuts F8`     |
| a toast                    | `group, Saved`                                |
| a toast with a description | `group, Saved, All changes are on the server` |
| its action                 | `button, Undo`                                |
| its close part             | `button, Dismiss Saved`                       |

Announced, to be confirmed by the conformance scenarios:

| State                          | Spoken phrase                                       |
| ------------------------------ | --------------------------------------------------- |
| a toast is added               | `polite: Saved`                                     |
| with a description             | `polite: Saved. All changes are on the server`      |
| an error                       | `assertive: Upload failed`                          |
| with an action                 | `polite: Message deleted. Undo available, press F8` |
| an action pending for a second | `polite: Loading`                                   |

## Adapter surface

```tsx
// React
export const toasts = createToastQueue<ReactNode>();

export function Toasts() {
  const region = useToastRegion({ queue: toasts });
  const shown = useBehaviorState(region, (state) => state.toasts);
  return (
    <div {...region.parts.root}>
      {shown.map((toast) => (
        <div key={toast.id} {...region.getItemProps('toast', toast.id)}>
          <strong {...region.getItemProps('toastTitle', toast.id)}>
            {toast.title}
          </strong>
          {toast.action && (
            <button {...region.getItemProps('toastAction', toast.id)}>
              {toast.action.label}
            </button>
          )}
          <button {...region.getItemProps('toastClose', toast.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

// Anywhere
toasts.add({
  title: 'Message deleted',
  action: { label: 'Undo', onAction: () => restore(message) },
});
```

```html
<!-- Custom elements -->
<uni-toast-region id="region">
  <div data-uni="toast-region"></div>
</uni-toast-region>
<script type="module">
  import { createToastQueue } from '@uniaria/core/toast-region';
  import '@uniaria/elements/toast-region';

  const toasts = createToastQueue();
  region.addEventListener('toastschange', (event) => render(event.detail));
  region.queue = toasts;
  toasts.add({ title: 'Saved' });
</script>
```

`render` is the consumer's: in the root, it adds an element per new toast
(`data-element="Toast"`, `data-key`) and removes those that left. The element
creates no nodes (Resolved questions 6).

Attributes: `max-visible`, `shortcut` (`none` for `null`), `stacked`, `pause-on-hover`,
`pause-on-window-blur`, `swipe-directions`, `region-label`, `close-label`,
`pending-announcement`; properties `queue` and `actionAnnouncement`; events
`toastschange` and `dismiss`.

## Differences from Cube UI Kit, React Aria and UI SDK

| #   | Topic                    | Cube UI Kit                                         | React Aria                                              | UI SDK                                              | UniAria                                            |
| --- | ------------------------ | --------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------- |
| 1   | Adding a toast           | Hooks (`useToast`), under a provider                | A `ToastQueue` the app creates                          | A shared `toast()`, or `createToaster()`            | A queue the app creates (Resolved questions 5)     |
| 2   | Role of a toast          | A focusable item with a live role                   | `alertdialog` holding an `alert`                        | None; named by its title                            | `group`, named by its title (Resolved questions 3) |
| 3   | Announced through        | The item: `status` or `alert`, hidden for one frame | `alert`, hidden for one render for NVDA                 | Its announcer                                       | `announce()`                                       |
| 4   | Interrupts               | Errors and warnings                                 | Everything                                              | Errors                                              | Errors; `politeness` per toast                     |
| 5   | Says there is an action  | Reads the button's text with the toast              | No                                                      | No                                                  | "Undo available, press F8"                         |
| 6   | Time                     | 5 s; 3 s for a notification                         | None by default; Spectrum at least 5 s                  | 5 s                                                 | 5 s                                                |
| 7   | Time with an action      | As any other                                        | Spectrum never closes it (WCAG 2.2.1)                   | 5 s                                                 | Stays until dismissed (Resolved questions 2)       |
| 8   | Timers pause on          | Hover, focus                                        | Hover, focus                                            | Hover, keyboard focus, window, page, swipe, pending | UI SDK's                                           |
| 9   | Too many                 | 3 toasts, 5 notifications; the oldest is removed    | The app's limit; older ones wait                        | 3; older ones wait                                  | 3; older ones wait (Resolved questions 4)          |
| 10  | Shortcut                 | None                                                | F6, through the landmarks                               | F6                                                  | F8                                                 |
| 11  | Escape                   | Closes the focused one                              | Nothing                                                 | Closes the focused one                              | Closes the focused one                             |
| 12  | Focus after closing      | The page                                            | Next or previous toast; back where it was after a mouse | Next, previous, back where it was                   | React Aria's                                       |
| 13  | Over a modal dialog      | Works: its dialogs don't make the page inert        | Works: exempt from its own hiding                       | Works: its dialogs aren't native modals             | A region inside the dialog (Resolved questions 1)  |
| 14  | Same toast again         | Replaced when its content is equal                  | A second one                                            | Updated by `id`                                     | Updated by `id`                                    |
| 15  | The pointer over a stack | Collapses toasts, to show the page under them       | Nothing                                                 | Expands the stack                                   | A token, `data-expanded`; the CSS decides          |
| 16  | Swipe                    | None                                                | None                                                    | Yes, toward its edge                                | Yes, `swipeDirections`                             |
| 17  | A pending action         | Waits for the Promise; `false` keeps the toast      | —                                                       | Waits; a rejection keeps the toast                  | Both                                               |

UI Kit's `theme` is `type` here, and its `danger` is `error`.

## Deviations from the WAI-ARIA pattern

- **No `role="alert"`.** The APG's alert is announced by the browser. UniAria
  announces the same text itself (Announcements).
- **Toasts disappear.** The APG advises against alerts that go away by
  themselves (WCAG 2.2.3). Pauses, `duration: null` and staying with an action
  are the answer; the docs say to use a toast only for what the user can miss.
- **Toasts take focus** by Tab and F8, though only when the user moves it.

## Changes outside this spec

- **Dialog's docs and `@uniaria/styles`:** how to render a region in a design
  system's Dialog.
- **Change details spec:** the reason `timeout`; `drag` also covers a swipe;
  `press` also covers a toast's action.
- **Interaction layer doc:** its open question "Toasts under a modal dialog"
  is answered here.
- **Agent bridge spec:** a `toast-region` row.
- **`dom/`:** a way to tell which open modal dialog is on top. The announcer
  already keeps that list for UniAria's dialogs (`hostAnnouncer`); a dialog
  UniAria didn't open is found with `:modal`.
- **`checkPattern`:** a toast region pattern: the region is named, every toast
  is named, and every close part is named.
- **Components rule, roadmap and comparison:** ToastRegion joins.

## Resolved questions

Decided by @tenphi on 2026-12-22, each as recommended: the one marked ✅.

1. **Toasts over a modal dialog.**
   - ✅ (a) A region inside each modal dialog, on the same queue. The native
     `<dialog>` stays, nothing moves a node, and it works in every adapter. The
     cost: a design system adds one line to its Dialog.
   - (b) UniAria moves the region's element into the open dialog, as it moves
     its announcer. No work for the consumer, but it moves a node React or Vue
     renders, which the custom-element contract and both frameworks forbid.
   - (c) Rebuild Dialog on a manual popover with `inert` on the page, as UI SDK
     does. One region is enough, but UniAria gives up the browser's own modal
     and has to do its work again.
2. **A toast with an action, such as Undo.**
   - ✅ (a) It stays until dismissed, unless it sets a `duration`. Spectrum does
     this because a button that vanishes fails WCAG 2.2.1.
   - (b) It closes after 5 s as any other (UI Kit, UI SDK).
3. **How a toast is announced.**
   - ✅ (a) Through `announce()`, and the toast is a `group`. Heard over a modal
     dialog, and says that there is an action.
   - (b) With `role="alert"` or `role="status"` on the toast, as UI Kit and React
     Aria. Needs their NVDA workaround.
4. **More toasts than `maxVisible`.**
   - ✅ (a) The older ones wait and come back. Nothing is lost.
   - (b) The oldest closes, as in UI Kit. Calmer after a burst, but a message
     can go before anyone reads it.
5. **Where the queue comes from.**
   - ✅ (a) The app creates it: `export const toasts = createToastQueue()`. Two
     design systems on a page can't mix their toasts.
   - (b) UniAria also exports a shared one, so `toast('Saved')` works at once
     (UI SDK).
6. **Who creates a toast's markup in custom elements.**
   - ✅ (a) The consumer, from `toastschange`, as in every collection. The docs
     have a short `render` to copy.
   - (b) The element clones a `<template>` the consumer writes. Much nicer for
     plain HTML and Cookbook, but it changes the rule that an element creates
     no nodes. It can be added later without breaking (a).

Approved by @tenphi on the same day, while step 3 was built:

- **`data-stacked` on the root** while `isStacked` is on, so CSS, the default
  styles included, piles the toasts up only then.
