# @uniaria/styles

## 0.12.0

### Minor Changes

- [#203](https://github.com/tenphi/uniaria/pull/203) [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea) Thanks [@tenphi](https://github.com/tenphi)! - Combobox's box around the input and the button is now the `wrapper` part (`data-element="Wrapper"`), as in TextField and NumberField: rename `parts.anchor` to `parts.wrapper` and `data-element="Anchor"` to `data-element="Wrapper"` in your markup and CSS. A press on the wrapper outside the input and the button now focuses the input. Autocomplete gains the same optional `wrapper` part, with its state attributes.

- [#209](https://github.com/tenphi/uniaria/pull/209) [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03) Thanks [@tenphi](https://github.com/tenphi)! - New component: Slider (`@uniaria/core/slider`, `useSlider` in `@uniaria/react/slider` and `@uniaria/vue/slider`, `<uni-slider>` in `@uniaria/elements/slider`, and default styles in `@uniaria/styles/slider`). It picks a number, or a range with a pair, by dragging thumbs along a track. Each thumb holds a native range input that takes focus and the keys, submits the value and lets a phone's screen reader adjust it. UniAria writes `--slider-position` on each thumb and `--slider-start` and `--slider-end` on the root, so a drag renders nothing. `valueChange` reports every change with its reason (`drag`, `press`, `step`, `input`, `reset`, `action`), and `valueCommit` reports once the change is done. It also has read-only, a gap between a range's thumbs, Escape to undo a drag, and an agent bridge `slider` with `setValue`.

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

### Minor Changes

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

## 0.5.1

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

### Minor Changes

- [#65](https://github.com/tenphi/uniaria/pull/65) [`aa23750`](https://github.com/tenphi/uniaria/commit/aa2375095e3e50ce421cbed70bd7a2352832a8cc) Thanks [@tenphi](https://github.com/tenphi)! - Support Glaze 3 alongside Glaze 2 and build the default palette with Glaze 3.
  The palette's contrast-solved colors and shadows change with Glaze's new tone
  solver. Keep the backdrop below 60% opacity, dim white pages in high contrast,
  and avoid unreachable shadows on high-contrast black. Existing color roles,
  scheme selectors and component styles stay compatible.

## 0.3.0

### Minor Changes

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete's look (`@uniaria/styles/autocomplete`): the input drawn as a
  field's, with the list under it, and the empty text inside the list's box.

- [#16](https://github.com/tenphi/uniaria/pull/16) [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813) Thanks [@tenphi](https://github.com/tenphi)! - The item look: a button or trigger with a label part, and an option with an
  `optionLabel`, lays out its icon, label, description and hint on a grid, one
  line each with an ellipsis; a frame holds its extras over the button's end.
  Options without a label part cut their text to one line too. Quiet buttons
  take the text color around them and mix their hover and press fills from it
  (`--uni-quiet-hover` and `--uni-quiet-pressed`), so they read on any fill.

### Patch Changes

- [#28](https://github.com/tenphi/uniaria/pull/28) [`f76495e`](https://github.com/tenphi/uniaria/commit/f76495e703b6cb1575144c9041f254674f470c9f) Thanks [@tenphi](https://github.com/tenphi)! - A checkbox no longer moves down a pixel or two as it is checked or
  mixed: its check and dash are out of the flow, so they don't set the
  row's baseline.

- [#40](https://github.com/tenphi/uniaria/pull/40) [`e7d3224`](https://github.com/tenphi/uniaria/commit/e7d3224efe53b5c4cd4711845097f99968267b56) Thanks [@tenphi](https://github.com/tenphi)! - Checkbox, Switch and Radio hang from the top of their line instead of sitting on the font's baseline, so a group's items are 8 pixels apart in custom elements too, whatever the page's font. The line under a custom element's host used to make each row taller than its 24 pixels.

## 0.2.0

### Patch Changes

- [#7](https://github.com/tenphi/uniaria/pull/7) [`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353) Thanks [@tenphi](https://github.com/tenphi)! - The package READMEs link to their pages on https://uniaria.tenphi.me.

## 0.1.0

### Minor Changes

- [`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01) Thanks [@tenphi](https://github.com/tenphi)! - The first release: framework-agnostic headless behavior for Button,
  ToggleButton, Field, TextField, NumberField, Checkbox, CheckboxGroup,
  Switch, Radio, RadioGroup, Dialog, Popover, Tooltip, Listbox, Select and
  Combobox, with a React adapter, light-DOM custom elements, the conformance
  suites and testing tools both adapters pass, and optional default styles:
  prebuilt CSS, a CSS builder and Tasty style objects.
