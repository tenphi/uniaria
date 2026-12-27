---
description: 'Adding, naming or renaming a component, its parts, props or events: the steps, the names, and which components exist'
paths: ['/packages/core/src/components/**/*.md']
---

# Components

## Component workflow

One component per task, small commits, in this order:

1. **Spec.** Copy `docs/_internal/component-spec-template.md` to
   `packages/core/src/components/<name>/spec.md` and fill it in. Commit the
   spec on its own and ask the owner to review it. Do not go further until
   the owner sets its status to `approved`.

   Complex components (overlays and collections: Dialog, Popover, Tooltip,
   Listbox, Select, Combobox) start from Cube UI Kit, not React Aria (owner, 2026-10-15). UI
   Kit replaced React Aria patterns that hurt its users: its ComboBox is its
   own implementation, and one click outside a popover acts. Read the
   component's source, tests and docs in `references/cube-ui-kit`, and list
   in the spec every place it differs from React Aria or the APG, with the
   reason. The owner decides each one. React Aria stays the reference for
   browser and assistive-technology edge cases.

2. **Conformance scenarios.** Written from the approved spec in
   `conformance/src/<name>/`, in commits of their own, including
   spoken-output checks with the virtual screen reader. TextInput and
   NumberInput have no suite of their own, nor has DateInput: TextField's,
   NumberField's, DateField's and TimeField's cover them, and browser tests cover the rest (composition spec).
3. **Definition.** `packages/core/src/components/<name>/`, iterated until the
   scenarios pass in every adapter. Register the subpath in three places:
   `tsdown.config.ts` entry, `package.json` `exports`, and
   `src/ssr-safety.test.ts`.
4. **Adapters and docs.** Element registering entry (TextInput,
   NumberInput and DateInput have none),
   a named-hook entry in React and in Vue (`@uniaria/react/<name>`,
   `@uniaria/vue/<name>`), registered as their `AGENTS.md` says, a size
   limit (`pnpm build && pnpm size:limits`), and the
   component's page in `docs/components/` with a live demo (see
   Documentation).

Naming: folder and subpath in kebab-case (`checkbox-group`,
`@uniaria/core/checkbox-group`); definition export in camelCase
(`checkboxGroup`); `name: 'checkbox-group'`; element `<uni-checkbox-group>`.
A reserved word gets a descriptive export instead: `toggleSwitch` for
`name: 'switch'` (owner, 2026-10-16). The brand stays out of APIs: they get
descriptive names.

Names are chosen as if from scratch, consistent and standard (owner,
2026-12-07): for a component and for its parts, props, events and state.
Cube UI Kit's names are historical, so they set no precedent, even where a
component starts from UI Kit's behavior. In order:

1. UniAria's own patterns: `<Item>Group` for a set of items (CheckboxGroup,
   RadioGroup), `<Name>Field` and `<Name>Input` (below), and the names its
   existing components use for the same thing (`value` for what is
   selected, `selectionMode`, `isOpen`).
2. The WAI-ARIA, APG and HTML names.
3. React Aria's names.

A spec that names something differently from UI Kit mentions UI Kit's name
once, in its comparison with UI Kit, for the migration.

