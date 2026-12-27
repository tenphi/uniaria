# Build an interface from UniAria's components

## 1. Find the components

| You need                                                | Component         | Entry name            | Element                                      |
| ------------------------------------------------------- | ----------------- | --------------------- | -------------------------------------------- |
| An action or a link                                     | Button            | `button`              | `<uni-button>`                               |
| A button that stays on or off                           | ToggleButton      | `toggle-button`       | `<uni-toggle-button>`                        |
| A text input or text area                               | TextField         | `text-field`          | `<uni-text-field>`                           |
| A number with steppers                                  | NumberField       | `number-field`        | `<uni-number-field>`                         |
| Files to attach or upload                               | FileField         | `file-field`          | `<uni-file-field>`                           |
| A code from a message, a slot per character             | OneTimeCodeField  | `one-time-code-field` | `<uni-one-time-code-field>`                  |
| One checkbox                                            | Checkbox          | `checkbox`            | `<uni-checkbox>`                             |
| Several checkboxes, one list value                      | CheckboxGroup     | `checkbox-group`      | `<uni-checkbox-group>`                       |
| An on/off setting                                       | Switch            | `switch`              | `<uni-switch>`                               |
| One choice of a few, all visible                        | RadioGroup        | `radio-group`         | `<uni-radio-group>`, `<uni-radio>`           |
| A rating in stars, or an average                        | Rating            | `rating`              | `<uni-rating>`                               |
| Numbers dragged on a track: one, two or more            | Slider            | `slider`              | `<uni-slider>`                               |
| A color, from the pieces you put inside                 | ColorPicker       | `color-picker`        | `<uni-color-picker>`                         |
| A color's saturation and brightness on a square         | ColorArea         | `color-area`          | `<uni-color-area>`                           |
| One channel of a color, such as its hue                 | ColorSlider       | `color-slider`        | `<uni-color-slider>`                         |
| A color typed or pasted as text                         | ColorField        | `color-field`         | `<uni-color-field>`                          |
| One channel of a color as a number                      | ColorChannelField | `color-channel-field` | `<uni-color-channel-field>`                  |
| Fixed colors to choose from                             | ColorSwatchGroup  | `color-swatch-group`  | `<uni-color-swatch-group>`                   |
| How far a task has come                                 | Progress          | `progress`            | `<uni-progress>`                             |
| A measurement in a known range                          | Meter             | `meter`               | `<uni-meter>`                                |
| Dates, or a range, picked from months                   | Calendar          | `calendar`            | `<uni-calendar>`                             |
| A date typed, as in `<input type="date">`               | DateField         | `date-field`          | `<uni-date-field>`                           |
| A time typed, as in `<input type="time">`               | TimeField         | `time-field`          | `<uni-time-field>`                           |
| A date typed, or picked from a popup                    | DatePicker        | `date-picker`         | `<uni-date-picker>`                          |
| A list to pick from, always shown                       | Listbox           | `listbox`             | `<uni-listbox>`                              |
| One choice from a list behind a button                  | Select            | `select`              | `<uni-select>`                               |
| A choice from a list you type to filter                 | Combobox          | `combobox`            | `<uni-combobox>`                             |
| A text box that filters a list shown under it           | Autocomplete      | `autocomplete`        | `<uni-autocomplete>`                         |
| A button or a context menu with actions                 | Menu              | `menu`                | `<uni-menu>`                                 |
| A menu's list on its own, without a popup               | MenuList          | `menu-list`           | `<uni-menu-list>`                            |
| A search field over commands to run                     | CommandList       | `command-list`        | `<uni-command-list>`                         |
| Commands in a dialog that a shortcut opens (⌘K)         | CommandPalette    | `command-palette`     | `<uni-command-palette>`                      |
| Tags or chips to select or remove                       | TagGroup          | `tag-group`           | `<uni-tag-group>`                            |
| Values typed, or picked from a list, as tags            | TagField          | `tag-field`           | `<uni-tag-field>`                            |
| A modal window or a confirmation                        | Dialog            | `dialog`              | `<uni-dialog>`                               |
| A sheet from an edge of the screen, dragged by a finger | Drawer            | `drawer`              | `<uni-drawer>`                               |
| A panel anchored to a trigger                           | Popover           | `popover`             | `<uni-popover>`                              |
| A short hint on hover and focus                         | Tooltip           | `tooltip`             | `<uni-tooltip>`                              |
| Short messages: "Saved", "Deleted, Undo"                | ToastRegion       | `toast-region`        | `<uni-toast-region>`                         |
| One panel at a time, chosen from tabs                   | Tabs              | `tabs`                | `<uni-tabs>`                                 |
| Nested rows that open and close                         | Tree              | `tree`                | `<uni-tree>`                                 |
| Panels resized with handles between them                | Splitter          | `splitter`            | `<uni-splitter>`                             |
| Controls in one tab stop, arrows between them           | Toolbar           | `toolbar`             | `<uni-toolbar>`                              |
| A section shown and hidden by a button                  | Disclosure        | `disclosure`          | `<uni-disclosure>`                           |
| An accordion of such sections                           | DisclosureGroup   | `disclosure-group`    | `<uni-disclosure-group>`, `<uni-disclosure>` |
| A label, description and error for a control            | Field             | `field`               | `<uni-field>`                                |
| Values, checks, submit and reset                        | Form              | `form`                | `<uni-form>`                                 |

