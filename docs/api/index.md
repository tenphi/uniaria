---
title: Packages
description: The UniAria packages and their entry points.
---

UniAria is six packages. `@uniaria/core` holds every component's behavior;
the three adapters bind it to React, to Vue and to custom elements; `@uniaria/testing`
checks an adapter or a component against real input and screen readers;
`@uniaria/styles` is an optional look for every component.

| Package             | What it is                                                                                                    | Install it when                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `@uniaria/core`     | The runtime, the DOM layer, collections and one definition per component                                      | Always: the adapters depend on it                               |
| `@uniaria/react`    | A named hook per component (`useButton`), `useBehavior`, `useBehaviorState`, `mergeProps` and `OwnerProvider` | You render with React                                           |
| `@uniaria/vue`      | A named composable per component (`useButton`), `useBehavior` and `useBehaviorState`                          | You render with Vue                                             |
| `@uniaria/elements` | `defineElement` and a registering entry per component element                                                 | You render HTML: plain pages, server templates, Svelte, Angular |
| `@uniaria/testing`  | The conformance runner, the mount contract, real input and screen-reader helpers                              | You write an adapter or test your own components                |
| `@uniaria/styles`   | Default styles: prebuilt CSS, a CSS builder, Tasty style objects and the palette                              | You want a look to start from                                   |

## Entry points

Each package exposes only the entries below (its `package.json` `exports`).
Import from these paths, never from files inside a package.

