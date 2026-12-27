---
title: State
description: Controlled and uncontrolled values, events, and reading state without re-renders.
---

A component's state has three sources: the props you pass, the values the
user changes (a checkbox's selection, a dialog's open state), and interaction
state UniAria tracks for you (hover, press, focus, highlight). This page
covers how each reaches your code.

## Props

Pass props to `useBehavior` in React; they update on every render. In Vue,
pass them as a getter (`() => ({ isDisabled: props.isSaving })`), which
follows the props and refs it reads. On a custom element, set the attribute or
the property of the same name:

| Prop                        | Attribute                | Property                    |
| --------------------------- | ------------------------ | --------------------------- |
| `isDisabled`                | `disabled`               | `isDisabled`                |
| `shouldPreventFocusOnPress` | `prevent-focus-on-press` | `shouldPreventFocusOnPress` |
| `positionArea`              | `position-area`          | `positionArea`              |
| `items`                     | none: an object          | `items`                     |

Attributes are the prop name in kebab case, without an `is` or `should`
prefix. A boolean attribute is true when present, so `disabled` and
`disabled=""` both disable; for a prop that is on by default, `"false"` turns
it off (`dismissable="false"`). Objects, arrays and functions are properties
only.

## Values the user changes

Values the user can change are _bindable_: you either let the component own
them (uncontrolled) or own them yourself (controlled). Each has a change event
named after the value without its `is` prefix: `isOpen` changes through
`openChange`, `isSelected` through `selectedChange`, `value` through
`valueChange`.

In React:

```tsx
import { useCheckbox } from '@uniaria/react/checkbox';
import { useDialog } from '@uniaria/react/dialog';

// Uncontrolled: seeded once by `default<Name>`, then owned by the component.
const terms = useCheckbox({
  defaultSelected: false,
  onSelectedChange: (isSelected) => track('terms', isSelected),
});

// Controlled: you pass the value and update it from the change callback.
const [isOpen, setOpen] = useState(false);
const settings = useDialog({ isOpen, onOpenChange: setOpen });
```

In Vue, the same props, with a getter for the controlled one; `defineModel()`
turns it into your component's `v-model` (see [Vue](../api/vue.md#v-model)):

```ts
const terms = useCheckbox({
  defaultSelected: false,
  onSelectedChange: (isSelected) => track('terms', isSelected),
});

const isOpen = ref(false);
const settings = useDialog(() => ({
  isOpen: isOpen.value,
  onOpenChange: (open) => (isOpen.value = open),
}));
```

On a custom element, the `default-<name>` attribute seeds an uncontrolled
value, setting the property makes it controlled, and reading the property
gives the current value either way, like a native input's `value`. Writing
back what you read (`el.value = el.value`) controls it too:

```html
<uni-checkbox default-selected>…</uni-checkbox>

<script type="module">
  const settings = document.querySelector('uni-dialog');
  settings.isOpen = false;
  settings.addEventListener('openchange', (event) => {
    if (event.detail || confirmLeaving()) settings.isOpen = event.detail;
  });
</script>
```

A default applies until the first change, like a form control's `value`
attribute. When the value is controlled, a change event is a request: the
component calls it and waits for the new value from you. If you don't pass
one back, nothing changes, which is how you veto a change.

On elements, the starting value often comes from your markup instead: a
checkbox reads its input's `checked` attribute, a text field its input's
`value`. Each component page lists what it reads.

## Why a value changed

Every change callback gets a second argument, the change's details:

```tsx
const menu = usePopover({
  onOpenChange: (isOpen, details) => {
    // Kept open while the form inside has unsaved changes.
    if (!isOpen && details.reason === 'outside' && isDirty()) details.cancel();
  },
});
```

