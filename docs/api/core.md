---
title: Runtime
description: '@uniaria/core: definitions, props, bindables, events and instances.'
---

`@uniaria/core` is the runtime every component is built on. A component's
behavior is one _definition_, made with `defineBehavior`: its parts, its props
and events, and the logic that turns state into attributes. The adapters are
generic over definitions, so the same object renders in React, in Vue and as a
custom element.

You need this entry to write your own component (see
[Custom components](../guide/custom-components.md)), to test a definition
without a framework or a DOM, and for the types the components use. The
components themselves come from their own subpaths, such as
`@uniaria/core/button`.

```ts
import {
  bindable,
  createInstance,
  defineBehavior,
  event,
  prop,
} from '@uniaria/core';
```

The runtime has no DOM types and touches no browser globals, so it also runs
in Node. Interactions that need the DOM live in
[`@uniaria/core/dom`](./dom.md).

## defineBehavior

`defineBehavior(config)` checks a config and returns the definition the
adapters take.

```ts
import { bindable, defineBehavior } from '@uniaria/core';
import { changeOf } from '@uniaria/core/dom';

export const disclosure = defineBehavior({
  name: 'disclosure',
  parts: ['trigger', 'panel'],
  props: {
    isExpanded: bindable(false),
  },
  setup(ctx) {
    const { isExpanded } = ctx.props;
    return {
      toggle: (event: MouseEvent) =>
        isExpanded.set(!isExpanded.get(), changeOf('press', event)),
    };
  },
  expose: ({ props }) => ({ isExpanded: props.isExpanded.get() }),
  connect: ({ props, ids, api }) => ({
    trigger: {
      attrs: {
        'aria-expanded': String(props.isExpanded.get()),
        'aria-controls': ids.panel,
      },
      on: { click: api.toggle },
    },
    panel: {
      attrs: { id: ids.panel, hidden: props.isExpanded.get() ? undefined : '' },
    },
  }),
});
```

### Config

