---
description: "How a component's behavior is defined and composed, its values and its items"
paths:
  [
    '/packages/core/src/components/**',
    '/packages/core/src/collections/**',
    '/packages/core/src/virtual/**',
  ]
---

# Definitions

## Behavior lives in definitions

- Every component is one
  `defineBehavior({ name, parts, props, events, setup, expose, connect })`
  definition in `packages/core/src/components/<name>/`. Its API says
  behavior, not component (owner, 2026-10-23): in React and Vue a component
  is what renders, and a definition renders nothing, so the names for it and
  for what runs it (`defineBehavior`, `useBehavior`, `BehaviorHandle`) never
  say component.
- The schema is the one source for adapter props, element attributes and
  events: `prop(default, options?)` for plain values, `bindable(default,
{ event? })` for stateful ones, and `event<Detail>()` under `events` for
  what the component reports. Options: `attribute` (the element attribute;
  `false` for a property only), `type` (attribute conversion, inferred from
  the default), `adopt` (an element reads an unset prop from a part's tag,
  attribute or live DOM property, like Button's `elementType` and `href` and
  TextField's input `value`; a bindable adopts into its `default<Key>`) and
  `idOf` (the part whose id a plain prop sets, like Field's `controlId`; see
  DOM, lifecycle and SSR). A plain prop's `nullAttribute` makes `null` a
  value of its own, not the default, and names the attribute that stands for
  it (ToastRegion's `shortcut="none"`).
  `event<Detail>({ hasDetails: true })` declares a
  commit event whose callback also gets the change's details, as a
  bindable's does, from `ctx.emit(name, detail, change)` (Splitter's
  `layoutCommit`; the Splitter spec, #123).
  `event<Detail>({ isAction: true })` declares an action event (Button's
  `press`, MenuList's `action`; owner, 2026-12-08, #362, the change
  details spec, Action events): its callback also gets the action's
  `source`, `event` and `waitUntil()`, a Promise it returns or passes to
  `waitUntil()` is a wait, and `ctx.emit()` returns it for `createPending`
  in `dom/` to keep what ran pending.
- Event names are camelCase (`pressStart`, `openChange`): the DOM event is
  lowercase (`pressstart`) and the callback prop is `onPressStart`. A
  bindable's change event defaults to `<name>Change`, where the name drops an
  `is` prefix (`isOpen` → `openChange`, seeded by `defaultOpen`).
- Adapters are generic over definitions. `@uniaria/react`, `@uniaria/vue` and
  `@uniaria/elements` contain no component-specific behavior, only optional thin sugar
  (`@uniaria/elements` also has one registering entry per component that has
  an element: every one but TextInput, NumberInput, DateInput and TimeInput).
- Composite components compose definitions with `ctx.use(def, props)`. Select
  is Listbox + Popover + trigger and Combobox is Autocomplete + Popover, where
  Autocomplete is Field + TextInput + Listbox (composition spec), so there is
  exactly one Listbox implementation and one text input that drives a list.
  CommandList is not a listbox: it shares Autocomplete's filter, count and
  presses and MenuList's item names as helpers (`autocomplete/filter.ts`,
  `autocomplete/search.ts`, `menu-list/items.ts`), not with `ctx.use()`.
  Menu is MenuList + Popover + a Button trigger (the Menu spec), as Select
  is. ToggleButton is Button plus selection. The composed definition runs on the
  same instance (store, lifecycle, elements), reads its props from the
  `props` function on every access (pass callbacks through to receive its
  events; pass computed values with `passProps()`, so reading one prop
  computes only that one: `pass-props.test.ts` limits the reads), and
  renders on the composing component's parts of the same name,
  or as `{ parts }` maps them.
  A part with neither is left out, as a `null` mapping leaves it out, and the
  DOM binder warns once per page in development; `null` silences the
  warning, and a mapping to a part the composer lacks throws (owner,
  2026-10-24, the composition spec).
  `expose()` and `connect()` fold in its `state()` and `connect()`. Separate instances that work
  together (a field and its control, a radio group and its radios) link
  through `ctx.owner(def)` instead (see Composition between instances).
- `ctx.use()` returns the composed definition's `state()`, `connect()`,
  `connectItem()`, `api` and `actions`, each action run in a batch, as on an
  instance. Its `links` option passes one of the composer's links on: the
  composed definition's `ctx.link()` reads it, and the composer's returns
  `undefined` from then on, so one definition drives the linked instance
  (Combobox passes `optionTooltip` to Autocomplete). A key passed on must be
  one both take and the composer still holds. A composed definition reads
  no other link (owner, 2026-10-24, the composition spec).
- Behaviors come in two levels, both public (owner, 2026-10-24, the
  composition spec, `packages/core/src/components/composition.md`).
  Controls are one widget each: Button, ToggleButton, TextInput,
  NumberInput (TextInput and two Buttons; owner, 2026-12-06, #146), Listbox,
  Autocomplete, Popover, Dialog, Tabs, Splitter, Toolbar, Disclosure (Button
  and a panel) and DisclosureGroup (owner, 2026-12-07, #234), MenuList and
  Menu (owner, 2026-12-07, the Menu spec), Tree (owner, 2026-12-07, the
  Tree spec), TagGroup (owner, 2026-12-07, the TagGroup spec, #318),
  Calendar (owner, 2026-12-23, the Calendar spec), DateInput and TimeInput (owner,
  2026-12-23, the Dates spec), CommandList (Field and TextInput over a menu's
  items; owner, 2026-12-24, the CommandPalette spec), CommandPalette (CommandList and
  Dialog), Drawer (Dialog and a sheet that moves it; owner, 2026-12-24, the
  Drawer spec), and Progress and Meter (one bar in two roles; owner,
  2026-12-24, the Progress and Meter spec).
  Fields are Field around a control, with a form value: TextField (Field
  and TextInput), NumberField (Field and NumberInput), DateField (Field and DateInput), TimeField (Field and TimeInput), DatePicker (Field,
  DateInput, Calendar and Popover; owner, 2026-12-23), Select, Combobox,
  TagField (Autocomplete, Popover and TagGroup; owner, 2026-12-08, #362),
  OneTimeCodeField (Field and TextInput over slots; owner, 2026-12-24),
  FileField (Field around the browser's file input; its spec),
  Rating (Field and radios of its own, as item parts; owner, 2026-12-24),
  Slider (Field around its track and
  thumbs; owner, 2026-12-06, #123), and the checkbox, switch and radio
  components. One Field per control: TextInput, NumberInput, DateInput and TimeInput have no
  labelling (NumberInput's, DateInput's and TimeInput's `labelledBy` points at a label its
  consumer renders), Listbox, Autocomplete, TagGroup and Calendar keep Field's parts
  as optional parts, and a composite maps its control's Field instead of
  adding a second (Select leaves Listbox's out, Autocomplete labels its
  input and list with its own, Combobox and TagField map Autocomplete's,
  and TagField leaves TagGroup's out).
- A definition outside UniAria that composes a control may rely on its
  props and their `on<Event>` callbacks, `state()`, `connect()` and
  `connectItem()` as its spec documents them, `actions`, its part names
  (for `parts`) and its link keys (for `links`). `api` stays internal: only
  UniAria's composites read it, since they ship in one version. Handlers
  added to a composed part merge with `mergeHandlers()` and run in order
  (Autocomplete ignores a `keydown` already prevented, so a handler put
  first takes a key over); a composer of Listbox or Autocomplete declares
  their item parts in its own `itemParts` and returns the composed
  `connectItem()`; an element adopts only into the definition it registers,
  so the composer declares `adopt` on its own bindable (composition spec).
- `setup(ctx)` runs once per instance and returns the definition's internal
  API: actions and readers that `expose()`, `connect()`, composing definitions
  and owned components receive as `api`. It is never public (owner,
  2026-10-19): `instance.api` exists for definitions, adapters and tests only.
  `connect()` is a pure function of current state that returns part props;
  the DOM binder runs it after every store flush, so keep it cheap.
  `expose()` returns the public state selectors read (`isOpen`, `isPressed`,
  …); it is public API, and the spec documents it.
- `actions` lists the members of `api` consumers may call, each run in a
  batch: `instance.actions`, the React and Vue handles' `actions`, and one method per
  action on the custom element (`element.open()`). Only the overlays,
  Autocomplete, CommandList, Form, Field, Splitter, Toolbar, Disclosure, Tree,
  TagField, FileField, Calendar, DatePicker, Progress and Meter have any:
  `open` and `close` on Dialog, Popover, Tooltip, Select and Combobox
  (owner, 2026-10-19), on Menu (owner, 2026-12-07, the Menu spec) and on
  CommandPalette (owner, 2026-12-24, the CommandPalette spec);
  `open`, `close`
  and `showAll` on Autocomplete, whose `open` and `close` do nothing inline
  (owner, 2026-10-24, the composition spec); Form's `submit`, `reset`,
  `validate`, `setValue` and the rest, and Field's `setValue` for a custom
  control (owner, 2026-10-24, the Form spec); Splitter's `collapse(key)`
  and `expand(key)` (owner, 2026-12-06, the Splitter spec); Toolbar's
  `focus()` (owner, 2026-12-07, the Toolbar spec), which on `<uni-toolbar>`
  takes the place of the element's own `focus()`, since a host never takes
  focus itself; Disclosure's `expand()` and `collapse()` (owner, 2026-12-07,
  the Disclosure spec); Tree's `expand(key)`, `collapse(key)`,
  `expandAll()` and `collapseAll()` (owner, 2026-12-07, the Tree spec);
  TagField's `open`, `close` and `clear` (owner, 2026-12-08, #362);
  FileField's `open({ capture, accept })`, `addFiles(files)`,
  `removeFile(key)` and `clear()` (its spec);
  Progress's and Meter's `setValue(value)`, which moves the bar without a
  render (owner, 2026-12-24, the Progress and Meter spec);
  DatePicker's `open` and `close`, with Calendar's (owner, 2026-12-23, the
  DatePicker spec);
  Calendar's `previous()`, `next()` and `showDate(date)` (owner, 2026-12-23,
  the Calendar spec); `openPage(key)` and `back()` on CommandList and
  CommandPalette (owner, 2026-12-24, the CommandPalette spec).
  Dialog also has
  `openForResult()`, which opens it and returns a promise that settles with
  why it closed and its return value, which `close(returnValue)` gives
  (#124). `open()` stays synchronous, since awaiting it means "it opened".
  An action is public API, and its spec's Actions section documents it.
- `createInstance(definition, { props, id, env })` in the runtime is the
  instance every adapter drives. Node tests use it directly: call part
  handlers from `instance.connect()` and read `attrs` and `getState()`
  without a framework or a DOM.
- A definition's `agent` field (owner, 2026-12-03, the agent bridge spec,
  `packages/core/src/agent/spec.md`) tells the agent bridge its kind, its
  state under UI SDK's names and its actions. It comes after `connect()`,
  and every action runs through the `api` function a person's input calls:
  move work a part handler does inline into one (Checkbox's `select()`).
  The bridge lists every started instance with an element from the page
  registry the binder keeps (`dom/registry.ts`).
- Interactions (`createPress`, `createFocus`) live in `dom/` and take the
  `setup()` context. Definitions type part props with `DomPartProps` and read
  part elements with `partElement(ctx, part)`. Development warnings go
  through `warn()` from `dom/`, and a development check behind
  `isDevelopmentMode`, never a call to `isDevelopment()`: `#dev` (package.json
  `imports`) makes it the literal `false` under the `production` condition,
  so production builds drop the check (#446).

## Controlled and uncontrolled values

- Every stateful value is a bindable, declared in the props schema
  (`bindable(default, { event })`). The consumer seeds it with
  `default<Name>` (`defaultOpen` for `isOpen`), which applies until the first
  uncontrolled change, like a form control's `value` attribute.
- Uncontrolled: the core commits the change. Controlled: the core only calls
  `onChange` and reads the value back from props on the next render. Never
  assume a requested change took effect.
- `null` (owner decision, 2026-10-19): only `undefined` leaves a bindable
  uncontrolled; `null` is a controlled value (a Select's `value: null`
  selects nothing). A plain prop reads `undefined` and `null` alike, as its
  default, unless it has a `nullAttribute` (above).
- Form reset (owner decision, 2026-10-19) goes through the bindable's
  `reset()`, in every form component, as a native reset does: uncontrolled,
  the first change is forgotten, so the value follows `default<Name>` again,
  one set after mount included; controlled, the change callback asks for
  `default<Name>`, or without one the value the component mounted with.
  Either way the change callback reports the value unless it is the value
  now. A controlled value counts as another one while its owner was told of
  another less than a second ago and hasn't taken it: that one is on its way
  and would win over the reset. So an app that refuses in silence may get one
  more `reset` with the value it holds (#716; decided by the coordinating
  session, delegated by @tenphi on 2026-12-24). Never restore a value captured at mount on an uncontrolled bindable:
  a custom element's default often arrives as a property after it connects.
  A composed definition's bindable that its composer passes a value to
  doesn't reset: `reset()` returns the current value and reports nothing,
  since the composer resets its own (owner, 2026-10-24, the composition
  spec). An uncontrolled bindable inside a composed definition resets as
  before.
- A bindable can be bound to a source (owner, 2026-10-24, the Form spec):
  `Bindable.bind(() => source | null)` reads and writes the value through
  the source the function returns, read on every access. While there is
  one, the value is controlled, `set()` writes the source and then calls
  the change callback, and `reset()` does nothing. Field binds a field's
  value to its form this way: the form holds it under the field's `name`.
- A composer that writes the input's text for the user (a pick, a clear) uses
  TextInput's `changeText()`, not its bindable's `set()`: a phone's keyboard
  composes every word, and the typed text would stay on screen.
- The core reads props only through getters and never keeps a copy.
- Every change reports its details (owner, 2026-12-03, the change details
  spec, `packages/core/src/components/change-details.md`): a definition
  passes `changeOf(reason, event)` to `Bindable.set()`, and a composed
  definition's callback passes its details on. `set()` returns whether the
  value took; where the browser changed an element first, put it back when
  it didn't, as for a refused controlled change. Public actions report
  `action`.

## Collections

- Items are data: `items` plus `getKey`, `getTextValue`, `isItemDisabled`
  (and `disabledKeys`). Never derive collections from children in the core;
  a custom element may read its items from its markup, as it adopts props
  (Listbox spec, Resolved questions 2 and 3).
- Item parts repeat per item: a definition's `itemParts` get their props from
  `connectItem(part, key)`, computed lazily per rendered item (React and Vue
  `getItemProps(part, key)`), never for every row at once. After a flush only
  the keys the definition invalidates are rewritten: `followItems()` in
  `dom/` does it for state that is a key, and `ctx.watchItems()` for the rest.
  Never `ctx.invalidateItems()` in a `ctx.watch()`: a watcher misses what
  changed while the instance was stopped, so an item hovered as `<KeepAlive>`
  took its list away would stay so (#624). Custom elements find items by
  `data-element` and the consumer's `data-key`.
- An item's handlers get its key as their second argument (#472). Make one
  set in `setup()` for every item (`createItemPress`, `createItemHover`,
  `createRovingFocus`), never a closure per key in `connectItem()`: the
  instance keeps the handlers it wrapped while the set stays the same.
- Virtualization is opt-in through the `virtualizer` prop (Listbox
  virtualization spec): `@uniaria/core/virtual` wraps `@tanstack/virtual-core`
  behind the `Virtualizer` interface in `dom/virtual.ts`, so only lists that
  virtualize load it. The consumer renders the `renderedKeys` and
  `renderedSections` state, never every item; the core positions rows with
  styles through the binder. A custom element takes `items` as a property and
  renders on `renderedkeyschange`.