| Detail       | What it tells you                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reason`     | What asked for the change: `press`, `input`, `option`, `navigation`, `step`, `trigger`, `escape`, `outside`, `timeout`, `reset`, `drag`, `action`, … |
| `source`     | Who asked: `keyboard`, `mouse`, `touch`, `pen`, `virtual` (a screen reader), `programmatic` (code) or `agent`                                        |
| `event`      | The DOM event behind it, when there is one                                                                                                           |
| `cancel()`   | Vetoes the change                                                                                                                                    |
| `isCanceled` | Whether it was cancelled                                                                                                                             |

- **Cancelling an uncontrolled change** puts the value back before anything
  renders: no state attribute changes, and an element the browser had
  already changed (a checkbox's `checked`, an input's text) goes back too.
  Listeners still see the new value while the callback runs.
- **A controlled value** changes only when you pass it back, so its change is
  a request already; `cancel()` only records it. A value bound to a form is
  the form's.
- **`action`** with the source `programmatic` is a change your own code asked
  for: `open()`, `close()`, `setValue()`. `virtual` is for analytics and focus
  decisions: components never behave differently for it.

On a custom element, a change event is cancelable and carries the same
details as properties: `event.reason`, `event.source`, and `event.event`
for the DOM event behind it. `event.detail` is still the value, and
`event.preventDefault()` cancels the change:

```js
popover.addEventListener('openchange', (event) => {
  if (!event.detail && event.reason === 'outside' && isDirty()) {
    event.preventDefault();
  }
});
```

Each component reports these reasons:

| Component                       | Value               | Reasons                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkbox, Switch, CheckboxGroup | selected, value     | `press`, `reset`                                                                                                                                                                                                                                                                                         |
| ToggleButton                    | `isSelected`        | `press`                                                                                                                                                                                                                                                                                                  |
| RadioGroup                      | `value`             | `press`, `navigation` (arrow keys), `reset`                                                                                                                                                                                                                                                              |
| Rating                          | `value`             | `press`, `navigation` (arrow keys), `clear` (the clear button, Backspace, Delete, an agent's), `reset`, `action`                                                                                                                                                                                         |
| TextInput, TextField            | `value`             | `input`, `clear` (TextField's clear button and Escape), `reset`                                                                                                                                                                                                                                          |
| OneTimeCodeField                | `value`             | `input`, `reset`, `action` and `clear` (an agent's)                                                                                                                                                                                                                                                      |
| NumberInput, NumberField        | `value`             | `step`, `scrub` (the scrub area, and Escape back), `commit` (typed text on blur, Enter or paste), `reset`                                                                                                                                                                                                |
| Listbox                         | `value`             | `option`, `navigation` (Shift+arrows, Ctrl+A)                                                                                                                                                                                                                                                            |
| Select                          | `value`             | `option`, `navigation` (arrows and typing on the closed trigger), `input` (autofill), `reset`                                                                                                                                                                                                            |
| Select                          | `isOpen`            | `trigger`, `option`, `escape`, `outside`, `blur`, `scroll`, `parent`, `browser`, `action`                                                                                                                                                                                                                |
| Combobox                        | `value`             | `option`, `blur`, `reset`                                                                                                                                                                                                                                                                                |
| Combobox                        | `inputValue`        | `input`, `option`, `clear`, `blur`, `reset`, `action` (a value set in code writes its text)                                                                                                                                                                                                              |
| Combobox                        | `isOpen`            | `trigger`, `typing`, `focus`, `option`, `escape`, `outside`, `blur`, `scroll`, `parent`, `browser`, `reset`, `action`                                                                                                                                                                                    |
| Autocomplete                    | `value`             | `option`                                                                                                                                                                                                                                                                                                 |
| Autocomplete                    | `inputValue`        | `input`, `clear`, `reset`                                                                                                                                                                                                                                                                                |
| Popover                         | `isOpen`            | `trigger`, `escape`, `outside`, `blur`, `scroll`, `close`, `parent`, `browser`, `action`                                                                                                                                                                                                                 |
| Dialog                          | `isOpen`            | `trigger`, `escape`, `outside`, `close` (a `method="dialog"` submit too), `parent`, `browser`, `action`                                                                                                                                                                                                  |
| Tooltip                         | `isOpen`            | `hover`, `focus`, `trigger`, `escape`, `action`                                                                                                                                                                                                                                                          |
| Tabs                            | `value`             | `option` (a press, Enter or Space), `navigation` (arrows, Home and End), `action`                                                                                                                                                                                                                        |
| FileField                       | `value`             | `input` (the dialog, or files in the input as the page starts), `clear` (a remove button, the clear button), `reset`, `action`                                                                                                                                                                           |
| Slider                          | `value`             | `drag` (a thumb, and Escape back), `press` (the track), `step` (a key), `input` (a phone's screen reader), `reset`, `action`                                                                                                                                                                             |
| ColorPicker                     | `value`             | `press` and `drag` (an area or a slider inside, and Escape back), `step` (a key), `input` (a phone's screen reader), `commit` (typed text), `scrub` (a drag on a number field), `navigation` (an arrow key on swatches), `reset`, `option` (the eye dropper), `clear` (its button, an agent's), `action` |
| ColorPicker                     | `isOpen`            | As Popover's, and `option` (a swatch)                                                                                                                                                                                                                                                                    |
| ColorArea, ColorSlider          | `value`             | `press`, `drag` (also Escape back), `step` (a key), `input` (a phone's screen reader), `action`                                                                                                                                                                                                          |
| ColorField                      | `value`             | `commit` (Enter, or focus leaving), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                                                                              |
| ColorChannelField               | `value`             | `step`, `scrub` (also Escape back), `commit` (a typed number), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                                                   |
| ColorSwatchGroup                | `value`             | `press`, `navigation` (an arrow key), `reset`, `action`                                                                                                                                                                                                                                                  |
| Calendar                        | `value`             | `option` (a pick), `drag` (a range), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                                                                             |
| Calendar                        | `month`             | `step` (Previous and Next), `navigation` (a key), `option` (a day of another month, a select), `drag`, `action`                                                                                                                                                                                          |
| DateField, TimeField            | `value`             | `input` (typed, deleted or pasted), `step`, `commit` (what was half typed, on leaving or Enter), `reset`, `action`, `clear` (an agent's)                                                                                                                                                                 |
| DatePicker                      | `value`             | `option` (a pick), and DateField's                                                                                                                                                                                                                                                                       |
| DatePicker                      | `isOpen`            | `trigger` (the button, a press on the field, Alt + Arrow Down), `input` (typing), `option` (a pick), `commit` (Enter), `escape`, `outside`, `close`, `blur`, `scroll`, `browser`, `parent`, `action`                                                                                                     |
| Disclosure                      | `isExpanded`        | `trigger`, `browser` (find in page), `action`                                                                                                                                                                                                                                                            |
| DisclosureGroup                 | `value`             | `trigger`, `browser` (find in page), `action`                                                                                                                                                                                                                                                            |
| Field                           | `value`             | `input`, `action`                                                                                                                                                                                                                                                                                        |
| ToastRegion                     | `dismiss`, an event | `timeout`, `close`, `press` (its action), `escape`, `action`                                                                                                                                                                                                                                             |

A change an [agent](./agents.md) makes has the source `agent` and the reason
`action`: `clear` when it clears a value, and `step` for a number field's
steppers.

## Events

Components report what happened through events, typed per component:

| In React and Vue props | On a custom element                           |
| ---------------------- | --------------------------------------------- |
| `onPress: (e) => …`    | `addEventListener('press', (e) => …)`         |
| `onSelectedChange: …`  | `selectedchange`, the value in `event.detail` |
| `onFocusChange: …`     | `focuschange`                                 |

DOM events are the camelCase name in lowercase. They bubble, aren't
`composed`, and carry their value in `detail`. In React and Vue, callbacks are
read when they run, so inline functions are fine: there is nothing to
memoize. In Vue they are props, not emits; call `emit` from one to pass the
event on.

### Actions that wait

A few callbacks run an action a person asked for: Button's `press`, `action`
on MenuList, Menu and CommandList, and the `onAction` of a
[toast](../components/toast-region.mdx#actions). Their callback gets a second argument, the action's
details, and the action can wait:

```tsx
const save = useButton({
  // Pending until the request settles.
  onPress: () => saveDocument(),
});
```

| Detail               | What it tells you or does                        |
| -------------------- | ------------------------------------------------ |
| `source`             | Who ran it, as a change's source                 |
| `event`              | The DOM event behind it, when there is one       |
| `waitUntil(promise)` | Keeps the action pending until `promise` settles |

A Promise the callback returns, or passes to `waitUntil()` while it runs,
keeps the button or the menu item pending until it settles; several settle
together. While pending it refuses to run again, carries `aria-disabled`,
`aria-busy` and `data-pending`, and screen readers hear "Loading" once it
has waited a second (`pendingAnnouncement`). A rejection ends pending
without an unhandled rejection; show the error from your callback. The
Promise a dialog's `openForResult()` returns isn't waited for: it settles
when the dialog closes.

On a custom element the event carries `source`, `event` and `waitUntil()` as
properties. Call `event.waitUntil()` while the listener runs; a later call
throws:

```js
button.addEventListener('press', (event) => {
  event.waitUntil(fetch('/api/save', { method: 'POST' }));
});
```

## Reading state

Each component exposes its _public state_: the values listed in the State
table of its page, such as `isPressed`, `isFocusVisible`, `isOpen` or
`focusedKey`. Interaction state changes often, so UniAria writes it to
the DOM as [state attributes](./styling.md#state-attributes) without
rendering anything. Read it in code only when a render or a script needs it.

### In React

Each component's state hook, such as `usePopoverState` or `useSelectState`,
is `useBehaviorState` typed for the component. It selects one value and
renders the component again only when that value changes:

```tsx
import { usePopover, usePopoverState } from '@uniaria/react/popover';

