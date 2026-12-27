# Splitter spec

Status: approved by @tenphi on 2026-12-06. Changed on 2026-12-08 (owner,
#362): saved layouts, disabled handles, a hit area wider than the handle,
handles that cross and the page's cursor ([Saving the
layout](#saving-the-layout), [Disabled handles](#disabled-handles), [Hit
area and cursor](#hit-area-and-cursor)). Changed on 2026-12-23 (owner, #478
and #480): a handle is a `slider`, with its size as a percentage as its
value text ([Resolved questions](#resolved-questions) 14 and 15).

## Summary

A splitter lays out two or more panels side by side, or stacked, with a
handle between each pair that resizes them: drag a handle, or focus it and
use the arrow keys. A panel can collapse, by a drag past its minimum, Enter
on its handle or a double-click. It is the APG's window splitter, for an
editor's file tree, a mail client's message list or a sidebar beside the
content. UI SDK's `resizable` is the model (React Aria has no splitter); Cube
UI Kit's `LayoutPanel` shows what an app's sidebar needs: sizes in pixels
that stay when the window resizes, Home and End, and a reset to the default
size.

Added on 2026-12-08 (owner, #362), catching up with UI SDK's `resizable`:
**saved layouts** (a `storageKey` saves the layout when a change is done and
starts from it on the next visit), **disabled handles**
(`disabledHandleKeys`), a **hit area** wider than the handle, **handles
that cross** (one press drags a nested splitter's handle and its parent's
where they meet) and **the page's cursor** while a handle is hovered or
dragged. Nothing a consumer renders today changes. A press just beside a
handle now drags it, and a consumer's `::before` and cursor rules keep
working, though they are no longer needed.

- **WAI-ARIA pattern:** [Window Splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/)
  (`references/aria-practices/content/patterns/windowsplitter/`). Each
  handle is a `slider` whose value is the size of the panel before it. The
  APG's is a focusable `separator`: see [Deviations](#deviations-from-the-wai-aria-pattern).
- **Builds on:** `createDrag` for the handles (pointer capture, Escape, the
  arrow keys), `createHover` and focus-visible from `dom/`. From
  2026-12-08 (owner, #362): `createPreference` and the storages of
  `@uniaria/core/preferences` for saving, and a resize-handle hit area in
  `dom/` (Changes outside this spec), which takes over the presses and the
  hover the handle's own box had.
- **Owner:** none.
- **Custom element:** yes, `<uni-splitter>`, hosting consumer markup. Its
  panels come from the `panels` property, or from the markup (Panels from
  markup).
- **Level:** a control (composition spec, Two levels): no Field, no form
  value.

The additions of 2026-12-08 were built in two steps, each with its own
conformance scenarios and pull requests:

1. **Saved layouts and disabled handles** ([Saving the
   layout](#saving-the-layout), [Disabled handles](#disabled-handles)).
2. **The hit area, handles that cross and the page's cursor** ([Hit area
   and cursor](#hit-area-and-cursor)).

Not part of Splitter:

- **Saving the layout.** UI SDK's `autoSaveId` and `storage` save it to
  `localStorage`. Here the consumer saves `layoutCommit`'s value where it
  likes (a cookie a server reads, a user setting) and passes it back as
  `defaultLayout`. Changed on 2026-12-08 (owner, #362): part of Splitter
  now, opt-in through `storageKey`, in any storage of
  `@uniaria/core/preferences` ([Saving the layout](#saving-the-layout);
  Resolved questions 5 to 7). Saving it yourself through `layoutCommit`
  and `defaultLayout` still works.
- **A larger hit area than the handle.** UI SDK gives a handle a hit area
  at least 10 CSS pixels wide (24 for touch), centered on it, through
  document listeners. Here the consumer widens a thin handle with a
  pseudo-element (`::before { inset: 0 -4px }`): the handle is what the
  pointer presses. Changed on 2026-12-08 (owner, #362): part of Splitter
  now, as UI SDK's ([Hit area and cursor](#hit-area-and-cursor); Resolved
  questions 8 and 9).
- **Handles that cross.** UI SDK moves both when a press lands where a
  nested group's handle meets its parent's. Changed on 2026-12-08 (owner,
  #362): part of Splitter now ([Handles that cross](#handles-that-cross);
  Resolved questions 11).
- **A cursor for the whole page.** A drag's cursor is the consumer's: set it
  on the handle and, while `data-dragging`, on the root. Changed on
  2026-12-08 (owner, #362): UniAria shows it, in a style sheet any
  consumer rule overrides ([The page's cursor](#the-pages-cursor);
  Resolved questions 10).
- **Disabling one handle** (UI SDK's handle `disabled`). A panel whose
  `minSize` equals its `maxSize` doesn't move. Changed on 2026-12-08
  (owner, #362): part of Splitter now, as UI SDK's, through
  `disabledHandleKeys` ([Disabled handles](#disabled-handles); Resolved
  questions 12 and 13).
- **F6 between panes** (the APG's optional key): it belongs to the page,
  across every pane, not to one splitter.
- **Animation.** UniAria writes no animation state. A transition on the
  panels' `flex-grow`, turned off while `data-dragging`, animates collapses
  and keys.
- **Looks.** The handle's line, grip, size and hover color.

## Anatomy

| Part   | Element            | Attributes UniAria owns                                                                                                                                                                                                                                                                      | Notes                                                                                                                                                                                                                                                               |
| ------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root   | any; usually `div` | `display: flex` and `flex-direction` inline (unless it has inline values); state attributes                                                                                                                                                                                                  | The outermost element: holds the panels and the handles, in order: panel, handle, panel, …                                                                                                                                                                          |
| panel  | any; usually `div` | item part, keyed by the panel's key; `id`; `flex: <size> 1 0px`, `min-width: 0` and `min-height: 0` inline (unless it has inline values); `inert` while collapsed to 0; state attributes                                                                                                     | One per panel. Its content is the consumer's.                                                                                                                                                                                                                       |
| handle | any; usually `div` | item part, keyed by the panel before it; `role="slider"`, `tabindex="0"`, `aria-orientation` (not in a vertical splitter), `aria-controls` (that panel), `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, `aria-disabled`; `touch-action: none` inline; state attributes | Between two panels. It resizes the panel before it and the one after. Its name is the consumer's: `aria-label` or `aria-labelledby`, usually the panel's name. A press within its hit area, around its box, drags it ([Hit area and cursor](#hit-area-and-cursor)). |

State attributes on every part: `data-orientation`, `data-disabled` and
`data-dragging` (a handle is being dragged). On a handle, its own:
`data-dragging`, `data-hovered`, `data-focused` and `data-focus-visible`,
and `data-disabled` when it is disabled on its own (`disabledHandleKeys`;
owner, 2026-12-08, #362). On a panel: `data-collapsed`, and
`data-collapsible` when it can collapse.

A panel's `id` is made from the splitter's id and its key, as every item
part's (Listbox spec, Resolved questions 1), so `aria-controls` always
finds it.

A development warning names a handle that has neither `aria-label` nor
`aria-labelledby`: a handle without a name reads as "slider, 25%".

UniAria writes no `aria-roledescription`: "slider" says that the arrow keys
move it, and a word of UniAria's own would need translating. An
`aria-roledescription` in the consumer's markup stays.

## Props

| Prop               | Type                               | Default                | Bindable | Change event   | Notes                                                                                                                                                                                                                                                   |
| ------------------ | ---------------------------------- | ---------------------- | -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| panels             | `readonly Panel[]`                 | `[]`                   | no       | —              | The panels, in order (below). A property on the element; without it the element reads them from its markup.                                                                                                                                             |
| layout             | `Readonly<Record<string, number>>` | from the panels' sizes | yes      | `layoutChange` | Each panel's size in percent of the space the panels share, by key, adding up to 100. Kept inside the panels' bounds; a layout from props that isn't is shown as it would be kept, and not reported.                                                    |
| orientation        | `'horizontal' \| 'vertical'`       | `'horizontal'`         | no       | —              | Horizontal panels sit side by side, from the start: right to left in a right-to-left page. Vertical ones stack from the top.                                                                                                                            |
| step               | `number`                           | `1`                    | no       | —              | An arrow key's move, in percent.                                                                                                                                                                                                                        |
| pageStep           | `number`                           | `10`                   | no       | —              | Shift with an arrow, in percent. Slider's and NumberField's name; UI SDK's `largeStep`.                                                                                                                                                                 |
| isDisabled         | `boolean`                          | `false`                | no       | —              | No drags and no keys; the handles leave the tab order. Ends a drag, as finished.                                                                                                                                                                        |
| disabledHandleKeys | `readonly string[]`                | `[]`                   | no       | —              | The handles people can't move, each by the key of the panel before it, as its `data-key`. Moves from the other handles stop at them ([Disabled handles](#disabled-handles)). Attribute `disabled-handle-keys`, JSON. Added on 2026-12-08 (owner, #362). |
| storageKey         | `string`                           | —                      | no       | —              | Saves the layout under this key when a change is done, and starts from it ([Saving the layout](#saving-the-layout)). Without one, nothing is saved. Attribute `storage-key`. Added on 2026-12-08 (owner, #362).                                         |
| storage            | `ValueStorage`                     | `createLocalStorage()` | no       | —              | Where `storageKey` saves: a storage from `@uniaria/core/preferences` (`createLocalStorage`, `createSessionStorage`, `createCookieStorage`) or any with `get` and `set`. A property only on the element. Added on 2026-12-08 (owner, #362).              |

A panel:

```ts
type Size = number | `${number}px` | `${number}rem`; // a number is percent

interface Panel {
  key: string;
  defaultSize?: Size; // without one, panels share what's left evenly
  minSize?: Size; // 0
  maxSize?: Size; // 100
  isCollapsible?: boolean; // false
  collapsedSize?: Size; // 0
  shouldKeepSizeOnResize?: boolean; // Resolved questions 2
}
```

`defaultLayout` seeds the layout, as every bindable's default; a panel's
`defaultSize` is what the server renders when there is none. A layout saved
under `storageKey` comes before `defaultLayout` ([Saving the
layout](#saving-the-layout)). Sizes in `px`
and `rem` are measured against the space the panels share once the root has
an element, so a layout with them is known only in the browser (SSR).

## Events

| Event        | Detail                             | When                                                                                                                                                                                                                                                                                  |
| ------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| layoutChange | the layout, and its change details | Every change: each move of a drag, each key, a collapse, an action, and the space changing under panels with pixel bounds.                                                                                                                                                            |
| layoutCommit | the layout, and its change details | Once the change is done: a drag ends, a key is released (a held key commits once, on release, when focus leaves or when the splitter stops; settled in #266), a collapse, an action. Not for the space changing. An owner that answers late can get two (An owner that answers late). |

**An owner that answers late** gets what Slider's does (Slider spec, Events;
#671): the layout a drag or a held key has reached at its end, then the last one
it asked for, once the owner sets that. Only another layout is an answer. The
same one in a new object says nothing, since an app may render for another
reason; so after a real refusal, an app that later sets exactly the layout asked
for gets one commit of what shows. Enter, a double-click and an action end at once:
another layout that the owner sets in the next 100 ms, as one with a limit does, is
committed.

`layoutCommit` is UI SDK's `onLayoutCommit` and UI Kit's `onSizeChange`: it
is what a consumer that saves the layout listens to, and what `storageKey`
saves (owner, 2026-12-08, #362).

The change details' reasons (change details spec): `drag` for a handle
drag, `step` for an arrow, Home or End, `collapse` for Enter or a
double-click that collapses or expands a panel, `reset` for a double-click
that puts back a panel's default size (Resolved questions 3), `resize` for
the space changing (the root resized, or panels came or went), and `action`. A
canceled drag (Escape) reports the layout it started from, with `drag`. While an
earlier change waits for its answer, that is the layout asked for last, for one
second, as Slider's (#699).

## Public state

| Field         | Type                               | Meaning                                                                                   |
| ------------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| layout        | `Readonly<Record<string, number>>` | The kept layout. Reading it re-renders on every move of a drag: read it only when needed. |
| collapsedKeys | `readonly string[]`                | The panels at their collapsed size, in order. For a toolbar's "show sidebar" toggle.      |
| isDragging    | `boolean`                          | A handle is being dragged, by the pointer or a held key.                                  |
| isDisabled    | `boolean`                          |                                                                                           |

## Actions

| Action          | What it does                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `collapse(key)` | Collapses a collapsible panel to its collapsed size; its neighbors take the space. Returns whether it collapsed.                               |
| `expand(key)`   | Puts a collapsed panel back at the size it had before it collapsed, or its minimum; its neighbors give the space. Returns whether it expanded. |

Both report `layoutChange` and `layoutCommit` with `action`. A whole layout
is set through the `layout` prop (or the property on the element). Neither
the actions nor the `layout` prop stop at a disabled handle: disabling one
stops people and agents, not the app ([Disabled
handles](#disabled-handles)).

## Keyboard

On a handle:

| Key                  | Behavior                                                                                                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Right and Left Arrow | One `step`: Right grows the panel before and shrinks the one after, Left the other way. In a right-to-left page, Left grows the panel before. In a vertical splitter they work too, so VoiceOver's "more" grows it (owner, 2026-12-24, #530). |
| Down and Up Arrow    | Vertical: one `step`, the way the arrow points, so Down grows the panel before. Horizontal: nothing (APG), except in a right-to-left page: Up grows the panel before, and Down shrinks it, by the value (owner, 2026-12-24, #530).            |
| Shift with an arrow  | `pageStep`.                                                                                                                                                                                                                                   |
| Home                 | The panel before goes to its smallest: its minimum, or collapsed if it can collapse (APG).                                                                                                                                                    |
| End                  | The panel before goes to its largest.                                                                                                                                                                                                         |
| Enter                | Collapses the panel before, or puts it back if collapsed (APG). When only the panel after can collapse, that one.                                                                                                                             |
| Escape               | During a pointer drag: puts the layout back where the drag started.                                                                                                                                                                           |

A key is prevented. Keys with Alt, Control or Meta are left to the browser
and the system, like Alt with Left Arrow going back (UI SDK); only Shift
changes the step. A held key repeats and commits once. A panel that
reaches its minimum passes the rest of a move to the next panel on that
side, so one handle can push several panels (UI SDK), up to a disabled
handle, past which no panel moves (owner, 2026-12-08, #362). With keys, one
step past a collapsible panel's minimum collapses it, and one step out of
collapsed puts it at its minimum (UI SDK). A disabled handle takes no keys:
it isn't a tab stop.

## ARIA and state attributes per state

| State                | Part   | Attributes                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| any                  | handle | `role="slider"`, `aria-controls` the panel before, `aria-valuenow` its size, `aria-valuemin` and `aria-valuemax` the smallest and largest it can get by this handle (stopping at a disabled handle), each rounded to a whole percent; `aria-valuetext` its size as a percentage in the splitter's language ("25%", "25 %" in German), `en-US` on the server |
| horizontal           | handle | `aria-orientation="horizontal"`: the way the handle moves; `"vertical"` in a right-to-left page, also once its `dir` changes (owner, 2026-12-24, #530; Resolved questions 17); `data-orientation="horizontal"` on every part                                                                                                                                |
| vertical             | handle | no `aria-orientation` (owner, 2026-12-24, #530; Resolved questions 16); `data-orientation="vertical"` on every part                                                                                                                                                                                                                                         |
| layout not yet known | handle | no `tabindex` and no values: a slider needs `aria-valuenow`. Only on the server with sizes in `px` or `rem`, until the first measure                                                                                                                                                                                                                        |
| collapsed            | panel  | `data-collapsed`; `inert` when its collapsed size is 0, so its content leaves the tab order and the accessibility tree (UI SDK)                                                                                                                                                                                                                             |
| disabled             | handle | `aria-disabled="true"`, no `tabindex`; `data-disabled` on every part                                                                                                                                                                                                                                                                                        |
| a disabled handle    | handle | `aria-disabled="true"`, no `tabindex` and `data-disabled` on that handle alone; its values stay, so a screen reader still reads the size (owner, 2026-12-08, #362)                                                                                                                                                                                          |
| dragging a handle    | handle | `data-dragging`; on the root and the panels too, so the consumer can set a cursor and stop transitions                                                                                                                                                                                                                                                      |

## Focus

- A handle is a tab stop, in document order; a disabled one isn't.
- A press on a handle focuses it, without a focus ring and without
  scrolling (`createDrag`). So does a press within its hit area, beside it
  (owner, 2026-12-08, #362): the press drags it, and the keys go on from
  there. Where two handles cross, the nearer one takes focus.
- Focus inside a panel that collapses to 0 would be lost to `inert`, so it
  moves to the handle that collapsed it, or for an action to the handle
  beside the panel.

## Pointer and touch

Through `createDrag`, which captures the pointer, so a drag goes on outside
the splitter and over iframes:

- **A press on a handle** drags it. The handle follows the pointer from
  where it was pressed, so it doesn't jump. From 2026-12-08 (owner, #362)
  so does a press within its hit area, beside it, and a press where two
  handles cross drags both ([Hit area and cursor](#hit-area-and-cursor)).
- **Past the minimum,** a collapsible panel collapses once the pointer is
  past half the way from its minimum to its collapsed size, and opens again
  once it comes back past half the way (UI SDK). A panel that can't
  collapse stops at its minimum, and the handle stays put until the pointer
  comes back to it.
- **A double-click** on a handle: Resolved questions 3.
- Only the main button of a mouse, or one touch or pen, starts a drag.
  From 2026-12-08 (owner, #362), a press the page prevented
  (`preventDefault()` in a `pointerdown` handler of its own) starts none,
  on the handle or beside it, as in UI SDK: that is how content that must
  keep its presses inside the hit area keeps them.
- The handles get `touch-action: none` inline, so a touch drags instead of
  scrolling. A touch beside a handle lands where the page may scroll, so
  its moves are held from scrolling until it lifts (UI SDK).
- Disabling the splitter during a drag ends the drag, as finished. So does
  disabling the handle dragged (owner, 2026-12-08, #362).

## Panels from markup

Without a `panels` property, `<uni-splitter>` reads its panel parts in
document order, as Listbox reads its options: the key from `data-key`, and
the sizes from `data-default-size`, `data-min-size`, `data-max-size`,
`data-collapsed-size` (`"30"` is 30 percent, `"240px"` and `"16rem"` keep
their unit), `data-collapsible` and `data-keep-size`. It reads them again
when the markup changes. Each handle carries the `data-key` of the panel
before it.

## Saving the layout

Added on 2026-12-08 (owner, #362; Resolved questions 5 to 7), as UI SDK's
`autoSaveId` and `storage`, built on `createPreference` and the storages of
`@uniaria/core/preferences`.

- **Opt-in.** With a `storageKey`, the splitter saves its layout under that
  key in `storage`, `localStorage` by default, and starts from it. Without
  one, it saves and reads nothing. The key is used as given, so a cookie
  the server reads has that name.
- **One entry per set of panels.** What is saved is a JSON object with an
  entry for each set of panels the splitter has had, under the panels'
  keys in order joined with commas (`"files,editor"`): their sizes by key,
  in percent, rounded to three decimals. When a panel that went comes back,
  the panels get back the sizes they had with it, and every other set
  keeps its own. A comma or a backslash inside a key is escaped with a
  backslash (`a\,b,c` for `a,b` and `c`), so two sets never share an
  entry (after #420's review, 2026-12-09).
- **The last eight sets.** The entries are kept in the order they were
  last saved, and a save past eight drops the oldest (after #420's review,
  2026-12-09). Eight covers every set of three panels that come and go
  beside one that stays, and keeps a cookie small: eight entries of four
  panels keyed by UUIDs take about 3 KB percent-encoded, under the 4 KB
  browsers keep, and ordinary keys under 500 bytes. A write the storage
  refuses (full, or a cookie past the browser's limit) goes again with one
  entry fewer each time, down to the set just saved: first the entries the
  storage doesn't hold (a set too large on its own, kept for this visit),
  so they never push out one it does, then the oldest. When nothing fits,
  this visit keeps every set. A `set()` refuses by returning `false` or
  throwing; a storage of the consumer's that returns nothing saved it.
- **When.** On every `layoutCommit`: a drag ending, a key released, a
  collapse, a double-click, an action. Never during a drag, and never for
  the space changing (`resize`), which commits nothing. A controlled
  layout is saved too, once the consumer passes it back, as UI SDK does.
- **Where a layout starts,** in order (UI SDK): a controlled `layout`; the
  entry saved for these panels; `defaultLayout`; each panel's
  `defaultSize`. Starting from a saved entry reports nothing, as starting
  from `defaultLayout` doesn't. When the set of panels changes, the entry
  saved for the new set comes before the sizes carried over, and the new
  layout is reported with `resize`, as a carried one is. A splitter that
  had no panels yet (an element that reads its markup) starts from it,
  reporting nothing.
- **Only what fits.** An entry is used when it gives a finite number for
  every panel of the set; it is fitted to the panels' bounds, as
  `defaultLayout` is. Text that isn't JSON, an entry that misses a panel
  and a storage that throws read as nothing saved; a write that fails
  (storage blocked or full) keeps the layout for this visit. Neither
  warns: saving is a convenience.
- **The first paint.** Before it starts (on the server, and in the
  browser's first render) the splitter reads only a storage the server
  reads too (`isServerReadable`: a cookie), so the first render matches the
  server's HTML. Once started it reads any storage: React starts it in a
  layout effect and an element when it connects, both before the first
  paint of a page rendered in the browser. A page rendered on the server
  shows a `localStorage` layout only once it hydrates; a cookie storage
  given the request's `Cookie` header renders it from the server
  (`createCookieStorage({ cookie })`, Adapter surface).
- **When it reads.** When it starts, when the set of panels changes, and
  when `storageKey` or `storage` changes, which moves only a layout that
  still follows its defaults: uncontrolled, and changed by nothing yet. It
  moves without a report, as starting from a saved entry does. So
  `<uni-splitter>` given its `storage` after it connects starts from it
  (after #420's review, 2026-12-09). A storage of
  `@uniaria/core/preferences` changes when its `kind` does, so one made on
  every render isn't read again; a storage of the consumer's changes when
  it is another object. Once the layout changed, a new `storageKey` or
  `storage` moves nothing; the next commit saves there. Another tab's save
  isn't followed, since a layout that moves under someone working there
  would surprise them.
- **Percent, as the layout.** A panel with `shouldKeepSizeOnResize` gets
  its share back, not its pixels, in a window of another size, as with
  `defaultLayout`.

## Disabled handles

Added on 2026-12-08 (owner, #362; Resolved questions 12 and 13), as UI
SDK's handle `disabled`. `disabledHandleKeys` names handles by the key of
the panel before each, their `data-key`. A disabled handle:

- isn't a tab stop and carries `aria-disabled="true"` and `data-disabled`,
  on it alone. It keeps its values, so a screen reader reads its size and
  that it is disabled (Expected spoken output);
- takes no press, drag, key or double-click, and has no hit area, hover or
  cursor;
- stops the other handles: a move that reaches it, by a drag, a key, Home,
  End, Enter or a double-click on another handle, stops there, and the
  panels past it keep their sizes. The other handles' `aria-valuemin` and
  `aria-valuemax` say so. Enter or a double-click on another handle
  collapses or expands a panel only with space from its side of the
  disabled handle, or does nothing;
- doesn't stop the app: `collapse()`, `expand()` and a `layout` from props
  move panels across it, as UI SDK's controller does, and so does the
  space changing (`resize`);
- stops an agent, which acts for a person: the agent's `setLayout`,
  `collapse` and `expand` move panels only across handles a person can
  drag ([Agent bridge](#agent-bridge)).

Disabling the handle being dragged ends the drag, as finished, as
disabling the splitter does; a held key commits. `isDisabled` still
disables every handle at once, with `data-disabled` on every part.

So does a panel that comes or goes, and the handle itself going away (#630).
The panels that are left take the layout carried over, reported with `resize`
as always, and `layoutCommit` follows once if the drag or the key had moved
anything.

## Hit area and cursor

Added on 2026-12-08 (owner, #362; Resolved questions 8 to 11), as UI SDK's
handles, through a resize-handle hit area in `dom/` that every splitter on
the page shares: one set of document listeners per document, there only
while a handle is on it.

### The hit area

- **Its size.** A handle's hit area is its box, widened to at least 10 CSS
  pixels across for a mouse or a pen and 24 for a touch, centered on it:
  a handle 2 pixels wide takes presses 4 pixels either side of it, or 11
  for a touch, and as far past its ends. A handle that wide already takes
  only its box. The press's own pointer decides, so a laptop with a touch
  screen gets both. A press on the handle's box, or on anything inside it
  (a consumer's `::before`), is on the handle, whatever its size.
- **A press beside the handle,** on the panels' content within the hit
  area, drags the handle as a press on it does: its default is prevented,
  the handle takes focus, and the pointer is captured. The click its
  release causes doesn't reach that content: `dom/` stops it, as the layer
  stack stops a press outside a popup (UI SDK). A double-click there is one
  on the handle.
- **Left alone:** a press the page prevented, any but the main button, a
  second touch, a press on a scrollbar (a panel's own often sits at the
  handle), and a press on a dialog, a popover or a menu open above the
  splitter, even one whose markup sits in a panel: a hit area covers its
  splitter's content, not what is laid over it. Laid over it is an open
  `<dialog>` or popover, and anything `position: fixed`.
- **Hover.** A mouse or a pen within the hit area marks the handle
  `data-hovered`, as on its box, and shows the cursor. A touch hovers
  nothing. Over an `<iframe>` beside the handle the page hears no pointer,
  so there is neither a hover nor a press there.
- A disabled handle, and every handle of a disabled splitter, has none.

### Handles that cross

Where a nested splitter's handle meets its parent's (an editor split across
beside a terminal split down), their hit areas overlap. A press there drags
both, as in UI SDK: the nearest handle and the nearest of the other
orientation, each along its own axis, each splitter reporting and
committing its own layout. Both carry `data-dragging`, the nearer takes
focus, and the cursor is `move`. Two handles of the same orientation never
drag together: the nearer one does.

### The page's cursor

While a handle is hovered through its hit area, or dragged by a mouse or a
pen, UniAria shows its cursor on the whole page, so it stays as the pointer
passes over the panels' content, where no rule on the handle reaches (UI
SDK). It adopts a constructed style sheet,
`@layer { *, *::before, *::after { cursor: … } }`, in an anonymous layer and
without `!important`, so any cursor the consumer sets wins, inline or in a
style sheet, and removes it when the hover or the drag ends. A touch drag
shows none.

| Handle                                           | Cursor                                                     |
| ------------------------------------------------ | ---------------------------------------------------------- |
| A horizontal splitter's                          | `col-resize`                                               |
| A vertical splitter's                            | `row-resize`                                               |
| At its smallest (the panel before can only grow) | `e-resize` (`w-resize` right to left); `s-resize` vertical |
| At its largest                                   | `w-resize` (`e-resize` right to left); `n-resize` vertical |
| Two that cross                                   | `move`                                                     |

The smallest and largest are its `aria-valuemin` and `aria-valuemax`,
before rounding. A handle that can't move either way shows the first two.

## Styling tokens

| Token                                                | On                   | Meaning                                                                                                                              |
| ---------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `data-orientation`                                   | every part           | `horizontal` or `vertical`.                                                                                                          |
| `data-dragging`                                      | every part; a handle | A drag is on; on a handle, that handle is dragged. The cursor is UniAria's from 2026-12-08 ([The page's cursor](#the-pages-cursor)). |
| `data-hovered`, `data-focused`, `data-focus-visible` | a handle             | The handle's; `data-hovered` while the pointer is within its hit area.                                                               |
| `data-collapsed`, `data-collapsible`                 | a panel              | The panel is at its collapsed size; it can collapse.                                                                                 |
| `data-disabled`                                      | every part; a handle | The splitter is disabled; on a handle alone, that handle is (`disabledHandleKeys`).                                                  |
| `layout`, `collapsedKeys`, `isDragging`              | public state         | For content that changes with the layout (a toggle's icon).                                                                          |

UniAria writes the layout inline, since nothing else lays the panels out. The
styles are the same for every panel of every splitter, and lie under the
consumer's own (`PartProps.baseStyle`). What changes is in two variables, which
are UniAria's: a page may read them, and doesn't set them.

| Part   | Inline                                                          | The variable                                                                                              |
| ------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| root   | `display: flex; flex-direction: var(--splitter-direction)`      | `row` or `column`                                                                                         |
| panel  | `flex: var(--splitter-panel-flex); min-width: 0; min-height: 0` | `<size> 1 0px`: its share of the space left after the handles. The minimums let content not hold it open. |
| handle | `touch-action: none`                                            | none                                                                                                      |

- **An inline style of the consumer's wins,** whenever it is set. In React and
  Vue the layout is back once it is gone, on a custom element with the
  layout's next change.
- **A `flex-basis` or `flex-shrink` alone** goes with the layout's growth.
- **Both variables are registered** with `inherits: false`, so a drag restyles
  the panels and not all that is in them: 0.2 ms a step with 5,000 elements
  inside, 5.8 without (Chromium). A transition of `flex-grow` still runs.
- Decided by the coordinating session, delegated by @tenphi on 2026-12-24
  (#589, #601).

Scrolling inside a panel
is the consumer's (`overflow: auto`). The binder writes the styles straight
to the elements, so a drag renders nothing in React or Vue. Before the
layout is known, a panel's `flex` comes from its share of the `layout` or
`defaultLayout` given, and without one from its `defaultSize` (a `px` or
`rem` size as its basis, without growing), so server HTML and first paint
already show the panels at their sizes.

The page's cursor ([Hit area and cursor](#hit-area-and-cursor)) is the one
global rule UniAria adds, in an anonymous layer and only while a handle is
hovered or dragged, so any cursor the consumer sets, on a handle or
anywhere else, wins. A handle's hit area needs no CSS: a thin handle is
pressed and hovered from beside it, with no `::before`.

## Expected spoken output

As the virtual screen reader reads it in Chromium, browsing a horizontal
splitter whose handle is labelled "Files", with the panel before at 25%,
able to go from 10% to 60%:

| What is read                                                                    | Phrase                                                                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| the handle                                                                      | `slider, Files, orientated horizontally, max value 60, min value 10, 1 control, current value 25%`           |
| the handle, disabled on its own (`disabledHandleKeys`; owner, 2026-12-08, #362) | `slider, Files, orientated horizontally, max value 60, min value 10, 1 control, disabled, current value 25%` |

## Adapter surface

```tsx
// React: a file tree beside an editor
const split = useSplitter({
  panels: [
    {
      key: 'files',
      defaultSize: '240px',
      minSize: '160px',
      maxSize: 50,
      isCollapsible: true,
      shouldKeepSizeOnResize: true,
    },
    { key: 'editor', minSize: 30 },
  ],
  storageKey: 'editor-layout', // saved in localStorage, restored on the next visit
});
return (
  <div {...split.parts.root}>
    <nav {...split.getItemProps('panel', 'files')}>…</nav>
    <div {...split.getItemProps('handle', 'files')} aria-label="Files" />
    <main {...split.getItemProps('panel', 'editor')}>…</main>
  </div>
);
```

```html
<!-- Custom elements: panels read from the markup -->
<uni-splitter>
  <nav
    data-element="Panel"
    data-key="files"
    data-default-size="240px"
    data-min-size="160px"
    data-collapsible
    data-keep-size
  >
    …
  </nav>
  <div data-element="Handle" data-key="files" aria-label="Files"></div>
  <main data-element="Panel" data-key="editor" data-min-size="30">…</main>
</uni-splitter>
```

A layout saved in a cookie renders from the server (owner, 2026-12-08,
#362). The storage is made once per request on the server and once in the
browser, where it reads `document.cookie`:

```tsx
import { createCookieStorage } from '@uniaria/core/preferences';

// On the server, from the request; in the browser, without `cookie`.
const [storage] = useState(() =>
  createCookieStorage({ cookie: request?.headers.get('cookie') }),
);

const split = useSplitter({ panels, storageKey: 'editor-layout', storage });
```

```css
/* A 1px line: UniAria's hit area and cursor make it easy to grab. */
[data-uni='splitter'] [data-element='Handle'] {
  flex: none;
  width: 1px;
}
```

Until 2026-12-08 the handle took a `::before` for a wider hit area and the
cursor rules (`cursor: col-resize` on the handle, and on the root while
`data-dragging`). Both still work, and win over UniAria's cursor; they are
no longer needed ([Hit area and cursor](#hit-area-and-cursor)).

A handle that stays put, such as a sidebar pinned by a setting, is
disabled on its own:

```html
<uni-splitter disabled-handle-keys='["files"]'>…</uni-splitter>
```

A toolbar button that shows and hides the file tree reads one value and
calls an action:

```tsx
const isHidden = useSplitterState(split, (s) =>
  s.collapsedKeys.includes('files'),
);
<button
  onClick={() =>
    isHidden ? split.actions.expand('files') : split.actions.collapse('files')
  }
>
  …
</button>;
```

## Agent bridge

Kind `resizable`, as UI SDK's. State: `layout` (by key), `collapsed` (the
collapsed keys). Actions, as UI SDK's: `setLayout` (every panel's size by key;
it throws, changing nothing, when a panel is missing or fitting to the
bounds would change the layout), `collapse` and `expand` (a panel's key).
Each commits once, with `action`, when the layout took: controlled, once
the consumer passes it back, or right away another one, with a limit of its own.

An agent moves panels only across the handles a person can drag (owner,
2026-12-08, #362, as UI SDK's `agentLocked`): `setLayout` throws, changing
nothing, when a disabled handle would move, and `collapse` and `expand`
stop at disabled handles as Enter does, failing when they can't. The
app's own `collapse()` and `expand()` actions don't stop there ([Disabled
handles](#disabled-handles)). A disabled splitter takes no agent action,
as before.

## Mapping from Cube UI Kit

| UI Kit `LayoutPanel`                                      | UniAria                                                                                               |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| A panel beside the Layout's content, `isResizable`        | A splitter with the panel and the content as its two panels                                           |
| `size`, `onSizeChange` in pixels                          | `layout` in percent, `layoutCommit`; `shouldKeepSizeOnResize` keeps its pixels (Resolved questions 2) |
| `defaultSize` (280), `minSize` (200), `maxSize`           | The panel's `defaultSize: '280px'`, `minSize`, `maxSize`                                              |
| `isCollapsible`: a drag within 24px of the edge closes it | `isCollapsible`: a drag past half the way below the minimum collapses it                              |
| A click on the handle collapses; a double-click resets    | Resolved questions 3                                                                                  |
| Arrows: 10px, 50px with Shift; Home and End               | `step`, `pageStep` in percent; Home and End                                                           |
| The handle's hint tooltip ("Drag to resize", …)           | The consumer's Tooltip on the handle                                                                  |
| Closing through `onOpenChange(false)`                     | `collapse()`, `collapsedKeys`; the consumer can also stop rendering the panel                         |
| `ResizablePanel` (a panel with a handle, no keyboard)     | A splitter with two panels; its handle is a slider                                                    |
| `sizeStorageKey`, saving to `localStorage`                | `storageKey`, and `storage` for another place (owner, 2026-12-08, #362)                               |
| `isDisabled`: the panel doesn't resize                    | `disabledHandleKeys` with the panel's key (owner, 2026-12-08, #362)                                   |
| A handle 9px wide around its 1px line                     | The 1px line as the handle; the hit area takes presses around it (owner, 2026-12-08, #362)            |
| `e-resize` and the like at a limit                        | The same, on the page while the handle is hovered or dragged (owner, 2026-12-08, #362)                |

## Differences from UI SDK, Cube UI Kit and the APG

React Aria has no splitter.

| Where               | UI SDK                                    | Cube UI Kit                                      | APG                   | UniAria                                                                                                                                                              | Why                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | ----------------------------------------- | ------------------------------------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panels              | Any number                                | One panel and the content                        | Two panes             | Any number (Resolved questions 1)                                                                                                                                    | An editor with a tree, a file and a preview                                                                                                                                                                                                                                                                                                                                       |
| The layout's shape  | A list, in panel order                    | One size                                         | —                     | A record by key                                                                                                                                                      | A saved layout survives a panel that comes or goes; a key reads better than an index                                                                                                                                                                                                                                                                                              |
| Units               | Percent; pixel bounds                     | Pixels                                           | —                     | Percent; pixel bounds; a panel can keep its pixels                                                                                                                   | A sidebar keeps its width when the window resizes, as UI Kit's (Resolved questions 2)                                                                                                                                                                                                                                                                                             |
| Enter               | Collapses or restores                     | —                                                | Collapses or restores | As the APG                                                                                                                                                           |                                                                                                                                                                                                                                                                                                                                                                                   |
| Click, double-click | Double-click toggles collapse             | Click collapses, double-click resets the size    | —                     | Resolved questions 3                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                                   |
| Arrows              | Along the axis; Shift for a large step    | Along the axis; Shift for a large step           | Along the axis        | As UI SDK                                                                                                                                                            |                                                                                                                                                                                                                                                                                                                                                                                   |
| Hit area            | A press near the handle drags it          | The handle's box                                 | —                     | As UI SDK (owner, 2026-12-08, #362); a pen gets the mouse's size, UI SDK's the touch's                                                                               | A thin line is easy to grab, and handles can cross; a pen is as precise as a mouse (Resolved questions 9). Until 2026-12-08: the handle's box, sized by the consumer's CSS                                                                                                                                                                                                        |
| Cursor              | Written on the whole page during a drag   | The handle's; `e-resize` and the like at a limit | —                     | On the whole page while hovered or dragged, `col-resize` and `row-resize`, the limit's at a limit; in a layer the consumer's CSS overrides (owner, 2026-12-08, #362) | The hit area reaches over content no handle rule styles; UI SDK's `!important` would beat the consumer's (Resolved questions 10). Until 2026-12-08: the consumer's                                                                                                                                                                                                                |
| Crossing handles    | One press drags both, `move` cursor       | —                                                | —                     | As UI SDK (owner, 2026-12-08, #362)                                                                                                                                  | An editor split both ways                                                                                                                                                                                                                                                                                                                                                         |
| Saving              | `autoSaveId`, `storage`                   | `sizeStorageKey`, in `localStorage`              | —                     | `storageKey`, `storage` from `@uniaria/core/preferences` (owner, 2026-12-08, #362)                                                                                   | A remembered sidebar is what most apps want; a cookie renders it from the server (Resolved questions 5). The key is used as given, without UI SDK's prefix. The last eight sets of panels, where UI SDK keeps every one, so a cookie stays small; a key with a comma gets its own entry, where UI SDK's joined keys collide. Until 2026-12-08: `layoutCommit` and `defaultLayout` |
| Disabling a handle  | The handle's `disabled`; moves stop at it | `isDisabled` disables the panel                  | —                     | `disabledHandleKeys`, UI SDK's rules (owner, 2026-12-08, #362)                                                                                                       | A pinned sidebar beside panels that still resize (Resolved questions 12 and 13)                                                                                                                                                                                                                                                                                                   |
| A collapsed panel   | `inert` at size 0                         | Unmounted, or hidden with `hideOnClose`          | —                     | `inert` at size 0                                                                                                                                                    | Its content keeps its state                                                                                                                                                                                                                                                                                                                                                       |
| Server HTML         | No `tabindex` or values                   | —                                                | —                     | Values when the sizes are in percent                                                                                                                                 | A slider needs a value, and percent sizes are known on the server                                                                                                                                                                                                                                                                                                                 |

## Deviations from the WAI-ARIA pattern

- **A handle is a `slider`,** not a focusable `separator` (owner,
  2026-12-23, #480; Resolved questions 14). Its `aria-orientation` is the
  way it moves, as a slider's, where a separator's is the line it draws.
- **A vertical handle doesn't say it is vertical,** and Right and Left move
  it too (owner, 2026-12-24, #530; Resolved questions 16). The APG asks for
  `aria-orientation="vertical"` on a vertical slider.
- **A horizontal one says it is vertical in a right-to-left page,** and Up
  and Down move it too (owner, 2026-12-24, #530; Resolved questions 17).
- **More than two panels.** Each handle is the APG's splitter for the
  panel before it, with that panel as its primary pane.
- **Shift with an arrow takes a page step,** as UI SDK and UI Kit do.
- **A double-click** (Resolved questions 3). The APG has no pointer gestures.

## Changes outside this spec

- **Change details:** `collapse` and `resize` join the reasons table; `drag`
  and `reset` gain the splitter's meanings.
- **Root AGENTS.md:** Splitter joins the components with actions
  (`collapse`, `expand`).
- **Agent bridge spec:** a `resizable` row in the Components table.
- **`dom/`:** none expected. `createDrag` captures the pointer, ends on
  Escape and a disabled part, and prevents the click after a drag.
  Changed on 2026-12-08 (owner, #362): a resize-handle hit area,
  `bindResizeHandle()` in `dom/resize-handle.ts`, adapted from UI SDK's
  `resizable-handles.ts`. A handle registers with its root, its axis, its
  cursor and what a press and a hover do; one set of document listeners per
  document hit-tests every handle on it, starts the drags through each
  handle's `createDrag`, holds a touch beside a handle from scrolling,
  stops the click a press beside a handle causes, and adopts the page's
  cursor sheet, the way `dom/scroll-lock.ts` adopts its own. Its state is
  per document under `Symbol.for('@uniaria/resize-handles/v1')`, so two
  copies of UniAria share it. `docs/_internal/interaction-layer.md` gains
  its section. `createDrag` already takes a press from any listener and
  follows the pointer from the document; it gains `shouldFocus()`, since
  only the nearer of two crossing handles takes focus.
- **`@uniaria/core/preferences`:** none; the splitter uses
  `createPreference` and its storages as they are.
- **`@uniaria/styles`** (owner, 2026-12-08, #362): the handle's `::before`
  hit area and every cursor rule go, since UniAria provides both. Its spec's
  Splitter row changes with it.
- **Agent bridge spec:** the `resizable` row's actions stop at disabled
  handles (owner, 2026-12-08, #362).

## Resolved questions

Decided by @tenphi on 2026-12-06, each as recommended.

1. **Shape.** (a) A group of any number of panels, with a handle between
   each pair, as UI SDK. (b) One separator between two panes, as the APG
   and UI Kit: typed parts (`start`, `handle`, `end`), no keys. Decided:
   (a): two panels is its simplest case, and a third panel needs no other
   component.
2. **Units.** (a) Percent, with sizes and bounds also in `px` and `rem`, as
   UI SDK: a window resize keeps each panel's share, inside its pixel
   bounds. (b) Pixels, as UI Kit: the panel without a size takes the rest.
   (c) Percent, as (a), and a panel with `shouldKeepSizeOnResize` keeps its
   pixels when the space changes, the others sharing the difference.
   Decided: (c): UI Kit's sidebars keep their width, and a layout
   still adds up to 100 for saving.
3. **Double-click and click on a handle.** (a) A double-click collapses or
   puts back the panel Enter would, as UI SDK; a click does nothing. (b) A
   click collapses and a double-click puts back the default size, as UI
   Kit; a click then waits for a possible second one. (c) A double-click
   collapses or puts back a collapsible panel, and puts back the default
   size of one that can't collapse; a click does nothing. Decided: (c):
   one gesture for both of UI Kit's needs, no wait after every click, and
   no collapse from a stray click.
4. **Name.** (a) `splitter`, `<uni-splitter>`, after the APG's window
   splitter. (b) `resizable`, as UI SDK, which the agent bridge's kind keeps
   either way. (c) `resizable-panels`. Decided: (a): it says what it
   is, and `resizable` reads as a property of something else.

Decided on 2026-12-08 (owner, #362), catching Splitter up with UI SDK's
`resizable`. Each leaves what a consumer renders today working.

5. **Saving.** (a) Opt-in, as UI SDK: a `storageKey`, and a `storage` from
   `@uniaria/core/preferences`, `localStorage` by default, holding an entry
   per set of panels, saved on every commit. (b) A key only, in
   `localStorage`, as UI Kit's `sizeStorageKey`. (c) The consumer's, as
   before: `layoutCommit` and `defaultLayout`. Decided: (a). A sidebar that
   remembers its width is what most apps want, and a cookie storage
   renders it from the server, which (c) left every app to build; the
   storage is the consumer's choice, so (c)'s freedom stays, and (c) still
   works. The preferences' storages already never throw and skip a
   blocked or full storage, so the splitter adds only its entries, their
   checks and a guard for a storage of the consumer's that throws.
6. **The starting order.** A controlled `layout`, then the saved entry,
   then `defaultLayout`, then each panel's `defaultSize`, as UI SDK.
   `defaultLayout` is the app's layout for a first visit; what a person
   left it at comes before it. A change of panels takes the entry saved
   for the new set before carrying the sizes over, as UI SDK, so a panel
   that comes back brings its layout back.
7. **Reading before the splitter starts.** (a) Only a storage the server
   reads (a cookie), so the browser's first render matches the server's
   HTML, and any storage once started, which is before the first paint
   of a page rendered in the browser. (b) Any storage in the first render:
   a page rendered on the server then hydrates against other markup.
   Decided: (a).
8. **The hit area.** (a) A document hit test, 10 CSS pixels across for a
   fine pointer and 24 for a touch, centered on the handle, as UI SDK.
   (b) The consumer's `::before`, as before. Decided: (a). A pseudo-element
   must sit above the panels' content, against its stacking contexts,
   sticky headers and frames, and can't make handles cross; the size
   follows the press's own pointer, which no media query knows on a
   laptop with a touch screen; and 24 pixels for a touch meets WCAG
   2.5.8's target size with no CSS. Content inside the hit area that must
   keep its presses prevents them in its own `pointerdown` handler, as in
   UI SDK.
9. **A press beside a handle.** It drags, focuses the handle as a press on
   it does (UI SDK keeps focus where it was, but a press on the handle
   already focuses it here, and the keys go on from a drag), and the click
   its release causes is stopped in `dom/`, as UI SDK's
   `swallowNextClick`. The click after a drag is only prevented, so
   listeners still hear it; this one would otherwise press a button the
   pointer never meant, in the browsers that send it to the content
   rather than to the captured handle, and `dom/` may stop events, as the
   layer stack does for a press outside a popup. A pen takes the mouse's
   size, where UI SDK gives every pointer but a mouse the touch's:
   UniAria's pointer kinds count a stylus as fine, and 24 pixels would take
   presses meant for the content from a precise pointer.
10. **The page's cursor.** (a) UniAria's, while a handle is hovered
    through its hit area or dragged by a mouse or a pen, in a constructed
    sheet in an anonymous layer, without `!important`. (b) The same, but
    only while dragging. (c) The consumer's, as before. Decided: (a).
    Beside the handle the pointer is over the panels' content, where no
    rule on the handle reaches, so without it a press that drags shows a
    text cursor; crossing handles need `move`, which no one splitter's CSS
    knows. In a layer and without `!important` it is the root AGENTS.md's
    global rule: any cursor the consumer sets wins, where UI SDK's
    `!important` beats every rule. The cursors are UI Kit's and the
    default styles' `col-resize` and `row-resize`, not UI SDK's
    `ew-resize` and `ns-resize`, and at a limit `e-resize`, `w-resize`,
    `n-resize` and `s-resize`, which UI Kit and UI SDK share. UI SDK's
    `user-select: none` and `pointer-events: none` on frames during a drag
    aren't needed: the press's default is prevented, so nothing selects,
    and the pointer is captured, so a frame can't take the moves.
11. **Handles that cross** move both, the nearest and the nearest of the
    other orientation, with the `move` cursor, as UI SDK. The nearer one
    takes focus, so the keys move the handle the pointer was closer to.
12. **Disabling one handle.** (a) `disabledHandleKeys`, a list of handle
    keys on the splitter, as Listbox's and Tree's `disabledKeys` list
    their disabled items, and an attribute on the element. (b) A field of
    the panel (`isHandleDisabled`) and a `data-` attribute in the markup:
    but the handle isn't the panel's, and the state would sit in the
    panel data. (c) `disabledKeys`: but the keys name handles, not panels,
    and a disabled panel means nothing here. Decided: (a), after UniAria's
    own `disabledKeys`, with the part it disables in the name.
13. **What a disabled handle stops,** as UI SDK: a person's input on it,
    and every move of the others past it, so the panels beyond keep their
    sizes; an agent, which acts for a person. Not the app's `collapse()`
    and `expand()`, a `layout` from props or the space changing: the app
    disabled the handle and knows what it moves. It keeps its values and
    reads as disabled, as the splitter's `isDisabled` does.
14. **The handle's role** (owner, 2026-12-23, #480). (a) `slider`. (b) The
    APG's focusable `separator`, as UI SDK, Zag and react-resizable-panels.
    Decided: (a). NVDA has two modes: in browse mode, the one a page starts
    in, it keeps the arrow keys to read with. It leaves that mode by itself
    for a slider and not for a separator
    ([nvaccess/nvda#17038](https://github.com/nvaccess/nvda/issues/17038),
    open since 2024), so the arrows did nothing on a handle until a person
    pressed NVDA+Space, and nothing told them to. React Aria resizes a
    table's columns with a slider, and so does `createResize` here.
15. **The value's text** (owner, 2026-12-23, #478). VoiceOver reads a value
    as how far it is between its bounds: a panel at 26%, able to go from 10%
    to 60%, was "32%". `aria-valuetext` says the size itself, "26%", in the
    language of the splitter's nearest `lang`, as Slider's does.
16. **VoiceOver's "more" on a vertical handle** (owner, 2026-12-24, #530).
    WebKit turns it into an arrow key: Up for a slider that says it is
    vertical, Right for any other. Up moves the handle up, so "more" made
    the panel before smaller. (a) A vertical handle has no
    `aria-orientation`, and Right and Left move it too, by its value.
    (b) Up always makes the panel before larger, so the handle moves down.
    (c) Leave it. Decided: (a). Measured with VoiceOver on macOS in WebKit
    26.6: "more" goes from 50% to 60%, and VoiceOver says "50% Files
    slider" where it said "vertical slider".
    - **The key can't be told from a person's.** WebKit makes it so on
      purpose, and a page that could tell would know who uses a screen
      reader.
    - **Not `aria-orientation="undefined"`:** VoiceOver calls it a
      "circular slider".
    - **Still the wrong way:** a page that reads in the other direction than
      the device's language. WebKit goes by the device's.
17. **The same in a right-to-left page** (owner, 2026-12-24, #530). There
    Left grows the panel before, and "more" is Right, unless the device's
    language reads from the right too. (a) A horizontal handle says that it
    is vertical there, and Up and Down move it too, by its value: "more" is
    Up on every device then. (b) Leave it. Decided: (a). VoiceOver says
    "vertical slider" for a handle that moves sideways.
