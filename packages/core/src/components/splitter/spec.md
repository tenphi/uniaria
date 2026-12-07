# Splitter spec

Status: approved by @tenphi on 2026-12-06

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

- **WAI-ARIA pattern:** [Window Splitter](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/)
  (`references/aria-practices/content/patterns/windowsplitter/`). Each
  handle is a focusable `separator` whose value is the size of the panel
  before it.
- **Builds on:** `createDrag` for the handles (pointer capture, Escape, the
  arrow keys), `createHover` and focus-visible from `dom/`.
- **Owner:** none.
- **Custom element:** yes, `<uni-splitter>`, hosting consumer markup. Its
  panels come from the `panels` property, or from the markup (Panels from
  markup).
- **Level:** a control (composition spec, Two levels): no Field, no form
  value.

Not part of Splitter:

- **Saving the layout.** UI SDK's `autoSaveId` and `storage` save it to
  `localStorage`. Here the consumer saves `layoutCommit`'s value where it
  likes (a cookie a server reads, a user setting) and passes it back as
  `defaultLayout`.
- **A larger hit area than the handle.** UI SDK gives a handle a hit area
  at least 10 CSS pixels wide (24 for touch), centered on it, through
  document listeners. Here the consumer widens a thin handle with a
  pseudo-element (`::before { inset: 0 -4px }`): the handle is what the
  pointer presses.
- **Handles that cross.** UI SDK moves both when a press lands where a
  nested group's handle meets its parent's.
- **A cursor for the whole page.** A drag's cursor is the consumer's: set it
  on the handle and, while `data-dragging`, on the root.
