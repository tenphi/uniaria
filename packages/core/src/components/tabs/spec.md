# Tabs spec

Status: approved by @tenphi on 2026-10-26. Changed on 2026-12-08 (owner,
#362): the selection indicator, find in page and link tabs.

## Summary

Tabs show one panel of content at a time, chosen from a list of tabs:
`role="tablist"` on the list, `role="tab"` on each tab, `role="tabpanel"` on
each panel, with arrow keys, Home and End moving between tabs and, by default,
selecting the tab they reach. There is no native element underneath.

Tabs are a collection (root AGENTS.md → Collections): `items` plus `getKey`,
`isItemDisabled` and `disabledKeys`, with the tab and its panel as item parts
keyed by the item's key, as Listbox's options are. The selection is a single
key that is never empty. Cube UI Kit's Tabs is the model; it is React Aria's
`useTabList`, `useTab` and `useTabPanel` with UI Kit's own API around them,
so React Aria is the reference for most of the behavior.

Added on 2026-12-08 (owner, #362), catching up with UI SDK:

- **A selection indicator.** UniAria measures the shown tab and writes its
  box on the list as CSS variables, so the consumer's CSS draws an
  underline or a pill that slides between tabs (Selection indicator;
  Resolved questions 6).
- **Find in page.** With `isFindable`, hidden panels are
  `hidden="until-found"` where the browser has it, and a match selects its
  tab (Find in page; Resolved questions 7).
- **Link tabs.** An item with an `href` is a tab rendered as an `<a>`: it
  keeps `role="tab"`, and selecting it follows the link (Links; Resolved
  questions 9).

- **WAI-ARIA pattern:** [Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)
  (`references/aria-practices/content/patterns/tabs/`, the automatic and
  manual activation examples).
- **Builds on:** item parts in the runtime and `collections/list` for the
  next and previous enabled key (both Listbox's); `createPlainItemPress`, hover,
  focus-visible and focus-within from `dom/`. No new runtime or
  custom-element contract. Since 2026-12-08 (owner, #362) also: the find in
  page binding of `dom/panel.ts` (`createPanel`'s, shared with an item
  part), `supportsHiddenUntilFound` from `dom/support.ts`, `openLink` and a
  new `opensElsewhere` in `dom/link.ts`, and a new `dom/indicator.ts` that
  measures an item's box in its list.
- **Owner:** none.
- **Custom element:** yes, `<uni-tabs>`, hosting consumer markup. Its tabs and
  panels are the consumer's elements, found by `data-element` and keyed by the
  consumer's `data-key`.
- **Named consumer:** Cookbook, UniAria's documentation toolkit
  (`@tenphi/renderer`): its `Tabs` and `Tab` MDX components and `CodeGroup`
  (Cookbook).

Not part of Tabs:

- **Tabs that are links.** A row of links to pages is navigation: links with
  `aria-current="page"` in a `<nav>`, as Cookbook's top navigation is. React
  Aria's link tabs and Zag's `navigate` are left out. Changed on 2026-12-08
  (owner, #362): an item with an `href` is a link tab, as in UI SDK and
  React Aria (Links; Resolved questions 9). A row of links whose pages
  aren't panels of one view (a site's top navigation) stays navigation, not
  tabs.
- **Syncing the tab with the URL** (a hash, a query parameter, a route). A
  recipe in the docs, as UI SDK's and UI Kit's are, not a prop: the consumer
  reads the URL into a controlled `value` and writes it from
  `valueChange`, through its router (Resolved questions 10).
- **Closing, renaming, reordering and menus on tabs** (UI Kit's `onDelete`,
  `isEditable`, `isReorderable`, `menu`, `contextMenu`), and the APG's
  optional Delete key. Later additions; actions beside a tab would follow the
  items spec's frame and extras.
- **Overflow handling.** UI Kit's tab picker and scroll arrows are the design
  system's: a picker is a Select over the same items.
- **The selection indicator** that slides between tabs (Resolved questions 6).
  Changed on 2026-12-08 (owner, #362): UniAria measures the shown tab and
  writes CSS variables on the list; drawing the indicator stays the
  consumer's CSS (Selection indicator).
- **Rendering panels lazily.** React and Vue render a panel's content from
  `selectedKey`; Tabs only writes the panel's attributes. With `isFindable`,
  find in page reaches only the content the consumer renders in a hidden
  panel.
- **Exit animations for panels** (UI SDK keeps the leaving panel shown
  through its exit, with `data-starting-style` and `data-ending-style`). A
  later addition, on `createPresence` per panel, which #362's catch-up
  didn't take up. A panel is `hidden` the moment another tab is shown; an
  entrance animation can read `data-activation-direction` for its
  direction (Selection indicator).
- **Looks.** Sizes, types, placement of the list beside the panels.

## Anatomy

Named parts, one element each:

| Part  | Element                | Attributes UniAria owns                                                                                                                                                                                 | Notes                                                                                                                                                 |
| ----- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| root  | any; usually `div`     | state attributes                                                                                                                                                                                        | Optional wrapper around the list and the panels.                                                                                                      |
| list  | any; usually `div`     | `id` (unless it has one), `role="tablist"`, `aria-orientation`, `aria-labelledby` while the label is rendered; the `--tabs-indicator-*` variables once measured (Selection indicator); state attributes | Holds the tabs, and nothing else that takes focus. The consumer's indicator goes inside it, as its `::before` or `::after`, or an element of its own. |
| label | any; usually a heading | `id` (unless it has one)                                                                                                                                                                                | Optional. Names the list through `aria-labelledby`. Else the consumer's `aria-label` on the list.                                                     |

Item parts, one element per item and part, keyed by the item's key (in
custom elements, the consumer's `data-key` on the element):

| Part  | Element                          | Attributes UniAria owns                                                                                                                                                                                                    | Notes                                                                                                   |
| ----- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| tab   | `button`; `a` for a link; or any | `id`, `role="tab"`, `aria-selected`, `aria-controls` while its panel is rendered, `tabindex`, `aria-disabled`; `type="button"` on a `<button>` without a type; `href` on a link (removed while disabled); state attributes | Inside the list. Its name is its text.                                                                  |
| panel | any; usually `div`               | `id`, `role="tabpanel"`, `aria-labelledby` while its tab is rendered, `tabindex="0"` while shown, `hidden` while not (`hidden="until-found"` with `isFindable`, Find in page); state attributes                            | Anywhere in the component, usually after the list. A panel whose key has no tab is left alone (Panels). |

The root carries `data-uni="tabs"`; the list, the label and the item parts
carry `data-element`: `List`, `Label`, `Tab`, `Panel`. Item ids are made from
the list's id and the key, `<list id>-tab-<key>` and `<list id>-panel-<key>`,
with the key passed through `encodeURIComponent` (Listbox spec, Item parts).
A part keeps an `id` the consumer gives its element; item parts always take
the ids made from the list's id (Listbox spec, Resolved questions 1).

Development warns when the list has no name (no label part, no `labelledBy`,
no `aria-label` or `aria-labelledby` from the consumer), and when a panel's
key has no tab.

There is no indicator part (Resolved questions 6): custom properties
inherit, so an indicator drawn inside the list reads the variables without
UniAria knowing its element.

## Props

Keys are strings.

| Prop                       | Type                                  | Default                    | Bindable | Change event  | Notes                                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------- | -------------------------- | -------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| items                      | `readonly Item[]`                     | `[]`                       | no       | —             | The tabs, in order. A property on the element; without it the element reads them from its markup (Resolved questions 5).                                                                                                       |
| getKey                     | `(item: Item) => string`              | `item.key`                 | no       | —             | Unique per list; development warns about duplicates.                                                                                                                                                                           |
| isItemDisabled             | `(item: Item) => boolean`             | `item.isDisabled === true` | no       | —             | As Listbox's.                                                                                                                                                                                                                  |
| disabledKeys               | `readonly string[]`                   | `[]`                       | no       | —             | As Listbox's; attribute `disabled-keys`, JSON.                                                                                                                                                                                 |
| value                      | `string \| null`                      | `null`                     | yes      | `valueChange` | The selected key. `null`, and a key with no enabled item, show the first enabled tab (Selection). Name: Resolved questions 1.                                                                                                  |
| keyboardActivation         | `'automatic' \| 'manual'`             | `'automatic'`              | no       | —             | Whether the arrow keys, Home and End select the tab they reach. Attribute `keyboard-activation`.                                                                                                                               |
| orientation                | `'horizontal' \| 'vertical'`          | `'horizontal'`             | no       | —             | Which arrows move; `aria-orientation`, always written, and `data-orientation`.                                                                                                                                                 |
| isDisabled                 | `boolean`                             | `false`                    | no       | —             | Every tab disabled: no tab stop. The shown panel stays shown.                                                                                                                                                                  |
| listId                     | `string \| undefined`                 | generated                  | no       | —             | The list's `id` where it has none of its own (`idOf`); item ids follow it.                                                                                                                                                     |
| labelledBy                 | `string \| undefined`                 | —                          | no       | —             | More ids for the list's `aria-labelledby`.                                                                                                                                                                                     |
| getHref                    | `(item: Item) => string \| undefined` | `item.href`                | no       | —             | An item with an `href` is a link tab: render an `<a>` (Links). Added on 2026-12-08 (owner, #362).                                                                                                                              |
| isFindable                 | `boolean`                             | `false`                    | no       | —             | Hidden panels are `hidden="until-found"` where the browser has it, so find in page reaches them and selects their tab (Find in page). Attribute `findable`. Added on 2026-12-08 (owner, #362).                                 |
| shouldIndicatorFollowHover | `boolean`                             | `false`                    | no       | —             | The indicator's variables measure the tab under a mouse or pen while it is over the list, and the shown tab again once it leaves (Selection indicator). Attribute `indicator-follow-hover`. Added on 2026-12-08 (owner, #362). |

`Item` is whatever the accessors read; without accessors it is
`{ key: string; isDisabled?: boolean; href?: string }`. Tabs need no text
value: there is no typeahead (Keyboard).

A tab is disabled when `isItemDisabled` or `disabledKeys` says so, or Tabs is
disabled. A disabled tab can't be focused or selected, and the keys skip it.

## Events

| Event         | Detail   | When                                                                                                                                                                                                                                         |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `valueChange` | `string` | The user selected another tab: a press, or a key (an arrow, Home or End when automatic; Enter or Space when manual), or find in page matched text in its panel. Never for a value the consumer sets, and never for the tab already selected. |

Its details (change details spec) report `option` for a press, Enter or
Space, `navigation` for an arrow, Home or End, `browser` for find in page,
as Disclosure reports it, and `action` for an action or an agent.

## Public state

| Field          | Type             | Meaning                                                                                                       |
| -------------- | ---------------- | ------------------------------------------------------------------------------------------------------------- |
| value          | `string \| null` | The bindable's value.                                                                                         |
| selectedKey    | `string \| null` | The tab shown (Selection): `value` when it names an enabled tab, else the fallback. `null` only without tabs. |
| focusedKey     | `string \| null` | The tab with focus, or the one the list will focus on Tab.                                                    |
| isDisabled     | `boolean`        |                                                                                                               |
| isFocusWithin  | `boolean`        | Focus is on a tab.                                                                                            |
| isFocusVisible | `boolean`        | That focus came from the keyboard.                                                                            |

React and Vue render a panel's content from it:
`useBehaviorState(tabs, (s) => s.selectedKey === key)`.

## Selection

- **One tab is always shown** (the APG: "one tab panel is displayed"). The
  shown tab is `value` when it names an enabled tab; otherwise the first
  enabled tab, or the first tab when every tab is disabled (React Aria's
  `findDefaultSelectedKey`). This is derived on every read: it reports no
  `valueChange`, and `value` keeps what it holds (Resolved questions 4).
- **Uncontrolled**, the user's choice is committed; **controlled**, it is
  requested through `valueChange` and shown once `value` changes. A controlled
  `null` stays controlled and shows the fallback.
- **Removing the shown tab** shows the fallback; adding its key back shows it
  again. Focus on a removed tab moves to the tab now shown.
- **No deselection.** A press on the selected tab changes nothing (Zag's
  `deselectable` is left out).

## Panels

- The panel of the shown tab has no `hidden` and `tabindex="0"` (Resolved
  questions 3). Every other panel whose key is an item gets `hidden`.
- **A panel whose key isn't an item** (no tab for it yet) gets nothing from
  UniAria, not even `hidden`, and development warns. So a page whose tabs
  are created later by a script shows every panel until they exist
  (Cookbook).
- **Server HTML.** React and Vue render the part props, so inactive panels
  are `hidden` from the first paint. A custom element's markup is the
  consumer's: panels without `hidden` show until the element starts, so a
  reader without JavaScript sees every panel.
- `hidden` is the only presentational attribute UniAria writes. A consumer
  that animates panels styles `[hidden]` itself (`display` with a
  transition, as for any `hidden` element).

## Find in page

Added on 2026-12-08 (owner, #362; Resolved questions 7), as UI SDK's
`hiddenUntilFound` and Disclosure's `isFindable`, with `createPanel`'s
binding (`dom/panel.ts`) on each panel:

- **Opt-in.** With `isFindable`, a hidden panel is `hidden="until-found"`
  where the browser has it (`supportsHiddenUntilFound`: Chromium, Firefox
  148; not Safari), and plain `hidden` elsewhere. Off by default, as in UI
  SDK (Resolved questions 7).
- **A match** in a hidden panel fires `beforematch` there, and its tab is
  selected, reporting `browser`, in either activation mode. Focus doesn't
  move: the browser scrolls to the match. The panel that was shown hides,
  as for any selection.
- **Refused.** A controlled Tabs whose owner keeps its value, or a change
  cancelled, keeps the panel hidden: the browser removed `hidden` before
  asking, so UniAria puts `hidden="until-found"` back.
- **Nested.** A match inside a hidden panel that sits in another closed
  panel (a disclosure's, an outer Tabs') reveals both, innermost first:
  the panel keeps `hidden="until-found"` until the browser removes it after
  its own event, so the HTML ancestor revealing algorithm goes on to the
  outer one (`createPanel`, #185).
- **Disabled.** The panel of a disabled tab, and every panel of a disabled
  Tabs, is plain `hidden`: nothing could select its tab.
- **Content.** Find reaches only what is in the page: render every panel's
  content, not only the shown one's (React and Vue select it from
  `selectedKey` today). Panels already stay in the DOM in every adapter,
  so nothing else changes.
- **Its cost.** A `hidden="until-found"` panel is hidden by
  `content-visibility: hidden`, not `display: none`, so it keeps its own
  padding and border on screen unless the consumer's CSS removes them while
  `[hidden]`, as Disclosure's panel (Disclosure spec, Styling tokens).
- **Server HTML** is plain `hidden`, as Disclosure's: support is known once
  the panel's element attaches.

## Keyboard

Keys act on `keydown` of the focused tab and call `preventDefault`; UniAria
never stops propagation. Keys it doesn't handle stay the browser's and the
page's.

Horizontal (in right-to-left text ArrowLeft and ArrowRight swap, read from
the list's computed `direction` when the key is pressed, as Listbox):

| Key                                   | Action                                                                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab                                   | Into the list: focuses the shown tab (the APG), whatever was focused there last. Out of the list: the browser's, which reaches the shown panel next. |
| ArrowRight                            | Focuses the next enabled tab, from the last to the first. Automatic: selects it.                                                                     |
| ArrowLeft                             | The same, to the previous tab.                                                                                                                       |
| ArrowUp, ArrowDown                    | Not handled, so the page scrolls (the APG).                                                                                                          |
| Home, End                             | Focuses the first or last enabled tab. Automatic: selects it.                                                                                        |
| Enter, Space                          | Manual: selects the focused tab. Automatic: nothing new, the tab is already selected. On a link tab, also follows the link (Links).                  |
| Alt, Ctrl or Meta with an arrow       | Not handled: they pass (Alt+ArrowLeft is Back on Windows).                                                                                           |
| Alt, Ctrl or Meta with Enter or Space | Not handled: the browser's (on a link tab, Enter with them opens it in a new tab or window).                                                         |
| Printable characters, Delete          | Not handled: no typeahead (the APG lists none; React Aria's tabs delegate has no search), no closing.                                                |

Vertical: ArrowDown acts as ArrowRight and ArrowUp as ArrowLeft, and
ArrowLeft and ArrowRight are not handled (the APG; React Aria moves with them
too).

After a key, the focused tab is scrolled into view with
`scrollIntoView({ block: 'nearest', inline: 'nearest' })`, for a list that
scrolls; after a pointer nothing scrolls (Listbox).

## ARIA and state attributes per state

| State         | Part        | Attributes                                                                                                                |
| ------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| idle          | list        | `role="tablist"`, `id`, `aria-orientation`, `aria-labelledby` while the label is rendered or `labelledBy` is set          |
|               | tab         | `role="tab"`, `id`, `aria-selected="false"`, `tabindex="-1"`, `aria-controls` the panel's id while it is rendered         |
|               | panel       | `role="tabpanel"`, `id`, `aria-labelledby` the tab's id while it is rendered, `hidden`                                    |
| shown         | tab         | `aria-selected="true"`, + `data-selected`                                                                                 |
|               | panel       | no `hidden`, `tabindex="0"`, + `data-selected`                                                                            |
| the tab stop  | tab         | `tabindex="0"`: the shown tab while focus is outside the list, else the focused tab                                       |
| focused       | tab         | + `data-focused`, + `data-focus-visible` after keyboard focus                                                             |
|               | named parts | + `data-focus-within`, + `data-focus-visible` after keyboard focus                                                        |
| hovered       | tab         | + `data-hovered` (a mouse or pen, never touch, never a disabled tab)                                                      |
| pressed       | tab         | + `data-pressed`                                                                                                          |
| disabled tab  | tab         | + `aria-disabled="true"`, `tabindex="-1"`, + `data-disabled`. Never `disabled`: the tab stays in the tree for browse mode |
| disabled Tabs | every tab   | + `aria-disabled="true"`, `tabindex="-1"`; every part + `data-disabled`                                                   |
| any           | every part  | `data-orientation`: `horizontal` or `vertical`                                                                            |
| link          | tab         | `<a href role="tab">`, + `data-link`; no `type`. Disabled: no `href`                                                      |
| findable      | panel       | `hidden="until-found"` where the browser has it, while hidden with `isFindable` and its tab enabled; else `hidden`        |
| measured      | list        | `--tabs-indicator-*`, + `data-measured`                                                                                   |
| any           | root, list  | `data-activation-direction`: `none`, `left`, `right`, `up` or `down`                                                      |

`aria-selected="false"` is explicit on every other tab, as the APG and React
Aria write it. `aria-setsize` and `aria-posinset` are not written: every tab
is in the DOM and the browser counts them (Expected spoken output).

## Focus

Roving tabindex, as Listbox: DOM focus moves to the tab, never
`aria-activedescendant`.

- **Tab in** lands on the shown tab. In manual mode, focus may rest on
  another tab while in the list; once focus leaves, the tab stop goes back to
  the shown tab.
- **With every tab disabled** (or Tabs disabled) the list has no tab stop.
- **A press** focuses the tab: a mouse or pen on pointer down, a touch on
  release over the tab (owner, 2026-12-07, #266), so a touch that scrolls
  the list moves no focus. A press on a disabled tab
  prevents the `mousedown`, so focus doesn't fall to the body.
- **The focused tab goes away** or becomes disabled: focus moves to the tab
  now shown, only when focus was on it.
- **A value set by the consumer** shows the new tab and never moves focus.
  With focus outside the list, the new tab takes the tab stop at once. With
  focus in the list, the focused tab keeps it, so Tab and Shift+Tab still
  leave from where focus is, and the new tab takes it once focus leaves.
- **Panels.** Tab from the list reaches the shown panel (`tabindex="0"`), so a
  screen-reader user lands at the start of its content (the APG).

## Pointer and touch

- **Selecting on release.** A press selects when it ends on the tab it
  started on (`createPlainItemPress` from `dom/`), for mouse, pen, touch and a
  screen reader's virtual click alike, as a button and the APG's examples do
  (on `click`). A touch that scrolls the list selects nothing. React Aria, and
  UI Kit through it, select a mouse press on `mousedown`.
- **Other buttons.** Middle and right clicks do nothing.
- **Hover** marks the tab with `data-hovered`, from a mouse or pen.
- **A link tab's press** selects it and lets the browser follow the link,
  unless the click opens it elsewhere (Links).

## Links

Added on 2026-12-08 (owner, #362; Resolved questions 9), as UI SDK and
React Aria do. An item with an `href` (`getHref`) is a link tab: the
consumer renders an `<a>`, UniAria writes its `href` and `role="tab"`, and
showing its panel follows the link, so a router (or the browser) sees the
navigation. The tab is still a tab: `aria-selected`, roving focus, the same
keys and the same spoken output.

- **A press** selects it (`option`) and leaves the click's default to the
  browser, which follows the link. A click that opens the link elsewhere
  selects nothing and stays the browser's: with Meta, Ctrl, Shift or Alt
  held, on a link with `download`, or with a `target` other than `_self`
  (`opensElsewhere` in `dom/link.ts`, UI SDK's rule). A middle or right
  click presses no tab.
- **Enter** keeps its default, as on every UniAria link (Menu's Links):
  the browser follows the link, and the tab is selected (`option`), unless
  Shift is held (a new window). With Alt, Ctrl or Meta the key isn't
  handled.
- **Space** opens the link through the anchor's own click with the
  modifiers held (`openLink`), since browsers follow a link on Enter alone,
  and selects the tab (`option`), unless Shift is held.
- **Arrows, Home and End**, in automatic activation, focus the tab, select
  it (`navigation`) and open its link through its click (`openLink`), as UI
  SDK and React Aria do, so routers see the navigation. A key that stays
  on the tab shown (Home on the first, an arrow with one tab enabled)
  follows nothing again, as in UI SDK. Manual activation only moves
  focus: Enter or Space then follows the link. Use manual activation when
  following a link loads a new page, as the APG advises for panels that
  are slow to show.
- **Keys follow the press's rule** (2026-12-08, #362): a link that opens
  elsewhere (`opensElsewhere`) is never selected by Enter or Space either,
  which still follow it, and an arrow only focuses it.
- **The link is the browser's.** UniAria never prevents its click; a
  listener of the consumer's can (a client router does). Cancelling the
  change, or a controlled value its owner keeps, keeps the tab shown, not
  the page: a router that derives `value` from the route needs no change
  callback that navigates.
- **Disabled.** A disabled link tab has no `href`, so nothing follows it;
  as any disabled tab, it can't be focused or selected.
- **Actions.** An action or an agent's `setValue` selects the tab without
  following its link.
- **Custom elements** read a tab's link from its `data-href`, since
  UniAria writes `href` itself (Tree's and Menu's rule). A link tab is
  marked `data-link`.
- **A row of links that are pages of a site** (a top navigation) stays a
  `<nav>` of links with `aria-current="page"`, not tabs: link tabs are for
  tabs whose panels are routes of one view.

## Selection indicator

Added on 2026-12-08 (owner, #362; Resolved questions 6), as UI SDK's
`TabsIndicator` and UI Kit's `useTabIndicator` do it: UniAria measures the
shown tab and writes its box on the list, and the consumer's CSS draws the
indicator from it, as the list's `::before` or `::after`, or an element of
its own inside the list, positioned absolutely in a `position: relative`
list. Nothing renders: the binder writes the variables.

**The variables**, on the list, in `px`:

| Variable                  | Meaning                                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `--tabs-indicator-start`  | From the list's start edge to the tab's: the left edge in left-to-right text, the right edge in right-to-left. For `inset-inline-start`. |
| `--tabs-indicator-end`    | From the tab's end edge to the list's. For `inset-inline-end`.                                                                           |
| `--tabs-indicator-top`    | From the list's top edge to the tab's.                                                                                                   |
| `--tabs-indicator-bottom` | From the tab's bottom edge to the list's.                                                                                                |
| `--tabs-indicator-width`  | The tab's width.                                                                                                                         |
| `--tabs-indicator-height` | The tab's height.                                                                                                                        |

- **What is measured.** The tab's border box against the list's padding
  box, which is where an absolutely positioned child of the list is
  placed. Offsets are in the list's scrolled content, so a list that
  scrolls moves the indicator with its tabs and scrolling measures nothing
  again. They are layout pixels: a `transform: scale()` on the list or
  around it changes none of them. A transform on the tab itself is left
  out too, as long as it keeps the tab's center (a pressed tab scaled
  down).
- **Which tab.** The shown tab (`selectedKey`). With
  `shouldIndicatorFollowHover`, the enabled tab under a mouse or pen
  instead, held while the pointer stays over the list (between tabs too),
  and the shown tab again once it leaves the list: the indicator becomes a
  hover highlight (UI SDK's `followHover`). Touch never moves it.
- **When.** Once the list and the tab are in the page; after the measured
  tab changes, once the binder has written the change; when the list or
  any tab changes size (a `ResizeObserver`: a font that loads, a renamed
  tab, the list shown again); when `dir` changes on the list or around it;
  when the items change (tabs reordered, added or removed); and when the
  orientation changes.
- **Hidden lists.** While the list isn't rendered (`checkVisibility()`
  false: `display: none` around it, a closed `<details>` or dialog), the
  last box stays, so showing it again doesn't animate from nothing (UI
  SDK). `checkVisibility()` is Baseline widely available since 2026-09-05.
- **No tab to measure** (no tabs, or the shown tab isn't rendered): the
  variables and `data-measured` are removed.
- **`data-measured`** on the list once the variables are set: hide the
  indicator without it, since server HTML and a page before its script
  have no variables.
- **`data-activation-direction`** on the root and the list: which way the
  shown tab moved on screen the last time it changed, `left`, `right`,
  `up` or `down`, from the two tabs' boxes, so in right-to-left text the
  next tab is `left`. `none` before the first change, in server HTML, and
  when either tab wasn't rendered. It is written with the variables, in
  the same task, so a style that turns transitions off while it is `none`
  places the indicator without animating it the first time and animates
  every change after (UI SDK). Panels inside the root read it for an
  entrance's direction. Hover doesn't change it.
- **Every Tabs measures.** There is no prop to turn it on: the first
  measurement comes from the `ResizeObserver`'s first report, after layout,
  and later ones after a change the page has already laid out, so a Tabs
  whose indicator nobody draws costs one observer.
- **SSR.** Nothing is measured on the server or before start; the binder
  writes the variables once measured, and React and Vue render them from
  then on as part of the list's part props.

The measuring lives in `dom/indicator.ts`, which knows nothing of tabs: a
container, the element to measure, the elements whose size moves it. A
later segmented control can reuse it, as UI SDK's does.

## Styling tokens

| Token                | On               | Meaning                                                      |
| -------------------- | ---------------- | ------------------------------------------------------------ |
| `data-selected`      | tab, panel       | The shown tab and its panel.                                 |
| `data-focused`       | tab              | Has focus.                                                   |
| `data-focus-visible` | tab, named parts | Keyboard focus.                                              |
| `data-focus-within`  | named parts      | Focus is on a tab.                                           |
| `data-hovered`       | tab              | A mouse or pen is over it.                                   |
| `data-pressed`       | tab              | Being pressed.                                               |
| `data-disabled`      | tab, every part  | The tab, or all of Tabs.                                     |
| `data-orientation`   | every part       | `horizontal` or `vertical`.                                  |
| `hidden`             | panel            | Not shown; the only presentational attribute UniAria writes. |

`aria-selected="true"` and `:focus-visible` work as well. Added on 2026-12-08
(owner, #362; Resolved questions 6, 7 and 9):

| Token                               | On         | Meaning                                                                                      |
| ----------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| `--tabs-indicator-start`, `-end`    | list       | The indicated tab's inline edges, from the list's start and end edges (Selection indicator). |
| `--tabs-indicator-top`, `-bottom`   | list       | Its block edges, from the list's top and bottom.                                             |
| `--tabs-indicator-width`, `-height` | list       | Its size.                                                                                    |
| `data-measured`                     | list       | The variables hold a box.                                                                    |
| `data-activation-direction`         | root, list | Where the last selection moved: `left`, `right`, `up`, `down`, or `none`.                    |
| `data-link`                         | tab        | A link tab.                                                                                  |
| `hidden="until-found"`              | panel      | A findable hidden panel (`isFindable`); `[hidden]` still matches it.                         |

The variables are lengths in CSS pixels, set only while measured, so
`var(--tabs-indicator-width, 0)` covers the first paint.

## Expected spoken output

Probed with `@guidepup/virtual-screen-reader` on hand-written markup in
Chromium and WebKit, with the same phrases in both, for a list "Installation"
of tabs npm, pnpm and yarn:

| State                                   | Spoken phrase                                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| the list                                | `tablist, Installation, orientated horizontally`                                                           |
| vertical                                | `tablist, Installation, orientated vertically`                                                             |
| a list without a name                   | `tablist, orientated horizontally`                                                                         |
| the shown tab                           | `tab, npm, selected, 1 control, position 1, set size 3`                                                    |
| another tab                             | `tab, pnpm, not selected, 1 control, position 2, set size 3`                                               |
| a disabled tab                          | `tab, yarn, not selected, 1 control, disabled, position 3, set size 3`                                     |
| the shown panel                         | `tabpanel, npm`, then its content, then `end of tabpanel, npm`                                             |
| focus moves to a tab                    | `tablist, Installation, orientated horizontally`, `tab, pnpm, selected, 1 control, position 2, set size 3` |
| focus moves to the panel                | `tabpanel, npm`                                                                                            |
| before the element starts (no `hidden`) | every panel in turn: `tabpanel, npm`, …, `tabpanel, pnpm`, …, `tabpanel, yarn`, …                          |

A panel with or without `tabindex="0"` reads the same. "1 control" is the
tab's `aria-controls`; a tab whose panel isn't rendered has none.

A link tab (`<a href role="tab">`, Links) reads as a tab, with the same
phrases: `tab, npm, selected, 1 control, position 1, set size 3` (probed
2026-12-08 in Chromium). The indicator's variables and
`data-activation-direction` read nothing. Browsers leave a findable hidden
panel out of the accessibility tree, as a `hidden` one, but the simulator
reads its content (Disclosure spec, Expected spoken output), so scenarios
check it by its `hidden` attribute.

## Adapter surface

```tsx
// React
const install = useBehavior(tabs, {
  items, // [{ key: 'npm' }, { key: 'pnpm' }]
  defaultValue: 'pnpm',
  onValueChange,
});
const selectedKey = useBehaviorState(install, (s) => s.selectedKey);
return (
  <div {...install.parts.root}>
    <div {...install.parts.list} aria-label="Installation">
      {items.map((item) => (
        <button key={item.key} {...install.getItemProps('tab', item.key)}>
          {item.key}
        </button>
      ))}
    </div>
    {items.map((item) => (
      <div key={item.key} {...install.getItemProps('panel', item.key)}>
        {selectedKey === item.key && <Instructions manager={item.key} />}
      </div>
    ))}
  </div>
);
```

```html
<!-- Custom elements: items read from the tabs in the markup -->
<uni-tabs default-value="pnpm">
  <div data-element="List" aria-label="Installation">
    <button data-element="Tab" data-key="npm">npm</button>
    <button data-element="Tab" data-key="pnpm">pnpm</button>
  </div>
  <div data-element="Panel" data-key="npm">Run <code>npm install</code>.</div>
  <div data-element="Panel" data-key="pnpm">Run <code>pnpm add</code>.</div>
</uni-tabs>
```

`@uniaria/core/tabs` exports `tabs`, and the element registers from the same
subpath of `@uniaria/elements`. Attributes: `keyboard-activation`,
`orientation`, `disabled`, `disabled-keys`, `default-value`, `list-id`,
`labelled-by`, and from 2026-12-08 (owner, #362) `findable` and
`indicator-follow-hover`; properties `items`, `value` (controlled),
`defaultValue` and `getHref`; event `valuechange`. Without an `items`
property the element reads its tabs in document order, the key from
`data-key` and, from 2026-12-08, a link's address from `data-href` (as Menu
and Tree read theirs), and reads them again when the markup changes
(Listbox's adoption, `adopt: { items: { item: 'tab', fields: { 'data-href':
… } } }`), so tabs a script adds after the element starts join the
collection (Resolved questions 5). A nested `<uni-tabs>` in a panel is its own component: part
discovery stops at it.

## Cookbook, the named consumer

Cookbook's `Tabs` and `Tab` components (MDX) and its `CodeGroup` render
panels with a heading each and `data-label`; `client/tabs.ts` (70 lines)
creates the tab buttons from the labels and does the rest. With Tabs:

| `client/tabs.ts` today                                                                   | With Tabs                                                                               |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `role="tablist"` and `aria-label` (from the root's, "Examples" by default)               | `role` UniAria's; Cookbook renders the `aria-label` on the list                         |
| Creates `<button type="button">` per panel from `data-label`                             | Stays Cookbook's (UniAria never creates nodes); CodeGroup can render them on the server |
| Ids, `role="tab"`, `aria-controls`; `role="tabpanel"`, `aria-labelledby`, `tabindex="0"` | UniAria's                                                                               |
| Hides each panel's `[data-tab-heading]` once tabs exist                                  | Stays Cookbook's (its own CSS or script)                                                |
| `aria-selected`, roving `tabindex`, `hidden` on other panels; the first tab selected     | UniAria's                                                                               |
| Arrows following the root's `direction`, wrapping; Home, End; selecting on focus; click  | UniAria's (automatic activation, the default)                                           |
| Re-running on `astro:after-swap` before a frame paints every panel                       | The element starts when it connects                                                     |

Its requirements, all covered above: automatic activation, RTL arrows,
Home and End, wrapping, focusable panels, every panel readable without
JavaScript, and tabs created after the element starts. Cookbook's `Tab`
component marks its panel `data-element="Tab"` today; with these part names
it becomes `Panel` (Resolved questions 2).

## Mapping from Cube UI Kit

UI Kit at `references/cube-ui-kit` 27a92974, `src/components/navigation/Tabs/`
(`Tabs.tsx`, `TabButton.tsx`, `TabPanel.tsx`, `types.ts`).

- `activeKey`, `defaultActiveKey` and `onChange(key)` map to `value`,
  `defaultValue` and `onValueChange`.
- `placement` maps to `orientation` (`left` and `right` are vertical) plus
  the design system's layout; `label` to the list's `aria-label` or the label
  part.
- `Tab`'s `isDisabled` maps to `isItemDisabled` or `disabledKeys`; `id` (from
  the React key) to `getKey`.
- `prerender`, `keepMounted`, `renderPanel` and `panelCacheKeys` become the
  consumer rendering panel content from `selectedKey`.
- `type`, `size`, `styles` and the bar, list, prefix and suffix styles,
  `tabListPadding`, `hideTabListScroll`: the design system's. `prefix` and
  `suffix` are markup outside the list.
- `showTabPicker`, `showScrollArrows` and their positions: the design system's.
- `onDelete`, `isEditable`, `onTitleChange`, `menu`, `menuTriggerProps`,
  `menuProps`, `contextMenu`, `onAction`, `actions`, `autoHideActions`,
  `isReorderable`, `keyOrder`, `onReorder`: later (Not part of Tabs).
- The indicator (`use-tab-indicator.ts`) measures the selected tab's start
  and size: from 2026-12-08 (owner, #362) the `--tabs-indicator-*`
  variables on the list (Selection indicator), which also correct for
  scroll and scale as UI Kit's `layout-scale.ts` does. UI Kit's
  `--indicator-left` and `--indicator-width` map to `--tabs-indicator-start`
  and `--tabs-indicator-width`.

## Differences from React Aria, Zag, the APG and Cookbook

| #   | Topic                        | React Aria (and UI Kit)                               | Zag, the APG, Cookbook                                 | Decided                                           |
| --- | ---------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------- |
| 1   | The value's name             | `selectedKey`; UI Kit `activeKey`                     | Zag `value`                                            | `value` (Q1)                                      |
| 2   | Empty selection              | Never                                                 | Zag: with `deselectable`; APG: never                   | Never; `null` shows the fallback                  |
| 3   | Pointer timing               | `mousedown` for a mouse                               | Zag, APG, Cookbook: `click`                            | On release                                        |
| 4   | `aria-controls`              | On the selected tab only (only its panel is rendered) | Zag: the selected tab; APG, Cookbook: every tab        | Every tab whose panel is rendered                 |
| 5   | Panel `tabindex="0"`         | Only without a tabbable descendant                    | Zag, APG example, Cookbook: always                     | While shown, always (Q3)                          |
| 6   | Vertical ArrowLeft and Right | Move                                                  | APG: not listed; Zag: not handled                      | Not handled                                       |
| 7   | Wrapping                     | Always                                                | Zag: `loopFocus`, on by default; APG, Cookbook: always | Always, no prop                                   |
| 8   | The selected tab removed     | The first enabled tab, reported                       | APG Delete: the following tab, else the preceding      | The first enabled tab, derived, not reported (Q4) |
| 9   | Links as tabs                | Supported                                             | Zag: `navigate`                                        | Supported from 2026-12-08 (Q9)                    |
| 10  | Disabled tabs                | Skipped; `aria-disabled`                              | APG: —                                                 | Skipped; `aria-disabled`, `tabindex="-1"`         |
| 11  | Activation prop              | `keyboardActivation`                                  | Zag `activationMode`; APG: automatic recommended       | `keyboardActivation`, automatic (Q1)              |
| 12  | Selection indicator          | None; UI Kit: its own, on the selected tab            | Zag: `--width`, `--left` and the rest on an indicator  | Variables on the list, no part (Q6)               |
| 13  | Indicator follows hover      | —                                                     | UI SDK: `indicator="hover"`                            | `shouldIndicatorFollowHover`, off (Q6)            |
| 14  | Activation direction         | —                                                     | UI SDK: `data-activation-direction`                    | The same attribute, on the root and list (Q6)     |
| 15  | Find in page                 | —                                                     | UI SDK: opt-in, reason `find-in-page`                  | `isFindable`, off; reason `browser` (Q7)          |
| 16  | URL sync                     | —                                                     | UI SDK: a docs recipe                                  | A docs recipe (Q10)                               |

## Deviations from the WAI-ARIA pattern

None. The optional Delete key and Shift+F10 for a tab's menu are left out
with closing and menus.

## Changes outside this spec

- Root AGENTS.md: Tabs joins the component list and the roadmap, with its
  element.
- The implementation registers the subpath in `tsdown.config.ts`, `exports`
  and `ssr-safety.test.ts`, the element's entry in `@uniaria/elements`, and an
  entry in `.size-limit.js`; `docs/components/tabs.mdx` gets a live demo.

Added on 2026-12-08 (owner, #362):

- `dom/indicator.ts`, new: measures an element's box against a container
  (start, end, top, bottom, width, height; scroll, scale and direction
  corrected), re-measures on a size change, a `dir` change and a call, keeps
  the last box while the container isn't visible, and returns the direction
  between two boxes. Generic, so a later segmented control or toolbar can
  take it. Portions follow UI SDK's `selection/indicator.ts` and
  `platform/layout.ts`, with their license notice.
- `dom/panel.ts`: the find-in-page binding `createPanel` keeps for its one
  panel becomes a function of one element, so Tabs binds each item panel
  with it (`ctx.itemEffect('panel', …)`). Disclosure's behavior doesn't
  change.
- `dom/link.ts`: `opensElsewhere(event, link)`, whether a press on a link
  leaves the page alone (a modifier, `download`, a `target` other than
  `_self`), for a link tab and later for any link that selects.
- `components/change-details.md`: Tabs reports `browser` for find in page.
- `docs/components/tabs.mdx`: the indicator, find in page, link tabs and
  the URL recipes; `docs/_internal/interaction-layer.md`: the Panels and
  indicator status; `@uniaria/elements`' metadata (`pnpm metadata`).

## Resolved questions

Decided by @tenphi on 2026-10-26, each as recommended.

1. **Names.** (a) `value`, `defaultValue` and `valueChange`, as Listbox,
   RadioGroup and Select (and Zag and Radix), with `keyboardActivation` from
   React Aria, which UI Kit inherits. (b) React Aria's `selectedKey` and
   `onSelectionChange`. (c) UI Kit's `activeKey` and `onChange`, with Zag's
   `activationMode`. Decided: (a).
2. **Part names.** (a) `tab` and `panel` (`data-element="Tab"` and
   `"Panel"`), the ARIA roles, as Listbox's `option`. Cookbook's `Tab`
   component re-marks its panel `Panel`. (b) `trigger` and `content` (Zag,
   Radix). (c) `tab` and `tabPanel` (React Aria's `TabPanel`), more specific
   than `Panel` in Tasty's sub-element names. Decided: (a).
3. **Panel focusability.** (a) The shown panel always has `tabindex="0"`
   (the APG example, which advises it for every panel of a set where any
   panel starts with content that can't take focus; Zag; Cookbook). (b) Only
   while it has no tabbable descendant (React Aria and UI Kit), watching the
   panel's content: no extra stop before a panel that starts with a link, but
   panels of one set differ, and a mutation observer per panel. Decided:
   (a).
4. **A value that names no enabled tab** (`null`, a removed or disabled tab).
   (a) Derived: the first enabled tab is shown, nothing is reported, and
   `value` keeps its key, as Listbox keeps removed keys; it works the same
   controlled. (b) React Aria's: the selection moves to the first enabled tab
   and `valueChange` reports it (uncontrolled only). (c) The APG's Delete
   rule: the following tab, else the preceding, which needs the old order.
   Decided: (a).
5. **The element's items from markup.** (a) From the tab parts in document
   order, keys from `data-key`, disabled from `disabled-keys`, read again when
   the markup changes; a panel whose key has no tab is left alone, so
   Cookbook's panels show until its script adds the tabs. (b) From the
   panels, so items exist before the tabs: but the tabs' order is the one the
   keys follow. (c) Require the `items` property. Decided: (a).
6. **A sliding selection indicator.** UI Kit measures the selected tab's
   start and size to move one underline between tabs; Zag has an `indicator`
   part with CSS variables. (a) Nothing now: the selected tab's own look
   (`data-selected`) covers Cookbook. (b) CSS variables on the list with the
   shown tab's offset and size along the list, measured on selection and on
   resize. Decided: (a) now, (b) when UI Kit moves to UniAria.

   Changed on 2026-12-08 (owner, #362): (b), to catch up with UI SDK's
   `Tabs`, whose indicator UI Kit and Cookbook can both use. Its parts:

   - **Variables, no part.** `--tabs-indicator-start`, `-end`, `-top`,
     `-bottom`, `-width` and `-height` on the list (Selection indicator),
     named `--<component>-<thing>` as Slider's `--slider-start` and Tree's
     `--tree-level`; `start` and `end` are inline edges, so RTL needs no
     second rule. Custom properties inherit, so a `::before`, `::after` or
     any child of the list draws it, and the element needs no markup. Zag's
     `indicator` part and UI SDK's `Tabs.Indicator` add an element the
     consumer could add anyway.
   - **Always measured.** No prop turns it on: a ResizeObserver per list
     and its tabs, and a measure on selection, cost little, and a Tabs with
     no indicator ignores the variables. `data-measured` on the list says
     they hold a box.
   - **What it measures.** The tab's border box against the list's padding
     box, over its scrolled content, in layout pixels: the list's scroll
     and any scale transform on it or its ancestors are taken out, as UI
     SDK's `layoutBox` and UI Kit's `layout-scale.ts` do, and the tab's own
     transform is ignored (its box's center is kept). The box stays while
     the list isn't visible (`checkVisibility()`, Baseline widely
     available), so a Tabs in a closed dialog or a collapsed disclosure
     keeps its indicator, and the next size change measures again.
   - **When.** On a change of the shown tab, of the items or their order,
     of `orientation`, of either element's size, and of the `dir` on the
     root or above it (a MutationObserver on `dir` from the root up), as UI
     SDK does.
   - **Hover.** `shouldIndicatorFollowHover`, off by default: the indicator
     measures the tab a mouse or pen is over, held while the pointer stays
     over the list so it doesn't jump back in the gap between tabs, and
     the shown tab once it leaves. UI SDK's `indicator="hover"`, named as a
     predicate.
   - **Direction.** `data-activation-direction` on the root and the list,
     `left`, `right`, `up` or `down` from the old tab's box to the new
     one's (physical, so it is right in RTL without a rule), and `none`
     before the first change, on the server and when either tab is
     missing: so CSS can skip the first transition and slide panels from
     the side the selection moved. UI SDK's attribute, kept by name since
     the APG and HTML have none.

7. **Find in page.** `hidden="until-found"` lets the browser's find reveal
   text in a hidden panel, with `beforematch` selecting its tab: useful for
   documentation. It isn't Baseline (no Safari; Chromium 102, Firefox 148),
   and a hidden panel keeps its own box (padding, border) on screen. (a) Plain
   `hidden` now. (b) An opt-in prop that writes `until-found` where supported
   and plain `hidden` elsewhere. Decided: (a) now.

   Changed on 2026-12-08 (owner, #362): (b), as UI SDK and Disclosure do.
   The prop is `isFindable` (attribute `findable`), Disclosure's name, and
   off by default: panels are alternatives, consumers often render only the
   shown one's content, and a findable panel's own box shows; UI SDK makes
   it opt-in too. A match selects the panel's tab with the reason `browser`
   (Disclosure's, for any change the browser makes; UI SDK names it
   `find-in-page`) and moves no focus. It reuses `dom/panel.ts`' binding
   (`supportsHiddenUntilFound`, the ancestor revealing, the refused match
   put back), and a disabled tab's panel stays plain `hidden`, since a
   match must not show a tab the user can't select. One prop for every
   panel: a per-panel override waits for a need.

8. **A value set while focus is in the list.** The tab stop row gave the
   stop to the focused tab while focus is in the list; Focus gave it to the
   new tab. (a) The focused tab keeps it until focus leaves, then the new tab
   takes it, as the row says: roving focus never leaves the focused element
   out of the tab order. (b) The new tab takes it at once, so Tab from the
   focused tab goes to whatever follows the list in the page. Decided: (a),
   raised by the conformance scenarios.
9. **Link tabs** (owner, 2026-12-08, #362). The first scope left links out
   (Not part of Tabs). UI SDK, React Aria (`href` on a `Tab`, selection
   following its `linkBehavior: 'selection'`) and Zag (`navigate`) support
   them, for tabs that are routes. (a) Out of scope, as before. (b) A tab
   whose item has an address renders `<a href role="tab">`: a press selects
   it and the browser follows the link; an arrow (automatic activation)
   selects and follows; a modified press, `download` or another `target`
   leaves selection alone; a disabled link has no `href`. The address comes
   from `getHref`, `item.href` by default, as Menu and Tree read theirs,
   and the element reads `data-href`. (c) Tabs only marks a tab as a link
   and the consumer follows it in `onValueChange`. Decided: (b), as UI SDK
   does, reusing `dom/link.ts` as Button, Menu and Tree do. Manual
   activation is the advice for full page loads, since an arrow would load
   a page per key.
10. **URL hash and route sync** (owner, 2026-12-08, #362). (a) A prop that
    reads and writes the hash. (b) A docs recipe: the value from the
    router or `location.hash`, `onValueChange` writing it, with link tabs
    for routes. Decided: (b), as UI SDK: a router owns the URL, and Tabs
    stays controlled by it.

## Open questions

None.