| Entry                           | Exports                                                                                                                                                                  | Reference                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `@uniaria/core`                 | `defineBehavior`, `prop`, `bindable`, `event`, `createInstance` and the runtime types                                                                                    | [Runtime](./core.md)                                             |
| `@uniaria/core/dom`             | `configure` for page-wide settings; interactions, focus, layers, positioning and the announcer for definition authors; the binder and part discovery for adapter authors | [DOM layer](./dom.md)                                            |
| `@uniaria/core/collections`     | `createListCollection`, `createSelection`, `arrowDirection`, `createTypeahead`, `findByText`                                                                             | [Collections](./collections.md)                                  |
| `@uniaria/core/virtual`         | `virtualizer`, the engine a virtualized Listbox, Autocomplete, Select, Combobox or `createVirtualizer` takes                                                             | [Collections](./collections.md#virtualization)                   |
| `@uniaria/core/agent`           | `createAgent`, `registerTools`, `agentTools`, `observe`, `elementOf` and the protocol types, for an AI agent that operates the page                                      | [Agent bridge](./agent.md)                                       |
| `@uniaria/core/history`         | `createHistory`, `stageChanges`, `createStagedPreview` and `describeEntry` on top of the agent bridge, and `createUndoStack`                                             | [History](./history.md)                                          |
| `@uniaria/core/async-options`   | `createAsyncOptions`, options loaded for what the user types                                                                                                             | [Async options](./async-options.md)                              |
| `@uniaria/core/colors`          | `parseColor`, `formatColor`, `isSameColor`, `colorName`, `contrastRatio`: colors as CSS text                                                                             | [Colors](./colors.md)                                            |
| `@uniaria/core/dates`           | `addDays`, `addMonths`, `startOfWeek`, `startOfMonth`, `endOfMonth`, `isISODate`: date math on ISO strings                                                               | [Dates](./dates.md)                                              |
| `@uniaria/core/gesture`         | `createVelocityTracker`, `projectDistance`, `solveSpring`, `rubberBand`, `sectorOf`: the math of throws, springs, stretches and directions                               | [Gestures](./gesture.md)                                         |
| `@uniaria/core/motion`          | `springEasing`, `createSpring`, `createLayoutMotion`: springs as CSS, springs you can catch halfway, and items that slide                                                | [Motion](./motion.md)                                            |
| `@uniaria/core/preferences`     | `createPreference`, `createColorScheme`, `createPointerKind` and the storages (`createLocalStorage` and its siblings)                                                    | [Preferences](./preferences.md)                                  |
| `@uniaria/core/<component>`     | One definition, plus its `<Name>Props` and `<Name>State` types (table below)                                                                                             | The component's page                                             |
| `@uniaria/react`                | `useBehavior`, `useBehaviorState`, `mergeProps`, `OwnerProvider`                                                                                                         | [React](./react.md)                                              |
| `@uniaria/react/<component>`    | The component's named hooks, `use<Name>` and `use<Name>State`, and its `<Name>Handle` type                                                                               | [React](./react.md#named-hooks)                                  |
| `@uniaria/react/async-options`  | `useAsyncOptions`                                                                                                                                                        | [Async options](./async-options.md#useasyncoptions)              |
| `@uniaria/react/motion`         | `useSpring`                                                                                                                                                              | [Motion](./motion.md#usespring)                                  |
| `@uniaria/vue`                  | `useBehavior`, `useBehaviorState`                                                                                                                                        | [Vue](./vue.md)                                                  |
| `@uniaria/vue/<component>`      | The component's named composables, `use<Name>` and `use<Name>State`, and its `<Name>Handle` type                                                                         | [Vue](./vue.md#named-composables)                                |
| `@uniaria/vue/async-options`    | `useAsyncOptions`                                                                                                                                                        | [Async options](./async-options.md#useasyncoptions)              |
| `@uniaria/vue/motion`           | `useSpring`                                                                                                                                                              | [Motion](./motion.md#usespring)                                  |
| `@uniaria/elements`             | `defineElement` and the element types                                                                                                                                    | [Custom elements](./elements.md)                                 |
| `@uniaria/elements/<component>` | Registers `<uni-<component>>` on import, and exports its class and element type                                                                                          | [Custom elements](./elements.md#registering-entries)             |
| `@uniaria/testing`              | `defineConformance`, the templates (`h`, `nested`, `rows`) and the mount contract types                                                                                  | [Testing](./testing.md)                                          |
| `@uniaria/testing/browser`      | `runConformance`, real input, spoken output and [`checkPattern`](./testing.md#checking-a-pattern), for Vitest browser mode                                               | [Testing](./testing.md#running-suites)                           |
| `@uniaria/testing/commands`     | `uniCommands` and `screenReaderCommands`, the Playwright commands for your Vitest config                                                                                 | [Testing](./testing.md#running-suites)                           |
| `@uniaria/styles/css`           | The prebuilt stylesheets: everything, `layered`, `tokens.css`, `components.css`, one per component and `positioning.css`                                                 | [Default styles](../guide/default-styles.md#prebuilt-css)        |
| `@uniaria/styles/build`         | `buildCss()`, the stylesheets built with your tokens, palette and overrides, in Node                                                                                     | [Default styles](../guide/default-styles.md#customized-css)      |
| `@uniaria/styles`               | The Tasty style object of every component, also one per subpath (`@uniaria/styles/checkbox`)                                                                             | [Default styles](../guide/default-styles.md#tasty-style-objects) |
| `@uniaria/styles/palette`       | `createPalette()` from Glaze seeds and `paletteCss()`, for colors of your own                                                                                            | [Theming](../guide/theming.mdx#your-palette)                     |
| `@uniaria/styles/tasty`         | `uniaria()`, the Tasty plugin that adds the tokens and the palette to Tasty's runtime                                                                                    | [Theming](../guide/theming.mdx#in-tastys-runtime)                |

### Components

Every component has a subpath of `@uniaria/core` that exports its definition,
and every one but TextInput, NumberInput and DateInput a registering entry of the same
name in `@uniaria/elements`. TextInput is the native input inside the text
fields, NumberInput the number input inside NumberField, and DateInput and TimeInput the segments inside DateField and TimeField, for definitions
and field layouts that compose them.

| Subpath               | Definition               | Element                     | Page                                                                                 |
| --------------------- | ------------------------ | --------------------------- | ------------------------------------------------------------------------------------ |
| `button`              | `button`                 | `<uni-button>`              | [Button](../components/button.mdx)                                                   |
| `toggle-button`       | `toggleButton`           | `<uni-toggle-button>`       | [ToggleButton](../components/toggle-button.mdx)                                      |
| `form`                | `form`                   | `<uni-form>`                | [Form](../components/form.mdx)                                                       |
| `field`               | `field`                  | `<uni-field>`               | [Field](../components/field.mdx)                                                     |
| `text-input`          | `textInput`              | None                        | [Custom components](../guide/custom-components.md#build-on-the-controls)             |
| `text-field`          | `textField`              | `<uni-text-field>`          | [TextField](../components/text-field.mdx)                                            |
| `number-input`        | `numberInput`            | None                        | [Custom components](../guide/custom-components.md#a-number-in-your-own-field-layout) |
| `number-field`        | `numberField`            | `<uni-number-field>`        | [NumberField](../components/number-field.mdx)                                        |
| `file-field`          | `fileField`              | `<uni-file-field>`          | [FileField](../components/file-field.mdx)                                            |
| `one-time-code-field` | `one-time-code-field`    | `<uni-one-time-code-field>` | [OneTimeCodeField](../components/one-time-code-field.mdx)                            |
| `checkbox`            | `checkbox`               | `<uni-checkbox>`            | [Checkbox](../components/checkbox.mdx)                                               |
| `checkbox-group`      | `checkboxGroup`          | `<uni-checkbox-group>`      | [CheckboxGroup](../components/checkbox-group.mdx)                                    |
| `switch`              | `toggleSwitch`           | `<uni-switch>`              | [Switch](../components/switch.mdx)                                                   |
| `radio-group`         | `radioGroup`             | `<uni-radio-group>`         | [RadioGroup](../components/radio-group.mdx)                                          |
| `radio`               | `radio`                  | `<uni-radio>`               | [RadioGroup](../components/radio-group.mdx)                                          |
| `rating`              | `rating`, `ratingValues` | `<uni-rating>`              | [Rating](../components/rating.mdx)                                                   |
| `slider`              | `slider`                 | `<uni-slider>`              | [Slider](../components/slider.mdx)                                                   |
| `color-picker`        | `colorPicker`            | `<uni-color-picker>`        | [ColorPicker](../components/color-picker.mdx)                                        |
| `color-area`          | `colorArea`              | `<uni-color-area>`          | [ColorArea](../components/color-area.mdx)                                            |
| `color-slider`        | `colorSlider`            | `<uni-color-slider>`        | [ColorSlider](../components/color-slider.mdx)                                        |
| `color-field`         | `colorField`             | `<uni-color-field>`         | [ColorField](../components/color-field.mdx)                                          |
| `color-channel-field` | `colorChannelField`      | `<uni-color-channel-field>` | [ColorChannelField](../components/color-channel-field.mdx)                           |
| `color-swatch-group`  | `colorSwatchGroup`       | `<uni-color-swatch-group>`  | [ColorSwatchGroup](../components/color-swatch-group.mdx)                             |
| `progress`            | `progress`               | `<uni-progress>`            | [Progress](../components/progress.mdx)                                               |
| `meter`               | `meter`                  | `<uni-meter>`               | [Meter](../components/meter.mdx)                                                     |
| `calendar`            | `calendar`               | `<uni-calendar>`            | [Calendar](../components/calendar.mdx)                                               |
| `date-input`          | `dateInput`              | None                        | [Custom components](../guide/custom-components.md#build-on-the-controls)             |
| `time-input`          | `timeInput`              | None                        | [Custom components](../guide/custom-components.md#build-on-the-controls)             |
| `date-field`          | `dateField`              | `<uni-date-field>`          | [DateField](../components/date-field.mdx)                                            |
| `time-field`          | `timeField`              | `<uni-time-field>`          | [TimeField](../components/time-field.mdx)                                            |
| `date-picker`         | `datePicker`             | `<uni-date-picker>`         | [DatePicker](../components/date-picker.mdx)                                          |
| `splitter`            | `splitter`               | `<uni-splitter>`            | [Splitter](../components/splitter.mdx)                                               |
| `toolbar`             | `toolbar`                | `<uni-toolbar>`             | [Toolbar](../components/toolbar.mdx)                                                 |
| `disclosure`          | `disclosure`             | `<uni-disclosure>`          | [Disclosure](../components/disclosure.mdx)                                           |
| `disclosure-group`    | `disclosureGroup`        | `<uni-disclosure-group>`    | [Disclosure](../components/disclosure.mdx)                                           |
| `dialog`              | `dialog`                 | `<uni-dialog>`              | [Dialog](../components/dialog.mdx)                                                   |
| `drawer`              | `drawer`                 | `<uni-drawer>`              | [Drawer](../components/drawer.mdx)                                                   |
| `popover`             | `popover`                | `<uni-popover>`             | [Popover](../components/popover.mdx)                                                 |
| `tooltip`             | `tooltip`                | `<uni-tooltip>`             | [Tooltip](../components/tooltip.mdx)                                                 |
| `toast-region`        | `toastRegion`            | `<uni-toast-region>`        | [ToastRegion](../components/toast-region.mdx)                                        |
| `listbox`             | `listbox`                | `<uni-listbox>`             | [Listbox](../components/listbox.mdx)                                                 |
| `autocomplete`        | `autocomplete`           | `<uni-autocomplete>`        | [Autocomplete](../components/autocomplete.mdx)                                       |
| `select`              | `select`                 | `<uni-select>`              | [Select](../components/select.mdx)                                                   |
| `combobox`            | `combobox`               | `<uni-combobox>`            | [Combobox](../components/combobox.mdx)                                               |
| `tabs`                | `tabs`                   | `<uni-tabs>`                | [Tabs](../components/tabs.mdx)                                                       |
| `menu-list`           | `menuList`               | `<uni-menu-list>`           | [MenuList](../components/menu-list.mdx)                                              |
| `menu`                | `menu`                   | `<uni-menu>`                | [Menu](../components/menu.mdx)                                                       |
| `command-list`        | `commandList`            | `<uni-command-list>`        | [CommandList](../components/command-list.mdx)                                        |
| `command-palette`     | `commandPalette`         | `<uni-command-palette>`     | [CommandPalette](../components/command-palette.mdx)                                  |
| `tag-group`           | `tagGroup`               | `<uni-tag-group>`           | [TagGroup](../components/tag-group.mdx)                                              |
| `tag-field`           | `tagField`               | `<uni-tag-field>`           | [TagField](../components/tag-field.mdx)                                              |
| `tree`                | `tree`                   | `<uni-tree>`                | [Tree](../components/tree.mdx)                                                       |

Switch's definition is `toggleSwitch` because `switch` is a reserved word.
`@uniaria/core/tooltip` also exports `tooltipLink`, the key other components
take a tooltip through (see [links](./core.md#owners-and-links)). A
definition of your own that takes one calls
`linkTooltip(ctx, { hover, focus, anchor?, text?, textFallback? })` in
`setup()`: it hands the tooltip the parts it opens from, is placed against
and reads its text from (`textFallback`, `focus` by default, while no
`text` part is rendered; `null` for none), and returns `describedBy()` and `labelledBy()`, the tooltip's id for
the `focus` part's `aria-describedby` or `aria-labelledby`.
`@uniaria/core/toast-region` exports `createToastQueue()`, the list of toasts a
region shows ([The queue](../components/toast-region.mdx#the-queue)).
`@uniaria/core/form` exports `formLink`, the key a field of your own finds
its form through (see
[A field of your own](../guide/custom-components.md#a-field-of-your-own)).

```ts
import { checkbox } from '@uniaria/core/checkbox';
import type { CheckboxProps, CheckboxState } from '@uniaria/core/checkbox';
```

## Dependencies

| Package             | Dependencies                                       | Peer dependencies                                                                                                                |
| ------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@uniaria/core`     | `@internationalized/number` (NumberField, Slider)  | None                                                                                                                             |
| `@uniaria/react`    | `@uniaria/core`                                    | `react` `^18.0.0 \|\| ^19.0.0`                                                                                                   |
| `@uniaria/vue`      | `@uniaria/core`                                    | `vue` `^3.5.0`                                                                                                                   |
| `@uniaria/elements` | `@uniaria/core`                                    | None                                                                                                                             |
| `@uniaria/testing`  | `@uniaria/core`, `@guidepup/virtual-screen-reader` | `vitest` `^5.0.0`; `@vitest/browser-playwright` `^5.0.0` and `@guidepup/guidepup` `^0.40.0` (real screen readers only), optional |
| `@uniaria/styles`   | None                                               | `@tenphi/tasty` `^3.12.0` and `@tenphi/glaze` `^2.0.1 \|\| ^3.0.0`, optional                                                     |

`@uniaria/core/virtual` bundles one pinned version of
`@tanstack/virtual-core`, so there is nothing extra to install, and only code
that imports `@uniaria/core/virtual` loads it. `@uniaria/elements` needs no
framework. `@uniaria/react` needs `react` only; it doesn't import
`react-dom`. `@uniaria/styles`' prebuilt CSS needs neither of its peers: add
Tasty and Glaze only for the outputs that use them.

## Format and versions

- **ES modules only.** Every entry is ESM compiled to ES2022, with `.d.ts`
  types and source maps. There is no CommonJS build. The packages require
  Node 22 or later wherever Node loads them.
- **Tree-shakable.** `@uniaria/core`, `@uniaria/react`, `@uniaria/vue` and
  `@uniaria/testing` have no side effects. In `@uniaria/elements` only the
  registering entries do (they define an element), and they are listed in
  its `sideEffects`; in `@uniaria/styles`, only the stylesheets.
- **One version.** The six packages are released together under one version
  number. Install the same version of each.
- **Several copies on one page.** Page-wide state (the layer stack, focus
  scopes, the input-modality tracker, the live announcer, scroll lock and the
  [settings](./dom.md#settings)) is stored under `Symbol.for('@uniaria/…')`
  keys, so two copies of UniAria on one page share it instead of fighting.

UniAria is a pre-release: every package is at 0.x, and its API can change
in any 0.x version.

## Server rendering

Every entry imports in Node without a DOM: nothing touches `document` or
`window` when a module loads, and each entry has a test that imports it
without one.

- `@uniaria/react` renders complete HTML on the server: attributes, ids,
  ARIA state and the starting values of form controls. Effects never run
  there. See [React](./react.md#server-rendering) and
  [Server rendering](../guide/server-rendering.md).
- `@uniaria/vue` renders the same through `vue/server-renderer`, and Vue
  hydrates it without a second render. See
  [Vue](./vue.md#server-rendering).
- `@uniaria/elements` defines nothing on the server: `defineElement` returns
  `undefined` where there is no `customElements`, and so does each registering
  entry's class export. The markup you render on the server is the markup the
  element upgrades in the browser.
- `@uniaria/testing` is safe to import anywhere. `@uniaria/testing/browser`
  runs only in Vitest's browser mode and `@uniaria/testing/commands` only in
  Node, inside your Vitest config.
