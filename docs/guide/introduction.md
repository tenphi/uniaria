---
title: Introduction
description: What UniAria is, what it does for you, and the ideas behind it.
---

UniAria is a library of accessible component behavior. It gives a button, a
checkbox, a dialog or a combo box everything except its look: keyboard
handling, focus management, ARIA roles and states, dismissal, selection,
positioning and the small browser fixes that real users need. You bring the
markup and the CSS.

Each component's behavior is written once, in plain TypeScript, as a
_definition_. Three small adapters bind every definition to a framework:

- [`@uniaria/react`](../api/react.md): `useBehavior(definition, props)`
  returns props to spread onto your elements, and each component has a hook
  named after it (`useButton` from `@uniaria/react/button`).
- [`@uniaria/vue`](../api/vue.md): the same composables, with props to bind
  with `v-bind`.
- [`@uniaria/elements`](../api/elements.md): the components are also
  light-DOM custom elements, such as `<uni-button>`, that wrap your markup.
  They work in plain HTML and in any framework that renders HTML: Svelte,
  Angular, server templates.

Every adapter runs the same definition, and the same conformance tests check
each.

## Principles

**Behavior once, for every framework.** A design system that serves React and
something else today maintains two implementations of every widget, and
their accessibility drifts apart. With UniAria, a fix lands in one place.

**Your markup, your CSS.** UniAria adds no elements to your markup, with two
exceptions: a live region for announcements, and the options of Select's
hidden native `<select>`. It writes attributes to the elements you mark as
parts: ARIA attributes, the part markers (`data-uni` on the root,
`data-element` on the other parts), and state attributes such as
`data-pressed` or `data-open`. Your CSS targets those. See
[Styling](./styling.md).

**No re-renders for internal state.** Hovering a button, pressing it, moving
the highlight through a long list or opening a popover changes no React or
Vue state of yours. UniAria writes the change straight to the DOM. A component renders
again only for state it asks for, through a selector. See
[State](./state.md#reading-state).

**Native elements first.** A real `<button>`, `<input type="checkbox">` or
`<dialog>` sits under each component wherever HTML has one, so forms,
autofill, browser extensions and assistive technology get what they expect.
Overlays open in the browser's top layer with the Popover API and `<dialog>`,
so nothing is moved into a portal.

**Accessibility that is checked, not claimed.** Each component follows its
[WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/)
pattern, and React Aria is the reference for browser and screen-reader edge
cases. Conformance scenarios drive real mouse, touch and keyboard input in
Chromium, Firefox and WebKit and check what a screen reader would say, and
the form controls, overlays and lists have scenarios that run nightly against
VoiceOver and NVDA. See [Accessibility](./accessibility.md).

**Small and dependency-light.** Small utilities are written in-house. The only
runtime dependencies are `@internationalized/number` for NumberField's and
Slider's locale-aware numbers, and TanStack Virtual, bundled into the optional
`@uniaria/core/virtual` entry.

## What UniAria is not

- **Not a styling library.** The core and the adapters have no look. The
  optional `@uniaria/styles` package adds one, the
  [default styles](./default-styles.md), written against the same part
  markers and state attributes your own CSS would use, and nothing else
  depends on it. UniAria itself sets a style only where a behavior can't work
  without it, such as `touch-action` on pressable elements, and such rules
  yield to yours.
- **Not a form library you have to use.** Fields work in a plain `<form>`,
  or in none, and show the validation state you give them. The optional
  [Form](../components/form.mdx) holds their values by name, checks them and
  shows their errors. See [Forms](./forms.md).
- **Not a set of framework components.** In React and Vue you get a hook or
  a composable that returns props, not `<Button>` components, so your design
  system decides the component API.

For how these choices set UniAria apart from React Aria, Radix, Headless UI,
Base UI and Zag.js, and when one of them fits better, see
[Compared with others](./comparison.md).

## Components

UniAria covers Button (with link mode), ToggleButton, Form, Field, Fieldset,
TextField (inputs and text areas), NumberField, OneTimeCodeField, FileField, Checkbox, CheckboxGroup,
Switch, RadioGroup, Rating, Slider, ColorPicker (with ColorArea, ColorSlider, ColorField, ColorChannelField and ColorSwatchGroup), Progress, Meter, Calendar, DateField, TimeField, DatePicker, Splitter, Toolbar, Disclosure, DisclosureGroup,
Dialog, Drawer, Popover, Tooltip, ToastRegion, Listbox, Autocomplete, Select,
Combobox, Menu (with MenuList, its list on its own), CommandPalette (with CommandList, its list on its own), Tree, TagGroup, TagField
and Tabs. TextInput, the input inside the text fields, NumberInput, the
number input inside NumberField, and DateInput and TimeInput, the segments inside DateField and TimeField, have no element and are for your own
definitions and field layouts. See
[Components](../components/index.mdx) and
[Custom components](./custom-components.md#build-on-the-controls).

## Agents

The [agent bridge](./agents.md), `@uniaria/core/agent`, lets an AI agent
read the components on a page and operate them, a whole task in one call,
through the same definitions a person's input runs. For coding agents,
`@uniaria/core` ships its docs and a skill for building with UniAria: see
[Set up with your coding agent](./getting-started.mdx#set-up-with-your-coding-agent).

## Status

UniAria is a pre-release, at 0.x on npm. It is built by AI agents
and reviewed by its author, [@tenphi](https://github.com/tenphi), who also
made [Tasty](https://tasty.style) and [Glaze](https://glaze.tenphi.me). Its
first consumer is [Cube UI Kit](https://github.com/cube-js/cube-ui-kit). See [Contributing](../contributing/index.md)
for how the work is organized.
