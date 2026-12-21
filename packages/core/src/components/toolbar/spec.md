# Toolbar spec

Status: approved by @tenphi on 2026-12-07

## Summary

A toolbar is a row (or a column) of controls that the page shows as one
group: an editor's formatting buttons, a table's bulk actions, a canvas's
tools. Tab stops on it once, and the arrow keys move between its controls.
UniAria's Toolbar is a control with one part, its root, around controls of
any kind: Buttons and ToggleButtons, a Menu's or a Select's trigger, a
NumberField, links and plain `<button>`s.

Toolbar manages focus from its root, over the focusable elements inside it,
as React Aria's `useToolbar` does, and writes nothing on the controls. A
control keeps its own `tabindex`, `disabled` and handlers: Button writes
`tabindex` on its root itself, and two instances writing one attribute
would fight. So the one tab stop comes from where Tab goes, not from
`tabindex="-1"` on the others:

- Tab or Shift+Tab inside the toolbar first moves focus to its last or first
  control, so the browser's Tab leaves the toolbar from its end (React Aria,
  and UniAria's `hasItemControls` in `createRovingFocus`).
- Focus the keyboard brings in from outside moves to the control focused
  last, else to the first enabled control, as the APG says.

React Aria's `useToolbar` is the model, with UI SDK's `toolbar` for what
React Aria lacks (Home and End, wrapping, text fields, a `focus()` action),
and Cube UI Kit for the real-world cases: its `ToggleGroup` is built on React
Aria's `useToggleButtonGroup`, which is `useToolbar` inside, and its
`LayoutToolbar` and `ItemTableToolbar` are `role="toolbar"` rows. Where they
differ, the difference is in
[Differences](#differences-from-react-aria-ui-sdk-and-cube-ui-kit) and the
choice in [Resolved questions](#resolved-questions).

- **WAI-ARIA pattern:** [Toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/)
  (`references/aria-practices/content/patterns/toolbar/`).
- **Builds on:** `focusableWalker` (`dom/focusable.ts`), the modality
  tracker (`dom/modality.ts`), `isRtl` (`dom/locale.ts`), and an inherited
  link (`toolbar`, as Form's `form`) so a toolbar inside another becomes a
  group.
- **Owner:** none. The controls inside are not its items: they are other
  components, or plain markup, and need no link to it.
- **Custom element:** yes, `<uni-toolbar>`, hosting consumer markup.

Not part of Toolbar:

- **Toggle groups and segmented controls.** A row of toggle buttons where one
  or several are pressed (UI Kit's `ToggleGroup`, UI SDK's
  `segmented-control`) needs no component of its own (#320): ToggleButtons
  whose selection the consumer's state holds, or a RadioGroup or
  CheckboxGroup styled as buttons (the Toolbar page, Toggle groups).
- **An overflow menu.** Controls that don't fit going into a "More" menu is
  layout the consumer measures; a Menu holds what moved.
- **A shortcut that focuses the toolbar.** The APG recommends one for an
  editor (Alt+F10). The consumer binds it (`matchesShortcut`) and calls the
  `focus()` action.
- **Separators and groups.** They are the consumer's markup (Anatomy), since
  a toolbar has any number of each and parts are one per name.
- **Looks.** Spacing, dividers and the focus ring are the design system's.

## Anatomy

| Part | Element | Attributes UniAria owns                                                                                           | Notes                                                               |
| ---- | ------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| root | `div`   | `data-uni="toolbar"`, `role="toolbar"` (`"group"` inside another toolbar), `aria-orientation`, `data-orientation` | Names itself from the consumer's `aria-label` or `aria-labelledby`. |

The consumer's markup inside the root, which UniAria writes nothing on:

- **Controls:** any focusable elements. UniAria components keep their own
  parts and markers (a Button inside is `data-uni="button"`).
- **Groups:** `<div role="group" aria-label="Alignment">` around related
  controls, as UI SDK's `group` slot renders. Arrows move through a group's
  controls as through the rest.
- **Separators:** `<div role="separator" aria-orientation="vertical">` in a
  horizontal toolbar, across its direction, as UI SDK's `separator` slot
  renders. Not focusable.

The docs show all three. `checkPattern` (`@uniaria/testing`) gains two
checks with the implementation: a toolbar has a name, and a separator in it
runs across it.

## Props

| Prop            | Type                         | Default        | Bindable | Change event | Notes                                                                                                                            |
| --------------- | ---------------------------- | -------------- | -------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| orientation     | `'horizontal' \| 'vertical'` | `'horizontal'` | no       | —            | Which arrows move between controls. Anything else is `'horizontal'`, as an element's attribute may be any text.                  |
| shouldFocusWrap | `boolean`                    | `true`         | no       | —            | Moving past the last control goes to the first, and back (Resolved questions 2). Attribute `focus-wrap`; `"false"` turns it off. |
| toolbar         | link                         | —              | no       | —            | The toolbar around this one, found on its own (an inherited link). `null` says there is none, so this one stays a toolbar.       |

The label is the consumer's `aria-label` or `aria-labelledby` on the root:
UniAria writes neither.

## Events

None. A toolbar holds no value; its controls report their own.

## Public state

| Field       | Type                         | Meaning                                                                             |
| ----------- | ---------------------------- | ----------------------------------------------------------------------------------- |
| orientation | `'horizontal' \| 'vertical'` | The orientation in effect.                                                          |
| isNested    | `boolean`                    | Inside another toolbar: the root is a `group` and leaves its keys to the outer one. |

## Actions

| Action    | What it does                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `focus()` | Moves focus to the control focused last, else the first enabled control, as Tab does. The APG's shortcut from an editor to its toolbar calls it (UI SDK's `createToolbarController().focus`; Resolved questions 4). |

## Keyboard

The toolbar's keys run on its root, in the bubble phase, after the control's
own handlers. It leaves alone a key the control prevented (a Slider's
arrows, a Menu trigger's Down opening it), a key from inside an overlay
opened in the toolbar (a Menu's or a Select's panel, which sits inside the
toolbar's markup but is the overlay's), and a key an IME composition owns.
A nested toolbar's root handles no key: the outer one does.

| Key                   | Where   | Behavior                                                                                                                                                                                    |
| --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Right (Left in RTL)   | control | Horizontal: focus moves to the next control; from the last, to the first with `shouldFocusWrap`.                                                                                            |
| Left (Right in RTL)   | control | Horizontal: focus moves to the previous control; from the first, to the last with `shouldFocusWrap`.                                                                                        |
| Down / Up             | control | Vertical: next and previous, as Right and Left above. Horizontal: left to the control (a Menu trigger opens, a NumberField steps), as the APG allows.                                       |
| Left / Right          | control | Vertical: left to the control (a Slider's thumb).                                                                                                                                           |
| Home / End            | control | Focus moves to the first or last control (UI SDK; optional in the APG).                                                                                                                     |
| Tab / Shift+Tab       | control | Focus leaves the toolbar: it moves to the last (first) control, then the browser's Tab goes on from there. Not prevented, so a focus scope around the toolbar (a dialog) still contains it. |
| Shift or Ctrl + arrow | control | Moves as the plain arrow, as `createRovingFocus` does (`navigationIntentOf`). Combinations the page keeps (Alt+Left off Apple devices, Command+arrow on a Mac) move nothing.                |

**Text fields** (`input` with a caret, `textarea`) keep the keys that move
their caret, as UI SDK's toolbar does (`fieldKeepsKey`):

- Left and Right move the caret, and move focus on only from the end they
  point at with nothing selected. The next text field gets its caret at the
  end the move came from, so pressing the same arrow again moves on.
- Home and End always move the caret.
- Up and Down stay with a `textarea` and a number input.

The APG says to avoid such controls, or put one last; this lets a search
field sit anywhere (Resolved questions 6).

Moving focus scrolls the control into view inside a toolbar that scrolls
(`block: 'nearest', inline: 'nearest'`), after focusing it without the
browser's scroll, as `createRovingFocus` does.

## Which controls the arrows reach

The arrows walk the elements Tab would reach inside the root, in document
order (`focusableWalker` with `isTabbable`), skipping elements inside an
overlay that sits in the toolbar's markup (a Menu's panel, a Select's list,
a Popover), open or not. So:

- a natively disabled control is skipped, since it can't take focus;
- a composite inside (a RadioGroup, a Listbox) counts once, at its own tab
  stop, and moves between its items with its own arrows;
- a composite whose arrows run the toolbar's way (a horizontal RadioGroup
  in a horizontal toolbar) keeps them, so the arrows don't leave it. The
  APG says to avoid such a control, or put it last.

A control disabled with `aria-disabled="true"` (Button's
`isFocusableWhenDisabled`) stays in the arrow order, as the APG suggests for
toolbars, so a screen reader finds it. Until Button and ToggleButton keep a
disabled root focusable inside a toolbar by default, in a later change, the
consumer sets `isFocusableWhenDisabled` on each (Resolved questions 3).

## ARIA and state attributes per state

| State            | Part | Attributes                                                                         |
| ---------------- | ---- | ---------------------------------------------------------------------------------- |
| horizontal       | root | `role="toolbar"`, `aria-orientation="horizontal"`, `data-orientation="horizontal"` |
| vertical         | root | `role="toolbar"`, `aria-orientation="vertical"`, `data-orientation="vertical"`     |
| inside a toolbar | root | `role="group"`, `aria-orientation` and `data-orientation` as above                 |

`aria-orientation` is written in both orientations, as React Aria and UI SDK
do, though `horizontal` is the toolbar's default. The root gets no
`tabindex`: it never takes focus itself.

## Focus

- **Entering.** Focus that comes in from outside by keyboard moves to the
  control focused last, if it can still take focus, else to the first
  control not `aria-disabled`, else to the first control. Focus from a
  pointer, a script or a screen reader's virtual cursor stays where it
  landed (React Aria checks for the keyboard the same way). Shift+Tab into a
  toolbar never visited lands on its first enabled control, as the APG says,
  where React Aria leaves it on the last. A Tab inside a frame (an
  `<iframe>` next to the toolbar) or in the browser's own controls fires its
  `keydown` where the page never sees it, so focus the window gets back
  with no input on the page counts as the keyboard's (#439). A screen
  reader moving out of a frame counts too, since nothing tells the two
  apart.
- **Remembering.** The control focused last is the one focus left the
  toolbar from, by any means: a pointer press on a control counts.
- **Leaving.** Tab and Shift+Tab, as in Keyboard.
- **A control that leaves.** When the focused control leaves the page or
  stops taking focus (a "Delete" button gone after use), focus moves to the
  control after it, else the one before, instead of falling to the page, as
  `createRovingFocus` does for its items. React Aria's toolbar lets it fall.
- **`focus()`.** As entering by keyboard.

## Pointer and touch

Nothing of the toolbar's own. A press on a control acts on the control; it
takes focus if the control does (UniAria's Button sets `tabindex` so Safari
focuses it on click) and becomes the control focused last.

## Agent bridge

Kind `toolbar`, listed as Dialog is: `buttons` (the shown buttons inside,
UniAria's included, each also its own entry) and the action `press`, which
clicks one by its text (agent bridge spec, Running a step). It keeps UI SDK's
agent, which lists a toolbar's buttons for the same reason
(`ui-sdk:page/agent/agent.ts:1075`). A nested toolbar is listed as a toolbar
too, with its buttons.

## Styling tokens

| Token                                  | On                        | Meaning                                      |
| -------------------------------------- | ------------------------- | -------------------------------------------- |
| `data-orientation`                     | root                      | `horizontal` or `vertical`                   |
| `[role="group"]`                       | root                      | Inside another toolbar                       |
| `[role="separator"][aria-orientation]` | the consumer's separators | Which way the line runs, set by the consumer |

The focus ring is each control's own (`data-focus-visible` on UniAria's
components, `:focus-visible` on plain ones). UniAria writes no styles.

## Expected spoken output

- Tab into a toolbar labelled "Text formatting" whose first control is a
  ToggleButton "Bold": the toolbar's role, name and orientation, then the
  button ("toolbar, Text formatting, orientated horizontally", then
  "button, Bold, not pressed" in the virtual screen reader's words).
- Right: the next control only ("button, Italic, not pressed"): the toolbar
  isn't announced again.
- Tab out and back in: the control focused last.
- A disabled Button with `isFocusableWhenDisabled`: "button, Cut, disabled".
- A nested toolbar labelled "Alignment": "group, Alignment" as focus enters
  its first control.

## Deviations from the WAI-ARIA pattern

None. The APG leaves wrapping, Home and End, the second pair of arrows,
returning to the control focused last and focusable disabled controls to
the implementation; the choices are above.

## Differences from React Aria, UI SDK and Cube UI Kit

| Behavior                           | React Aria (`useToolbar`)                      | UI SDK (`toolbar`)                                                  | UniAria                                                                                          |
| ---------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| How the tab stop works             | Focus manager; Tab jumps to an end             | Roving `tabindex` on its own slots (`button`, `input`, `link`)      | React Aria's: controls are other components that own `tabindex` (Resolved questions 1)           |
| Home and End                       | No                                             | Yes                                                                 | Yes                                                                                              |
| Wrapping                           | No                                             | Yes (`loop`, default `true`)                                        | Yes (`shouldFocusWrap`, default `true`; Resolved questions 2)                                    |
| Arrow keys run                     | In the capture phase, then `stopPropagation()` | On the root, after the item's handlers                              | On the root, bubble phase; a prevented key stays the control's. UniAria never stops propagation. |
| Text fields                        | Arrows move focus out of them                  | Keep the caret's arrows; leave from the end                         | UI SDK's (Resolved questions 6)                                                                  |
| Shift+Tab into a new toolbar       | Last control                                   | First enabled item (its tab stop)                                   | First enabled control, as the APG                                                                |
| Return to the control focused last | Keyboard only                                  | Always (its `tabindex`)                                             | Keyboard only, as React Aria                                                                     |
| Disabled controls                  | Not focusable (Button's `disabled`)            | Focusable with `aria-disabled` by default (`focusableWhenDisabled`) | The control's choice for now; Button's default follows (Resolved questions 3)                    |
| Disabling the whole toolbar        | No                                             | `disabled` option, and a disabled `<fieldset>`                      | Not yet (Resolved questions 5)                                                                   |
| Toolbar inside a toolbar           | `role="group"`, keys left to the outer         | —                                                                   | React Aria's, through the inherited `toolbar` link                                               |
| Focused control removed            | Falls to the page                              | Roving focus moves on                                               | Moves to the next control, else the previous                                                     |
| Focus from outside                 | —                                              | `createToolbarController().focus()`                                 | `focus()` action (Resolved questions 4)                                                          |
| Overlay panels inside its markup   | Portalled, so outside                          | —                                                                   | Skipped, and their keys ignored                                                                  |
| Separators, groups                 | Consumer markup                                | `separator` and `group` slots                                       | Consumer markup                                                                                  |

Cube UI Kit's `ToggleGroup` gets React Aria's behavior through
`useToggleButtonGroup`; its `LayoutToolbar` and `ItemTableToolbar` set
`role="toolbar"` with no keyboard handling, which this replaces.

## Changes outside this spec

- **Root AGENTS.md:** Toolbar joins the components with actions (`focus`).
- **Agent bridge spec:** a `toolbar` row in the Components table.
- **`checkPattern`:** a toolbar has a name, and a separator in it runs
  across it (Anatomy).

## Resolved questions

Decided by @tenphi on 2026-12-07, each as proposed.

1. **Focus manager, not roving `tabindex`.** UniAria's controls write their
   own `tabindex` (Button always does), so the toolbar can't set `-1` on the
   others without two instances fighting over one attribute. The React Aria
   model works with any control and writes nothing on them. The cost: every
   control is still a Tab stop for a script that walks `tabindex`, and
   server HTML has no single stop until the toolbar runs. Decided: the
   focus manager.
2. **Wrap by default?** The APG example and UI SDK wrap, as UniAria's Tabs
   do; React Aria and UI Kit don't, as UniAria's Listbox doesn't. Decided:
   `shouldFocusWrap`, default `true`, since a toolbar is a short row like a
   tab list.
3. **Disabled Buttons focusable inside a toolbar.** The APG's example keeps
   Cut, Copy and Paste focusable with `aria-disabled`, and UI SDK does so by
   default. Decided, in a later change: Button and ToggleButton read the
   `toolbar` link and default `isFocusableWhenDisabled` to `true` inside a
   toolbar. Until then the consumer sets it on each Button.
4. **A `focus()` action.** It would be Toolbar's only action, and the root
   AGENTS.md lists which components have actions. Decided: yes, for the
   APG's editor shortcut; the root AGENTS.md lists it with the
   implementation (Changes outside this spec).
5. **`isDisabled` on the toolbar.** UI SDK disables every item, and follows
   a disabled `<fieldset>`. In UniAria each control would read it through
   the `toolbar` link. Decided: later, with question 3's link reads.
   Changed on 2026-12-08 (owner, #362): a disabled `<fieldset>` around the
   toolbar disables its Buttons and ToggleButtons, each following the set
   on its own (Field spec, A disabled fieldset, step 2); `isDisabled` on
   the toolbar is still later.
6. **Text fields leave from the end.** UI SDK's rule lets a search field sit
   anywhere in a toolbar; the APG says to put such a control last, and
   `createRovingFocus` keeps every arrow in a text field. Decided: UI SDK's
   rule in the toolbar only.
7. **Nested toolbars as groups.** React Aria demotes an inner toolbar to
   `role="group"`, and its `ToggleButtonGroup` relies on it inside a
   toolbar. Decided: the inherited `toolbar` link, so React and Vue know on
   the first render and server HTML is right.
