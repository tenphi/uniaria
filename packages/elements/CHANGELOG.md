# @uniaria/elements

## 0.16.0

### Patch Changes

- Updated dependencies [[`fd34397`](https://github.com/tenphi/uniaria/commit/fd343971e15ec70aa9ab631e4467a44ec26ccd9b)]:
  - @uniaria/core@0.16.0

## 0.15.9

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.15.9

## 0.15.8

### Patch Changes

- [#286](https://github.com/tenphi/uniaria/pull/286) [`e80ed2c`](https://github.com/tenphi/uniaria/commit/e80ed2c9b33bcb92f467127ee52db13f4a81bd72) Thanks [@tenphi](https://github.com/tenphi)! - In development, an element warns when its markup sets an attribute UniAria writes on a part to another value, as the React and Vue adapters do. A part's markup with `aria-pressed="true"`, `data-state="open"` or `type="submit"` used to be written over or removed without a word; the warning names the component, the part, the attribute and both values, and asks to set the matching attribute or property on the element instead, or to drop it from the markup. Each element is compared once, the first time it becomes a part, before UniAria writes there. A part's own `id`, the part markers, `data-key` and `class` are left out; an option's `id`, which UniAria makes from its key, is compared.
- Updated dependencies [[`3560bbc`](https://github.com/tenphi/uniaria/commit/3560bbc5a93b550630f128639687fa14085a5ed0), [`ad74a4e`](https://github.com/tenphi/uniaria/commit/ad74a4ef74d58d5db839ef6fa5a02629822db7e5)]:
  - @uniaria/core@0.15.8

## 0.15.7

### Patch Changes

- Updated dependencies [[`8eb524a`](https://github.com/tenphi/uniaria/commit/8eb524aeb88ec4ae6bf609e6f0badb45de9a4ac5), [`a118c82`](https://github.com/tenphi/uniaria/commit/a118c823f854bcdc8150102b2759088a3dd1c1d5), [`0c727ad`](https://github.com/tenphi/uniaria/commit/0c727ad84dae202dfe45c2451a39c9b3a699b0d8), [`4caae4f`](https://github.com/tenphi/uniaria/commit/4caae4f2502544c552c1d3ebbd8226e4ff63a276), [`a56ca91`](https://github.com/tenphi/uniaria/commit/a56ca91eb14dd021c0629c18b2c083bb9b18275c), [`02caf35`](https://github.com/tenphi/uniaria/commit/02caf35dfe06b6ba8234f996da8bc7b71485752f), [`8399479`](https://github.com/tenphi/uniaria/commit/8399479d2a7b229b4a84b822863227f7791e33b8), [`54baba6`](https://github.com/tenphi/uniaria/commit/54baba65f1f52926414cd52df6c13736ff081d34), [`ca1d3a8`](https://github.com/tenphi/uniaria/commit/ca1d3a897c209f47a79253c87089b673aecf3b31)]:
  - @uniaria/core@0.15.7

## 0.15.6

### Patch Changes

- Updated dependencies [[`6464fac`](https://github.com/tenphi/uniaria/commit/6464fac58998a4a9fe1a01e913283dd4d8a468b4), [`2a25a9e`](https://github.com/tenphi/uniaria/commit/2a25a9e1ece1494f54cca90acf6f5ba1b8baa7ac), [`40805d1`](https://github.com/tenphi/uniaria/commit/40805d16efce7e8b714adbada2311174d4851bfc)]:
  - @uniaria/core@0.15.6

## 0.15.5

### Patch Changes

- Updated dependencies [[`4b59449`](https://github.com/tenphi/uniaria/commit/4b5944923b64bae1770e2fe2472da79e68eda6fa), [`036967a`](https://github.com/tenphi/uniaria/commit/036967aa677b2794f5665a47a4824dbbd7cda7f9), [`1f5c62b`](https://github.com/tenphi/uniaria/commit/1f5c62b31c1827a50ac1012000819c26482f0c3c), [`f003324`](https://github.com/tenphi/uniaria/commit/f003324b5a1e15ce80880a1770c6e280b4640ef2)]:
  - @uniaria/core@0.15.5

## 0.15.4

### Patch Changes

- Updated dependencies [[`9462482`](https://github.com/tenphi/uniaria/commit/94624823a6cbb901bcc5ac0b6052f72024a41b9b), [`168f31b`](https://github.com/tenphi/uniaria/commit/168f31bfcaee83bb94b62f01968ea5f9d00a1267), [`31225aa`](https://github.com/tenphi/uniaria/commit/31225aa52a71f43791a6d2ac66f58c11dffeb757), [`9ba3230`](https://github.com/tenphi/uniaria/commit/9ba3230de2e4f02698ca623087668b89e7452538)]:
  - @uniaria/core@0.15.4

## 0.15.3

### Patch Changes

- Updated dependencies [[`19680ce`](https://github.com/tenphi/uniaria/commit/19680cee353d7db9a01bddc28d05af4233196cb8), [`c63b2ab`](https://github.com/tenphi/uniaria/commit/c63b2abf212b22f676f76fa38e0bfccd9f89f7c2)]:
  - @uniaria/core@0.15.3

## 0.15.2

### Patch Changes

- Updated dependencies [[`3ce56c6`](https://github.com/tenphi/uniaria/commit/3ce56c6f5d33db8fabe42995d7992a3d68bf56c8), [`dab60b4`](https://github.com/tenphi/uniaria/commit/dab60b43d6df57658f215f7e6775ecc0a54f1b6e), [`9ce11a8`](https://github.com/tenphi/uniaria/commit/9ce11a8f98c82676dac044296187d4d192e89533)]:
  - @uniaria/core@0.15.2

## 0.15.1

### Patch Changes

- Updated dependencies [[`2b1fdc1`](https://github.com/tenphi/uniaria/commit/2b1fdc1292d6a52b59162199362fbe9e6373c366)]:
  - @uniaria/core@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [[`3289f99`](https://github.com/tenphi/uniaria/commit/3289f9904f54d2ded294a9d8d6c7e9e03c8dbc7d), [`fa002c1`](https://github.com/tenphi/uniaria/commit/fa002c1c8a1d66962dde6441ee7c4ad1826cb0b3), [`993aba3`](https://github.com/tenphi/uniaria/commit/993aba38aa71859cacf68ca304d0d6af3aa6646f), [`05e6f97`](https://github.com/tenphi/uniaria/commit/05e6f97d64db4d2d4898125d308290f903f63cf4), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`8da050a`](https://github.com/tenphi/uniaria/commit/8da050a2beabb84e9a8ec4566534a63a71623d11), [`a397b6e`](https://github.com/tenphi/uniaria/commit/a397b6e920653c003da10b65ee582befdab136d5), [`48283c8`](https://github.com/tenphi/uniaria/commit/48283c84e326421818fbed7307c6563b1d1ab2f0)]:
  - @uniaria/core@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`57558f7`](https://github.com/tenphi/uniaria/commit/57558f7934936665d28863415069c7a4e56e5edf), [`855cecb`](https://github.com/tenphi/uniaria/commit/855cecb736ff748a84af28892fe4503a0f0ff314), [`9e8cf4f`](https://github.com/tenphi/uniaria/commit/9e8cf4f371f462dfa1f18a021e82cae6f5fccdb0), [`000ef23`](https://github.com/tenphi/uniaria/commit/000ef232dd129212ecaa92d9588e7b27ff228778), [`adf5152`](https://github.com/tenphi/uniaria/commit/adf5152bd2a8208a9e2ae85ff2b7942d4bc9c994), [`dedef84`](https://github.com/tenphi/uniaria/commit/dedef8455be43f55a4157e1fe3d5803dc53d6251), [`7efdcf2`](https://github.com/tenphi/uniaria/commit/7efdcf2ab04755a2d61aad9ffee1fcef28452ba2), [`a809d0f`](https://github.com/tenphi/uniaria/commit/a809d0f1a03fbbc8819155fc003b6c08c71d9eea), [`bdb654e`](https://github.com/tenphi/uniaria/commit/bdb654edd2a1ee4fbd6ff081f3b0eb8bcdeaa0b6), [`ee5cf06`](https://github.com/tenphi/uniaria/commit/ee5cf067b064abb9922e596562294fe4c4894783), [`5fabd62`](https://github.com/tenphi/uniaria/commit/5fabd628f4d7b58d7f8731c5ec70e7ee4a684889)]:
  - @uniaria/core@0.14.0

## 0.13.0

### Minor Changes

- [#212](https://github.com/tenphi/uniaria/pull/212) [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398) Thanks [@tenphi](https://github.com/tenphi)! - New Splitter component (`@uniaria/core/splitter`, `useSplitter` in `@uniaria/react/splitter` and `@uniaria/vue/splitter`, `<uni-splitter>` in `@uniaria/elements/splitter`, and its default look in `@uniaria/styles`): two or more panels side by side or stacked, with a focusable separator between each pair that resizes them by dragging or with the arrow keys, after the WAI-ARIA window splitter. Sizes are percent, `px` or `rem`; a panel can keep its pixels when the space changes, and collapse by a drag, Enter, a double-click or the `collapse(key)` and `expand(key)` actions. `layoutCommit` reports the layout to save. An event can now carry change details (`event({ hasDetails: true })`), and an element reads more item fields from its markup (`adopt.items.fields`).

### Patch Changes

- Updated dependencies [[`2fde052`](https://github.com/tenphi/uniaria/commit/2fde0521ce50fa16e6966a38bc4e5b1897034e5f), [`45a9794`](https://github.com/tenphi/uniaria/commit/45a979437ceef160f9d3da1dc54bb05757eba808), [`18f38a5`](https://github.com/tenphi/uniaria/commit/18f38a59f9974e74c4c4c4b439f5335fd6f88ad7), [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398)]:
  - @uniaria/core@0.13.0

## 0.12.0

### Minor Changes

- [#206](https://github.com/tenphi/uniaria/pull/206) [`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6) Thanks [@tenphi](https://github.com/tenphi)! - Load options from a server ([#126](https://github.com/tenphi/uniaria/issues/126)). Autocomplete and Combobox take `isLoading` and `loadingDelay` (`loading` and `loading-delay` on the elements): the list is `aria-busy` while loading, `data-loading` appears once a load has lasted `loadingDelay` (1 s), the option count is announced once the load ends, and a Combobox keeps its list open while the matches load. `createAsyncOptions` (`@uniaria/core/async-options`) and `useAsyncOptions` (`@uniaria/react/async-options`, `@uniaria/vue/async-options`) load options for the typed text once typing pauses, latest first, with pages.

- [#203](https://github.com/tenphi/uniaria/pull/203) [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea) Thanks [@tenphi](https://github.com/tenphi)! - Combobox's box around the input and the button is now the `wrapper` part (`data-element="Wrapper"`), as in TextField and NumberField: rename `parts.anchor` to `parts.wrapper` and `data-element="Anchor"` to `data-element="Wrapper"` in your markup and CSS. A press on the wrapper outside the input and the button now focuses the input. Autocomplete gains the same optional `wrapper` part, with its state attributes.

- [#209](https://github.com/tenphi/uniaria/pull/209) [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03) Thanks [@tenphi](https://github.com/tenphi)! - New component: Slider (`@uniaria/core/slider`, `useSlider` in `@uniaria/react/slider` and `@uniaria/vue/slider`, `<uni-slider>` in `@uniaria/elements/slider`, and default styles in `@uniaria/styles/slider`). It picks a number, or a range with a pair, by dragging thumbs along a track. Each thumb holds a native range input that takes focus and the keys, submits the value and lets a phone's screen reader adjust it. UniAria writes `--slider-position` on each thumb and `--slider-start` and `--slider-end` on the root, so a drag renders nothing. `valueChange` reports every change with its reason (`drag`, `press`, `step`, `input`, `reset`, `action`), and `valueCommit` reports once the change is done. It also has read-only, a gap between a range's thumbs, Escape to undo a drag, and an agent bridge `slider` with `setValue`.

### Patch Changes

- Updated dependencies [[`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6), [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea), [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03), [`3225147`](https://github.com/tenphi/uniaria/commit/322514792f50d34ec0934cae8e5e4e746b7cbd7a)]:
  - @uniaria/core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`1f6ef71`](https://github.com/tenphi/uniaria/commit/1f6ef71caf91d01f53264532da3ed4ed3b93581a), [`663c0ba`](https://github.com/tenphi/uniaria/commit/663c0ba3cb633c6b423ecea852f576248028053e), [`d449b88`](https://github.com/tenphi/uniaria/commit/d449b88152a1bb141e0930d2920c01c01015a1d3)]:
  - @uniaria/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [[`644f44f`](https://github.com/tenphi/uniaria/commit/644f44ff7cec8833b1bbbdac6739639a8805b241), [`53c34c6`](https://github.com/tenphi/uniaria/commit/53c34c6b94b54f9a98573085f0dff9029b36de00)]:
  - @uniaria/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`134a77a`](https://github.com/tenphi/uniaria/commit/134a77a7b19d8af1e3d87f23e562df857a380d07), [`6a87538`](https://github.com/tenphi/uniaria/commit/6a8753800baaba903ec40ffddb44bdaa88514ba5), [`2acda64`](https://github.com/tenphi/uniaria/commit/2acda64f18d5464c69fc6195a593a07747893e4d)]:
  - @uniaria/core@0.9.0

## 0.8.0

### Minor Changes

- [#176](https://github.com/tenphi/uniaria/pull/176) [`a01bc68`](https://github.com/tenphi/uniaria/commit/a01bc687745341b970eb5bc7a146ec3626b54b17) Thanks [@tenphi](https://github.com/tenphi)! - Ship editor metadata for the elements: a Custom Elements Manifest (`custom-elements.json`, linked from the `customElements` field) and VS Code HTML custom data (`html-custom-data.json`) with every `<uni-*>` tag, its attributes and their values, and the valid part markers (`data-uni`, `data-uni-part`, `data-element`). Both are written from the definitions, so they can't drift. The elements page explains how to turn them on.

- [#170](https://github.com/tenphi/uniaria/pull/170) [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete and Combobox filter by name and by keywords, and mark what matched:
  
  - `filter: 'startsWith'` keeps the options whose text starts with the typed text; `'contains'` is the default. The element's `filter` attribute takes the name.
  - `getKeywords(item)` gives each option more words the built-in filters match.
  - An `optionText` item part with `data-matched` when the option's own text matched, for marking matches with `matchSegments()` without rendering the list again. It has none while the filter shows every option.

### Patch Changes

- Updated dependencies [[`207d259`](https://github.com/tenphi/uniaria/commit/207d2592eff47a1d91a99d69a7d5d2276ebe74b6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`0aef22a`](https://github.com/tenphi/uniaria/commit/0aef22a73631dd9d96f7794f5d37756eaaa62945), [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f), [`68beef8`](https://github.com/tenphi/uniaria/commit/68beef893148cb19f02d5efd7f8b04d12f3ecd6b), [`93d0882`](https://github.com/tenphi/uniaria/commit/93d0882d528c89b359523606b96b0c1c7ac1a193), [`40ddee6`](https://github.com/tenphi/uniaria/commit/40ddee6d7720be1aa64e15460d0615a285cdcfee), [`12b1b0d`](https://github.com/tenphi/uniaria/commit/12b1b0dea109419f2499a9e18332d67602b699e6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`fb9432e`](https://github.com/tenphi/uniaria/commit/fb9432eb09d5973e38355d0228e0029ae6a3a7ec)]:
  - @uniaria/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`2be212a`](https://github.com/tenphi/uniaria/commit/2be212a61ccaa64b96c11d9b24f3c24187fe2b18), [`e137890`](https://github.com/tenphi/uniaria/commit/e137890a67efbab2630c8fe52c67bec30c259c0d), [`a99e6b7`](https://github.com/tenphi/uniaria/commit/a99e6b7dfe10381cf3030f37543194556ea50ad8), [`def7292`](https://github.com/tenphi/uniaria/commit/def7292ade85dbde8ea31c92f3f71ae4d2315352), [`b0dc9e7`](https://github.com/tenphi/uniaria/commit/b0dc9e732306a21993be9101b088091aac68b9f5), [`26cb514`](https://github.com/tenphi/uniaria/commit/26cb5146d50651ed0ac63c5a32cd2e953be437bd), [`e750895`](https://github.com/tenphi/uniaria/commit/e7508959a245d74dfe579f4329f7ec4e611b87f4), [`9223813`](https://github.com/tenphi/uniaria/commit/9223813480e16aa91bd08fdad30c2904e598ab6f), [`7d071bf`](https://github.com/tenphi/uniaria/commit/7d071bf31cada8694becdbe29b73a6a4c47b9b1f), [`8128648`](https://github.com/tenphi/uniaria/commit/8128648602fc9d00e78ba0f1115da9a4a44d436d), [`e7da79f`](https://github.com/tenphi/uniaria/commit/e7da79fad1152c12bec95a905f8924038a961826), [`1dfe4bb`](https://github.com/tenphi/uniaria/commit/1dfe4bbc14221d6bcbc3d2a47cabaabd0eb9fc6f), [`a22464f`](https://github.com/tenphi/uniaria/commit/a22464ffcf9b5408512c125ef4d1ba2550ca521f), [`c6e98e5`](https://github.com/tenphi/uniaria/commit/c6e98e5ee5d33fcb59b3196700da64c111d38d2f), [`e73d192`](https://github.com/tenphi/uniaria/commit/e73d1929e56ec5bae1a47d2b2c94b719db84dc47), [`68ee6f7`](https://github.com/tenphi/uniaria/commit/68ee6f7aaf501a0d238e58ec9aa9b7ea32a13816), [`e5f72a1`](https://github.com/tenphi/uniaria/commit/e5f72a12a5ba2415428f87005275175489b35341), [`b5cb562`](https://github.com/tenphi/uniaria/commit/b5cb562eb9c5923bf09abbb6584f08f82a6f0c9e), [`309ce63`](https://github.com/tenphi/uniaria/commit/309ce6321d2708aad4cf4aa26dfc305253dce9a2), [`95c16fd`](https://github.com/tenphi/uniaria/commit/95c16fd8a4f98b6d4e38fac66fda53196b410f54), [`06d52c2`](https://github.com/tenphi/uniaria/commit/06d52c2ea16d52852586bcf62030fe0a5bf1fbdf)]:
  - @uniaria/core@0.7.0

## 0.6.0

### Minor Changes

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

### Patch Changes

- [#134](https://github.com/tenphi/uniaria/pull/134) [`2a0a4d6`](https://github.com/tenphi/uniaria/commit/2a0a4d64dff4a536bb5b52c585f90ced993899d2) Thanks [@tenphi](https://github.com/tenphi)! - In development, an element warns once per page about part markers that look like mistakes, since it ignores a marker it doesn't know: a `data-element` close to one of its parts (`Optoin`, `option`), another component's part (`Tab` in `<uni-select>`), a part outside the root marked with `data-element`, a misspelled `data-uni` or `data-uni-part`, and an item part without a `data-key`. Your own sub-elements, nested elements and other components' roots aren't reported.
- Updated dependencies [[`3800e15`](https://github.com/tenphi/uniaria/commit/3800e15297edfbb3701b82455a3055fd17a6bffd), [`d8ff7e0`](https://github.com/tenphi/uniaria/commit/d8ff7e0ec651af06b133e66efd5fec2bd1487303), [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395)]:
  - @uniaria/core@0.6.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`1319b80`](https://github.com/tenphi/uniaria/commit/1319b808325c8b5f3d9f6f382a1f165c20d39e9a)]:
  - @uniaria/core@0.5.1

## 0.5.0

### Minor Changes

- [#95](https://github.com/tenphi/uniaria/pull/95) [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd) Thanks [@tenphi](https://github.com/tenphi)! - Every change callback gets the change's details as its second argument: `onOpenChange(isOpen, details)`. `details.reason` says what asked for it (`press`, `input`, `option`, `trigger`, `escape`, `outside`, `reset`, `action` and more), `details.source` who (`keyboard`, `mouse`, `touch`, `pen`, `virtual`, `programmatic` or `agent`), `details.event` the DOM event, and `details.cancel()` vetoes it: an uncontrolled value goes back before anything renders, and so does an element the browser had changed. On custom elements, change events are cancelable and carry `reason` and `source`; `preventDefault()` cancels. `Bindable.set(value, change)` takes the change from `changeOf()` in `@uniaria/core/dom` and returns whether the value took.

### Patch Changes

- Updated dependencies [[`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`7a3ddc6`](https://github.com/tenphi/uniaria/commit/7a3ddc60077d8f0f9bd1398bbc4e1c2c1c9771b7), [`5edf994`](https://github.com/tenphi/uniaria/commit/5edf994a2c6c75c919f1667323bd25681e6f57c8), [`b1cc799`](https://github.com/tenphi/uniaria/commit/b1cc799781673bac97391522d6a7a198d185368e), [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd), [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa), [`a397790`](https://github.com/tenphi/uniaria/commit/a397790c7d9d7dc996f1c7026d897dd5ad33742f)]:
  - @uniaria/core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.4.0

## 0.3.0

### Minor Changes

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - Composition. TextInput (`@uniaria/core/text-input`) is a native input or
  textarea with TextField's value handling and no labelling, for definitions to
  compose; it has no element. Autocomplete (`@uniaria/core/autocomplete`,
  `<uni-autocomplete>`) is a text input that filters a list always shown below
  it and moves a highlight through it while focus stays in the input, with
  `showAll()` to show every option again. TextField and NumberField are now
  built on TextInput, and Combobox on Autocomplete and Popover: their APIs
  don't change, Combobox's `filter` gets the item as a third argument, and a
  press on Combobox's list or scroller outside an option keeps focus in the
  input. `ctx.use()` returns the composed definition's `actions` and passes
  links on with `links`; a composed part with no part to render on is left
  out, with a warning in development, and a composed bindable its composer
  controls leaves the form reset to the composer.

- [#27](https://github.com/tenphi/uniaria/pull/27) [`ed1ba69`](https://github.com/tenphi/uniaria/commit/ed1ba69507ca58eadf7797359b7f14fab1baafa1) Thanks [@tenphi](https://github.com/tenphi)! - Add Form (`@uniaria/core/form`, `<uni-form>` from `@uniaria/elements/form`):
  the behavior of a `<form>`. It holds the values of the fields bound to it by
  `name`, checks them (`isRequired`, the native constraints on a field's
  input, and a field's `validate`, sync or async) on each field's trigger,
  shows each field's first error, focuses the first invalid field after a
  failed submit, and submits through `handleSubmit` or, without one, posts
  natively once the checks pass. Every field binds to it: TextField,
  NumberField, Checkbox, Switch, CheckboxGroup, RadioGroup, Select, Combobox
  and Field around a control of your own.
  
  Fields take the form props (`name`, `form`, `validate`, `validationTrigger`,
  `validationDelay`, `validationMessages`, `dependsOn`, `isEqual`,
  `shouldPreserve`) and an `errorText` part inside their error part, which a
  form fills with the first error. `isInvalid` is now unset by default, so a
  field in a form shows the form's errors; `true` or `false` still wins. Field
  gains a `setValue` action, follows a native control's value, and reports its
  binding in its state.
  
  The runtime adds inherited links (`LinkKey.isInherited`), which resolve
  from the nearest provider across other UniAria hosts; `ctx.link(key,
  select)`, which follows only what `select` picks from the linked instance;
  `null` for no link; and `Bindable.bind()` and `getDefault()`. React's
  `OwnerProvider` and Vue's provides answer inherited links.

- [#16](https://github.com/tenphi/uniaria/pull/16) [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813) Thanks [@tenphi](https://github.com/tenphi)! - Items. Button and ToggleButton take `label` and `description` parts, which
  name and describe the button while rendered, and a `frame` around the button
  with `extras` beside it: your buttons, badges and counts, with the button's
  states, and hover over the frame counted as the button's. Popover's and
  Dialog's triggers and Select's take the same parts, and a popup is placed
  against its trigger's frame. Listbox, Select and Combobox take an
  `optionExtras` item part and an `optionTooltip`: one Tooltip for all their
  options, following hover and focus. Tooltip opens only for cut-off text with
  `shouldOpenOnlyWhenTruncated`, takes `relation: 'none'`, and writes the text it
  shows into a `text` part; Select takes a `tooltip` too. `isTruncated()` in
  `@uniaria/core/dom` tells whether an element cuts its text off.

### Patch Changes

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
