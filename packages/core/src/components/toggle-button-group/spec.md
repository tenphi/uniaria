# ToggleButtonGroup spec

Status: draft

## Summary

A toggle button group is a row (or a column) of toggle buttons that holds
one value: a text-alignment picker where one button or none is on, a view
switcher, or Bold, Italic and Underline where any number are on. Tab stops
on it once, and the arrow keys move between its buttons. Two definitions,
as RadioGroup and Radio:

- **ToggleButtonGroup** (`toggleButtonGroup`, named
  `toggle-button-group`) holds the value, the selection mode, the group's
  states, and the keys between its buttons. It composes Toolbar on its root
  for the keys and Field for its label, description, error and form value.
- **ToggleButton** (`toggleButton`, `../toggle-button/`) is one button. With
  a `value`, it finds the group around it through an inherited link, as a
  field finds its Form, and takes from it its selected state, its role and
  the group's modes (ToggleButton in a group).

The selection mode sets the roles, as in React Aria and Cube UI Kit:

- `single`: one button or none is on. The root is a `radiogroup` and each
  button a `radio` with `aria-checked`. Pressing the button that is on turns
  it off.
- `multiple`: any number are on. The root is a `toolbar` and each button a
  toggle button with `aria-pressed`.

React Aria's `useToggleButtonGroup` and `useToggleButtonGroupItem` (with
`useToggleGroupState`) are the model. Cube UI Kit's toggle group is built on
them and shows the real-world cases: a field with a label and an error, read
only, focusable disabled buttons with a tooltip. UI SDK's `toggleGroup` adds
what both lack. Where they differ, the difference is in
[Differences](#differences-from-react-aria-ui-sdk-and-cube-ui-kit) and the
choice in [Open questions](#open-questions).

- **WAI-ARIA pattern:** [Toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/)
  for `multiple`, and [Radio Group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/),
  its "radio group contained in a toolbar" keys, for `single`
  (`references/aria-practices/content/patterns/toolbar/`, `.../radio/`). The
  APG's Simple Editor Toolbar example has both: Bold, Italic and Underline
  are toggle buttons, and the alignment buttons "styled like toggle buttons"
  are radios, since pressing one turns another off.
- **Builds on:** Toolbar (`ctx.use`), so the focus manager, the arrows,
  Home and End, wrapping, Tab leaving from the ends, focus recovery, and
  becoming a group inside another toolbar (the inherited `toolbar` link) are
  Toolbar's; Field through `labelControl` and its `bindValue`, as RadioGroup
  and CheckboxGroup compose it; `createFocusWithin`, `onFormReset` and
  `changeOf` from `dom/`; ToggleButton for the buttons.
- **Owner:** none in the `ctx.owner()` sense. The group provides a new
  inherited link key, `toggleButtonGroupLink` (prop and attribute `group`),
  which its ToggleButtons read (Open questions 3). On elements, a button
  outside the group's markup names it with `group` (the group's id), as
  `<uni-radio group="plan">`.
- **Custom elements:** yes, `<uni-toggle-button-group>` hosting consumer
  markup, with `<uni-toggle-button>` elements inside.

Not part of ToggleButtonGroup:

- **Exactly one, always, with arrows that select.** That is the APG's radio
  group outside a toolbar: RadioGroup, with radios styled as buttons. UI
  SDK's segmented control is the same radio group with an indicator.
- **A row of actions** that holds no value: Toolbar around Buttons.
- **Items as data.** The buttons are ToggleButton instances, as RadioGroup's
  radios are Radio instances: a group is short, and each button keeps its
  own label, description, tooltip, frame and extras. A long list of options
  is a Listbox.
- **A sliding selection indicator** (UI SDK's segmented control, Zag). As
  Tabs decided (its Resolved questions 6): the selected button's own look,
  `data-selected`, for now.
- **The mixed state** (`aria-pressed="mixed"`), as ToggleButton.
- **Actions.** As RadioGroup and CheckboxGroup, the value is the bindable,
  and the composed Toolbar's `focus()` stays internal.
- **Looks.** The joined row, sizes, the raised selected button, the focus
  ring: the design system's, on the tokens below.

## Anatomy

ToggleButtonGroup:

| Part        | Element                                                   | Attributes UniAria owns                                                                                                                                                                                                                                             | Notes                                                                                                                                                                                                 |
| ----------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root        | any; usually `div`                                        | `data-uni="toggle-button-group"`, `role` (ARIA), `aria-orientation`, `aria-disabled`; as Field's control: `id` (unless it has one), `aria-labelledby`, `aria-describedby`; in `single` mode also `aria-invalid`, `aria-required`, `aria-readonly`; state attributes | The outermost element: holds the label, the buttons, the description and the error. Names itself from the label part, `labelledBy`, or the consumer's `aria-label`. Never takes focus: no `tabindex`. |
| label       | `span` by default; any element through `labelElementType` | as Field's: `id` (unless it has one), state attributes                                                                                                                                                                                                              | Optional. No `for`: a group can't be labelled natively.                                                                                                                                               |
| description | any                                                       | as Field's                                                                                                                                                                                                                                                          | Optional.                                                                                                                                                                                             |
| error       | any                                                       | as Field's                                                                                                                                                                                                                                                          | Optional. Announced by Field when it appears; joins each button's `aria-describedby` while shown.                                                                                                     |
| errorText   | any                                                       | as Field's (element-owned: the first error a form found)                                                                                                                                                                                                            | Optional, inside the error.                                                                                                                                                                           |

The root's role:

| Mode       | Alone        | Inside a toolbar (the `toolbar` link) |
| ---------- | ------------ | ------------------------------------- |
| `single`   | `radiogroup` | `radiogroup`                          |
| `multiple` | `toolbar`    | `group`, without `aria-orientation`   |

A ToggleButton in the group keeps its own parts and markers
(`data-uni="toggle-button"`). Its root changes with the group's mode (ToggleButton in a group).

State attributes on every part of the group: `data-orientation`,
`data-disabled`, `data-readonly`, `data-invalid`, `data-required`,
`data-focus-within` and `data-focus-visible` (focus within came by
keyboard), as RadioGroup's.

A part keeps an `id` the consumer gives its element, and every reference to
it follows (root AGENTS.md → DOM, lifecycle and SSR).

## Props

ToggleButtonGroup:

| Prop                 | Type                         | Default        | Bindable | Change event  | Notes                                                                                                                                                                            |
| -------------------- | ---------------------------- | -------------- | -------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| value                | `readonly string[]`          | `[]`           | yes      | `valueChange` | The `value` of each button that is on, at most one in `single` mode (Open questions 5). `null` selects nothing. Keys with no button stay in it. Attribute `default-value`, JSON. |
| selectionMode        | `'single' \| 'multiple'`     | `'single'`     | no       | —             | Listbox's name and values. Sets the roles (Anatomy). Attribute `selection-mode`.                                                                                                 |
| allowsEmptySelection | `boolean`                    | `true`         | no       | —             | `false`: a press can't turn off the last button that is on, in either mode (Open questions 6). Attribute `allows-empty-selection`; `"false"` turns it off.                       |
| orientation          | `'horizontal' \| 'vertical'` | `'horizontal'` | no       | —             | Toolbar's: which arrows move, `aria-orientation` and `data-orientation`.                                                                                                         |
| shouldFocusWrap      | `boolean`                    | `true`         | no       | —             | Toolbar's: moving past the last button goes to the first, and back. Attribute `focus-wrap`.                                                                                      |
| isDisabled           | `boolean`                    | `false`        | no       | —             | Disables every button natively; `aria-disabled="true"` on the root (Open questions 8).                                                                                           |
| isReadOnly           | `boolean`                    | `false`        | no       | —             | Buttons stay focusable, and no press changes the value. `aria-readonly="true"` on a `radiogroup`. Attribute `readonly`.                                                          |
| isRequired           | `boolean`                    | `false`        | no       | —             | Field's. `aria-required="true"` on a `radiogroup`; a `toolbar` takes none (Required and invalid).                                                                                |
| isInvalid            | `boolean`                    | `false`        | no       | —             | Field's: shows and announces the error. `aria-invalid="true"` on a `radiogroup`.                                                                                                 |
| toolbar              | link                         | —              | no       | —             | Toolbar's: the toolbar around this group, found on its own (an inherited link), which makes it a group and takes its keys. `null` says there is none.                            |
| form                 | link                         | —              | no       | —             | Field's: the Form the value belongs to, found on its own.                                                                                                                        |
| name, validate, …    |                              |                |          |               | Field's, as on every field (`name`, `validate`, `validationTrigger`, `validationDelay`, `validationMessages`, `dependsOn`, `isEqual`, `shouldPreserve`).                         |
| labelElementType     | `string`                     | `'span'`       | no       | —             | Field's. The element reads the label's tag.                                                                                                                                      |
| labelledBy           | `string \| undefined`        | —              | no       | —             | Field's.                                                                                                                                                                         |
| describedBy          | `string \| undefined`        | —              | no       | —             | Field's.                                                                                                                                                                         |

ToggleButton gains two props (ToggleButton in a group):

| Prop  | Type                  | Default | Notes                                                                                                                                           |
| ----- | --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| value | `string \| undefined` | —       | Its key in its group's value. Only a ToggleButton with a `value` joins a group, as only a Disclosure with a `value` joins a DisclosureGroup.    |
| group | link                  | —       | The group, found on its own (an inherited link). React and Vue take the instance or its handle; elements an id. `null` keeps it out of a group. |

Development warns when the group has no name (no label part, no
`labelledBy`, no `aria-label` or `aria-labelledby` from the consumer), when
a ToggleButton inside a group has no `value`, and when `single` mode is
given more than one key (the first counts).

## Events

| Definition              | Event            | Detail              | When                                                                                                                                                       |
| ----------------------- | ---------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ToggleButtonGroup       | `valueChange`    | `readonly string[]` | A button was pressed, a form reset requests the default, or an agent set it. Never for a value the consumer sets, and never while read-only. With details. |
| ToggleButtonGroup       | `focusChange`    | `boolean`           | Focus entered or left the group, for a form that validates on blur.                                                                                        |
| ToggleButton in a group | `selectedChange` | `boolean`           | Its own press changed it, after the group's `valueChange`, with the same details (Open questions 4). A button turned off by another's press reports none.  |
| ToggleButton in a group | `press`, …       | Button's            | As alone. A read-only group's buttons still report their presses: nothing is disabled.                                                                     |

`valueChange` reports the reasons `press`, `reset` and `action` (change
details spec). Arrow keys move focus only, so `navigation` never comes.

## Public state

ToggleButtonGroup:

| Field          | Type                         | Meaning                               |
| -------------- | ---------------------------- | ------------------------------------- |
| value          | `readonly string[]`          | The keys that are on.                 |
| selectionMode  | `'single' \| 'multiple'`     |                                       |
| orientation    | `'horizontal' \| 'vertical'` | Toolbar's: the orientation in effect. |
| isDisabled     | `boolean`                    |                                       |
| isReadOnly     | `boolean`                    |                                       |
| isRequired     | `boolean`                    |                                       |
| isInvalid      | `boolean`                    |                                       |
| isErrorShown   | `boolean`                    | Field's.                              |
| isFocusWithin  | `boolean`                    | Focus is on a button of the group.    |
| isFocusVisible | `boolean`                    | That focus came from the keyboard.    |

A ToggleButton's `isSelected` reads the group's value for its `value`, so
`useBehaviorState(bold, (s) => s.isSelected)` works in a group too, and its
`isDisabled` is its own or the group's.

## Selection

- **`single` mode.** A press on a button that is off turns it on and the
  one that was on off: `value` becomes `[key]`. A press on the button that
  is on turns it off: `[]`, unless `allowsEmptySelection` is `false`.
- **`multiple` mode.** A press toggles its button. A key turned on goes
  last, as in CheckboxGroup and React Aria. With `allowsEmptySelection`
  `false`, the last button that is on stays on.
- **Arrows never select,** in either mode: they move focus, and Space or
  Enter presses (Keyboard). This is the APG's rule for radios in a
  toolbar, and React Aria's and UI Kit's in both modes.
- **Read-only.** Presses and keys change nothing; focus moves as usual.
- **Disabled.** A disabled button never changes by its own press. In
  `single` mode a disabled button that is on turns off when another is
  pressed, since the change is the group's.
- **Controlled.** As every bindable: a press requests the change, and the
  buttons show the consumer's value once props change. Setting `value`
  never reports `valueChange`.
- **Values with no button** stay in `value`, as RadioGroup keeps them. A
  button that leaves takes nothing out.
- **In a Form,** Field binds the value by `name`. The form holds one key or
  `null` in `single` mode and the list in `multiple` mode, as Select's
  (`toForm`). A required group is empty with no key; the empty message is
  the browser's for a radio group in `single` mode and for a list in
  `multiple` mode (Field's `kind`: `radio`, `select`).
- **Submitting a native `<form>`.** No button submits: they are always
  `type="button"`. With a `name`, outside a Form, the group adds one entry
  per key under that name to its form's data (the `formdata` event,
  Baseline widely available), as a `<select multiple>` submits, unless it
  is disabled. Inside a Form, the Form posts the value, as it posts any
  value with no native control, and the group adds nothing.
- **Form reset.** As CheckboxGroup, on a reset of the form around the root:
  the group goes back to `defaultValue`, and a controlled one asks for it,
  or without one for the value it mounted with.

## Required and invalid

As RadioGroup in `single` mode: `aria-required`, `aria-invalid` and
`aria-readonly` go on the `radiogroup`, where ARIA allows them. A `toolbar`
and a toggle button take none of them, so in `multiple` mode they are left
off, as CheckboxGroup leaves them off its `group`. In both modes the error,
while shown, joins every button's `aria-describedby`, so a screen reader
hears it from any button, and Field announces it when it appears. Nothing
announces read-only in `multiple` mode; `data-readonly` shows it.

## ToggleButton in a group

A ToggleButton with a `value` and a group, found through `group`:

- **Selected state.** Its `isSelected` bindable is bound to the group
  (`Bindable.bind`), as a field's value is bound to its Form: it reads
  whether the group's value holds its `value`, and a press writes the
  group, which reports `valueChange`; then the button reports
  `selectedChange`. Its own `isSelected` and `defaultSelected` are ignored,
  and development warns when they are given (Open questions 4).
- **Role.** `multiple`: as alone, `aria-pressed`. `single`: `role="radio"`
  and `aria-checked`, and no `aria-pressed`, which a radio doesn't take.
  `data-selected` is on in both, so one style covers both.
- **Disabled.** The group's `isDisabled` disables it natively. Its own
  `isDisabled`, in an enabled group, keeps it focusable with
  `aria-disabled="true"` (Button's `isFocusableWhenDisabled`, which the
  group turns on), so the arrows reach it and a screen reader hears it and
  its tooltip (Open questions 8).
- **Read-only and invalid.** `data-readonly` and `data-invalid` from the
  group, on every part of the button; the group's error in its
  `aria-describedby` while shown.
- **Tab order.** Its `tabindex` stays Button's. The group's Toolbar makes
  the group one Tab stop (Focus).
- **Agent.** Listed as now, `toggle` with `setPressed`, which runs through
  the group (Agent bridge).

A ToggleButton without a `value` stays on its own, even inside a group, as
a Disclosure without a `value` does. A button outside the group's root,
linked with `group`, joins its value, but the arrows and the one Tab stop
cover only the buttons inside the root, as Toolbar's do.

## Keyboard

Toolbar's keys, on the root, in the bubble phase, after the button's own
(Toolbar spec, Keyboard). Inside another toolbar the root handles no key:
the outer toolbar moves through the group's buttons as through its other
controls.

| Key                 | Where  | Behavior                                                                                                           |
| ------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| Right (Left in RTL) | button | Horizontal: focus moves to the next button, wrapping with `shouldFocusWrap`. Nothing is selected.                  |
| Left (Right in RTL) | button | Horizontal: focus moves to the previous button, wrapping.                                                          |
| Down / Up           | button | Vertical: next and previous. Horizontal: left to the button, which does nothing with them.                         |
| Home / End          | button | Focus moves to the first or last button.                                                                           |
| Space, Enter        | button | Button's press, on keyup: toggles the focused button (Selection). Nothing while read-only or on a disabled button. |
| Tab / Shift+Tab     | button | Focus leaves the group: Toolbar moves it to the last (first) button, and the browser's Tab goes on from there.     |
| Shift or Ctrl+arrow | button | Moves as the plain arrow (Toolbar's `navigationIntentOf`); combinations the page keeps move nothing.               |

A disabled button that keeps focus (`aria-disabled`) stays in the arrow
order; a natively disabled one (a disabled group) is skipped, as Toolbar
skips any.

## ARIA and state attributes per state

| State                        | Part             | Attributes                                                                                                                            |
| ---------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `single`                     | root             | `role="radiogroup"`, `aria-orientation`, `data-orientation`; Field's `id`, `aria-labelledby`, `aria-describedby`                      |
|                              | each button      | `role="radio"`, `aria-checked="true"` or `"false"`; `data-selected` while on                                                          |
| `multiple`                   | root             | `role="toolbar"`, `aria-orientation`, `data-orientation`; Field's `id`, `aria-labelledby`, `aria-describedby`                         |
|                              | each button      | `aria-pressed="true"` or `"false"`; `data-selected` while on                                                                          |
| `multiple`, inside a toolbar | root             | `role="group"`, `data-orientation`; no `aria-orientation`, which ARIA doesn't allow on a group                                        |
| disabled                     | root             | + `aria-disabled="true"`; every group part + `data-disabled`                                                                          |
|                              | each button      | + `disabled` (Button's); every button part + `data-disabled`                                                                          |
| a disabled button            | that button      | + `aria-disabled="true"`, `data-disabled`; still focusable                                                                            |
| read-only                    | root             | + `aria-readonly="true"` in `single` mode; every group part and button part + `data-readonly`                                         |
| required                     | root             | + `aria-required="true"` in `single` mode; every group part + `data-required`                                                         |
| invalid                      | root             | + `aria-invalid="true"` in `single` mode; every group part and button part + `data-invalid`                                           |
|                              | each button      | `aria-describedby` gains the error's id while it is shown                                                                             |
| focus in the group           | every group part | + `data-focus-within`, + `data-focus-visible` after keyboard focus; the focused button: Button's `data-focused`, `data-focus-visible` |

`aria-orientation` is written in both orientations, as Toolbar writes it:
here only the orientation's arrows move, so it tells a screen reader which
ones. RadioGroup writes it only when given, since all four arrows move a
radio group (its Resolved questions 7).

## Focus

Toolbar's focus manager (Toolbar spec, Focus), with one addition:

- **Entering.** Focus the keyboard brings in from outside moves to the
  button focused last, if it can still take focus; before that, to the
  first button that is on and not disabled (UI SDK, and the APG's radio
  group, where Tab lands on the checked radio); else Toolbar's rule, the
  first button not `aria-disabled`. Shift+Tab enters the same way. A
  pointer's, a script's or a screen reader's focus stays where it lands.
  Toolbar gains this as a way for a composer to name where Tab first enters
  (Changes outside this spec; Open questions 2).
- **Remembering, leaving, a button that leaves.** Toolbar's: the button
  focus left from; Tab and Shift+Tab leave from the ends; when the focused
  button leaves or stops taking focus, focus moves to the next button,
  else the previous one.
- **Pressing** never moves focus elsewhere, as ToggleButton. A pointer
  press focuses the pressed button, as Button does, so Tab's next entry
  remembers it.
- **Inside a toolbar,** the outer toolbar's rules apply: the group is no
  Tab stop of its own.

## Pointer and touch

Button's press, for every button: mouse, pen, touch and a screen reader's
virtual click each toggle once (ToggleButton spec). A cancelled press, a
press released outside the button, and any press on a disabled button or in
a read-only group change nothing. Hover is Button's (`data-hovered`), none
while disabled.

## Agent bridge

| Kind     | State                                      | Actions              | Items       |
| -------- | ------------------------------------------ | -------------------- | ----------- |
| `toggle` | `value` (a list in both modes), `multiple` | `setValue` (`items`) | its buttons |

- One entry for the group, with UI SDK's kind for a toggle group
  (`ui-sdk:components/toggle/toggle-group.ts:406` names it `toggle`), its
  list value, as UI SDK reports it in both modes, and its buttons as items
  by `value` and label (`memberItems`). A closed list (`isClosed`).
- Each button in the group is also listed on its own, as now: `toggle`,
  `pressed`, `setPressed`, which runs through the group. So a step can name
  "Bold" or set "Format", as with a CheckboxGroup and its checkboxes (agent
  bridge spec, Resolved questions 3).
- `setValue` runs through the function a press calls, so `valueChange`,
  the form and each button's state follow as for a person. In `single` mode
  it takes at most one key. With `allowsEmptySelection` `false`, emptying a
  group that holds a key is refused, as UI SDK's agent refuses it ("keeps
  one toggle pressed").

The group's members are ToggleButtons linked through
`toggleButtonGroupLink`, not owned through `ctx.owner()`, so the bridge's
`membersOf` counts instances linked by a key the entry provides (Changes
outside this spec; Open questions 9).

## Styling tokens

| Token                                                                | On                  | Meaning                                           |
| -------------------------------------------------------------------- | ------------------- | ------------------------------------------------- |
| `[role="radiogroup"]`, `[role="toolbar"]`, `[role="group"]`          | root                | The mode, and whether the group sits in a toolbar |
| `data-orientation`                                                   | every group part    | `horizontal` or `vertical`                        |
| `data-disabled`, `data-readonly`, `data-invalid`, `data-required`    | every group part    | The group's states                                |
| `data-focus-within`, `data-focus-visible`                            | every group part    | Focus is in the group; it came by keyboard        |
| `data-selected`                                                      | each button's parts | The button is on, in both modes                   |
| `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible` | each button's parts | Button's                                          |
| `data-disabled`, `data-readonly`, `data-invalid`                     | each button's parts | Its own or the group's                            |

A read-only button still shows `data-pressed` while a pointer is down; a
look that hides it reads `[data-pressed]:not([data-readonly])`. UniAria
writes no styles.

## Expected spoken output

Probed with `@guidepup/virtual-screen-reader` in Chromium, on the markup the
group writes: a group labelled "Align" with Left, Center and Right, and one
labelled "Format" with Bold, Italic and Underline.

| State                                              | Spoken phrase                                                                                            |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `single`, the group                                | `radiogroup, Align, orientated horizontally`                                                             |
| `single`, a button that is off                     | `radio, Left, not checked, position 1, set size 3`                                                       |
| `single`, the button that is on                    | `radio, Center, checked, position 2, set size 3`                                                         |
| `single`, a disabled button, reached by the arrows | `radio, Right, not checked, disabled, position 3, set size 3`                                            |
| `single`, required, invalid and read-only          | `radiogroup, Align, Pick an alignment, invalid, orientated horizontally, read only, required`            |
| `single`, a button while the error shows           | `radio, Center, Pick an alignment, not checked, position 2, set size 2`                                  |
| `single`, the group disabled                       | `radiogroup, Align, disabled, orientated horizontally`                                                   |
| `multiple`, the group                              | `toolbar, Format, orientated horizontally`                                                               |
| `multiple`, a button that is on                    | `button, Bold, pressed`                                                                                  |
| `multiple`, a button that is off                   | `button, Italic, not pressed`                                                                            |
| `multiple`, a disabled button                      | `button, Underline, disabled, not pressed`                                                               |
| `multiple`, the error shown                        | `toolbar, Format, Pick a style, orientated horizontally`, then `button, Bold, Pick a style, not pressed` |
| `multiple`, inside a toolbar                       | `group, Style`                                                                                           |
| `single`, inside a toolbar                         | `radiogroup, Alignment, orientated horizontally`                                                         |

The simulated reader doesn't announce a change on the focused element, so
conformance checks the phrase read after a press, as ToggleButton's does.

## Adapter surface

```tsx
// React
const align = useBehavior(toggleButtonGroup, {
  defaultValue: ['left'],
  onValueChange,
});
return (
  <div {...align.parts.root}>
    <span {...align.parts.label}>Align</span>
    <OwnerProvider owner={align}>
      <Option value="left">Left</Option>
      <Option value="center">Center</Option>
      <Option value="right">Right</Option>
    </OwnerProvider>
  </div>
);

function Option({ value, children }) {
  const option = useBehavior(toggleButton, { value });
  return <button {...option.parts.root}>{children}</button>;
}
```

```html
<!-- Custom elements -->
<uni-toggle-button-group selection-mode="multiple" name="format">
  <div data-uni="toggle-button-group" aria-label="Format">
    <uni-toggle-button value="bold">
      <button data-uni="toggle-button">Bold</button>
    </uni-toggle-button>
    <uni-toggle-button value="italic">
      <button data-uni="toggle-button">Italic</button>
    </uni-toggle-button>
  </div>
</uni-toggle-button-group>
```

`@uniaria/core/toggle-button-group` exports `toggleButtonGroup` and
`toggleButtonGroupLink`; the element registers from
`@uniaria/elements/toggle-button-group`, and the named hooks are
`@uniaria/react/toggle-button-group` and `@uniaria/vue/toggle-button-group`.
Group attributes: `selection-mode`, `orientation`, `focus-wrap`,
`allows-empty-selection`, `disabled`, `readonly`, `required`, `invalid`,
`name`, `labelled-by`, `described-by`, `default-value` (JSON), and the
links `toolbar` and `form`; properties `value` (controlled) and
`defaultValue`; events `valuechange` and `focuschange`. ToggleButton gains
the attributes `value` and `group`.

Until the elements upgrade, markup can carry `aria-pressed`, or
`role="radio"` and `aria-checked`, matching `default-value`, so the buttons
are announced right before JavaScript runs; UniAria owns them from then on.

## Mapping from Cube UI Kit

ToggleButtonGroup and ToggleButton back UI Kit's `ToggleGroup` and
`ToggleGroup.Item`.

- `selectedKey`, `defaultSelectedKey`, `selectedKeys`, `defaultSelectedKeys`
  and `onSelectionChange` map to `value`, `defaultValue` and
  `onValueChange`. In `single` mode UI Kit's wrapper turns `key | null` into
  `[key]` or `[]` and back, as it will over Select. Keys are strings: the
  wrapper turns its number keys (`id={120}`) into strings and back.
- `selectionMode` maps as it is; `isDisabled`, `isReadOnly`, `isRequired`,
  `isInvalid`, `label`, `description`, `errorMessage` and `name` as in
  Field's spec; `onFocus` and `onBlur` of the group to `focusChange`.
- An item's key (its React `key` or `id`) maps to ToggleButton's
  `value`; its `isDisabled` to `isDisabled`, focusable as UI Kit's is; its
  `tooltip` to the ToggleButton's `tooltip` link; its `icon` and
  `aria-label` stay the consumer's markup.
- `size`, `type` and the joined look stay UI Kit's styles. Mods: the
  item's `selected` maps to `data-selected`, `hovered` to `data-hovered`,
  `pressed` to `data-pressed` (UI Kit hides it while read-only:
  `:not([data-readonly])`), `focused` to `data-focus-visible`, `readonly`
  and `disabled` to the same `data-*`; the group's `joined` and
  `fill-width` stay UI Kit's.
- **Changes.** Tab's first entry lands on the button that is on, which UI
  Kit's docs list as a gap; arrows wrap; Home and End move; the error is in
  every button's description in both modes.

## Differences from React Aria, UI SDK and Cube UI Kit

| Behavior                       | React Aria (`ToggleButtonGroup`)                  | UI SDK (`toggleGroup`)                          | Cube UI Kit                              | UniAria                                                            |
| ------------------------------ | ------------------------------------------------- | ----------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------ |
| Roles, `single`                | `radiogroup`, `radio` with `aria-checked`         | `group`, `aria-pressed`                         | React Aria's                             | React Aria's (Open questions 1)                                    |
| Roles, `multiple`              | `toolbar`, `aria-pressed`                         | `group`, `aria-pressed`                         | React Aria's                             | React Aria's; `group` inside a toolbar, without `aria-orientation` |
| Focus model                    | `useToolbar` (a focus manager)                    | Roving `tabindex`                               | React Aria's                             | Toolbar's focus manager, composed (Open questions 2)               |
| Tab's first entry              | First item (Shift+Tab: last)                      | First pressed enabled toggle                    | React Aria's; its docs call it a gap     | First button on and enabled, else Toolbar's first enabled          |
| Wrapping, Home and End         | No                                                | Yes (`loop`, default `true`)                    | No                                       | Yes (Toolbar's `shouldFocusWrap`, default `true`)                  |
| Value                          | `Set<Key>` in both modes                          | `T[]` in both modes                             | `selectedKey` or `selectedKeys` by mode  | `readonly string[]` in both modes (Open questions 5)               |
| Order in `multiple`            | Selection order                                   | Document order                                  | Selection order                          | Selection order, as CheckboxGroup                                  |
| Empty selection                | `disallowEmptySelection`                          | `deselectable` (`single` only)                  | Always allowed                           | `allowsEmptySelection`, both modes (Open questions 6)              |
| A disabled button              | Natively disabled, skipped                        | Focusable, `aria-disabled`                      | Focusable, `aria-disabled`               | Focusable, `aria-disabled` (Open questions 8)                      |
| The group disabled             | Natively disabled                                 | Focusable, `aria-disabled`; a disabled fieldset | Natively disabled                        | Natively disabled                                                  |
| Read-only                      | No                                                | No                                              | Yes; `aria-readonly` on the `radiogroup` | Yes, as UI Kit                                                     |
| Label, error, form value       | No                                                | No                                              | A field                                  | A field: Field composed (Open questions 7)                         |
| How a button joins             | React context, by `id`                            | Context or the DOM, by `value`                  | React context, by key                    | An inherited link, by `value` (Open questions 3)                   |
| A button's own change callback | Not called in a group                             | Called first, and can cancel                    | None                                     | Called after the group's (Open questions 4)                        |
| Inside a toolbar               | `radiogroup` or `group`; keys left to the toolbar | Toggles join the toolbar's roving focus         | React Aria's                             | React Aria's, through the inherited `toolbar` link                 |

## Deviations from the WAI-ARIA pattern

- **`single` mode outside a toolbar.** The APG's radio group outside a
  toolbar checks the radio the arrows reach, and Tab stops only on the
  checked radio. Here the arrows only move focus, as in the APG's radio
  group inside a toolbar, so the keys are the same in both modes and
  inside or outside a toolbar; Tab first lands on the checked button, as
  the APG says. React Aria and UI Kit do the same, with Tab on the first
  button. A choice whose arrows select is RadioGroup.
- **A checked radio turns off** when pressed, while `allowsEmptySelection`
  is on. In the APG, Space on a checked radio does nothing. With
  `allowsEmptySelection` `false` it is the APG's.
- **One Tab stop by a focus manager,** as Toolbar's: every button keeps its
  own `tabindex`, and the group moves Tab to its ends, rather than a roving
  `tabindex` (Open questions 2).
- **Focusable disabled buttons,** as the APG suggests for a toolbar.

## Changes outside this spec

- **ToggleButton spec and definition:** the `value` prop, the `group` link
  and the behavior in ToggleButton in a group. Its Summary's "A future
  ToggleButtonGroup would own selection through `ctx.owner()`" follows the
  answer to Open questions 3.
- **Toolbar:** a way for a composer to name where Tab first enters, before
  its own rule (Focus). The Toolbar spec and `toolbar/link.ts` name this
  component as their future toggle group.
- **Runtime:** `BindableSource.set(value, change)` passes the change's
  details to the source, so a button bound to its group passes its press's
  reason and event to the group's `valueChange` (Open questions 4). Today
  `set(value)` takes none.
- **Agent bridge:** `membersOf` counts instances linked by a key the entry
  provides, not only those it owns; a `ToggleButtonGroup` row in the
  Components table.
- **Change details spec:** a `ToggleButtonGroup` row: `value`, reasons
  `press`, `reset`, `action`.
- **`checkPattern`:** the APG's radio group inside a toolbar, which a
  `single` group follows: one Tab stop by a focus manager, as its toolbar
  check accepts (`isTabLeaving`), and arrows that move without checking.
  Its `radio-group` check knows only the radio group outside a toolbar
  today, so it would report a `single` group.
- **Root AGENTS.md:** ToggleButtonGroup joins the fields (Behavior lives in
  definitions) and the components with an element.

## Open questions

1. **The roles per selection mode.** (a) React Aria's: `radiogroup` and
   `radio` with `aria-checked` in `single` mode, `toolbar` and
   `aria-pressed` in `multiple` mode. The APG's Simple Editor Toolbar marks
   its alignment buttons as radios for this reason ("pressing one toggles
   off another"), screen readers say "1 of 3" and "checked", and UI Kit's
   tests and docs assert it. Its costs are the two deviations above: arrows
   that don't check, and a checked radio that turns off. (b) UI SDK's:
   toggle buttons with `aria-pressed` in both modes, in a `toolbar` (UI SDK
   uses `group`, which tells a screen reader nothing about the arrows).
   Nothing deviates from the APG, but nothing says that pressing one turns
   another off. (c) The APG's radio group in full in `single` mode outside a
   toolbar, arrows checking: RadioGroup again, with buttons. Recommended:
   (a), as React Aria and UI Kit, with Tab's first entry on the checked
   button (question 2), which removes the gap UI Kit's docs list.
2. **Focus: compose Toolbar, or a roving `tabindex`.** (a) Compose Toolbar
   on the root (`ctx.use(toolbar)`), and add to Toolbar a way for a
   composer to name where Tab first enters, so it lands on the first button
   that is on. One implementation of the arrows, Home, End, wrapping, Tab,
   recovery and nesting, as React Aria's `useToggleButtonGroup` is
   `useToolbar`, and the Toolbar spec expects (its Resolved questions 7).
   Every button is a Tab stop in server HTML until the script runs, as in
   Toolbar. (b) The same without the addition: Tab first lands on the first
   enabled button (React Aria, UI Kit), so a screen reader may say "not
   checked" before the checked one. (c) A roving `tabindex`, as UI SDK and
   RadioGroup: each ToggleButton writes `tabindex` from the group (through
   Button's `shouldExcludeFromTabOrder`), so server HTML and `checkPattern`
   see one Tab stop on the checked button. But it is a second
   implementation of the arrows: `createRovingFocus` drives the item parts
   of one definition (a collection and `invalidateItems`), not other
   instances; and inside a toolbar it must turn off so the toolbar reaches
   every button. Recommended: (a).
3. **How a ToggleButton finds its group.** (a) A new inherited link key,
   `toggleButtonGroupLink` (prop and attribute `group`), as Form's `form`
   and Toolbar's `toolbar`: found through `OwnerProvider` in React,
   provides in Vue and the DOM request on elements, or named by id. A
   ToggleButton alone doesn't bundle the group, which carries Toolbar and
   Field: the reason link keys exist (Tooltip spec, Resolved questions 2).
   The agent bridge's `membersOf` has to count linked members. (b)
   `ctx.owner()`, as Radio and Disclosure: ToggleButton declares the group
   as its `owner`, with the attribute `group`. Nothing new, but
   `@uniaria/core/toggle-button` carries the group, Toolbar and Field for
   every standalone toggle. (c) A separate item definition composing
   ToggleButton with the owner, as UI Kit's item and Radix's: ToggleButton
   stays unchanged and small, but a second element and hook for the same
   button. Recommended: (a). Either way only a ToggleButton with a `value`
   joins, as Disclosure decided (its Resolved questions 3).
4. **What a ToggleButton keeps of its own `isSelected`.** (a) Its
   bindable is bound to the group (`Bindable.bind`), as a field's value to
   its Form: `isSelected` reads the group, a press writes it, the group
   reports `valueChange`, then the button `selectedChange`, with the same
   details; its own `isSelected` and `defaultSelected` are ignored, with a
   development warning. Needs `BindableSource.set(value, change)`. (b) The
   same, but the button reports nothing in a group: `valueChange` is the
   one report, as in React Aria. No runtime change. (c) UI SDK's: the
   button hears first and can cancel, then the group. It reverses the order
   every bound value in UniAria has. Recommended: (a): a consumer who
   renders a Bold button gets its callback whether or not it sits in a
   group.
5. **The value.** (a) `value: readonly string[]` in both modes, at most one
   key in `single` mode, as Listbox, Select and Menu decided (Listbox spec,
   Resolved questions 5) and UI SDK's toggle group; the form holds one key
   or `null` in `single` mode, as Select's. The type never changes with the
   mode. (b) RadioGroup's `string | null` in `single` mode and a list in
   `multiple` mode, as UI Kit splits `selectedKey` and `selectedKeys`: two
   bindables, one unused in each mode. Recommended: (a).
6. **Empty selection.** (a) `allowsEmptySelection`, default `true`: with
   `false`, a press can't turn off the last button that is on, in both
   modes (React Aria's `disallowEmptySelection`; UI SDK's `deselectable`,
   `single` only); the consumer and an action can still set `[]`. It makes
   "at least one" in `multiple` mode possible, which nothing else in
   UniAria offers. (b) Always allowed, as UI Kit: one, always, is
   RadioGroup. Recommended: (a), default as UI Kit.
7. **A field, or a control.** (a) A field, as RadioGroup and CheckboxGroup
   ("the groups are fields too", composition spec): Field composed on the
   root for the label, description and error parts, `name`, required,
   invalid, read-only, the Form binding, and the `formdata` entries outside
   a Form. UI Kit's toggle group is a field. An editor's Bold, Italic and
   Underline need none of it and render no label part. (b) A control, as
   ToggleButton and Toolbar, named by `aria-label`, with a field around it
   later. Recommended: (a).
8. **`isDisabled` on the group and on a button.** (a) The group's disables
   every button natively, so the group leaves the Tab order (React Aria,
   UI Kit); a button's own keeps it focusable with `aria-disabled` in an
   enabled group, so the arrows reach it and its tooltip says why (UI Kit,
   UI SDK, the APG's toolbar). (b) Everything focusable, the group's
   included, so a disabled group stays discoverable (UI SDK). (c) Natively
   disabled everywhere, skipped by the arrows (React Aria). Recommended:
   (a).
9. **The `agent` field.** (a) One `toggle` entry for the group with its
   list `value`, `multiple`, `setValue` and its buttons as items, and each
   button listed too, as a CheckboxGroup and its checkboxes are (UI SDK
   lists a toggle group and its toggles). (b) The group only, its buttons
   hidden, as a RadioGroup's radios are. A radio can't be turned off alone,
   but a button here can. (c) The buttons only, as UniAria lists Toolbar's.
   No step can set the group's value at once. Recommended: (a).
