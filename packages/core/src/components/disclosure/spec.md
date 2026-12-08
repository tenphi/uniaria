# Disclosure spec

Status: approved by @tenphi on 2026-12-07

## Summary

A disclosure is a section whose content shows and hides under a button: a
FAQ answer, an "Advanced settings" section, a card's details. A disclosure
group is an accordion: disclosures that open one at a time, or several
together. Two definitions, as RadioGroup and Radio:

- **Disclosure** (`disclosure`) is one section: a trigger button and the
  panel it shows and hides. It holds whether it is expanded, writes the
  trigger's `aria-expanded` and `aria-controls`, and shows and hides the
  panel through `createPanel` (`dom/panel.ts`): find in page, the closing
  phase, and the panel's size for animating its height.
- **DisclosureGroup** (`disclosureGroup`, `../disclosure-group/`) holds which
  of its disclosures are expanded, as a list of their `value`s. A disclosure
  with a `value` finds its group through `ctx.owner()` and takes its
  expanded state from it. A disclosure without a `value` is on its own, even
  inside a group (Resolved questions 3).

React Aria's `useDisclosure` and `useDisclosureGroupState` are the model,
with Cube UI Kit's `Disclosure` (built on them) for the real-world cases.
Where they differ, the difference is in
[Differences](#differences-from-react-aria-and-cube-ui-kit) and the choice in
[Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/)
  (`references/aria-practices/content/patterns/disclosure/`) for one, and
  [Accordion](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/)
  (`references/aria-practices/content/patterns/accordion/`) for a group.
- **Builds on:** Button (`ctx.use`, its `root` as `trigger`, its `frame` and
  `extras` as `triggerFrame` and `triggerExtras`), `createPanel`,
  `ctx.owner()` and `OwnerProvider` (as RadioGroup's radios).
- **Owner:** DisclosureGroup owns the disclosures that have a `value`. On
  elements, a disclosure outside its group's markup names it with a `group`
  attribute (the group's id), as `<uni-radio group="plan">`.
- **Custom elements:** yes, `<uni-disclosure>` and `<uni-disclosure-group>`,
  hosting consumer markup.

Not part of Disclosure:

- **The heading.** The Accordion pattern wraps each trigger in a heading of
  the page's level (`<h3>`), with the button the only thing in it. That
  heading is the consumer's markup, around the trigger part, and holds
  nothing UniAria writes. The docs show it.
- **Arrow keys between a group's triggers.** The APG dropped them from the
  Accordion pattern, and neither React Aria nor UI Kit has them. Tab moves
  between triggers, as between any buttons.
- **A group that always keeps one open** (the APG's "do not support a
  collapse function", UI SDK's `collapsible: false`, Radix's default). React
  Aria and UI Kit always let the open one close. A controlled group can
  refuse an empty `value`. A later addition, with `aria-disabled` on the
  open one's trigger, as the APG says.
- **Unmounting a closed panel's content.** The panel stays in the page while
  closed, hidden, so find in page reaches it and server HTML has it. Lazy
  content is the consumer's, with a selector on `isExpanded`.
- **Looks.** The chevron, the card or sharp shapes, and the height
  animation itself: the design system's, with the tokens in
  [Styling tokens](#styling-tokens).

## Anatomy

Disclosure:

| Part          | Element            | Attributes UniAria owns                                                                                                                                                                                                                                        | Notes                                                                                                                                                                      |
| ------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root          | any; usually `div` | `data-uni="disclosure"`, state attributes                                                                                                                                                                                                                      | The outermost element, around the trigger and the panel. No role.                                                                                                          |
| triggerFrame  | any                | Button's frame: the trigger's state attributes                                                                                                                                                                                                                 | Optional. Around the trigger's heading and its extras (the items spec), so a section's actions sit beside its trigger, outside the heading, as the Accordion pattern asks. |
| trigger       | `button`           | Button's (`type="button"`, `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`); `id` (unless it has one), `aria-expanded`, `aria-controls` = the panel's id; `disabled` while disabled; state attributes                                     | Its text names the panel. Usually inside the consumer's heading.                                                                                                           |
| triggerExtras | any                | Button's extras: the trigger's state attributes                                                                                                                                                                                                                | Optional. Beside the trigger, outside its heading: a menu button for the section's actions (the Accordion pattern's example).                                              |
| panel         | any; usually `div` | `id` (unless it has one), `role` (`panelRole`, `group` by default), `aria-labelledby` = the trigger's id; `hidden` or `hidden="until-found"` while closed; `aria-hidden="true"` from closing until hidden; `--panel-height`, `--panel-width`; state attributes | `createPanel`'s. Render it always: closed, it is hidden, not removed.                                                                                                      |

DisclosureGroup:

| Part | Element            | Attributes UniAria owns                         | Notes                                                                                             |
| ---- | ------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| root | any; usually `div` | `data-uni="disclosure-group"`, state attributes | Optional, around its disclosures. No role: neither the APG nor React Aria gives an accordion one. |

State attributes, on every part of a disclosure: `data-expanded` while
expanded; `data-entering` and `data-exiting` while it opens and closes
(`createPresence`'s phases); `data-disabled` while disabled. On a group's
root: `data-disabled`, `data-multiple` with `allowsMultipleExpanded`.

A part keeps an `id` the consumer gives its element, in every adapter, and
every reference to the part follows it (root AGENTS.md → DOM, lifecycle and
SSR).

## Props

Disclosure:

| Prop       | Type                  | Default   | Bindable | Change event     | Notes                                                                                                                                                                               |
| ---------- | --------------------- | --------- | -------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| isExpanded | `boolean`             | `false`   | yes      | `expandedChange` | Seeded by `defaultExpanded` (attribute `default-expanded`). In a group, read from the group's `value`; a disclosure's own is ignored, and development warns.                        |
| value      | `string \| undefined` | —         | no       | —                | Its key in a group. Without one, the disclosure is on its own (Resolved questions 3).                                                                                               |
| isDisabled | `boolean`             | `false`   | no       | —                | The trigger is natively `disabled`; nothing toggles. The panel stays as it is (Resolved questions 1). Attribute `disabled`.                                                         |
| isFindable | `boolean`             | `true`    | no       | —                | A closed panel is `hidden="until-found"` where the browser has it, so find in page reaches its text and opens it (Resolved questions 2). Attribute `findable="false"` turns it off. |
| panelRole  | `'group' \| 'region'` | `'group'` | no       | —                | React Aria Components' `role` on its panel. `region` makes the panel a landmark: the APG advises it for panels with headings, and against it past about six panels.                 |
| triggerId  | `string \| undefined` | generated | no       | —                | The trigger's `id` where it has none of its own (`idOf`).                                                                                                                           |
| panelId    | `string \| undefined` | generated | no       | —                | The panel's `id` where it has none of its own (`idOf`).                                                                                                                             |

A disclosure in a disabled group is disabled. Button's own props that make
sense on a trigger pass through (`shouldPreventFocusOnPress`); its link mode
doesn't apply.

DisclosureGroup:

| Prop                   | Type                | Default | Bindable | Change event  | Notes                                                                                                                                                                         |
| ---------------------- | ------------------- | ------- | -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value                  | `readonly string[]` | `[]`    | yes      | `valueChange` | The expanded disclosures' `value`s. Values with no disclosure stay in it and show nothing. Seeded by `defaultValue`.                                                          |
| allowsMultipleExpanded | `boolean`           | `false` | no       | —             | React Aria's name. Without it, expanding one collapses the others. Attribute `multiple`.                                                                                      |
| isDisabled             | `boolean`           | `false` | no       | —             | Disables every disclosure in it. Attribute `disabled`.                                                                                                                        |
| isCollapsible          | `boolean`           | `true`  | no       | —             | Whether a press collapses the expanded disclosure in single mode. `false` keeps it expanded ([Keeping one expanded](#keeping-one-expanded)). Attribute `collapsible="false"`. |

Single mode only limits what a press does: a controlled `value` with two
keys shows both expanded, and development warns.

### Keeping one expanded

With `isCollapsible: false` (UI SDK's `collapsible: false`), a group in
single mode keeps its expanded disclosure from collapsing, as the Accordion
pattern allows (Resolved questions 6):

- **The kept disclosure** is one whose `value` the group's value holds,
  while the group isn't `allowsMultipleExpanded`. Its trigger gets
  `aria-disabled="true"`, as the Accordion pattern asks, and stays
  focusable and in the Tab order. A press, Enter or Space on it does
  nothing, and its `collapse()` and an agent's `setOpen(false)` are
  refused, reporting nothing. Like a focusable disabled button, the
  trigger shows no `data-hovered` or `data-pressed`; unlike one, it gets no
  `data-disabled`: the disclosure isn't disabled, its panel is the one
  shown, and its `isDisabled` stays `false`.
- **Another one expanding replaces it.** A press on another trigger, that
  disclosure's `expand()`, or find in page in its panel expands it and
  collapses the kept one, so one stays expanded.
- **Nothing expands one by itself.** A group with none expanded stays so
  until one is pressed; `defaultValue` names the one to start with. A
  controlled `value` the consumer empties collapses the kept one: that is
  the consumer's choice.
- **Single mode only.** With `allowsMultipleExpanded`, `isCollapsible`
  does nothing: each disclosure collapses as usual.

## Events

| Event            | On         | Detail              | When                                                                                                                                                                          |
| ---------------- | ---------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expandedChange` | Disclosure | `boolean`           | The user, find in page or an action expanded or collapsed it. In a group, too, when another disclosure's expanding collapsed it. Never for an `isExpanded` the consumer sets. |
| `valueChange`    | Group      | `readonly string[]` | The user, find in page or an action changed which disclosures are expanded: once per change, with every value.                                                                |

Both carry change details (the change details spec): `trigger` for a press
on the trigger, `browser` for find in page, `action` for an action. A
press that collapses the open disclosure of a single-mode group reports
`valueChange` once on the group, and `expandedChange` on both disclosures.

## Public state

Disclosure:

| Field      | Type                  | Meaning                                       |
| ---------- | --------------------- | --------------------------------------------- |
| isExpanded | `boolean`             |                                               |
| isEntering | `boolean`             | The first two frames after expanding.         |
| isExiting  | `boolean`             | Collapsing, until the panel's animations end. |
| isDisabled | `boolean`             | Its own, or its group's.                      |
| value      | `string \| undefined` |                                               |

DisclosureGroup:

| Field                  | Type                | Meaning |
| ---------------------- | ------------------- | ------- |
| value                  | `readonly string[]` |         |
| allowsMultipleExpanded | `boolean`           |         |
| isDisabled             | `boolean`           |         |

## Actions

Each runs in a batch: `instance.actions`, the React and Vue handles'
`actions`, and the element's methods (`disclosure.expand()`).

| Action       | On         | Effect                                                                                                                                   |
| ------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `expand()`   | Disclosure | Asks to expand it, as a press on its collapsed trigger does. Nothing while disabled or expanded.                                         |
| `collapse()` | Disclosure | Asks to collapse it, as a press on its expanded trigger does. Nothing while disabled or collapsed, or while its group keeps it expanded. |

Controlled, an action only reports the change. A group has no actions: its
`value` is what an "Expand all" button sets, and each disclosure's actions
work inside a group too.

## Keyboard

| Key          | Where   | Behavior                                                                                                                            |
| ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Enter, Space | trigger | Toggle, as a press: Button's, which activates on keyup (Button spec). Nothing while disabled, or while its group keeps it expanded. |
| Tab          | —       | Moves on as usual: to the panel's first focusable element when it is expanded, else past the panel.                                 |

Nothing else is handled.

## ARIA and state attributes per state

| State         | Part    | Attributes                                                                                                                            |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| always        | trigger | `type="button"`, `id`, `aria-controls` = the panel's id                                                                               |
|               | panel   | `id`, `role="group"` (or `region`), `aria-labelledby` = the trigger's id                                                              |
| collapsed     | trigger | `aria-expanded="false"`                                                                                                               |
|               | panel   | `hidden="until-found"` where the browser has it and `isFindable`, else `hidden`; `--panel-height: 0px`                                |
| expanding     | panel   | `--panel-height` and `--panel-width` = its measured size, then `auto` once its animations end; every part + `data-entering`           |
| expanded      | trigger | `aria-expanded="true"`; every part + `data-expanded`                                                                                  |
| collapsing    | panel   | `aria-hidden="true"`; `--panel-height` from its size now to `0px`; every part + `data-exiting`, then hidden                           |
| disabled      | trigger | + `disabled`; every part + `data-disabled`                                                                                            |
| kept expanded | trigger | + `aria-disabled="true"`; no `data-hovered` or `data-pressed`, and no `data-disabled` ([Keeping one expanded](#keeping-one-expanded)) |

## Focus

- Pressing the trigger leaves focus on it, as a button.
- **A panel that collapses with focus inside it** (an action, a controlled
  change, another disclosure of the group expanding from code) gives focus
  to its trigger, so it isn't lost to the page. Neither React Aria nor UI
  Kit does it; a native `<details>` loses it too (Differences).
- Find in page opening a panel moves no focus: the browser scrolls to the
  match.

## Pointer and touch

A press on the trigger toggles: Button's press, so a touch that scrolls
doesn't toggle, and a pointer that leaves before release cancels. Hover is
Button's (`data-hovered`). A trigger its group keeps expanded takes no
press and shows no hover, as a focusable disabled button. Nothing else.

## Find in page

`createPanel`'s, with `isFindable` (Resolved questions 2). A match in a closed
panel opens it, reporting `browser`. In a group, it is a change of the
group's `value`, so in single mode the open disclosure collapses. A
controlled disclosure or group that refuses the change stays closed and
keeps its `hidden="until-found"`. A match in another panel of a group that
keeps its expanded disclosure replaces that one, as a press would. A
disabled disclosure's closed panel is
plain `hidden`: nothing could open it. A match in a nested panel opens every
closed panel around it, innermost first, as the browser asks.

## Agent bridge

UI SDK's names (the agent bridge spec): a disclosure is a `collapsible`,
named by its trigger, with the state `open` and the action `setOpen`, and
`reveals`, so a step can open it to reach what it holds. A group isn't
listed: its disclosures are, and `setOpen` on one goes through the group as
a press would, collapsing the others in single mode. `setOpen(false)` on a
disclosure its group keeps expanded is refused, as a press is.

## Styling tokens

| Token                                                                         | On                                   | Meaning                                                                                                                 |
| ----------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `data-uni="disclosure"`, `data-uni="disclosure-group"`                        | roots                                | The root parts.                                                                                                         |
| `data-element`                                                                | the other parts                      | Which part an element is.                                                                                               |
| `data-expanded`, `data-entering`, `data-exiting`                              | every part of a disclosure           | Expanded; the first two frames after expanding; collapsing until its animations end.                                    |
| `data-disabled`                                                               | every part                           | Disabled, itself or by its group.                                                                                       |
| `data-multiple`                                                               | group root                           | `allowsMultipleExpanded`.                                                                                               |
| `aria-disabled="true"`                                                        | trigger                              | Its group keeps it expanded (`isCollapsible: false`): a default cursor, say. Not `data-disabled`, which means disabled. |
| Button's `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible` | trigger, triggerFrame, triggerExtras | As Button.                                                                                                              |
| `--panel-height`, `--panel-width`                                             | panel                                | `0px` closed, its measured size while it opens or closes, `auto` open: `height: var(--panel-height)` animates.          |
| `isExpanded`, `isEntering`, `isExiting`, `isDisabled`; a group's `value`      | public state (`useBehaviorState`)    | The same, for a framework's own bindings.                                                                               |

A closed findable panel is hidden by `content-visibility: hidden`, which the
browser applies to `hidden="until-found"`, not `display: none`, so it keeps
its own padding and border on screen unless the consumer's CSS sizes it by
`--panel-height` and clips it (`overflow: clip`). The docs and
`@uniaria/styles` do. The size variables are there because CSS can't yet
transition to `height: auto` in every browser (Resolved questions 5).

## Expected spoken output

From the virtual screen reader in Chromium, with the trigger in an `<h3>`:

| Flow                               | Spoken                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Reading a collapsed disclosure     | "heading, Shipping details, level 3", "button, Shipping details, 1 control, not expanded"              |
| Reading an expanded one            | "button, Returns, 1 control, expanded", then "group, Returns" and its content, "end of group, Returns" |
| With `panelRole: 'region'`         | "region, Returns" … "end of region, Returns"                                                           |
| A disabled trigger                 | "button, Billing, 1 control, disabled, not expanded"                                                   |
| A trigger its group keeps expanded | "button, Returns, 1 control, disabled, expanded"                                                       |

The simulator reads a closed panel's content when it is
`hidden="until-found"`, which browsers leave out of the accessibility tree,
so scenarios check a closed panel by its `hidden` attribute rather than by
what is read.

## Deviations from the WAI-ARIA pattern

None. The heading around the trigger is the consumer's markup (Not part of
Disclosure).

## Differences from React Aria and Cube UI Kit

| Where                           | React Aria                               | UI Kit                         | UniAria                                                                                                           |
| ------------------------------- | ---------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| A disabled disclosure           | Keeps its state; the trigger is disabled | Shows closed while disabled    | React Aria's (Resolved questions 1)                                                                               |
| Find in page                    | Always on                                | Off: the closed panel unmounts | On, with `isFindable` to turn it off (Resolved questions 2)                                                       |
| A grouped disclosure's key      | `id`, generated when missing             | `id`, required in a group      | `value`; without one it is on its own (Resolved questions 3)                                                      |
| Keyboard toggle                 | On keydown (`onPressStart`)              | React Aria's                   | Button's press, on keyup, as every UniAria button (Button spec)                                                   |
| Focus in a collapsing panel     | Lost                                     | Lost                           | Moves to the trigger (Focus)                                                                                      |
| Size variables                  | `--disclosure-panel-height`, `-width`    | Its own height transition      | `createPanel`'s `--panel-height`, `--panel-width`                                                                 |
| The closed panel's content      | Mounted, hidden                          | Unmounted after its exit       | Mounted, hidden                                                                                                   |
| A group that keeps one expanded | None: the expanded one always collapses  | None                           | `isCollapsible: false`, UI SDK's `collapsible: false`; the kept trigger is `aria-disabled` (Resolved questions 6) |

## Resolved questions

Decided by @tenphi on 2026-12-07, each as recommended. Question 5 came with
the approval.

1. **A disabled disclosure.** (a) React Aria's: it keeps its state, so an
   expanded one stays expanded and only the trigger is disabled. A consumer
   wanting UI Kit's look passes `isExpanded: false` while disabled. (b) UI
   Kit's: it shows collapsed while disabled, without reporting a change, and
   shows its state again once enabled. Decided: (a): a disabled section
   whose content stays readable is a real case (settings shown read-only),
   and (b) can be built on (a) but not the other way.
2. **Find in page by default.** (a) On, as React Aria: a closed panel is
   `hidden="until-found"` where the browser supports it (Chromium, Firefox
   148; not Safari, where it is plain `hidden`), and a match opens it. Its
   cost is the styling note above. (b) Off by default, as Tabs decided for
   its panels. Decided: (a): a disclosure's content is the page's own
   text, which find should reach, as with `<details>`; Tabs' panels are
   alternatives, a different case.
3. **How a disclosure joins a group.** (a) Only with a `value`: one without
   stays on its own, so a standalone disclosure inside a grouped one's panel
   isn't taken by the outer group. (b) Every disclosure joins the nearest
   group, with a generated key when it has no `value` (React Aria), and one
   that should stay on its own sits in a group of its own. Decided: (a): it
   needs nothing new from owner lookup, and the nested case is common in
   FAQs and settings.
4. **Names.** `isExpanded` and `expandedChange` (React Aria, UI Kit); the
   group's `value` and the disclosure's `value` (Radix, Zag, and UniAria's
   CheckboxGroup and RadioGroup) rather than React Aria's `expandedKeys` and
   `id`, since `id` is the element's id in UniAria and `key` is React's.
   Decided: as written.
5. **Modern CSS for the panel's height.** The owner's rule: "If we can
   simplify implementation by implementing modern widely available CSS
   features, we should do so." Statuses from `web-features` on 2026-12-07:
   - `interpolate-size` and `calc-size()`, which let CSS transition to
     `height: auto`, aren't Baseline (`baseline: false`, Chromium 129 only).
   - `contain-intrinsic-size` is widely available (`high`, since
     2026-03-18), but it only sizes an element whose content is skipped
     (`content-visibility`, which `hidden="until-found"` applies). It
     doesn't make `height: auto` animatable.
   - `hidden="until-found"` isn't Baseline (`false`, no Safari).
     `content-visibility` (`low`, since 2024-09-16), `@starting-style` and
     `transition-behavior` (both `low`, since 2024-08-06) are newly
     available, not widely.
   - `overflow: clip` is widely available (`high`).

   (a) Keep the measured size in `--panel-height` and `--panel-width` for
   transitions (`createPanel`, #118). Take what's widely available where it
   simplifies (`overflow: clip` in the docs and `@uniaria/styles`), and
   nothing newer without detection: `hidden="until-found"` stays detected,
   with plain `hidden` as its fallback; its `content-visibility: hidden` is
   the browser's, and UniAria writes none; the opening phase stays
   `data-entering` rather than `@starting-style`, and the closing phase
   keeps the panel shown until its animations end, so it needs no
   `allow-discrete`. (b) Transition `height: auto` with `interpolate-size`
   and drop the variables. Decided: (a), since (b) isn't Baseline;
   revisit once `interpolate-size` is widely available.

6. **A group that keeps one expanded** (owner, 2026-12-08, #362: catch up
   with UI SDK's `collapsible: false`, which this spec had left out).
   Decided, as UI SDK does unless said:
   - **The name.** `isCollapsible`, `true` by default, attribute
     `collapsible="false"` as Disclosure's `findable="false"`: a predicate
     (root AGENTS.md, Code conventions) on the word UI SDK and Radix use,
     which UniAria's Splitter uses too for a panel that can collapse, and
     the APG's ("does not allow the panel to be collapsed"). A name about
     the group's value, such as "allows none expanded", would say less: the
     group may start with none, and what it guards is the expanded one.
   - **The kept trigger gets `aria-disabled="true"`, not `data-disabled`.**
     The APG asks for `aria-disabled`, which keeps the trigger focusable
     and in the Tab order, so a keyboard user still reaches it and hears
     that it is expanded and can't be pressed. `data-disabled` goes on
     every part of a disclosure and means it is disabled: the open panel
     would style as disabled and `isDisabled` would say so. No state
     attribute of its own either: `aria-disabled` is on the one part it
     concerns and styles read it, and the trigger drops `data-hovered` and
     `data-pressed` as any focusable disabled button does, so hover and
     press styles don't suggest it acts.
   - **Nothing expands one by itself.** Expanding one when none is would be
     a change nobody asked for, reported in `valueChange`, and would fight a
     controlled value. The docs pair it with `defaultValue`.
   - **Single mode only.** With several expanded, there is no one to keep.
   - **Every request is refused alike**: a press, Enter or Space,
     `collapse()` and an agent's `setOpen(false)` all go through the
     group's one request path, which refuses to collapse the kept one, as
     UI SDK's `setOpen` and `closeAll()` do. The group has no actions of
     its own (Actions). A `value` the consumer sets is theirs: emptying it
     collapses.
   - **Not in the group's public state.** Only the consumer's prop
     changes it, so they have it already, and the group's state keeps the
     fields it was approved with.