function Menu() {
  const menu = usePopover();
  const isOpen = usePopoverState(menu, (state) => state.isOpen);

  return (
    <>
      <button {...menu.parts.trigger}>Options</button>
      <div {...menu.parts.root}>{isOpen && <ExpensiveContent />}</div>
    </>
  );
}
```

Select the smallest value you need. A selector that builds a new object each
time renders again on every change; pass an `isEqual` function as the third
argument to compare such values yourself. Never select the whole state.

Hovering, pressing, focusing, moving a highlight or opening an overlay renders
the component zero times unless a selector asks for that value. UniAria's own
tests count renders to keep it that way.

### In Vue

The state composable, `usePopoverState` here (`useBehaviorState` typed for
the component), returns a read-only ref of one selected value. A template
that reads it renders again only when that value changes:

```vue
<script setup lang="ts">
import { usePopover, usePopoverState } from '@uniaria/vue/popover';

import ExpensiveContent from './ExpensiveContent.vue';

const menu = usePopover();
const isOpen = usePopoverState(menu, (state) => state.isOpen);
</script>

<template>
  <button v-bind="menu.parts.trigger">Options</button>
  <div v-bind="menu.parts.root"><ExpensiveContent v-if="isOpen" /></div>
</template>
```

The same rules hold: select the smallest value, and pass an `isEqual` for one
built anew each time. The rest of the state reaches the elements without
rendering the component, and Vue's tests count renders as React's do.

### On custom elements

Listen for the component's events, or read the state when you need it:

```js
const select = document.querySelector('uni-select');
select.addEventListener('openchange', () => {
  const { isOpen, value } = select.instance.getState();
  console.log(isOpen, value);
});
```

For state without an event of its own, `element.instance.subscribe(listener)`
calls `listener` after every change; read `getState()` inside it, and call
the function it returns to stop.
