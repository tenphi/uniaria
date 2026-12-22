# @uniaria/testing

## 0.20.1

### Patch Changes

- Updated dependencies [[`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4), [`fd9da54`](https://github.com/tenphi/uniaria/commit/fd9da549ba7d8924d9a19457ebbab19b95ede4e4)]:
  - @uniaria/core@0.20.1

## 0.20.0

### Minor Changes

- [#464](https://github.com/tenphi/uniaria/pull/464) [`2b6374e`](https://github.com/tenphi/uniaria/commit/2b6374e2d1abb03a2325c4e5a62b41aa8809cd74) Thanks [@tenphi](https://github.com/tenphi)! - Conformance scenarios can test a component that works with an object the app creates, such as a toast queue. `create('createToastQueue')` in a scenario calls the function you pass in `runConformance`'s `exports`, and `rows()` also renders from a component's `toasts`.

### Patch Changes

- [#460](https://github.com/tenphi/uniaria/pull/460) [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d) Thanks [@tenphi](https://github.com/tenphi)! - Scenarios depend less on how fast the runner is, and not on what ran before them. `pointer.down()` resolves as soon as the page has the press, so a slow answer from the runner no longer counts as part of a hold. `listen()` hears the first message on a page at once, instead of missing one sent while the live announcer was new.

- [#460](https://github.com/tenphi/uniaria/pull/460) [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d) Thanks [@tenphi](https://github.com/tenphi)! - `touch.tap()` presses and lifts in one command, as `pointer.click()` does, so a slow runner can't hold the finger long enough to count as a long press.
- Updated dependencies [[`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d), [`c672ba1`](https://github.com/tenphi/uniaria/commit/c672ba112141f875fb60786d840f7776b49506ae), [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d), [`69f46fc`](https://github.com/tenphi/uniaria/commit/69f46fc8c2de4e5db457e5598bc04a1b5bd0667e), [`15b923f`](https://github.com/tenphi/uniaria/commit/15b923f7f744cd10e8ead492d52467b91aa4785d)]:
  - @uniaria/core@0.20.0

## 0.19.1

### Patch Changes

- Updated dependencies [[`150f3ac`](https://github.com/tenphi/uniaria/commit/150f3acfede7faf157dd82c78f6cb79a93abe32d)]:
  - @uniaria/core@0.19.1

## 0.19.0

### Minor Changes

- [#402](https://github.com/tenphi/uniaria/pull/402) [`1160a1a`](https://github.com/tenphi/uniaria/commit/1160a1a2cb26ed2109ffece9e10a61e90a5e80d8) Thanks [@tenphi](https://github.com/tenphi)! - TagField (`@uniaria/core/tag-field`, `<uni-tag-field>`, `useTagField`): a text input whose values show as tags. Enter, a delimiter (`,` by default), a paste of several parts, Tab to the tags and leaving the field add the typed text, split at the delimiters, through `normalizeTag`, the locked values (`disabledKeys`), duplicates, `maxTags` and `validateTag`; a refused text stays in the input with its message as the field's error, and editing it adds nothing until it gets a new delimiter or Enter. Tags are TagGroup's: one tab stop, Delete and the remove button take a value out, and Backspace in the empty input reaches the last tag. A form gets the values as a list, and a disabled fieldset disables the field. `<uni-tag-field>` starts from the tags in its markup: while neither `defaultValue` nor `value` is set, their `data-key`s are its `defaultValue`, since in `@uniaria/elements` a bindable that adopts items takes their keys as its default. `@uniaria/styles` styles it (`@uniaria/styles/tag-field`), with the tags below the input's box or inside it, and shares TagGroup's chips. Autocomplete takes `hasList: false` for a composer that needs no list, TagGroup takes `allowsTypeahead` and `getFocusFallback` for composers, Field shows a composer's own error ahead of the form's, and a form counts that error only while the field is enabled and editable. `checkPattern` takes a `tag-field` pattern.

### Patch Changes

- [#444](https://github.com/tenphi/uniaria/pull/444) [`3d6198f`](https://github.com/tenphi/uniaria/commit/3d6198f32a77aab630cb0f4110a8a01ed55ba8ce) Thanks [@tenphi](https://github.com/tenphi)! - `runConformance()` drops the messages the live announcer still holds between scenarios, so a scenario's `listen()` no longer hears one the previous scenario queued just before it ended.

- [#445](https://github.com/tenphi/uniaria/pull/445) [`05b2ab2`](https://github.com/tenphi/uniaria/commit/05b2ab285226a6f5db40de42b0871f74145f4a15) Thanks [@tenphi](https://github.com/tenphi)! - `pointer.click()` presses and releases in one command, so a slow runner can't hold the button long enough to count as a hold (a stepper repeating after one click).

- [#419](https://github.com/tenphi/uniaria/pull/419) [`7343f80`](https://github.com/tenphi/uniaria/commit/7343f807ca8e24b98a389ba756b86bd651c720d3) Thanks [@tenphi](https://github.com/tenphi)! - `releaseInput()`, which the conformance runner calls after each scenario, now ends a native drag WebKit left open. A press that dragged selected text ended in WebKit with `dragend` and no `pointerup` or `pointercancel`, so WebKit still took the button for held, and the next scenario's press came as a `pointermove` with no `pointerdown`. Chromium and Firefox are unchanged.

- [#423](https://github.com/tenphi/uniaria/pull/423) [`6074593`](https://github.com/tenphi/uniaria/commit/60745937cfbcef3304d6fceb527ae071de944806) Thanks [@tenphi](https://github.com/tenphi)! - `screenReaderCommands` start the screen reader up to three times, 10 seconds apart, since Guidepup's request to start VoiceOver sometimes times out, and they now fail with a plain error whose message lists its causes. When that request timed out, Guidepup's error held one of Node's that refers to itself, and Vitest, sending it to the page, ran out of memory and stopped the whole run instead of failing the file that started the screen reader.
- Updated dependencies [[`71d353d`](https://github.com/tenphi/uniaria/commit/71d353d31788a569517522b8131eb58ff64cde3b), [`cd8294f`](https://github.com/tenphi/uniaria/commit/cd8294f534f733274ece7053b3786b55911d1736), [`2bdd445`](https://github.com/tenphi/uniaria/commit/2bdd4459cc6915020cf6d73cdc31e2fde495cd16), [`f3c6797`](https://github.com/tenphi/uniaria/commit/f3c679766cd68a55943da4c676665a207984f9da), [`e2ee12d`](https://github.com/tenphi/uniaria/commit/e2ee12d74420afa625515a03f07918614a854a40), [`89bc110`](https://github.com/tenphi/uniaria/commit/89bc11023b11c4f3fadee7e034560d4b5ef66227), [`88253af`](https://github.com/tenphi/uniaria/commit/88253af19d75f194dc83d66281b6b4d7f87cfe2d), [`5525b20`](https://github.com/tenphi/uniaria/commit/5525b20183d42fa9da62c4408e3cadcc5a3a4b99), [`2892de6`](https://github.com/tenphi/uniaria/commit/2892de630dca9f5c5933298a6cdff2e32e5b1168), [`6e99221`](https://github.com/tenphi/uniaria/commit/6e99221c55639389cb2a0a6173b173648e13e567), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`ad4b829`](https://github.com/tenphi/uniaria/commit/ad4b829783219a1801b1dbfeaab7b853b806fa10), [`8122e02`](https://github.com/tenphi/uniaria/commit/8122e02b8af1671f483a6c6e7951622d38cbb603), [`8b28fd6`](https://github.com/tenphi/uniaria/commit/8b28fd6897eebaa084950979dccb371be02247ab), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c23116b`](https://github.com/tenphi/uniaria/commit/c23116b7904ce8a012be6388956f21577357b0cc), [`c1e91f2`](https://github.com/tenphi/uniaria/commit/c1e91f2b4647170f89f6e09beb689853dee90315), [`d50e803`](https://github.com/tenphi/uniaria/commit/d50e803505ec4de62e1ef334cedaa5c5b8915744), [`af087e6`](https://github.com/tenphi/uniaria/commit/af087e6ef464f042904b90ede1345d5cc0d3d18a), [`32886e1`](https://github.com/tenphi/uniaria/commit/32886e196dbcd6662a8f792712bf72fbd5f9e8a8), [`c55703c`](https://github.com/tenphi/uniaria/commit/c55703ce8f8dda1bfc3016b8722d0014d78d08ae), [`ee02d99`](https://github.com/tenphi/uniaria/commit/ee02d99bbfd44488cc5ce4f440902366a190df48), [`eb2faff`](https://github.com/tenphi/uniaria/commit/eb2faffdcfd9e608ea827484e21680ca83c3ec3a), [`c26cf5a`](https://github.com/tenphi/uniaria/commit/c26cf5ae1fde91596f1c33601f6fdc2e6f6db78d), [`1160a1a`](https://github.com/tenphi/uniaria/commit/1160a1a2cb26ed2109ffece9e10a61e90a5e80d8), [`1551803`](https://github.com/tenphi/uniaria/commit/15518035964b3ba724799258779a7809608b935f), [`5cef5cc`](https://github.com/tenphi/uniaria/commit/5cef5cc7d5aea4b49d6665a499dbc55b3fc5539b)]:
  - @uniaria/core@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [[`571b30d`](https://github.com/tenphi/uniaria/commit/571b30d5518985e9a66eb4c648902450701b39e0)]:
  - @uniaria/core@0.18.1

## 0.18.0

### Patch Changes

- [#361](https://github.com/tenphi/uniaria/pull/361) [`ec64fc1`](https://github.com/tenphi/uniaria/commit/ec64fc118b361f5d494533f4a09b1bc2b3764ed2) Thanks [@tenphi](https://github.com/tenphi)! - `runConformance` blurs the focused element before it unmounts a scenario's components, as well as after. Firefox hides its form validation bubble only when the invalid control blurs, and removing a focused element fires no blur, so a bubble a scenario left open used to swallow pointer input in the scenarios after it.
- Updated dependencies [[`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`5f1503c`](https://github.com/tenphi/uniaria/commit/5f1503cc13ee371fee6e3be0463c899de2b0b9be), [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`6f4dd54`](https://github.com/tenphi/uniaria/commit/6f4dd545f77bef299d87aeec1742fc4c9e0e768c), [`93446df`](https://github.com/tenphi/uniaria/commit/93446dfe856aac96e98f11c637fc9b5fd603e0e0), [`911d7f4`](https://github.com/tenphi/uniaria/commit/911d7f4ff2496fced866ee2683a9fc149417885e), [`2d4df84`](https://github.com/tenphi/uniaria/commit/2d4df84ef277a2ac9c42309d64fab276a772ed56), [`e1c59df`](https://github.com/tenphi/uniaria/commit/e1c59df6ea1d5e9aa7ea2c75e124a33e600cbf89), [`653b823`](https://github.com/tenphi/uniaria/commit/653b8239443ed04eacb2a899c5cee5bca3915d03), [`b2f0a68`](https://github.com/tenphi/uniaria/commit/b2f0a686746871a5b56d5143e54580ba2a14fe3c), [`f059660`](https://github.com/tenphi/uniaria/commit/f05966003c5d18d24a62430cbcb9e84f84ca0ef1), [`a118a68`](https://github.com/tenphi/uniaria/commit/a118a6815cefe3cf065bcd8f341c37fec94e86bd), [`9e80519`](https://github.com/tenphi/uniaria/commit/9e80519ebc985e3429547c8f0a27efbe144257f4)]:
  - @uniaria/core@0.18.0

## 0.17.0

### Minor Changes

- [#331](https://github.com/tenphi/uniaria/pull/331) [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c) Thanks [@tenphi](https://github.com/tenphi)! - `checkPattern` takes `'tag-group'`: a grid of tags, as TagGroup's. The grid is named, every row is named and holds a gridcell, every button shown in it (a tag's remove button) is named, and it has one tab stop; every arrow, Home and End move between tags.

- [#310](https://github.com/tenphi/uniaria/pull/310) [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3) Thanks [@tenphi](https://github.com/tenphi)! - New Toolbar component (`@uniaria/core/toolbar`, `useToolbar` in `@uniaria/react/toolbar` and `@uniaria/vue/toolbar`, `<uni-toolbar>` in `@uniaria/elements/toolbar`, and its default layout in `@uniaria/styles`), after the WAI-ARIA toolbar: controls of any kind in one tab stop, with the arrow keys, Home and End between them, wrapping by default (`shouldFocusWrap`). It manages focus from its root and writes nothing on the controls: Tab leaves from its end, focus coming back by keyboard returns to the control focused last, text fields keep the keys that move their caret, and focus moves on when the focused control goes away. A toolbar inside another becomes a group of it, through the inherited `toolbar` link. The `focus()` action moves focus into it, as Tab does. The agent bridge lists it as `toolbar`, with its buttons and `press`. `checkPattern` now requires a toolbar's name, checks that its separators run across it, and accepts a toolbar whose controls stay in the tab order when Tab leaves it from either end. An instance that provides an inherited link it also takes no longer answers its own request.

### Patch Changes

- [#76](https://github.com/tenphi/uniaria/pull/76) [`064caeb`](https://github.com/tenphi/uniaria/commit/064caebe795868bf2e2aa694b8da29610e16ca40) Thanks [@dependabot](https://github.com/apps/dependabot)! - Dependency updates. `@uniaria/core/virtual` bundles `@tanstack/virtual-core` 3.19.13 (was 3.19.6), and `@uniaria/core` asks for `@internationalized/number` `^3.6.9`. `@uniaria/testing`'s optional peer `@guidepup/guidepup`, for real screen readers, is now `^0.40.0`.

- [#308](https://github.com/tenphi/uniaria/pull/308) [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55) Thanks [@tenphi](https://github.com/tenphi)! - `releaseInput()` from `@uniaria/testing/browser` now waits, after a touch, until the page takes the mouse for a mouse again. For half a second after a touch ends, UniAria takes mouse events for the ones iOS emulates and ignores their hover, so in a fast run a scenario's mouse could come within that time of a touch at the end of the scenario before it and hover nothing. Only tests that touch wait, and only in Chromium, the one browser that takes touch input.
- Updated dependencies [[`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`064caeb`](https://github.com/tenphi/uniaria/commit/064caebe795868bf2e2aa694b8da29610e16ca40), [`3e337e0`](https://github.com/tenphi/uniaria/commit/3e337e09ce51eba10ab0473c43390b750a4ded55), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`790bdcb`](https://github.com/tenphi/uniaria/commit/790bdcbc171a6fefbf2210c648e9613b9e5f4b30), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`09f6044`](https://github.com/tenphi/uniaria/commit/09f6044bf93cfa5a5f9ec0409d334e8b71216f37), [`510e4ff`](https://github.com/tenphi/uniaria/commit/510e4ffe0545d5a12ec23ad64dfaab2d9111c04e), [`0823815`](https://github.com/tenphi/uniaria/commit/0823815cfbbed3439138bbc95857fd09b1a10aac), [`353e3bc`](https://github.com/tenphi/uniaria/commit/353e3bcd02c3a08892d7f61e035b007ff795c1d1), [`7293901`](https://github.com/tenphi/uniaria/commit/7293901ef42f321f450736e4af66487b1dd05bb9), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`93c724a`](https://github.com/tenphi/uniaria/commit/93c724ad2afaeed502eb7987ebc44e0cb92382c4), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`5d9b7a3`](https://github.com/tenphi/uniaria/commit/5d9b7a33c19085c229b5b7e1d93b85edf6477e1c), [`6740f7d`](https://github.com/tenphi/uniaria/commit/6740f7d812687dacb9a9c357cb242a471ea864b3), [`0b2c912`](https://github.com/tenphi/uniaria/commit/0b2c91204ab66190d0d2fa64b4f67623b253accc), [`f062457`](https://github.com/tenphi/uniaria/commit/f062457ce3e3855f01b4fdf7715375cff0f967b6), [`7893675`](https://github.com/tenphi/uniaria/commit/78936754cca8963c34a81b982cbeded316709d44)]:
  - @uniaria/core@0.17.0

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

- [#289](https://github.com/tenphi/uniaria/pull/289) [`56de88e`](https://github.com/tenphi/uniaria/commit/56de88e77c7eb839bcfa8c631a2684c3055e8669) Thanks [@tenphi](https://github.com/tenphi)! - `checkPattern` follows the APG more closely:
  
  - A menu's and a menubar's arrows may wrap or stop at the ends. Home and End are required only where they stop, and a menubar no longer has to wrap.
  - A single-select listbox may mark its options with `aria-checked` instead of `aria-selected`.
  - A listbox that is a combobox's popup is checked by the combobox's keys: Home and End aren't required, an arrow past either end may give focus back to the combobox, and typeahead is required only when the combobox isn't editable.
  - In WebKit, a native range input's Left and Right aren't checked right to left, since WebKit doesn't swap them.
  - New checks: focus enters a listbox on its selected option, or its first option when none is selected; Tab enters a radio group on its first radio when none is checked; and a menubar has a name.
  - The documentation lists where it asks for more than the APG: Home and End, typeahead, and Space in a listbox.

- [#284](https://github.com/tenphi/uniaria/pull/284) [`cc6b925`](https://github.com/tenphi/uniaria/commit/cc6b925b480d7a7df38708d116fe362dbc4debd1) Thanks [@tenphi](https://github.com/tenphi)! - Fixes in `checkPattern` and the real input:
  
  - `checkPattern` checks a widget inside a shadow root. It used to read focus from the document, which sees only the host, so every composite failed on its first key, and tabs looked for their panels in the document.
  - `checkPattern` reports a control that can't take focus. It used to press the next keys on the control focused before it, and blame that.
  - `checkPattern` finds a menubar item's menu right after the item or inside it, as the APG's menubar has it, when the item names none with `aria-controls`.
  - `checkPattern` lets Tab move focus out of the page from a non-modal dialog that nothing follows. It used to read that as focus falling to the body. A modal dialog whose Tab leaves the page is now reported as such.
  - `checkPattern` leaves out what `visibility: hidden` hides, like an action shown on hover, which used to count as a second tab stop of a toolbar, and the disclosure buttons and owned widgets that styles hide.
  - `checkPattern` reads a button input (`type` button, submit, reset or image) as a button, named by its value, and skips an empty `aria-label` on an element that `aria-labelledby` names.
  - `checkPattern` drives a combobox's listbox from the combobox when nothing in the list takes focus, and needs no name on that list, as the APG says. It used to fail it as unable to take focus, and as unnamed.
  - `checkPattern` expects End and Home to give a native range input the highest and lowest values its step allows, like 9 for a max of 10 and a step of 3.
  - `pointer` and `touch` reach an element inside a shadow root. Their target used to be ambiguous, or another element, when the page held elements like it.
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

### Patch Changes

- Updated dependencies [[`2fde052`](https://github.com/tenphi/uniaria/commit/2fde0521ce50fa16e6966a38bc4e5b1897034e5f), [`45a9794`](https://github.com/tenphi/uniaria/commit/45a979437ceef160f9d3da1dc54bb05757eba808), [`18f38a5`](https://github.com/tenphi/uniaria/commit/18f38a59f9974e74c4c4c4b439f5335fd6f88ad7), [`037badf`](https://github.com/tenphi/uniaria/commit/037badfe15c42d4235d76e552c89f1560de7c398)]:
  - @uniaria/core@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [[`8796df8`](https://github.com/tenphi/uniaria/commit/8796df898ddba19b033dbd7d01d523052244abb6), [`ff53c79`](https://github.com/tenphi/uniaria/commit/ff53c791b1762ec23d3fc65d2a1edd52acb8fbea), [`079087c`](https://github.com/tenphi/uniaria/commit/079087c5c62bf98d95223138d0281e07d9befd03), [`3225147`](https://github.com/tenphi/uniaria/commit/322514792f50d34ec0934cae8e5e4e746b7cbd7a)]:
  - @uniaria/core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`1f6ef71`](https://github.com/tenphi/uniaria/commit/1f6ef71caf91d01f53264532da3ed4ed3b93581a), [`663c0ba`](https://github.com/tenphi/uniaria/commit/663c0ba3cb633c6b423ecea852f576248028053e), [`d449b88`](https://github.com/tenphi/uniaria/commit/d449b88152a1bb141e0930d2920c01c01015a1d3)]:
  - @uniaria/core@0.11.0

## 0.10.0

### Patch Changes

- [#183](https://github.com/tenphi/uniaria/pull/183) [`2662e10`](https://github.com/tenphi/uniaria/commit/2662e104de0da2834dc5d9cbd751899172f72c98) Thanks [@tenphi](https://github.com/tenphi)! - `keyboard` from `@uniaria/testing/browser` no longer loses a key in WebKit now and then. WebKit sends a key to the frame it last knew had focus, and learns of a new one only at the page's next rendering update, so a key right after focus first moved into the test's frame (the first test of a file) could reach the page's top document. The first key after focus moves to another frame now waits for that update.
- Updated dependencies [[`644f44f`](https://github.com/tenphi/uniaria/commit/644f44ff7cec8833b1bbbdac6739639a8805b241), [`53c34c6`](https://github.com/tenphi/uniaria/commit/53c34c6b94b54f9a98573085f0dff9029b36de00)]:
  - @uniaria/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`134a77a`](https://github.com/tenphi/uniaria/commit/134a77a7b19d8af1e3d87f23e562df857a380d07), [`6a87538`](https://github.com/tenphi/uniaria/commit/6a8753800baaba903ec40ffddb44bdaa88514ba5), [`2acda64`](https://github.com/tenphi/uniaria/commit/2acda64f18d5464c69fc6195a593a07747893e4d)]:
  - @uniaria/core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`207d259`](https://github.com/tenphi/uniaria/commit/207d2592eff47a1d91a99d69a7d5d2276ebe74b6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`0aef22a`](https://github.com/tenphi/uniaria/commit/0aef22a73631dd9d96f7794f5d37756eaaa62945), [`695d931`](https://github.com/tenphi/uniaria/commit/695d931a03d7948770ab1f0154fdc3201b9b574f), [`68beef8`](https://github.com/tenphi/uniaria/commit/68beef893148cb19f02d5efd7f8b04d12f3ecd6b), [`93d0882`](https://github.com/tenphi/uniaria/commit/93d0882d528c89b359523606b96b0c1c7ac1a193), [`40ddee6`](https://github.com/tenphi/uniaria/commit/40ddee6d7720be1aa64e15460d0615a285cdcfee), [`12b1b0d`](https://github.com/tenphi/uniaria/commit/12b1b0dea109419f2499a9e18332d67602b699e6), [`7c382bd`](https://github.com/tenphi/uniaria/commit/7c382bde48dc48cb76788a5f9e785acc5a9c0cc6), [`fb9432e`](https://github.com/tenphi/uniaria/commit/fb9432eb09d5973e38355d0228e0029ae6a3a7ec)]:
  - @uniaria/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`2be212a`](https://github.com/tenphi/uniaria/commit/2be212a61ccaa64b96c11d9b24f3c24187fe2b18), [`e137890`](https://github.com/tenphi/uniaria/commit/e137890a67efbab2630c8fe52c67bec30c259c0d), [`a99e6b7`](https://github.com/tenphi/uniaria/commit/a99e6b7dfe10381cf3030f37543194556ea50ad8), [`def7292`](https://github.com/tenphi/uniaria/commit/def7292ade85dbde8ea31c92f3f71ae4d2315352), [`b0dc9e7`](https://github.com/tenphi/uniaria/commit/b0dc9e732306a21993be9101b088091aac68b9f5), [`26cb514`](https://github.com/tenphi/uniaria/commit/26cb5146d50651ed0ac63c5a32cd2e953be437bd), [`e750895`](https://github.com/tenphi/uniaria/commit/e7508959a245d74dfe579f4329f7ec4e611b87f4), [`9223813`](https://github.com/tenphi/uniaria/commit/9223813480e16aa91bd08fdad30c2904e598ab6f), [`7d071bf`](https://github.com/tenphi/uniaria/commit/7d071bf31cada8694becdbe29b73a6a4c47b9b1f), [`8128648`](https://github.com/tenphi/uniaria/commit/8128648602fc9d00e78ba0f1115da9a4a44d436d), [`e7da79f`](https://github.com/tenphi/uniaria/commit/e7da79fad1152c12bec95a905f8924038a961826), [`1dfe4bb`](https://github.com/tenphi/uniaria/commit/1dfe4bbc14221d6bcbc3d2a47cabaabd0eb9fc6f), [`a22464f`](https://github.com/tenphi/uniaria/commit/a22464ffcf9b5408512c125ef4d1ba2550ca521f), [`c6e98e5`](https://github.com/tenphi/uniaria/commit/c6e98e5ee5d33fcb59b3196700da64c111d38d2f), [`e73d192`](https://github.com/tenphi/uniaria/commit/e73d1929e56ec5bae1a47d2b2c94b719db84dc47), [`68ee6f7`](https://github.com/tenphi/uniaria/commit/68ee6f7aaf501a0d238e58ec9aa9b7ea32a13816), [`e5f72a1`](https://github.com/tenphi/uniaria/commit/e5f72a12a5ba2415428f87005275175489b35341), [`b5cb562`](https://github.com/tenphi/uniaria/commit/b5cb562eb9c5923bf09abbb6584f08f82a6f0c9e), [`309ce63`](https://github.com/tenphi/uniaria/commit/309ce6321d2708aad4cf4aa26dfc305253dce9a2), [`95c16fd`](https://github.com/tenphi/uniaria/commit/95c16fd8a4f98b6d4e38fac66fda53196b410f54), [`06d52c2`](https://github.com/tenphi/uniaria/commit/06d52c2ea16d52852586bcf62030fe0a5bf1fbdf)]:
  - @uniaria/core@0.7.0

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
