# @uniaria/testing

## 0.6.0

### Patch Changes

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - The pointer and touch commands press a target where it is while its centre shows, as a person does, and scroll it into view only when its centre is off screen or covered. Playwright's own check scrolled a target that was only partly shown, such as a tab cut short by a list that scrolls.
- Updated dependencies [[`3800e15`](https://github.com/tenphi/uniaria/commit/3800e15297edfbb3701b82455a3055fd17a6bffd), [`d8ff7e0`](https://github.com/tenphi/uniaria/commit/d8ff7e0ec651af06b133e66efd5fec2bd1487303), [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395)]:
  - @uniaria/core@0.6.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`1319b80`](https://github.com/tenphi/uniaria/commit/1319b808325c8b5f3d9f6f382a1f165c20d39e9a)]:
  - @uniaria/core@0.5.1

## 0.5.0

### Minor Changes

- [#98](https://github.com/tenphi/uniaria/pull/98) [`2419546`](https://github.com/tenphi/uniaria/commit/2419546c11c078bec1829902393a17d133872e6d) Thanks [@tenphi](https://github.com/tenphi)! - Add `checkPattern(root, pattern)` to `@uniaria/testing/browser`: it checks any rendered widget against its WAI-ARIA Authoring Practices pattern and throws one error that lists every problem. It checks roles, required states, accessible names, id references and one tab stop per composite, then presses the pattern's keys with real input (arrows by `aria-orientation` and right to left, Home and End, typeahead, Escape, Enter and Space) and checks that focus never falls to the body or into `inert` or `aria-hidden` content. It knows 15 patterns: `listbox`, `menu`, `menubar`, `tabs`, `radio-group`, `toolbar`, `tree`, `dialog`, `alertdialog`, `disclosure`, `accordion`, `combobox`, `slider`, `switch` and `checkbox`. It requires Home and End in a listbox, tabs and a toolbar, `aria-modal="true"` on a modal dialog other than a `<dialog>` opened with `showModal()`, and a name on every tab list. Like `keyboard`, it needs `uniCommands` registered in the Vitest browser project. Adapted from UI SDK's `checkPattern` (Apache 2.0).

### Patch Changes

- Updated dependencies [[`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`7a3ddc6`](https://github.com/tenphi/uniaria/commit/7a3ddc60077d8f0f9bd1398bbc4e1c2c1c9771b7), [`5edf994`](https://github.com/tenphi/uniaria/commit/5edf994a2c6c75c919f1667323bd25681e6f57c8), [`b1cc799`](https://github.com/tenphi/uniaria/commit/b1cc799781673bac97391522d6a7a198d185368e), [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd), [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`a397790`](https://github.com/tenphi/uniaria/commit/a397790c7d9d7dc996f1c7026d897dd5ad33742f)]:
  - @uniaria/core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.4.0

## 0.3.0

### Patch Changes

- [#25](https://github.com/tenphi/uniaria/pull/25) [`dc2d698`](https://github.com/tenphi/uniaria/commit/dc2d698ab8b3add2ae346183dbaae64384a5b4ef) Thanks [@tenphi](https://github.com/tenphi)! - The mount contract's `call()` takes the action's arguments and resolves with what the action returned, awaited, so scenarios can drive actions such as Form's `setValue(name, value)` and read `submit()`'s result.

- [#31](https://github.com/tenphi/uniaria/pull/31) [`7053007`](https://github.com/tenphi/uniaria/commit/70530070d2647d0395ce824ac920e5b1ccf8d7bb) Thanks [@tenphi](https://github.com/tenphi)! - A real screen reader's `press()` and `type()` wait after each key until it stops speaking, so `spoken()` holds everything the key made it say, a live region read after the key's own speech included. VoiceOver runs with its hints off, so it no longer adds instructions for using it to what a scenario hears.
- Updated dependencies [[`45b9d20`](https://github.com/tenphi/uniaria/commit/45b9d20448d0cdb62e7c2af227aa66b57d68cb74), [`92ded6e`](https://github.com/tenphi/uniaria/commit/92ded6ea5d6fa02a344cb3082f69dcd673a59043), [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122), [`d77fb10`](https://github.com/tenphi/uniaria/commit/d77fb10774fa40a29b80c565f3c4b6460929d1e9), [`f87986d`](https://github.com/tenphi/uniaria/commit/f87986d68f23ed0446849efd97c900eee56cfcaa), [`ed1ba69`](https://github.com/tenphi/uniaria/commit/ed1ba69507ca58eadf7797359b7f14fab1baafa1), [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813), [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122), [`0233f8e`](https://github.com/tenphi/uniaria/commit/0233f8efc7d00202eef736d499f3066948132a91)]:
  - @uniaria/core@0.3.0

## 0.2.0

### Patch Changes

- [#7](https://github.com/tenphi/uniaria/pull/7) [`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353) Thanks [@tenphi](https://github.com/tenphi)! - The package READMEs link to their pages on https://uniaria.tenphi.me.
- Updated dependencies [[`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353)]:
  - @uniaria/core@0.2.0

## 0.1.0

### Minor Changes

- [`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01) Thanks [@tenphi](https://github.com/tenphi)! - The first release: framework-agnostic headless behavior for Button,
  ToggleButton, Field, TextField, NumberField, Checkbox, CheckboxGroup,
  Switch, Radio, RadioGroup, Dialog, Popover, Tooltip, Listbox, Select and
  Combobox, with a React adapter, light-DOM custom elements, the conformance
  suites and testing tools both adapters pass, and optional default styles:
  prebuilt CSS, a CSS builder and Tasty style objects.

### Patch Changes

- Updated dependencies [[`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01)]:
  - @uniaria/core@0.1.0