First scope, in roadmap order: Button, ToggleButton, Field, TextField,
Checkbox, CheckboxGroup, Switch, RadioGroup → Dialog, Popover, Tooltip,
NumberField → Listbox, Select, Combobox. Dialog and Tooltip joined on
2026-10-16 (owner): Dialog first, since it needs no positioning and settles
the overlay contract Popover reuses; Tooltip after Popover, whose
positioning and top-layer fallback it reuses. TextInput and Autocomplete
joined on 2026-10-24 (owner, the composition spec), with TextField,
NumberField and Combobox rebuilt on them. Form joined on 2026-10-24 (owner,
the Form spec), with every field binding to it through Field. Tabs joined on
2026-10-26 (owner, the Tabs spec), a control and a collection, with its
element `<uni-tabs>`. NumberInput joined on 2026-12-06 (owner, #146), with
NumberField rebuilt on it. From #123 (owner, 2026-12-06): Slider, a field
with its element `<uni-slider>`, and Splitter, a control with its element
`<uni-splitter>`. Toolbar joined on 2026-12-07 (owner, the Toolbar spec,
#240), a control with its element `<uni-toolbar>`. Disclosure and
DisclosureGroup joined on 2026-12-07 (owner, the Disclosure spec, #234):
controls with their elements `<uni-disclosure>` and `<uni-disclosure-group>`.
Menu joined on 2026-12-07 (owner, the Menu spec, #238): MenuList, a control
with its element `<uni-menu-list>`, and Menu, MenuList in a popover opened
from a button, with its element `<uni-menu>`, built in the spec's three
steps (a button, context menus, submenus). Tree joined on 2026-12-07
(owner, the Tree spec), a control and a collection with its element
`<uni-tree>`, built in the spec's three steps (the tree, virtualization,
reordering). TagGroup joined on 2026-12-07 (owner, the TagGroup spec,
#318), a control and a collection, with its element `<uni-tag-group>`.
TagField joined on 2026-12-08 (owner, #362), a field with its element
`<uni-tag-field>`: the text input that adds tags, built in its spec's three
steps (free-form tags, suggestions, clearing and creating). Fieldset joined
on 2026-12-08 (owner, #362, the Field spec), with its element
`<uni-fieldset>`: fields grouped under a legend in a `<fieldset>` that
disables them together, and every field, then every control, following a
disabled `<fieldset>` around it, built in two steps. ToastRegion joined on
2026-12-22 (owner, the ToastRegion spec), a control with its element
`<uni-toast-region>`, showing the toasts of a queue (`createToastQueue`),
built in the spec's three steps (toasts, swiping, stacks). Calendar joined
on 2026-12-23 (owner, the Dates and Calendar specs), a control with its
element `<uni-calendar>`: one date, several or a range, from a month or
several, built in the spec's two steps (dates, then ranges with several
months). DateField joined on 2026-12-23 (owner, the Dates and DateField
specs), a field with its element `<uni-date-field>`, and DateInput, the
control it is built on. TimeField, with its element `<uni-time-field>`, and
TimeInput came with the second step of the same spec, which gave DateField a
time too. DatePicker joined on 2026-12-23 (owner, the Dates and DatePicker
specs), a field with its element `<uni-date-picker>`, built in the spec's two
steps (one date, then ranges, times, a clear button and presets).
CommandList joined on 2026-12-24 (owner, the CommandPalette spec), a control
with its element `<uni-command-list>`: a search field over a list of commands,
and CommandPalette, the same in a dialog with a shortcut, with its element
`<uni-command-palette>`, built in the spec's three steps (the list, the dialog
around it, pages).
Drawer joined on 2026-12-24 (owner, the Drawer spec), a control with its
element `<uni-drawer>`: a Dialog that comes from an edge and drags, built in the
spec's three steps (dragging, snap points, the phone's keyboard).
Progress and Meter joined on 2026-12-24 (owner, the Progress and Meter spec),
controls with their elements `<uni-progress>` and `<uni-meter>`: a bar with a
value text, which `setValue()` moves without a render.
OneTimeCodeField joined on 2026-12-24 (owner, its spec), a field with its element
`<uni-one-time-code-field>`: one native input shown as a slot for each character.
There is no OneTimeCodeInput, since nothing is built from one.
FileField joined on 2026-12-24 (its spec,
decided by the coordinating session, delegated by @tenphi on 2026-12-24), a field with its
element `<uni-file-field>`: the browser's file input over a label that looks like
the button, with `createFileDrop` for what is dropped and pasted.
Rating joined on 2026-12-24 (owner, its spec), a field with its element
`<uni-rating>`: stars as radios, in whole or half steps, or one image of an
average. Its radios are item parts, not Radio instances.
ColorPicker joined on 2026-12-24 (coordinating session, delegated by the owner; its
spec), a field with its element `<uni-color-picker>`: a color that the pieces inside
share through the `picker` link. ColorArea and ColorSlider are controls with elements of
their own, and work alone too. ColorField and ColorSwatchGroup are fields that work alone too. Its channel fields come in later steps.

Button also covers navigation (link mode with `href`); there is no separate
Link component. Field plus a control is `<Name>Field` (TextField,
NumberField, FileField), and a text control without labelling is `<Name>Input`
(TextInput, NumberInput, DateInput; owner, 2026-10-24, the composition spec); TextField covers
`<textarea>` too, so there is no separate TextArea.
