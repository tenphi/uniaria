# @uniaria/core

Framework-agnostic headless UI behavior: the runtime, the interactions and the
behavior definitions behind UniAria's adapters. Each component's state,
keyboard handling, focus management and ARIA are written here once, in plain
TypeScript, and an adapter binds them to your elements:

- [`@uniaria/react`](https://www.npmjs.com/package/@uniaria/react) for React
  18 and 19;
- [`@uniaria/vue`](https://www.npmjs.com/package/@uniaria/vue) for Vue 3.5
  and later;
- [`@uniaria/elements`](https://www.npmjs.com/package/@uniaria/elements) for
  light-DOM custom elements, in plain HTML or any framework.

> **Pre-release.** The API can change in any 0.x version.

## Install

```sh
pnpm add @uniaria/core @uniaria/react
```

## Components

Each component's definition comes from its own subpath,
`@uniaria/core/<name>` in kebab case (`@uniaria/core/text-field`). You
rarely import it yourself: each adapter has an entry per component that
brings it in.

```tsx
import { useButton } from '@uniaria/react/button';

export function SaveButton({ onSave }: { onSave(): void }) {
  const save = useButton({ onPress: onSave });
  return <button {...save.parts.root}>Save</button>;
}
```

The components are Button, ToggleButton, Field, TextField, NumberField,
Checkbox, CheckboxGroup, Switch, Radio, RadioGroup, Dialog, Popover,
Tooltip, Listbox, Select, Autocomplete, Combobox and Form, plus TextInput,
the unlabelled text input that TextField, NumberInput and Autocomplete
compose, and NumberInput, the unlabelled number input that NumberField
composes, which have no element.
`@uniaria/core/dom` has the page-wide settings, `@uniaria/core/collections`
the item model, `@uniaria/core/virtual` the virtualizer for long lists, and
`@uniaria/core/agent` the agent bridge, which lets an AI agent read and
operate the components on a page.

UniAria writes ARIA and state attributes (`data-pressed`, `data-open`) on the
parts, and marks them (`data-uni` on the root, `data-element` on the others),
so your CSS can style every state. It ships no styles;
[`@uniaria/styles`](https://www.npmjs.com/package/@uniaria/styles) has
optional ones.

## Documentation

[Getting started](https://uniaria.tenphi.me/guide/getting-started/) and every component's page
are on [uniaria.tenphi.me](https://uniaria.tenphi.me).

## For coding agents

The package ships a harness for coding agents: a short rule on how to use
UniAria's components, the `uniaria-build` skill for building interfaces and
components with them, and the docs of the installed version, as Markdown
with an `llms.txt` index. A project gets them in its `AGENTS.md` and its
agents' skills with `npx -y @harnesspm/cli init`
([harnesspm](https://harnesspm.tenphi.me)). Without harnesspm, any agent can
still read the docs at `node_modules/@uniaria/core/docs/llms.txt`.

## License

[MIT](https://github.com/tenphi/uniaria/blob/main/LICENSE)