- **Disabling one handle** (UI SDK's handle `disabled`). A panel whose
  `minSize` equals its `maxSize` doesn't move.
- **F6 between panes** (the APG's optional key): it belongs to the page,
  across every pane, not to one splitter.
- **Animation.** UniAria writes no animation state. A transition on the
  panels' `flex-grow`, turned off while `data-dragging`, animates collapses
  and keys.
- **Looks.** The handle's line, grip, size and hover color.

## Anatomy

| Part   | Element            | Attributes UniAria owns                                                                                                                                                                                                                          | Notes                                                                                                                                                          |
| ------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root   | any; usually `div` | `display: flex` and `flex-direction` inline (unless it has inline values); state attributes                                                                                                                                                      | The outermost element: holds the panels and the handles, in order: panel, handle, panel, …                                                                     |
| panel  | any; usually `div` | item part, keyed by the panel's key; `id`; `flex: <size> 1 0px`, `min-width: 0` and `min-height: 0` inline (unless it has inline values); `inert` while collapsed to 0; state attributes                                                         | One per panel. Its content is the consumer's.                                                                                                                  |
| handle | any; usually `div` | item part, keyed by the panel before it; `role="separator"`, `tabindex="0"`, `aria-orientation`, `aria-controls` (that panel), `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-disabled`; `touch-action: none` inline; state attributes | Between two panels. It resizes the panel before it and the one after. Its name is the consumer's: `aria-label` or `aria-labelledby`, usually the panel's name. |

State attributes on every part: `data-orientation`, `data-disabled` and
`data-dragging` (a handle is being dragged). On a handle, its own:
`data-dragging`, `data-hovered`, `data-focused` and `data-focus-visible`. On
a panel: `data-collapsed`, and `data-collapsible` when it can collapse.

A panel's `id` is made from the splitter's id and its key, as every item
part's (Listbox spec, Resolved questions 1), so `aria-controls` always
finds it.

A development warning names a handle that has neither `aria-label` nor
`aria-labelledby`: a separator without a name reads as "separator, 25".

## Props

| Prop        | Type                               | Default                | Bindable | Change event   | Notes                                                                                                                                                                                                |
| ----------- | ---------------------------------- | ---------------------- | -------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| panels      | `readonly Panel[]`                 | `[]`                   | no       | —              | The panels, in order (below). A property on the element; without it the element reads them from its markup.                                                                                          |
| layout      | `Readonly<Record<string, number>>` | from the panels' sizes | yes      | `layoutChange` | Each panel's size in percent of the space the panels share, by key, adding up to 100. Kept inside the panels' bounds; a layout from props that isn't is shown as it would be kept, and not reported. |
| orientation | `'horizontal' \| 'vertical'`       | `'horizontal'`         | no       | —              | Horizontal panels sit side by side, from the start: right to left in a right-to-left page. Vertical ones stack from the top.                                                                         |
| step        | `number`                           | `1`                    | no       | —              | An arrow key's move, in percent.                                                                                                                                                                     |
| pageStep    | `number`                           | `10`                   | no       | —              | Shift with an arrow, in percent. Slider's and NumberField's name; UI SDK's `largeStep`.                                                                                                              |
| isDisabled  | `boolean`                          | `false`                | no       | —              | No drags and no keys; the handles leave the tab order. Ends a drag, as finished.                                                                                                                     |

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
`defaultSize` is what the server renders when there is none. Sizes in `px`
and `rem` are measured against the space the panels share once the root has
an element, so a layout with them is known only in the browser (SSR).

## Events

| Event        | Detail                             | When                                                                                                                                                                                                             |
| ------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| layoutChange | the layout, and its change details | Every change: each move of a drag, each key, a collapse, an action, and the space changing under panels with pixel bounds.                                                                                       |
| layoutCommit | the layout, and its change details | Once the change is done: a drag ends, a key is released (a held key commits once, on release, when focus leaves or when the splitter stops; settled in #266), a collapse, an action. Not for the space changing. |

`layoutCommit` is UI SDK's `onLayoutCommit` and UI Kit's `onSizeChange`: it
is what a consumer that saves the layout listens to.

The change details' reasons (change details spec): `drag` for a handle
drag, `step` for an arrow, Home or End, `collapse` for Enter or a
double-click that collapses or expands a panel, `reset` for a double-click
that puts back a panel's default size (Resolved questions 3), `resize` for
the space changing (the root resized, or panels came or went), and `action`. A
canceled drag (Escape) reports the layout it started from, with `drag`.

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
is set through the `layout` prop (or the property on the element).

## Keyboard

On a handle:

| Key                                                             | Behavior                                                                                                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left and Right Arrow (horizontal), Up and Down Arrow (vertical) | One `step`: the panel before grows toward the arrow's side, the one after shrinks. In a right-to-left page, Left grows the panel before. The other two arrows do nothing (APG). |
| Shift with an arrow                                             | `pageStep`.                                                                                                                                                                     |
| Home                                                            | The panel before goes to its smallest: its minimum, or collapsed if it can collapse (APG).                                                                                      |
| End                                                             | The panel before goes to its largest.                                                                                                                                           |
| Enter                                                           | Collapses the panel before, or puts it back if collapsed (APG). When only the panel after can collapse, that one.                                                               |
| Escape                                                          | During a pointer drag: puts the layout back where the drag started.                                                                                                             |

A key is prevented. Keys with Alt, Control or Meta are left to the browser
and the system, like Alt with Left Arrow going back (UI SDK); only Shift
changes the step. A held key repeats and commits once. A panel that
reaches its minimum passes the rest of a move to the next panel on that
side, so one handle can push several panels (UI SDK). With keys, one step
past a collapsible panel's minimum collapses it, and one step out of
collapsed puts it at its minimum (UI SDK).

## ARIA and state attributes per state

| State                | Part   | Attributes                                                                                                                                                                                              |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| any                  | handle | `role="separator"`, `aria-controls` the panel before, `aria-valuenow` its size, `aria-valuemin` and `aria-valuemax` the smallest and largest it can get by this handle, each rounded to a whole percent |
| horizontal           | handle | `aria-orientation="vertical"`: the handle runs across the panels; `data-orientation="horizontal"` on every part                                                                                         |
| vertical             | handle | `aria-orientation="horizontal"`; `data-orientation="vertical"` on every part                                                                                                                            |
| layout not yet known | handle | no `tabindex` and no values: a focusable separator needs `aria-valuenow`. Only on the server with sizes in `px` or `rem`, until the first measure                                                       |
| collapsed            | panel  | `data-collapsed`; `inert` when its collapsed size is 0, so its content leaves the tab order and the accessibility tree (UI SDK)                                                                         |
| disabled             | handle | `aria-disabled="true"`, no `tabindex`; `data-disabled` on every part                                                                                                                                    |
| dragging a handle    | handle | `data-dragging`; on the root and the panels too, so the consumer can set a cursor and stop transitions                                                                                                  |

## Focus

- A handle is a tab stop, in document order.
- A press on a handle focuses it, without a focus ring and without
  scrolling (`createDrag`).
- Focus inside a panel that collapses to 0 would be lost to `inert`, so it
  moves to the handle that collapsed it, or for an action to the handle
  beside the panel.

## Pointer and touch

Through `createDrag`, which captures the pointer, so a drag goes on outside
the splitter and over iframes:

- **A press on a handle** drags it. The handle follows the pointer from
  where it was pressed, so it doesn't jump.
- **Past the minimum,** a collapsible panel collapses once the pointer is
  past half the way from its minimum to its collapsed size, and opens again
  once it comes back past half the way (UI SDK). A panel that can't
  collapse stops at its minimum, and the handle stays put until the pointer
  comes back to it.
- **A double-click** on a handle: Resolved questions 3.
- Only the main button of a mouse, or one touch or pen, starts a drag.
- The handles get `touch-action: none` inline, so a touch drags instead of
  scrolling.
- Disabling the splitter during a drag ends the drag, as finished.

## Panels from markup

Without a `panels` property, `<uni-splitter>` reads its panel parts in
document order, as Listbox reads its options: the key from `data-key`, and
the sizes from `data-default-size`, `data-min-size`, `data-max-size`,
`data-collapsed-size` (`"30"` is 30 percent, `"240px"` and `"16rem"` keep
their unit), `data-collapsible` and `data-keep-size`. It reads them again
when the markup changes. Each handle carries the `data-key` of the panel
before it.

## Styling tokens

| Token                                                | On                   | Meaning                                                                               |
| ---------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------- |
| `data-orientation`                                   | every part           | `horizontal` or `vertical`.                                                           |
| `data-dragging`                                      | every part; a handle | A drag is on; on a handle, that handle is dragged. Set the drag's cursor on the root. |
| `data-hovered`, `data-focused`, `data-focus-visible` | a handle             | The handle's.                                                                         |
| `data-collapsed`, `data-collapsible`                 | a panel              | The panel is at its collapsed size; it can collapse.                                  |
| `data-disabled`                                      | every part           | The splitter is disabled.                                                             |
| `layout`, `collapsedKeys`, `isDragging`              | public state         | For content that changes with the layout (a toggle's icon).                           |

UniAria writes the layout inline, since nothing else lays the panels out:
`display: flex` and `flex-direction` on the root, `flex: <size> 1 0px` on
each panel (a panel's share of the space left after the handles), and
`min-width: 0` and `min-height: 0`, so content doesn't hold a panel open.
Each yields to an inline value the consumer set. Scrolling inside a panel
is the consumer's (`overflow: auto`). The binder writes the styles straight
to the elements, so a drag renders nothing in React or Vue. Before the
layout is known, a panel's `flex` comes from its share of the `layout` or
`defaultLayout` given, and without one from its `defaultSize` (a `px` or
`rem` size as its basis, without growing), so server HTML and first paint
already show the panels at their sizes.

## Expected spoken output

As the virtual screen reader reads it in Chromium, browsing a horizontal
splitter whose handle is labelled "Files", with the panel before at 25%,
able to go from 10% to 60%:

| What is read | Phrase                                                                               |
| ------------ | ------------------------------------------------------------------------------------ |
| the handle   | `separator, Files, orientated vertically, max value 60, min value 10, 1 control, 25` |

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
  defaultLayout: saved,
  onLayoutCommit: (layout) => save(layout),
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

```css
[data-uni='splitter'] [data-element='Handle'] {
  flex: none;
  width: 1px;
  cursor: col-resize;
  position: relative;
}
[data-uni='splitter'] [data-element='Handle']::before {
  content: '';
  position: absolute;
  inset: 0 -4px; /* a wider hit area */
}
[data-uni='splitter'][data-dragging] {
  cursor: col-resize;
}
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
the consumer passes it back.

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
| `ResizablePanel` (a panel with a handle, no keyboard)     | A splitter with two panels; its handle is a focusable separator                                       |

## Differences from UI SDK, Cube UI Kit and the APG

React Aria has no splitter.

| Where               | UI SDK                                  | Cube UI Kit                                   | APG                   | UniAria                                            | Why                                                                                   |
| ------------------- | --------------------------------------- | --------------------------------------------- | --------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Panels              | Any number                              | One panel and the content                     | Two panes             | Any number (Resolved questions 1)                  | An editor with a tree, a file and a preview                                           |
| The layout's shape  | A list, in panel order                  | One size                                      | —                     | A record by key                                    | A saved layout survives a panel that comes or goes; a key reads better than an index  |
| Units               | Percent; pixel bounds                   | Pixels                                        | —                     | Percent; pixel bounds; a panel can keep its pixels | A sidebar keeps its width when the window resizes, as UI Kit's (Resolved questions 2) |
| Enter               | Collapses or restores                   | —                                             | Collapses or restores | As the APG                                         |                                                                                       |
| Click, double-click | Double-click toggles collapse           | Click collapses, double-click resets the size | —                     | Resolved questions 3                               |                                                                                       |
| Arrows              | Along the axis; Shift for a large step  | Along the axis; Shift for a large step        | Along the axis        | As UI SDK                                          |                                                                                       |
| Hit area            | A press near the handle drags it        | The handle's box                              | —                     | The handle's box                                   | The consumer's CSS sizes it; no document listener                                     |
| Cursor              | Written on the whole page during a drag | The handle's                                  | —                     | The consumer's                                     | A look                                                                                |
| Saving              | `autoSaveId`, `storage`                 | —                                             | —                     | `layoutCommit` and `defaultLayout`                 | Where to save is the app's choice                                                     |
| A collapsed panel   | `inert` at size 0                       | Unmounted, or hidden with `hideOnClose`       | —                     | `inert` at size 0                                  | Its content keeps its state                                                           |
| Server HTML         | No `tabindex` or values                 | —                                             | —                     | Values when the sizes are in percent               | A focusable separator needs a value, and percent sizes are known on the server        |

## Deviations from the WAI-ARIA pattern

- **More than two panels.** Each handle is the APG's separator for the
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