The hook is `use` and the name in PascalCase: `useSelect` from `@uniaria/react/select` or `@uniaria/vue/select`, with `useSelectState` beside it. Read the component's page for its parts, props and state attributes before you render it: `components/<entry name>.md` in the docs index (DisclosureGroup's is `components/disclosure.md`).

Toasts come from a queue, `export const toasts = createToastQueue()` from `@uniaria/core/toast-region`: render one region with it near the root of the page, and one more inside each modal dialog, whose page is inert. Any code calls `toasts.add({ title: 'Saved' })`.

A wheel picker, like the hour and minute drums of a time picker, is a Listbox whose list part you bind with `bindScrollPicker` from `@uniaria/core/dom` (`api/dom.md`, bindScrollPicker): the option at the center is the value.

Nothing here? Follow create-component.md for that part.

## 2. Render the parts

Every component is a root and its parts, which you render with your own elements. The component's page lists which parts it has and which are optional.

**React**: call the hook in the component, spread each part.

```tsx
import { useSelect } from '@uniaria/react/select';

const fruits = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

export function FruitSelect() {
  const fruit = useSelect({ items: fruits, placeholder: 'Pick a fruit' });
  return (
    <div {...fruit.parts.root}>
      <span {...fruit.parts.label}>Fruit</span>
      <button {...fruit.parts.trigger}>
        <span {...fruit.parts.value} />
      </button>
      <div {...fruit.parts.popover}>
        <div {...fruit.parts.list}>
          {fruits.map((item) => (
            <div key={item.key} {...fruit.getItemProps('option', item.key)}>
              {item.textValue}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

Write your own props after the spread, or merge them with `mergeProps(fruit.parts.trigger, { onKeyDown, ref })` from `@uniaria/react`: it chains handlers and refs, joins `className` and merges `style`.

**Vue**: call the composable in `<script setup>`, and pass props that change as a getter.

```vue
<script setup lang="ts">
import { useSwitch } from '@uniaria/vue/switch';

const props = defineProps<{ isOffline: boolean }>();
const wifi = useSwitch(() => ({
  isDisabled: props.isOffline,
  labelElementType: 'span',
}));
</script>

<template>
  <label v-bind="wifi.parts.root">
    <input v-bind="wifi.parts.input" name="wifi" />
    <span v-bind="wifi.parts.label">Wi-Fi</span>
  </label>
</template>
```

**Custom elements**: import the registering entry once, and mark the parts in your markup inside it: the root with `data-uni="<name>"` (an element of its own, never the custom element itself), every other part with `data-element` and its name capitalized, items with `data-key`.

```html
<uni-switch>
  <label data-uni="switch">
    <input data-element="Input" type="checkbox" name="wifi" />
    <span data-element="Label">Wi-Fi</span>
  </label>
