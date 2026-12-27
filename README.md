# UniAria

Framework-agnostic headless UI behavior. Each component's state, keyboard
handling, focus management and ARIA are written once in plain TypeScript, then
bound to React, to Vue or to light-DOM custom elements by thin generic
adapters.
Styling stays with your design system: every part carries a marker
(`data-uni` on the root, `data-element` on the others) and state attributes.

> **Status:** pre-release, 0.x on npm. The API can change in any 0.x version.

Documentation: [uniaria.tenphi.me](https://uniaria.tenphi.me).

| Package             | Purpose                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `@uniaria/core`     | Runtime, interactions, collections, behavior definitions and the agent bridge                |
| `@uniaria/react`    | React adapter: named hooks per component (`useSwitch`), `useBehavior(definition, props)`     |
| `@uniaria/vue`      | Vue adapter: named composables per component (`useSwitch`), `useBehavior(definition, props)` |
| `@uniaria/elements` | Custom-elements adapter: `defineElement(definition, options)`                                |
| `@uniaria/testing`  | Test instances, conformance runner, screen-reader helpers, `checkPattern`                    |
| `@uniaria/styles`   | Optional default styles: prebuilt CSS and Tasty style objects                                |

The components are Button, ToggleButton, Field, Fieldset, TextField (inputs
and textareas), OneTimeCodeField, FileField, Checkbox, CheckboxGroup, Switch, RadioGroup, Rating, Dialog, Drawer, Popover,
Tooltip, ToastRegion, NumberField, Listbox, Select, Autocomplete, Combobox,
MenuList, Menu, CommandList, CommandPalette, Form, Tabs, Tree, TagGroup, TagField, Slider, ColorPicker, ColorArea, ColorSlider, ColorField, ColorChannelField, ColorSwatchGroup, Progress, Meter, Calendar, DateField, TimeField,
DatePicker, Splitter,
Toolbar, Disclosure and DisclosureGroup, at React Aria-level accessibility.

The agent bridge, `@uniaria/core/agent`, lets an AI agent read and operate
the components on a page, one call per task, through
[UI SDK](https://ui-sdk.dev)'s agent protocol
([Agents](https://uniaria.tenphi.me/guide/agents/)).

For coding agents, `@uniaria/core` ships a short rule, the `uniaria-build`
skill and the docs of the installed version, which
[harnesspm](https://harnesspm.tenphi.me) puts in a project's `AGENTS.md`
and skills.

UniAria is part of the same family as [Tasty](https://tasty.style) and
[Glaze](https://github.com/tenphi/glaze). The name says what it is: one
implementation of accessible behavior for every framework.

## Development

```bash
pnpm install
pnpm test:setup   # Playwright browsers
pnpm test
```

See [AGENTS.md](AGENTS.md) for the goals, the architecture rules and every
command, and the [roadmap](docs/contributing/roadmap.md) for what comes next.

## License

[MIT](LICENSE)
