# @uniaria/react

The React adapter for UniAria. Each component of
[`@uniaria/core`](https://www.npmjs.com/package/@uniaria/core) has two named
hooks in an entry of its own, `use<Name>` and `use<Name>State`
(`@uniaria/react/switch`: `useSwitch`, `useSwitchState`), and the generic
`useBehavior` binds a behavior definition of your own. React 18 or 19.

> **Pre-release.** The API can change in any 0.x version.

## Install

```sh
pnpm add @uniaria/core @uniaria/react
```

## Use

Call the component's hook with its props, then spread each part's props
onto your element:

```tsx
import { useSwitch } from '@uniaria/react/switch';

export function WifiSwitch() {
  const wifi = useSwitch({
    defaultSelected: true,
    labelElementType: 'span',
  });
  return (
    <label {...wifi.parts.root}>
      <input {...wifi.parts.input} name="wifi" />
      <span {...wifi.parts.indicator} />
      <span {...wifi.parts.label}>Wi-Fi</span>
    </label>
  );
}
```

Hovering, pressing or toggling doesn't render your component again: UniAria
writes the new state straight to the elements. When your render needs a
value, select it with the state hook, and your component renders again only
when that value changes:

```tsx
const isOn = useSwitchState(wifi, (state) => state.isSelected);
```

For a definition of your own, `useBehavior(definition, props)` and
`useBehaviorState` from `@uniaria/react` do the same. `mergeProps` combines
a part's props with your own: handlers run in turn, refs combine, classes
join and styles merge.

## Documentation

[Getting started](https://uniaria.tenphi.me/guide/getting-started/), the
[React API](https://uniaria.tenphi.me/api/react/) and every component's page are on
[uniaria.tenphi.me](https://uniaria.tenphi.me).

## License

[MIT](https://github.com/tenphi/uniaria/blob/main/LICENSE)
