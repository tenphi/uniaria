# @uniaria/vue

The Vue adapter for UniAria. Each component of
[`@uniaria/core`](https://www.npmjs.com/package/@uniaria/core) has two named
composables in an entry of its own, `use<Name>` and `use<Name>State`
(`@uniaria/vue/switch`: `useSwitch`, `useSwitchState`), and the generic
`useBehavior` binds a behavior definition of your own. Vue 3.5 or later.

> **Pre-release.** The API can change in any 0.x version.

## Install

```sh
pnpm add @uniaria/core @uniaria/vue
```

## Use

Call the component's composable with its props in `setup()`, then bind
each part's props onto your element with `v-bind`:

```vue
<script setup lang="ts">
import { useSwitch } from '@uniaria/vue/switch';

const wifi = useSwitch({
  defaultSelected: true,
  labelElementType: 'span',
});
</script>

<template>
  <label v-bind="wifi.parts.root">
    <input v-bind="wifi.parts.input" name="wifi" />
    <span v-bind="wifi.parts.indicator" />
    <span v-bind="wifi.parts.label">Wi-Fi</span>
  </label>
</template>
```

Hovering, pressing or toggling doesn't render your component again: UniAria
writes the new state straight to the elements. When your render needs a
value, select it with the state composable, which returns a ref that
changes only when that value does:

```ts
const isOn = useSwitchState(wifi, (state) => state.isSelected);
```

For a definition of your own, `useBehavior(definition, props)` and
`useBehaviorState` from `@uniaria/vue` do the same.

## Documentation

[Getting started](https://uniaria.tenphi.me/guide/getting-started/), the
[Vue API](https://uniaria.tenphi.me/api/vue/) and every component's page are on
[uniaria.tenphi.me](https://uniaria.tenphi.me).

## License

[MIT](https://github.com/tenphi/uniaria/blob/main/LICENSE)