</uni-switch>
<script type="module">
  import '@uniaria/elements/switch';
</script>
```

Attributes are the prop in kebab case without `is` or `should` (`disabled`, `default-selected`), properties keep the prop's name, and events are lowercase with the value in `detail` (`selectedchange`). Objects and functions, like `items`, are properties only. An element reads its starting state from your markup where HTML has one: `checked` on a radio or a checkbox (a radio group's value comes from its checked radio), `value` on an input, `href` on a link, and the tags of a `<uni-tag-field>` (their `data-key`s are its values). `<uni-tag-field>` never creates its tags: render one per value from its `tagschange` event's `detail`, each part with the tag's `data-key`, and keep the rows that stay. `<uni-toast-region>` never creates its toasts either: draw them in its root from `toastschange`, keyed by `toast.id`, and set its `queue` after you listen.

## 3. State

- **Uncontrolled:** `defaultValue`, `defaultSelected`, `defaultOpen`. The component owns the value from then on, and a form reset brings the default back.
- **Controlled:** `value` with `onValueChange(value, details)` (`isSelected` with `onSelectedChange`, `isOpen` with `onOpenChange`). Pass the new value back, or the component keeps the old one.
- **`details`:** `reason` (`press`, `option`, `typing`, `escape`…), `source` (`mouse`, `keyboard`, `agent`…), the `event`, and `cancel()`, which keeps an uncontrolled value as it was.
- **Reading state:** `useSelectState(fruit, (state) => state.isOpen)` renders again only when that value changes. Use it for content that changes, never for styling. On elements, read the property (`element.isOpen`).
- **Actions:** overlays take `open()` and `close()`: `fruit.actions.open()` in React and Vue, `element.open()` on elements. To wait for a confirmation, `await dialog.openForResult()` settles with `{ reason, returnValue }` when the dialog closes (`close(returnValue)` or a `method="dialog"` form's submitter).

## 4. Forms

Give each field a `name`. Inside a Form (`useForm`, with `OwnerProvider owner={form}` in React, or `<uni-form>`), the form holds the values by name, checks them and shows each field's errors; `handleSubmit(values, { signal })` gets the values. Without a Form, a native `<form>` submits what the fields write: Select and NumberField through their hidden `hiddenSelect` or `hiddenInput` part. Read `guide/forms.md` before a form with validation.

## 5. Overlays

- Render a Dialog's root on a `<dialog>`, and keep it in the tree: it opens in the top layer and makes the page inert.
- A Dialog or Popover opens from its own `trigger` part: render it on a `<button>`, which then presses as a Button does, and its `close` part closes it. A Tooltip shows for its `trigger` element, or for a UniAria component that takes it as its `tooltip` prop.
- Never move an overlay into a portal, and never mount it only while it's open: it animates in and out with `data-entering` and `data-exiting`.

## 6. Example: a settings form in React

```tsx
import { useButton } from '@uniaria/react/button';
import { useSwitch } from '@uniaria/react/switch';
import { useTextField } from '@uniaria/react/text-field';

export function Settings(props: { onSave(values: FormData): void }) {
  const name = useTextField({ defaultValue: 'Acme' });
  const renew = useSwitch({ defaultSelected: true, labelElementType: 'span' });
  const save = useButton({ type: 'submit' });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onSave(new FormData(event.currentTarget));
      }}
    >
      <div {...name.parts.root}>
        <label {...name.parts.label}>Display name</label>
        <input {...name.parts.input} name="name" />
      </div>
      <label {...renew.parts.root}>
        <input {...renew.parts.input} name="renew" />
        <span {...renew.parts.label}>Auto renew</span>
      </label>
      <button {...save.parts.root}>Save</button>
    </form>
  );
}
```

Typing and toggling here render nothing: the values live in the elements and the form reads them.