| Field          | Type                                 | Description                                                                                                                                                                                                                                   |
| -------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`         | `string`                             | Required. Kebab case (`checkbox-group`). The root part gets `data-uni="<name>"`, and each of `outsideParts` `data-uni-part="<name>-<part>"`; the custom element is named after it (`<uni-checkbox-group>`).                                   |
| `parts`        | `readonly string[]`                  | Required. The named parts, in camelCase. `connect()` returns props for each one; the consumer renders the ones it needs. Each part but `root` and `outsideParts` gets its name capitalized as `data-element` (`hiddenInput` → `HiddenInput`). |
| `outsideParts` | `readonly string[]`                  | Parts rendered outside the root, as an overlay's trigger and anchor are: each is marked `data-uni-part="<name>-<part>"` (`popover-trigger`), so styles reach it without the root.                                                             |
| `props`        | `Record<string, prop \| bindable>`   | Required. The [props schema](#props-schema): the one source for React props, element attributes and properties.                                                                                                                               |
| `events`       | `Record<string, event>`              | What the component reports, by camelCase name. See [`event`](#event).                                                                                                                                                                         |
| `setup`        | `(ctx) => Api`                       | Required. Runs once per instance with the [setup context](#setup-context). Returns the definition's internal API: the functions and readers its `expose()` and `connect()` use.                                                               |
| `expose`       | `(view) => State`                    | The public state: what selectors and `getState()` read. Leave it out when there is none. See [expose and connect](#expose-and-connect).                                                                                                       |
| `connect`      | `(view) => Record<Part, PartProps>`  | Required. [Part props](#part-props) for every part, from current state.                                                                                                                                                                       |
| `actions`      | `readonly string[]`                  | Members of `setup()`'s result that consumers may call, such as an overlay's `open` and `close`. See [actions](#actions).                                                                                                                      |
| `itemParts`    | `readonly string[]`                  | Parts repeated once per item of a collection, keyed by the item's key (a Listbox's `option`). Needs `connectItem`. See [item parts](#item-parts).                                                                                             |
| `connectItem`  | `(view, part, key) => ItemPartProps` | Part props for one item part of one item. Its handlers get the item's key.                                                                                                                                                                    |
| `owner`        | `{ definition, attribute }`          | The component this one works inside, such as a checkbox's group. See [owners and links](#owners-and-links).                                                                                                                                   |
| `links`        | `readonly LinkKey[]`                 | Links this component takes, each through a prop named after the key, such as `tooltip`.                                                                                                                                                       |
| `provides`     | `readonly LinkKey[]`                 | Links this component answers, such as Tooltip's `tooltipLink`.                                                                                                                                                                                |
| `agent`        | `AgentSurface<State, Api>`           | What the [agent bridge](../guide/agents.md) lists and runs. Write it after `connect()`. See [agent surface](#agent-surface).                                                                                                                  |

`defineBehavior` throws when:

- the name isn't kebab case (`/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/`);
- two of the names it derives collide: a prop, a bindable's `default<Name>`
  prop, an `on<Event>` callback, `owner`, a link's prop, or an action;
- `itemParts` is set without `connectItem`, or a name is both a part and an
  item part;
- an outside part is `root` or not one of `parts`;
- an `idOf` option is on a bindable, names something that isn't one of
  `parts`, or names a part another prop's `idOf` already names.

The definition it returns is the config, with `events` defaulted to `{}`,
plus `schema`: every prop resolved to its attribute, type, default prop and
change event, and the full list of events. Adapters read `schema`; you
rarely need it.

## Props schema

Each key of `props` is a `prop()` or a `bindable()`. Events go in `events`.

### prop

```ts
prop<T>(defaultValue: T, options?: PropOptions): PropSpec<T>
```

A plain value the consumer owns, such as `isDisabled` or `href`. In
`setup()` it reads as a function, `ctx.props.isDisabled()`, which returns the
default while the consumer passes `undefined` or `null`.

### bindable

```ts
bindable<T>(defaultValue: T, options?: BindableOptions): BindableSpec<T>
```

A stateful value that is controlled when the consumer passes it and
uncontrolled otherwise, like a form control's `value`. The schema derives two
more names from it:

- `default<Name>`, which seeds the uncontrolled value: `defaultOpen` for
  `isOpen`, `defaultValue` for `value`. It applies until the first
  uncontrolled change, so a default that arrives late (an element attribute
  set after the element connected) still seeds it, and again after a
  [reset](#resetting-a-bindable).
- The change event `<name>Change` (`openChange`, `valueChange`), which the
  consumer receives as `onOpenChange` in React and `openchange` on an element.

Any value other than `undefined` controls a bindable, `null` included.
See [bindables in setup](#bindables-in-setup) for how changes flow, and
[State](../guide/state.md) for the consumer's side.

### event

```ts
event<Detail = void>(options?: { hasDetails: true }): EventSpec<Detail>
event<Detail = void>(options: { isAction: true }): ActionEventSpec<Detail>
```

Declares an event the component reports, under `events`, by camelCase name:
`press: event<PressEvent>()`. `setup()` reports it with
`ctx.emit('press', detail)`. Change events of bindables are declared for you.

With `{ hasDetails: true }`, the callback also gets the change's details as
its second argument, as a bindable's change callback does: a commit event,
such as Slider's `valueCommit: event<SliderValue>({ hasDetails: true })`,
reported with `ctx.emit('valueCommit', value, changeOf('drag', event))`. On
a custom element its DOM event carries `reason`, `source` and `event` and
can't be cancelled. A `<key>Commit` event with details also tells the
[agent bridge](./agent.md#observedchange) that a person's steps on `<key>`
are committed.

With `{ isAction: true }`, it is an action event, such as Button's `press`
and MenuList's `action`: something a person ran, which can wait (see
[Actions that wait](../guide/state.md#actions-that-wait)). Its callback
gets `(detail, details)`, the details being `ActionDetails`: `source`,
`event` and `waitUntil(promise)`. `ctx.emit()` returns one Promise for
whatever the callback returned or passed to `waitUntil()`, or `undefined`
when it waited for nothing; pass it to
[`createPending`](./dom.md#createpending) to keep the component, or one
item, pending. `waitUntil()` throws once the callback has returned. A
Promise that `popupResult()` marked isn't a wait when returned, only when
passed to `waitUntil()`: Dialog's `openForResult()` marks its own, since it
settles when the dialog closes. On a custom element the DOM event carries
`source`, `event` and `waitUntil()` and can't be cancelled.

A composing definition passes a composed action event on by returning
what its own `emit()` returned, with the details it got:
`onAction: (key, details) => ctx.emit('action', key, details)`.

### Options

| Option          | For             | Type                                          | Description                                                                                                                                                               |
| --------------- | --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attribute`     | both            | `string \| false`                             | The element attribute. Defaults to a [derived name](#naming-conventions). `false` makes the prop a property only, for values an attribute can't hold (functions, arrays). |
| `type`          | both            | `'boolean' \| 'string' \| 'number' \| 'json'` | How the element converts the attribute. Inferred from the default; set it when the default is `undefined` and the value isn't a string.                                   |
| `adopt`         | both            | `PropAdoption`                                | Where the custom element reads the prop when the consumer leaves it unset (below).                                                                                        |
| `idOf`          | `prop` only     | `string`                                      | The part whose id this string prop sets, such as Field's `controlId`. A part's id is the one its element carries, else this prop, else the generated one.                 |
| `nullAttribute` | `prop` only     | `string`                                      | Makes `null` a value of its own instead of the default, and names the attribute value that stands for it: ToastRegion's `shortcut="none"`.                                |
| `event`         | `bindable` only | `string`                                      | The change event's camelCase name, instead of `<name>Change`.                                                                                                             |

`adopt` lets a custom element take a value from the consumer's markup, so
server-rendered HTML works before JavaScript runs. It applies only in the
custom element, only to parts it finds, and only while the consumer hasn't set
the prop. A bindable adopts into its `default<Name>`, so it stays
uncontrolled.

| `adopt`                         | Reads                                                                                                                                                                                                                                                                                                | Used by                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `{ part, tag: true }`           | The part's tag name                                                                                                                                                                                                                                                                                  | Button's `elementType`                                   |
| `{ part, attribute }`           | An attribute of the part                                                                                                                                                                                                                                                                             | Button's `href`                                          |
| `{ part, property }`            | A live DOM property of the part, which may hold input made before the element upgraded                                                                                                                                                                                                               | TextField's `value`, Checkbox's `isSelected` (`checked`) |
| `{ items: { item, section? } }` | A collection from item parts in the markup: `{ key, textValue }` per `item` part from its `data-key` and its `data-text-value` or text, and `{ key, items }` per `section` part. `textPart` names an item part whose text is the item's; `textExcludes` names item parts left out of the item's text | Listbox's `items`, TagGroup's                            |

### Naming conventions

The schema names everything else. With these props and events:

```ts
props: {
  isDisabled: prop(false),
  shouldCloseOnBlur: prop(true),
  hasArrow: prop(false),
  isOpen: bindable(false),
  value: bindable<readonly string[]>([], { attribute: false }),
},
events: { pressStart: event<PressEvent>() },
```

| Schema entry        | React props                              | Element attribute | Element properties      | DOM event     |
| ------------------- | ---------------------------------------- | ----------------- | ----------------------- | ------------- |
| `isDisabled`        | `isDisabled`                             | `disabled`        | `isDisabled`            |               |
| `shouldCloseOnBlur` | `shouldCloseOnBlur`                      | `close-on-blur`   | `shouldCloseOnBlur`     |               |
| `hasArrow`          | `hasArrow`                               | `has-arrow`       | `hasArrow`              |               |
| `isOpen`            | `isOpen`, `defaultOpen`, `onOpenChange`  | `default-open`    | `isOpen`, `defaultOpen` | `openchange`  |
| `value`             | `value`, `defaultValue`, `onValueChange` | none              | `value`, `defaultValue` | `valuechange` |
| `pressStart`        | `onPressStart`                           |                   |                         | `pressstart`  |

- **Attributes** are the key in kebab case, without an `is` or `should`
  prefix. Other prefixes (`has`, `allows`, `can`) stay. A bindable's
  attribute is `default-` plus its name without `is`, since the attribute
  only seeds the value.
- **Bindables** drop `is` in derived names: `isOpen` is seeded by
  `defaultOpen` and reports `openChange`.
- **Events** are camelCase in the schema. The DOM event is the lowercase name
  (`pressstart`), and the React callback is `on` plus the capitalized name
  (`onPressStart`).
- **Booleans** read as predicates: `is…` for states (`isDisabled`,
  `isOpen`), `should…`, `has…`, `allows…` or `can…` for behavior.

The element converts an attribute by the prop's type:

| Type      | Inferred from                     | Conversion                                                                                                           |
| --------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `boolean` | a `boolean` default               | Present is `true`, as in HTML. `"false"` is `false` only for a prop that defaults to `true` (`dismissable="false"`). |
| `number`  | a `number` default                | `Number(value)`                                                                                                      |
| `string`  | a `string` or `undefined` default | As written                                                                                                           |
| `json`    | any other default                 | `JSON.parse(value)` (`disabled-keys='["cherry"]'`)                                                                   |

A removed attribute leaves the prop unset, so it reads as its default.

## Setup context

`setup(ctx)` runs once per instance, on the server too. It creates state,
wires interactions and returns the definition's internal API: the functions
and readers that its own `expose()` and `connect()` use, and that a composing
definition (`ctx.use()`) or an owned component (`ctx.owner()`) reads. It
isn't public: consumers read the public state and change it through props
and the few members the definition lists as [actions](#actions). Everything
`setup()` needs from the outside comes through `ctx`:

| Member                             | Description                                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `props`                            | One reader per prop: a function for a `prop()`, a [`Bindable`](#bindables-in-setup) for a `bindable()`. Read props here every time; never copy them.                                             |
| `ids`                              | Each part's id now: the id its element carries, else its `idOf` prop, else `<instance id>-<part>`. Read it where you use it.                                                                     |
| `env`                              | Host objects from the adapter. `env.document` is the element's document in the custom-element adapter; React passes none.                                                                        |
| `state(initial)`                   | A `Cell<T>` of internal state: `get()` and `set(value)`. Setting a different value (`Object.is`) notifies.                                                                                       |
| `memo(deps, compute)`              | A getter that calls `compute(...deps())` again only when a dependency changes (`Object.is`).                                                                                                     |
| `effect(fn)`                       | Runs `fn` when the instance starts, and the cleanup it returns when it stops. Never on the server.                                                                                               |
| `watch(read, callback)`            | After each flush, calls `callback(value, previous)` when `read()` changed (`Object.is`). Only while started.                                                                                     |
| `emit(name, detail, change?)`      | Reports one of the definition's events: React calls `on<Name>`, the element dispatches the DOM event; `change` gives a `hasDetails` event its details. Returns an action event's wait.           |
| `element(part)`                    | The element rendered for a part, or `null`. Typed `unknown`: read it with [`partElement`](./dom.md#parts-and-effects).                                                                           |
| `itemElement(part, key)`           | The element rendered for an item part and key, or `null`.                                                                                                                                        |
| `itemEffect(part, effect)`         | Runs `effect(key, element)` for each element of an item part as it attaches, while started; its cleanup runs when the element detaches or the instance stops.                                    |
| `invalidateItems(keys?)`           | Marks the items whose `connectItem()` props changed for a reason other than props, so only they are written again. With no keys, every item.                                                     |
| `watchItems(read, keys?)`          | Has items written again when `read()` changes: the ones `keys(value, previous)` returns, or without it every item. Unlike `watch()`, it also counts what changed while the instance was stopped. |
| `batch(fn)`                        | Runs `fn` and flushes once at the end. Part handlers are batched already; batch listeners you add to the document yourself.                                                                      |
| `afterFlush(fn)`                   | Runs `fn` once the flush under way has called every watcher and the adapter's binder, so the DOM shows the change; at once when nothing is flushing.                                             |
| `use(definition, props, options?)` | Composes another definition into this instance. See [composition](#composition).                                                                                                                 |
| `owner(definition)`                | The owner instance, or `undefined`. See [owners and links](#owners-and-links).                                                                                                                   |
| `link(key, select?)`               | The linked instance, or `undefined`. See [owners and links](#owners-and-links).                                                                                                                  |

### Bindables in setup

A bindable reads as `{ get(), set(value, change?), isControlled(),
reset(options?), getDefault(), bind(source) }`.

- **Uncontrolled**, `set()` commits the value, notifies, and calls the
  consumer's change callback.
- **Controlled**, `set()` only calls the callback. The value changes when
  the consumer passes a new one. Never assume a requested change took effect:
  read `get()` again.
- `set()` with the current value does nothing.
- **The change's details.** `set(value, change)` takes what asked for it:
  `changeOf(reason, event?, element?)` from `@uniaria/core/dom` gives the
  reason, the DOM event and the source worked out from it (see
  [State](../guide/state.md#why-a-value-changed)). A composed definition's
  callback gets details: pass them on, `set(value, details)`, and cancelling
  the outer change cancels them. Without `change`, the reason is `action`
  and the source `programmatic`.
- **`set()` returns whether the value took**: `false` when the consumer
  cancelled it, or when it is controlled and only requested. Put back what
  the browser already changed on an element when it didn't take, as
  Checkbox does with its input's `checked`.
- `withChangeSource(source, run)` makes every change `run` sets off report
  `source`; the agent bridge runs its steps with `agent`.
- `createChangeDetails(change?, reason?)` makes the details a change
  callback gets from what `set()` takes, for a callback of your own outside
  a bindable; the reason defaults to `action`.
- **Bound**, `bind(() => source | null)` reads and writes the value through
  the `{ get(), set(value) }` the function returns, read on every access:
  the value is controlled, `set()` writes the source and then calls the
  callback, and `reset()` does nothing. With `null`, the props hold the
  value again. Field binds a field's value to its form this way.
- `getDefault()` is the consumer's `default<Name>`, or `undefined` without
  one: never the schema's default.

```ts
setup(ctx) {
  const { isOpen } = ctx.props;
  return {
    open: (event?: Event) => {
      isOpen.set(true, changeOf('trigger', event));
    },
    close: () => {
      isOpen.set(false);
    },
  };
},
```

### Resetting a bindable

`reset(options?)` puts the value back as a form's reset does a native
control's, and returns the value it goes back to. Call it from
[`onFormReset`](./dom.md#parts-and-effects), which handles a form's reset
once no listener can cancel it any more.

- **Uncontrolled**, the value follows `default<Name>` again, as before its
  first change, and goes on following it: a default set after the reset
  applies too. Without `default<Name>`, the schema's default.
- **Controlled**, the value stays the consumer's; the callback asks for
  `default<Name>`, or without one `options.fallback`, typically the value the
  component mounted with.
- Either way, the change callback gets the value it goes back to, unless
  that is the value now.
- **Composed and controlled**, in a definition composed with
  [`ctx.use()`](#composition) whose composer passes the value, `reset()`
  changes and reports nothing and returns the value now: the value is the
  composer's, and the composer resets its own. An uncontrolled bindable in a
  composed definition resets as above.

| Option         | Type                      | Description                                                                                                                                                           |
| -------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fallback`     | `T`                       | What a controlled value without `default<Name>` goes back to. Without it, the schema's default.                                                                       |
| `isEqual`      | `(a: T, b: T) => boolean` | Whether the value now and the value it goes back to are the same, so nothing is reported. `Object.is` by default; pass one for arrays.                                |
| `beforeReport` | `(value: T) => void`      | Runs right before the change callback with the value it gets: write a hidden form field here, so a change listener's `FormData` already holds it.                     |
| `readDefault`  | `(value: T) => T`         | How the component reads a default, when not as it is: a number field parses text taken from the markup. Applied to the value it goes back to and to an unchanged one. |
| `change`       | `ChangeOptions`           | The reset's event and source, from `changeOf()`. The reason is always `reset`.                                                                                        |

```ts
setup(ctx) {
  const { value } = ctx.props;
  let mounted: string | undefined;
  partEffect(ctx, 'input', (input) => {
    mounted ??= value.get();
    const form = (input as HTMLInputElement).form;
    if (!form) return;
    return onFormReset(form, () => value.reset({ fallback: mounted }));
  });
  // …
},
```

### Effects, watchers and the lifecycle

An instance is created, then started when it is live in a document (React
mounts it, an element connects) and stopped when it leaves. `effect()` and
`watch()` run only in between. `setup()` also runs on the server, so it must
not touch the DOM: do that in effects. Start and stop are idempotent and can
repeat: React's StrictMode mounts twice.

Every handler a part returns runs in a batch, so one user action notifies
once. After each flush, watchers run first, then the adapters write the new
part props. A watcher that changes state causes another pass; a store that
still changes after 100 passes in a row logs an error and stops.

A custom element connects before the parser adds its children, so its parts
often arrive after `start()`. Anything that needs a part's element should go
through [`partEffect`](./dom.md#parts-and-effects), which runs again when the
element changes, rather than reading the element once in `effect()`.

### Composition

`ctx.use(definition, props, options?)` runs another definition's `setup()` on
this instance: the same store, lifecycle and elements. This is how
ToggleButton is Button plus selection, TextField is Field and TextInput,
NumberField is Field and NumberInput, Select is Listbox, Popover and Field, and Combobox is Autocomplete and
Popover. [Build on the controls](../guide/custom-components.md#build-on-the-controls)
composes TextInput and Autocomplete in definitions of your own.

```ts
setup(ctx) {
  const { props } = ctx;
  const inner = ctx.use(button, () => ({
    isDisabled: props.isDisabled(),
    onPress: (event) =>
      props.isSelected.set(!props.isSelected.get(), changeOf('press', event)),
  }));
  return { button: inner };
},
expose: ({ props, api }) => ({
  ...api.button.state(),
  isSelected: props.isSelected.get(),
}),
connect: ({ props, api }) => {
  const { root } = api.button.connect();
  const isSelected = props.isSelected.get();
  return {
    root: {
      ...root,
      attrs: { ...root.attrs, 'aria-pressed': String(isSelected) },
    },
  };
},
```

- `props` is a function, read on every access. Pass this component's props
  and callbacks through it to receive the composed one's events. It runs
  again for every prop the composed definition reads, so when it computes
  values, return one object with getters made once
  (`get value() { return props.value.get(); }`): only the prop that is read
  is then computed. In a composition of several levels, building the whole
  object each time multiplies at every level.
- The composed definition renders on this component's parts of the same
  name. `options.parts` maps them instead: `{ parts: { root: 'trigger' } }`.
  `null` leaves a part out; it still gets an id, and the composed definition
  sees no element for it. A part with no part of its name here and no
  mapping is left out too, and the DOM binder warns about it once in
  development; map it to `null` to leave it out on purpose. An unmapped
  part whose name this component also has binds to it, wanted or not. A
  mapping to a part this component doesn't have throws.
- Its `ids` are those of the parts it renders on: the id the element
  carries, else its own `idOf` prop, else this component's id for the
  part, its `idOf` props included. Every level of a composition agrees on
  an element's id.
- `options.links` hands links this component takes to the composed
  definition, which must take them too: `{ links: [optionTooltipLink] }`.
  Its `ctx.link()` then reads them, and this component's returns
  `undefined` for them, so one definition drives the linked instance. A
  link can be passed on once; passing one that either side doesn't take
  throws.
- It returns `{ api, actions, state(), connect(), connectItem(part, key) }`.
  Fold `state()` into `expose()` and `connect()` into `connect()`. Its part
  props come keyed by its own part names, without the part markers.
  `actions` are its public [actions](#actions), each run in a batch, as on
  an instance.
- Item parts aren't mapped. A definition that composes one with item parts
  declares those it renders under the same names in its own `itemParts`
  and returns the composed `connectItem()` for them.
- Call it during `setup()` only.

A definition may rely on what the composed component documents: the props
it passes and the events they report back, `state()`, `connect()` and
`connectItem()`, `actions`, and the names of its parts and links. `api` is
internal: UniAria's own components, released in one version, read each
other's, and it can change in any version.

### Owners and links

Separate instances that work together find each other at runtime instead of
composing. For how consumers connect them, see
[Composition](../guide/composition.md).

**Owners.** A checkbox inside a checkbox group, or a radio inside a radio
group, names its owner's definition and the element attribute that refers to
the owner's host by id:

```ts
owner: { definition: checkboxGroup, attribute: 'group' },
```

`ctx.owner(checkboxGroup)` returns `{ instance, api, state() }`: the owner's
instance, what its `setup()` returned, and its `expose()` now. It is
`undefined` until an adapter finds the owner, which happens after mount for a
DOM lookup, so read it where it is used (in `connect()`, `expose()` or a
watch), never once in `setup()`. While started, the owner's changes re-run
this instance's `connect()`, `expose()` and watchers. Declaring an owner adds
an `owner` prop that takes the owner's instance directly.

**Links.** A link is named by a small key instead of a definition, so the
component that takes it doesn't bundle the one it links to. Button takes a
tooltip this way, without importing Tooltip:

```ts
import type { LinkKey } from '@uniaria/core';

export const tooltipLink: LinkKey<'tooltip', TooltipLinkApi> = {
  name: 'tooltip',
};
```

The taking definition lists the key in `links`; the answering one lists it
in `provides`. `ctx.link(tooltipLink)` returns `{ instance, api }`, or
`undefined`. The key's name is the prop that takes the instance in React
(`useBehavior(button, { tooltip: hint.instance })`) and the element
attribute that names the host by id (`<uni-button tooltip="hint">`); without
the attribute, an element links to the UniAria host it sits in directly. A
key can name another attribute (`attribute: 'option-tooltip'`) and come only
from it (`isAttributeOnly: true`): a Select inside a `<uni-tooltip>` takes
that tooltip for its trigger, and its options' tooltip only by id.
Links belong to the instance: in a composed definition, `ctx.link()` reads
only the links its composer passed on with `ctx.use()`'s
[`links`](#composition), as Combobox passes its options' tooltip to
Autocomplete, and is `undefined` for any other.

An inherited key (`isInherited: true`) resolves as an owner does, from the
nearest provider across other UniAria hosts: Form's `formLink` is one, so a
field inside a group finds its form. A link prop takes an instance or a
handle, and `null` means no link; on elements, an empty attribute.

`ctx.link(key, select)` follows only what `select` returns from the linked
instance's `api`: the instance's `connect()`, `expose()` and watches re-run
when that changes (`Object.is`), not on every change of the linked one. A
field follows its own name in a form this way.

How each adapter resolves owners and links:
[React](./react.md#owners-and-links), [custom elements](./elements.md#owners-and-links).

## expose and connect

Both receive the same view: `{ props, ids, api }`, where `api` is what
`setup()` returned.

**`expose(view)`** returns the public state, the object consumers read with
`useBehaviorState` and `instance.getState()`. It is public API, so keep it
small and stable: `isOpen`, `isPressed`, `value`. The instance caches it
until state or props change. It is optional: a definition without it has
no public state, and `getState()` returns the same empty object every time
(typed `NoState`).

**`connect(view)`** returns part props for every part in `parts`. It is a
pure function of current state, re-run after every flush, so keep it cheap.
The instance caches its result until state or props change, and adds the
part markers to `attrs` (`partMarker()`): `data-uni` to the root,
`data-uni-part` to each outside part, and `data-element` to every other
part.

### Part props

```ts
interface PartProps {
  attrs: Record<string, string | undefined>;
  on?: Record<string, (event: never) => void>;
  style?: Record<string, string | undefined>;
  yieldedStyle?: Record<string, string>;
  properties?: Record<string, string | number | boolean | undefined>;
}
```

| Field          | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attrs`        | Attributes by DOM name. Values are strings: `'true'` and `'false'` for ARIA, `''` for a boolean attribute or a state attribute that is on (`data-pressed=""`). `undefined` removes the attribute. UniAria owns every attribute a part has ever returned here.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `on`           | Handlers by DOM event name: `click`, `keydown`, `focusin`, `focusout`, `input`. Each receives the native event, never a framework's, and runs in a batch. Use `focusin` and `focusout` for focus entering or leaving a subtree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `style`        | CSS custom properties (`--anchor-width`), and the kebab-case properties a definition lays its parts out with (a virtualized row's `translate`). `undefined` removes one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `yieldedStyle` | The properties a definition left to the consumer's inline style, each with the value its element was rendered with. React and Vue keep rendering them under the consumer's, so they don't clear what overlaps them (`flex-grow` and the consumer's `flex`). The binder doesn't write them, but it removes a name it has already written from `style`: yield before its first write. Once started, return no `style` for an element until `partEffect` or `itemEffect` has read its inline style: the binder writes before they run. Then leave the consumer's names out of `style` (`undefined` there removes theirs too), and put in `yieldedStyle` only the values this element was rendered with, unchanged. |
| `properties`   | Live DOM properties no attribute holds once the user acts: an input's `value`, a checkbox's `checked` and `indeterminate`. Each is set only when it differs from the element; `undefined` leaves it alone. React renders `value` and `checked` once, as `defaultValue` and `defaultChecked`.                                                                                                                                                                                                                                                                                                                                                                                                                    |

The runtime types handlers as `(event: never) => void` because it has no DOM
types. Write definitions with `DomPartProps` from
[`@uniaria/core/dom`](./dom.md#parts-and-effects), which types each handler
with its event. The consumer owns everything not in `attrs`: content, `class`, and other
attributes.

### Item parts

A collection's rows are item parts: `itemParts: ['option']` with
`connectItem(view, part, key)`. Adapters call it lazily, only for the items
they render (React's `getItemProps(part, key)`, elements' `data-key`), and the
instance caches each result until:

- `ctx.invalidateItems()` names the key, or names none;
- what a `ctx.watchItems()` reads changes, for the keys it names, or for every
  item;
- props change, which invalidates every item;
- an element of one of the key's item parts attaches or detaches.

Read what your items show in `ctx.watchItems()`, not in `ctx.watch()`. Vue's
`<KeepAlive>`, React's `<Activity>` and code that moves an element stop an
instance and start it again. No watcher runs in between, so an item that was
hovered as its list left the page would still look so when the list is back.
`watchItems()` catches up, and writes only the items that changed.

Its handlers get the item's key as their second argument, so one set, made
once in `setup()`, serves every item:

```ts
setup(ctx) {
  const on = {
    click: (event: MouseEvent, key: string) => ctx.emit('pick', key),
  };
  return { on };
},
connectItem: ({ api }) => ({ attrs: {}, on: api.on }),
```

Part props may name another `key` for their handlers (`KeyedPartProps`), as
an interaction's `itemProps(key)` does, and then work on a part of
`connect()` too. [Items](./dom.md#items) shows press, hover and arrow keys for
items, and when to take a component per item instead.

After a flush, only the invalidated items are written again, so moving the
highlight in a long list rewrites two rows. Item ids come from
`itemId(base, part, key)`: `<base>-<part>-<encoded key>`.

## Actions

Most changes come from the user or from props. A few are commands a consumer
gives from outside the component, such as opening a dialog from a menu. A
definition makes those public by listing members of `setup()`'s result in
`actions`:

```ts
import { bindable, defineBehavior } from '@uniaria/core';

export const sheet = defineBehavior({
  name: 'sheet',
  parts: ['root'],
  props: { isOpen: bindable(false) },
  actions: ['open', 'close'],
  setup(ctx) {
    const { isOpen } = ctx.props;
    return {
      open: () => isOpen.set(true),
      close: () => isOpen.set(false),
      isAnimating: () => false, // Not listed, so internal.
    };
  },
  expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
  connect: ({ props }) => ({
    root: { attrs: { hidden: props.isOpen.get() ? undefined : '' } },
  }),
});
```

Consumers call them as `instance.actions.open()`, as
[`actions.open()` on the React handle](./react.md#the-handle), and as
[`element.open()` on the custom element](./elements.md#actions). The overlays
(Dialog, Popover, Tooltip, Select and Combobox) list `open` and `close`,
and Dialog also
[`openForResult`](../components/dialog.mdx#waiting-for-an-answer), whose
promise settles when it closes. Autocomplete lists `showAll`, which shows every option again until the user
types, and `open` and `close` too, which do nothing while its list is always
shown. [Form](../components/form.mdx#actions) lists `submit`, `reset`,
`validate`, `setValue` and the rest, and Field lists `setValue`.

- **Only listed members are public.** `ActionsOf<D>` picks them from the
  setup result's type; everything else stays internal.
- **Each action runs in a batch**, so it notifies once, however many changes
  it makes. Arguments and the return value pass through.
- **An action changes state the way the user would.** Setting a bindable
  while it is controlled only calls its change callback (`onOpenChange`), so
  a controlled sheet opens when the consumer passes the new value.
- **Names are checked.** `defineBehavior` throws when an action is named like
  a prop or callback, `createInstance` throws when `setup()` doesn't return a
  function under that name, and `defineElement` throws when the name would
  shadow an element member such as `focus` or `click`.

## Agent surface

The `agent` field tells the [agent bridge](../guide/agents.md) how an agent
sees the component and changes it. It is data: nothing reads it unless the
page imports `@uniaria/core/agent`. Write it after `connect()`: TypeScript
types its callbacks from what `setup()` and `expose()` return only once it
has read them.

```ts
agent: {
  kind: 'switch',
  state: { checked: (state) => state.isSelected },
  actions: {
    setChecked: {
      args: ['boolean'],
      run: (api, [isOn]) => api.select(isOn as boolean, changeOf('action')),
    },
  },
},
```

| Field       | Type                                        | Description                                                                                                                                                              |
| ----------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`      | `string \| (state, api) => string`          | What agents see in `component`, like `select`. The definition's name by default.                                                                                         |
| `state`     | `Record<string, (state, api) => unknown>`   | What the snapshot reports, by the protocol's key: `value`, `checked`, `pressed`, `open`, and `min`, `max`, `step`, `query` or `multiple`, shown when they say something. |
| `actions`   | `Record<string, { args?, run(api, args) }>` | The actions it takes, like `setValue`. `run` changes state through the same `api` function a person's input calls; returning `false` says nothing changed.               |
| `items`     | `(api, members) => AgentItem[]`             | Its items as `{ value, label, isDisabled? }`, from its data. `members` are the instances it owns, like a radio group's radios, with their props, state and labels.       |
| `labelPart` | `string`                                    | The part whose accessible name labels it, when it isn't the `label`, `input`, `title`, `trigger` or `root` part.                                                         |
| `isClosed`  | `boolean`                                   | A value must be one of its items.                                                                                                                                        |
| `reveals`   | `boolean`                                   | It hides other components while closed, as a tab list or a collapsible section does. A step opens it to reach what it holds: its `setValue` item, or `setOpen`.          |
| `isSecret`  | `boolean`                                   | Its value reads `"[redacted]"`, as a password's does.                                                                                                                    |
| `isShown`   | `(state) => boolean`                        | Whether it is listed now, like a field only while it shows errors.                                                                                                       |

In development, the bridge warns about an action without `run()` the first
time it reads the surface. An action's `args` are the kinds the bridge checks and converts a step's
arguments to before `run`: `boolean`, `number` (text that reads as a number
too, inside `min` and `max`), `text` (no longer than the input's
`maxlength`), `item` (an item's value or label, as its value; a list while
the component holds a list) and `items`.

## createInstance

```ts
createInstance<D>(definition: D, options?: InstanceOptions<D>): Instance<D>
```

Creates one running component: its props, state, internal API and actions. Both
adapters drive one per rendered component, and tests use it directly.

| Option                      | Type         | Description                                                                                                                                                                                                                                                              |
| --------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `props`                     | `PropsOf<D>` | The starting props, as in React: values, `default<Name>`, callbacks.                                                                                                                                                                                                     |
| `id`                        | `string`     | Base for the part ids. Defaults to `uni-<n>`, a counter.                                                                                                                                                                                                                 |
| `env`                       | `Env`        | Host objects: `{ document }`.                                                                                                                                                                                                                                            |
| `shouldKeepControlledValue` | `boolean`    | A bindable whose prop goes from a value to `undefined` keeps that value as its own, rather than going back to the uncontrolled value it had before. The custom element sets it, so `el.value = undefined` stops controlling and keeps what's shown. Defaults to `false`. |

### Instance

| Member                                                     | Description                                                                                                                                                                                                                                  |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `definition`, `id`, `ids`                                  | The definition, the id base and the id of each part now.                                                                                                                                                                                     |
| `actions`                                                  | The definition's public [actions](#actions), each run in a batch.                                                                                                                                                                            |
| `api`                                                      | Internal: what `setup()` returned, for adapters, composing definitions and owned components. Consumers call `actions` instead.                                                                                                               |
| `getState()`                                               | What `expose()` returns, the same object until a value in it changes.                                                                                                                                                                        |
| `connect()`                                                | Part props for every part, with the part markers, every handler batched; cached until state or props change. Each part's are made as you read it by name, so spreading the object, or listing its keys, gives none: list `definition.parts`. |
| `getProps()`                                               | The current props.                                                                                                                                                                                                                           |
| `getValue(key)`                                            | A bindable's current value: the consumer's while controlled, else the instance's own. A custom element's property reads it.                                                                                                                  |
| `setProps(props)`                                          | Replaces the props without notifying. Call `sync()` once they are committed. Changing only callbacks doesn't count as a change.                                                                                                              |
| `sync()`                                                   | Notifies for props changed since the last sync, so watchers and adapters run.                                                                                                                                                                |
| `start()`, `stop()`, `isStarted()`                         | The live period: effects and watchers run only between `start()` and `stop()`. Both are idempotent.                                                                                                                                          |
| `subscribe(listener)`, `getSnapshot()`                     | The store: `listener` runs after each flush, and the snapshot is a version number that changes once per flush. A listener that throws doesn't stop the others; its error is thrown once the flush ends.                                      |
| `batch(fn)`                                                | Groups changes into one flush.                                                                                                                                                                                                               |
| `attach(part, element)`, `element(part)`                   | Registers the element of a part (`null` removes it) and reads it back. Adapters call `attach`.                                                                                                                                               |
| `adoptId(part, id)`                                        | Keeps the id the consumer gave a part's element; `undefined` gives the part its own back. The binder calls it.                                                                                                                               |
| `connectItem(part, key)`                                   | Part props for one item part of one item, cached.                                                                                                                                                                                            |
| `attachItem(part, key, element)`, `itemElement(part, key)` | Registers and reads an item part's element.                                                                                                                                                                                                  |
| `subscribeItems(listener)`                                 | Hears which item keys were invalidated (`null` for all), so an adapter rewrites only those.                                                                                                                                                  |
| `link(owner, key?)`                                        | Links the owner the adapter found, or with `key` one of the definition's links; `undefined` unlinks. Silent: call `sync()` after.                                                                                                            |
| `owner()`, `linked(key)`                                   | The owner or linked instance now: the prop wins over the adapter's link.                                                                                                                                                                     |

### Testing a definition in Node

An instance works without a framework and without a DOM. Set props, call a
part's handler from `connect()` as the browser would, then check the part
props and the state:

```ts
import { createInstance } from '@uniaria/core';
import { expect, it, vi } from 'vitest';

import { disclosure } from './disclosure';

it('opens uncontrolled and reports the change', () => {
  const onExpandedChange = vi.fn();
  const instance = createInstance(disclosure, {
    props: { onExpandedChange },
    id: 'shipping',
  });

  // No DOM in Node: an empty object stands in for the click.
  instance.connect().trigger.on?.click?.({} as never);

  expect(instance.getState().isExpanded).toBe(true);
  expect(instance.connect().panel.attrs.hidden).toBeUndefined();
  expect(instance.connect().trigger.attrs['aria-controls']).toBe(
    'shipping-panel',
  );
  expect(onExpandedChange).toHaveBeenCalledWith(true, expect.anything());
});
```

Interactions from `@uniaria/core/dom` need real elements, so test those in a
browser. See [Testing](./testing.md).

## Types

| Type                                            | Description                                                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PropsOf<D, EventType?>`                        | The props an adapter accepts for a definition: values, `default<Name>`, callbacks, `owner` and link props. `EventType` types `details.event`: `unknown` by default, `Event` in React and Vue. |
| `StateOf<D>`                                    | What `expose()` returns; `NoState`, an empty object, without `expose()`.                                                                                                                      |
| `ApiOf<D>`                                      | What `setup()` returns: the definition's internal API.                                                                                                                                        |
| `ActionsOf<D>`                                  | The public [actions](#actions): the members of `ApiOf<D>` listed in `actions`.                                                                                                                |
| `PartOf<D>`, `ItemPartOf<D>`                    | The part and item-part names.                                                                                                                                                                 |
| `Instance<D>`                                   | A running component. See [Instance](#instance).                                                                                                                                               |
| `ChangeDetails<EventType?>`                     | A change callback's second argument: `reason`, `source`, `event`, `cancel()`, `isCanceled`.                                                                                                   |
| `ChangeReason`, `ChangeSource`                  | The [reasons and sources](../guide/state.md#why-a-value-changed) a change reports.                                                                                                            |
| `ActionDetails<EventType?>`, `ActionEventSpec`  | An [action event](#event)'s callback's second argument (`source`, `event`, `waitUntil()`), and its spec.                                                                                      |
| `EmitResult<Spec>`                              | What `ctx.emit()` returns for an event: an action event's wait, else nothing.                                                                                                                 |
| `ChangeOptions`                                 | What `Bindable.set()` takes: from `changeOf()`, or a composed definition's details passed on.                                                                                                 |
| `Definition`, `AnyDefinition`                   | A definition; `AnyDefinition` for code generic over definitions.                                                                                                                              |
| `PartProps`                                     | Framework-neutral part props.                                                                                                                                                                 |
| `SetupContext`, `ViewContext`                   | What `setup()` and `expose()` or `connect()` receive.                                                                                                                                         |
| `Bindable<T>`, `Cell<T>`                        | A bindable as `setup()` reads it, and a piece of internal state.                                                                                                                              |
| `BindableKeyOf<D>`                              | The keys of a definition's bindables, which `getValue()` takes.                                                                                                                               |
| `ResetOptions<T>`                               | The options of a bindable's [`reset()`](#resetting-a-bindable).                                                                                                                               |
| `LinkKey<Name, Api>`, `Linked<Api>`, `Owned<D>` | A link key, and what `ctx.link()` and `ctx.owner()` return.                                                                                                                                   |
| `Composed<D>`, `ComposeOptions`, `LinkOf<D>`    | What [`ctx.use()`](#composition) returns and takes, and the link keys a definition takes.                                                                                                     |
| `AgentSurface<State, Api>`, `AgentActionSpec`   | The [agent surface](#agent-surface) and one of its actions.                                                                                                                                   |
| `AgentArg`, `AgentItem`, `AgentMember`          | An action's argument kind, an item, and an owned instance as `items` reads it.                                                                                                                |

Each component subpath also exports `<Name>Props` and `<Name>State`, which are
`PropsOf` and `StateOf` of its definition.

### For adapter authors

The entry also exports what the two adapters are built from:
`createStore` (the per-instance store), `partMarker(name, part, isOutside)`
(the attribute and value that mark a part), the naming helpers `callbackName`
(`pressStart` → `onPressStart`), `domEventName` (`pressStart` →
`pressstart`), `kebabCase` and `capitalize`, `answers` and
`isOwnerDefinition`, which tell whether an instance answers an owner or link
lookup, and `linkTarget`, the instance a link prop holds (the instance, or
the one a handle carries). See
[the adapter pieces](./dom.md#for-adapter-authors) in the DOM layer.
