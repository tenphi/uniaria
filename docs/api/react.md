---
title: React
description: '@uniaria/react: named hooks per component, useBehavior, useBehaviorState, mergeProps and OwnerProvider.'
---

`@uniaria/react` renders any UniAria definition in React with one hook. It has
no component-specific behavior: every component on this site works through the
same generic hooks, and each component's entry names them for it
([named hooks](#named-hooks)).

```ts
import { useSwitch, useSwitchState } from '@uniaria/react/switch';
import {
  OwnerProvider,
  mergeProps,
  useBehavior,
  useBehaviorState,
} from '@uniaria/react';
```

It needs React 18 or 19 (`react` is a peer dependency) and nothing else.

Internal state never renders your component again. Each part renders once with
its current props, and after mount UniAria writes every change (hover, press,
focus, an opening popover, the highlighted option) straight to the elements.
Your component renders again only for props you pass and for state you
[select](#usebehaviorstate). See [State](../guide/state.md).

## Named hooks

Each component has two hooks of its own, in an entry of its own:

```tsx
import { useSwitch, useSwitchState } from '@uniaria/react/switch';

export function WifiSwitch() {
  const wifi = useSwitch({ defaultSelected: true, labelElementType: 'span' });
  const isOn = useSwitchState(wifi, (state) => state.isSelected);
  return (
    <label {...wifi.parts.root} className="switch">
      <input {...wifi.parts.input} name="wifi" />
      <span {...wifi.parts.indicator} />
      <span {...wifi.parts.label}>Wi-Fi {isOn ? 'on' : 'off'}</span>
    </label>
  );
}
```

`use<Name>(props)` is [`useBehavior`](#usebehavior) with the component's
definition, and `use<Name>State(ui, selector, isEqual?)` is
[`useBehaviorState`](#usebehaviorstate) for it: the same handle, the same
rules, types narrowed to the component. `props` may be left out. Each entry
imports only its own definition, so an app bundles only the components it
uses.

A hook also leaves out what its component doesn't use: `useButton` has no
code for items or owners, so it is smaller than `useBehavior(button)`. If
a component you define yourself names one of UniAria's as its `owner`, use
`useBehavior` for that owner; development warns when a hook leaves out what
its component needs.

The hooks of the collection components (`useListbox`, `useSelect`,
`useCombobox`, `useAutocomplete`, `useTabs`) take the item's type from
`items`, so
`getKey`, `getTextValue`, `isItemDisabled`, `getChildren` and `filter` know
it without an annotation:

```tsx
const fruit = useSelect({
  items: fruits, // { id: string; name: string }[]
  getKey: (item) => item.id,
  getTextValue: (item) => item.name,
});
```

| Entry                                | Hooks                                               | Definition          |
| ------------------------------------ | --------------------------------------------------- | ------------------- |
| `@uniaria/react/button`              | `useButton`, `useButtonState`                       | `button`            |
| `@uniaria/react/toggle-button`       | `useToggleButton`, `useToggleButtonState`           | `toggleButton`      |
| `@uniaria/react/field`               | `useField`, `useFieldState`                         | `field`             |
| `@uniaria/react/text-input`          | `useTextInput`, `useTextInputState`                 | `textInput`         |
| `@uniaria/react/text-field`          | `useTextField`, `useTextFieldState`                 | `textField`         |
| `@uniaria/react/number-input`        | `useNumberInput`, `useNumberInputState`             | `numberInput`       |
| `@uniaria/react/number-field`        | `useNumberField`, `useNumberFieldState`             | `numberField`       |
| `@uniaria/react/file-field`          | `useFileField`, `useFileFieldState`                 | `fileField`         |
| `@uniaria/react/one-time-code-field` | `useOneTimeCodeField`, `useOneTimeCodeFieldState`   | `oneTimeCodeField`  |
| `@uniaria/react/checkbox`            | `useCheckbox`, `useCheckboxState`                   | `checkbox`          |
| `@uniaria/react/checkbox-group`      | `useCheckboxGroup`, `useCheckboxGroupState`         | `checkboxGroup`     |
| `@uniaria/react/switch`              | `useSwitch`, `useSwitchState`                       | `toggleSwitch`      |
| `@uniaria/react/radio`               | `useRadio`, `useRadioState`                         | `radio`             |
| `@uniaria/react/radio-group`         | `useRadioGroup`, `useRadioGroupState`               | `radioGroup`        |
| `@uniaria/react/rating`              | `useRating`, `useRatingState`                       | `rating`            |
| `@uniaria/react/dialog`              | `useDialog`, `useDialogState`                       | `dialog`            |
| `@uniaria/react/drawer`              | `useDrawer`, `useDrawerState`                       | `drawer`            |
| `@uniaria/react/popover`             | `usePopover`, `usePopoverState`                     | `popover`           |
| `@uniaria/react/tooltip`             | `useTooltip`, `useTooltipState`                     | `tooltip`           |
| `@uniaria/react/toast-region`        | `useToastRegion`, `useToastRegionState`             | `toastRegion`       |
| `@uniaria/react/listbox`             | `useListbox`, `useListboxState`                     | `listbox`           |
| `@uniaria/react/select`              | `useSelect`, `useSelectState`                       | `select`            |
| `@uniaria/react/autocomplete`        | `useAutocomplete`, `useAutocompleteState`           | `autocomplete`      |
| `@uniaria/react/combobox`            | `useCombobox`, `useComboboxState`                   | `combobox`          |
| `@uniaria/react/form`                | `useForm`, `useFormState`                           | `form`              |
| `@uniaria/react/tabs`                | `useTabs`, `useTabsState`                           | `tabs`              |
| `@uniaria/react/slider`              | `useSlider`, `useSliderState`                       | `slider`            |
| `@uniaria/react/color-picker`        | `useColorPicker`, `useColorPickerState`             | `colorPicker`       |
| `@uniaria/react/color-area`          | `useColorArea`, `useColorAreaState`                 | `colorArea`         |
| `@uniaria/react/color-slider`        | `useColorSlider`, `useColorSliderState`             | `colorSlider`       |
| `@uniaria/react/color-field`         | `useColorField`, `useColorFieldState`               | `colorField`        |
| `@uniaria/react/color-channel-field` | `useColorChannelField`, `useColorChannelFieldState` | `colorChannelField` |
| `@uniaria/react/color-swatch-group`  | `useColorSwatchGroup`, `useColorSwatchGroupState`   | `colorSwatchGroup`  |
| `@uniaria/react/progress`            | `useProgress`, `useProgressState`                   | `progress`          |
| `@uniaria/react/meter`               | `useMeter`, `useMeterState`                         | `meter`             |
| `@uniaria/react/calendar`            | `useCalendar`, `useCalendarState`                   | `calendar`          |
| `@uniaria/react/date-input`          | `useDateInput`, `useDateInputState`                 | `dateInput`         |
| `@uniaria/react/time-input`          | `useTimeInput`, `useTimeInputState`                 | `timeInput`         |
| `@uniaria/react/date-field`          | `useDateField`, `useDateFieldState`                 | `dateField`         |
| `@uniaria/react/time-field`          | `useTimeField`, `useTimeFieldState`                 | `timeField`         |
| `@uniaria/react/date-picker`         | `useDatePicker`, `useDatePickerState`               | `datePicker`        |
| `@uniaria/react/splitter`            | `useSplitter`, `useSplitterState`                   | `splitter`          |
| `@uniaria/react/toolbar`             | `useToolbar`, `useToolbarState`                     | `toolbar`           |
| `@uniaria/react/menu-list`           | `useMenuList`, `useMenuListState`                   | `menuList`          |
| `@uniaria/react/menu`                | `useMenu`, `useMenuState`                           | `menu`              |
| `@uniaria/react/command-list`        | `useCommandList`, `useCommandListState`             | `commandList`       |
| `@uniaria/react/command-palette`     | `useCommandPalette`, `useCommandPaletteState`       | `commandPalette`    |
| `@uniaria/react/tag-group`           | `useTagGroup`, `useTagGroupState`                   | `tagGroup`          |
| `@uniaria/react/tag-field`           | `useTagField`, `useTagFieldState`                   | `tagField`          |
| `@uniaria/react/tree`                | `useTree`, `useTreeState`                           | `tree`              |

Each entry also exports the handle's type, `<Name>Handle` (`SwitchHandle`).
For a definition of your own, use `useBehavior` (see
[Custom components](../guide/custom-components.md)).

## useBehavior

```ts
useBehavior<D>(definition: D, props: BehaviorProps<D>): BehaviorHandle<D>
```

Creates an instance of `definition` for this component and returns props to
spread onto each part.

```tsx
import { toggleSwitch } from '@uniaria/core/switch';
import { useBehavior } from '@uniaria/react';

export function WifiSwitch() {
  const wifi = useBehavior(toggleSwitch, {
    defaultSelected: true,
    labelElementType: 'span',
    onSelectedChange: (isSelected) => console.log(isSelected),
  });
  return (
    <label {...wifi.parts.root} className="switch">
      <input {...wifi.parts.input} name="wifi" />
      <span {...wifi.parts.indicator} />
      <span {...wifi.parts.label}>Wi-Fi</span>
    </label>
  );
}
```

`props` are the component's props as its page lists them, typed from its
definition: values, `default<Name>` for uncontrolled values, `on<Event>`
callbacks, an `owner` for components that have one, and link props such as
`tooltip`. Attributes you own (`id`, `name`, `aria-label`) go in the JSX,
next to the spread, and so does `className`: UniAria marks parts with
attributes and never sets a class.

- **Every render** stores the new props without notifying, and syncs them
  after commit in a layout effect, so watchers run once per change and React
  never sees an update during render. Callbacks may be inline: UniAria calls
  the latest ones.
- **A render React doesn't commit** (a transition that suspends, is
  interrupted or is superseded by an urgent update, a sibling that
  suspends) keeps its props only until the end of its task. Until React
  commits it, handlers, state attributes, callbacks and actions use the
  props of the render the page shows.
- **One instance** per component, created on the first render. A different
  `definition` creates a new one, so keep definitions at module scope.
- **Ids** come from `useId`, so server and client agree. An `id` you write
  after a part's spread wins, and UniAria points every reference at it once
  the part mounts (see [Ids](../guide/accessibility.md#ids)).

### The handle

| Member                    | Description                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `instance`                | The stable [`Instance`](./core.md#instance). Pass it to `useBehaviorState`, to `OwnerProvider`, or as another component's `owner` or link prop. `instance.getState()` reads state without subscribing. |
| `actions`                 | The component's public [actions](./core.md#actions), such as an overlay's `open()` and `close()`. Stable across renders.                                                                               |
| `parts`                   | Props for each part, from this render: `parts.root`, `parts.input`. Spread them onto the part's element.                                                                                               |
| `getItemProps(part, key)` | Props for one item part of one item, for collections: `getItemProps('option', item.key)`. See [item parts](#item-parts).                                                                               |

Render the parts you need: each component's page says which parts are
optional.

Actions are for commands from outside the component, such as opening a dialog
when a save fails. Call them from handlers and effects, never during render.
For a controlled component, an action only calls the change callback
(`onOpenChange`), as a user's click would.

```tsx
const conflict = useBehavior(dialog, {});

async function save(draft: string) {
  const response = await fetch('/api/draft', { method: 'PUT', body: draft });
  if (response.status === 409) conflict.actions.open();
}
```

## Part props in React

`parts.<name>` is a plain object of React props: attributes, event handlers, a
`style` object when the part has one, and a `ref`. UniAria converts its
[part props](./core.md#part-props) to React's names:

| Part props                                                                                             | React                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `class`, `for`, `tabindex`, `readonly`, `autocomplete`, `inputmode`, `maxlength`, `contenteditable`, … | `className`, `htmlFor`, `tabIndex`, `readOnly`, `autoComplete`, `inputMode`, `maxLength`, `contentEditable`, … |
| `''` on a boolean attribute (`disabled`, `hidden`, `checked`, `required`, `readonly`, `inert`, …)      | `true`                                                                                                         |
| `aria-*`, `data-*`, `id`, `role`, `type`                                                               | Unchanged, as strings                                                                                          |
| `focusin`, `focusout`                                                                                  | `onFocus`, `onBlur` (React's bubble, like `focusin` and `focusout`)                                            |
| `input`                                                                                                | `onInput`                                                                                                      |
| `change`                                                                                               | A listener on the element: React's `onChange` fires on every keystroke, and on a checkbox's cancelled click    |
| `dblclick`                                                                                             | `onDoubleClick`                                                                                                |
| Other events: `click`, `keydown`, `pointerdown`, …                                                     | `onClick`, `onKeyDown`, `onPointerDown`, …                                                                     |
| `style` custom properties (`--anchor-width`)                                                           | Kept as they are in `style`                                                                                    |
| Other `style` properties (`inset-block-start`)                                                         | camelCase in `style` (`insetBlockStart`)                                                                       |
| `properties.value`, `properties.checked`                                                               | `defaultValue`, `defaultChecked`, from the first render only                                                   |

- **Handlers** are stable: each keeps its identity across renders and calls
  the handler from the latest state with `event.nativeEvent`. Definitions
  never see React's synthetic events.
- **Part markers** are attributes in the part props: `data-uni` on the
  root (`data-uni="switch"`), `data-uni-part` on a part outside it, and
  `data-element` on the other parts, which your CSS and Tasty select parts
  by. See [Styling](../guide/styling.md#parts).
- **Your own handlers** go through [`mergeProps`](#mergeprops) when the part
  has a handler of the same name: a plain `onKeyDown` after the spread
  replaces UniAria's.
- **Live values.** An input's `value` and a checkbox's `checked` are never
  controlled by React. React renders the starting value once, as
  `defaultValue` or `defaultChecked`, so the server HTML shows it, and UniAria
  sets the DOM property after that. Control the value through the component's
  props (`value`, `isSelected`), not through the element. Other live
  properties, such as a checkbox's `indeterminate`, are set after mount.

### Refs

Each part's props include a `ref`, a stable callback that hands the element to
UniAria. Keep it on the element: a `ref` written after the spread replaces it,
and the part stops working. To get the element yourself, merge your ref with
[`mergeProps`](#mergeprops), or read `instance.element(part)` after mount:

```tsx
const save = useButton();
const own = useRef<HTMLButtonElement | null>(null);
return <button {...mergeProps(save.parts.root, { ref: own })}>Save</button>;
```

### Item parts

Collections (Listbox, Select, Combobox) repeat item parts per item. Spread
`getItemProps(part, key)` onto each item's element, with the item's key as
React's `key`:

```tsx
const ui = useBehavior(listbox, { items });
return (
  <ul {...ui.parts.list}>
    {items.map((item) => (
      <li key={item.key} {...ui.getItemProps('option', item.key)}>
        {item.textValue}
      </li>
    ))}
  </ul>
);
```

Item props are computed lazily, only for the items you render, and later
changes reach each row's element directly, so moving the highlight renders
nothing. One handler per part and event serves every item. An item's live
values (an input's `value`, a checkbox's `checked`) render as a part's do:
once, as defaults, from the item's first render.

## useBehaviorState

```ts
useBehaviorState<D, T>(
  source: Instance<D> | BehaviorHandle<D>,
  selector: (state: StateOf<D>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T
```

Reads one value of a component's public state and renders again only when that
value changes: `Object.is` by default, or `isEqual`. The state is what the
component's page lists under State.

```tsx
import { dialog } from '@uniaria/core/dialog';

const confirm = useBehavior(dialog, {});
const isOpen = useBehaviorState(confirm, (state) => state.isOpen);
```

- Select what the render needs, not the whole state: a selector that returns
  the state object renders on every change.
- A selector returning a new object or array each time needs an `isEqual`,
  such as a shallow comparison.
- The selector may be inline. A prop change that the selected value already
  shows doesn't cause a second render.
- It works in any component that has the instance or the handle, so a child
  can render from its parent's state without rendering the parent.

## mergeProps

```ts
mergeProps(...props: object[]): MergedProps
```

Combines props for one element, usually a part's and your own, in that
order, so what you add joins UniAria's instead of replacing it:

```tsx
import { mergeProps } from '@uniaria/react';
import { useButton } from '@uniaria/react/button';
import { useRef } from 'react';
import type { KeyboardEvent } from 'react';

export function SaveButton(props: { isDirty: boolean; onSave(): void }) {
  const save = useButton({ onPress: props.onSave });
  const own = useRef<HTMLButtonElement | null>(null);
  return (
    <button
      {...mergeProps(save.parts.root, {
        className: 'save',
        ref: own,
        // Nothing to save: Enter neither presses the button nor submits.
        onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
          if (event.key === 'Enter' && !props.isDirty) event.preventDefault();
        },
      })}
    >
      Save
    </button>
  );
}
```

- **Handlers** (`onKeyDown`, `onClick`, …) run from the last props to the
  first: yours, passed after the part's, runs first, and calling
  `event.preventDefault()` in it skips UniAria's, as a listener on a custom
  element can.
- **Refs** combine, and the combined ref keeps its identity across renders
  while both refs do, so the part never detaches. A React 19 ref that returns
  a cleanup gets its cleanup called. A `null` ref, such as a forwarded ref
  nobody passed, adds nothing: the other ref is used as it is.
- **`className`** joins; **`style`** merges, later keys winning.
- **Anything else:** the later value wins, but `undefined` never replaces a
  value. An attribute UniAria owns still warns in development (see
  [Attributes UniAria owns](#attributes-uniaria-owns)).

It works on `getItemProps()` results as well, and on any props of your own.

## Owners and links

Some components work inside another instance: a checkbox in its checkbox
group, a radio in its radio group, a control in its field. A component finds
its owner in this order:

1. **The `owner` prop**, an instance:
   `useBehavior(checkbox, { value: 'sms', owner: group.instance })`. For
   parts that sit apart.
2. **`OwnerProvider`**, the nearest one whose instance has the owner's
   definition. It holds only the stable instance, so it renders nothing when
   state changes, and it crosses portals. The first render, and the server
   HTML, already have the owner's state.
3. **The DOM**, after mount: the nearest ancestor element that provides an
   owner, such as a `<uni-checkbox-group>` or a React group's part.

```tsx
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { OwnerProvider, useBehavior } from '@uniaria/react';
import type { ReactNode } from 'react';

function Option(props: { value: string; children: ReactNode }) {
  const ui = useBehavior(checkbox, {
    value: props.value,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} />
      <span {...ui.parts.label}>{props.children}</span>
    </label>
  );
}

function Contact() {
  const group = useBehavior(checkboxGroup, { defaultValue: ['email'] });
  return (
    <div {...group.parts.root}>
      <span {...group.parts.label}>Contact me by</span>
      <OwnerProvider owner={group}>
        <Option value="email">Email</Option>
        <Option value="sms">SMS</Option>
      </OwnerProvider>
    </div>
  );
}
```

`OwnerProvider` takes `owner`, an instance or the handle `useBehavior`
returned, and `children`. Providers nest; each component takes the nearest
owner of the definition it needs.

**Links** go through a prop named after the link: a component that takes a
tooltip gets the tooltip's handle, or its instance, as `tooltip`:

```tsx
const hint = useTooltip();
const save = useButton({ tooltip: hint });
```

React components also answer lookups from the DOM: a custom element inside a
React checkbox group's part finds that group. See
[Composition](../guide/composition.md).

## Attributes UniAria owns

UniAria owns every attribute a part's props contain: ARIA state, the part
markers (`data-uni`, `data-uni-part`, `data-element`), state attributes such
as `data-pressed`, and the references it writes. The rest of the element,
classes and a part's `id` included, is yours: an `id` after the spread is
kept, and the references follow it. An option's `id`, made from its key, is
UniAria's.

In development, the first time each part element mounts, UniAria compares what
your JSX passed to it with the part props React just rendered. When you wrote one of its
attributes yourself (a `type`, a `data-pressed`, an `aria-expanded` after the
spread), it warns, unless the component keeps yours, as a menu's trigger keeps
its `aria-haspopup`:

```
[uniaria] button: "type" on the root part is written by UniAria, but the element has "submit". Pass it as a prop, or drop it from the JSX.
```

Pass the value as the component's prop instead (`type: 'submit'`), or remove
it. Some components add warnings of their own, such as Button's when the
rendered tag doesn't match `elementType`. Warnings are on while
`process.env.NODE_ENV` isn't `'production'`, and a production build that
resolves the `production` condition (Vite, webpack) drops them (see
[Development warnings](./dom.md#development-warnings)).

## StrictMode

UniAria works under `StrictMode`. Starting and stopping an instance is
idempotent and can repeat, so the double mount attaches one set of listeners,
and effects that restore focus or unlock scrolling don't act on the simulated
unmount.

## Server rendering

`useBehavior` renders complete HTML on the server: ids, ARIA attributes,
state attributes, the part markers, starting values of inputs and checkboxes, and state you
select with `useBehaviorState`. Owners found
through `OwnerProvider` are part of it. Effects never run on the server, so
no listener, focus change or measurement happens there, and layout effects
fall back to plain effects so React doesn't warn. On the client, React
hydrates the same markup, and UniAria attaches to the elements without a
second render.

In React Server Components frameworks, `useBehavior` is a hook like any
other: call it from a client component (`'use client'`). See
[Server rendering](../guide/server-rendering.md).

## Types

| Type                    | Description                                                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `BehaviorHandle<D>`     | What `useBehavior` returns.                                                                                                       |
| `<Name>Handle`          | What a named hook returns: `BehaviorHandle` for its definition (`SwitchHandle`).                                                  |
| `BehaviorProps<D>`      | What `useBehavior` takes: the definition's props (`PropsOf<D, Event>`), whose change callbacks get `details.event` typed `Event`. |
| `ReactPartProps`        | Props for one part: attributes, handlers, `style` and `ref`.                                                                      |
| `MergedProps<T>`        | What `mergeProps` returns: every argument's props, combined.                                                                      |
| `OwnerProviderProps<D>` | `owner` (an instance or a handle) and `children`.                                                                                 |

Component props and state types come from each component's subpath:
`ButtonProps` and `ButtonState` from `@uniaria/core/button`.
