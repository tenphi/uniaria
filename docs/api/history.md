---
title: History
description: '@uniaria/core/history: change history, staging, previews and undo on top of the agent bridge, and an undo stack for your own components.'
---

`@uniaria/core/history` steps back through the changes on a page, undoes
only what an AI agent did, and tries values on the page that can be taken
back. `createHistory`, `stageChanges` and `createStagedPreview` work on top
of the [agent bridge](./agent.md): they hear changes through its
`subscribe()` and put values back through its `act()`, so they wire to no
component and add nothing to the bridge's own bundle. `createUndoStack` keeps the history of
any state, for components you write yourself.

```ts
import {
  createHistory,
  createStagedPreview,
  createUndoStack,
  describeEntry,
  stageChanges,
} from '@uniaria/core/history';
```

## createHistory

```ts
createHistory(agent: Agent, options?: HistoryOptions): History
```

Starts recording every change to the page's components, a person's or an
agent's, and returns the history.

```ts
const agent = createAgent();
const history = createHistory(agent, { within: () => panel });
history.subscribe(() => render(history.entries(), history.position()));

await history.undoSource('agent'); // undo what the assistant changed
await history.seek(0); // the panel as it was when recording started
```

| Option           | Type                               | Description                                                                                                                                          |
| ---------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `within`         | `Element \| () => Element \| null` | Hears only the components with a part inside this element, like one panel. A function that returns nothing hears nothing. The whole page by default. |
| `keys`           | `string[]`                         | The keys worth an entry, as the protocol names them. `value`, `checked` and `pressed` by default; add `open` to record overlays.                     |
| `shouldCoalesce` | `boolean`                          | Folds a run of changes to one component's key, by one source for one reason, into one entry, like the letters of a word typed. `true` by default.    |

A drag that commits, like a Slider's or a Splitter's, is one entry either
way: the bridge reports it once, when it ends, so one undo puts back where
the drag started.

| Member                | Description                                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entries()`           | Every entry, oldest first (below).                                                                                                                                          |
| `position()`          | How many entries are applied: `entries().length` is now, `0` the start.                                                                                                     |
| `subscribe(listener)` | Calls `listener` whenever the entries or the position change. Returns a function that stops it.                                                                             |
| `seek(to)`            | Puts the page back to how it was after `to` entries, or forward again. Resolves with the values it couldn't put back; when none went back, the position stays where it was. |
| `undoSource(source)`  | Undoes every applied change one source made, like `'agent'`, and keeps the rest. Resolves with the values it couldn't put back, whose entries stay applied.                 |
| `clear()`             | Forgets every entry, keeping the page as it is.                                                                                                                             |
| `destroy()`           | Stops recording.                                                                                                                                                            |

Each `HistoryEntry` has `id`, the component's `ref` and `label`, the `key`,
the `value` and the `previous` one, the `source` (`agent`, or how a person
made it: `keyboard`, `mouse`, `touch`…) and the `reason` from its
[change details](../guide/state.md#why-a-value-changed). `isReverted` marks
an entry `undoSource()` undid, and `isRedacted` a private field's.
`describeEntry(entry)` says it in words: "Agent set Region to iad", "You set
Display name to Acme Inc".

### How values go back

- **Through the bridge.** A value goes back with the component's
  `set<Key>` action (`setValue`, `setChecked`), as an agent's step: your
  `allow` is asked, and a controlled component's change callback can still
  refuse it, which counts as not put back. Putting values back records no
  new entry. The value goes back exactly: `"Acme"` after `"ACME"`, an empty
  number field after a number.
- **A newer change wins.** A change someone makes while a value waits on
  `allow` stays, and that value isn't put back.
- **The future goes.** A change made after stepping back drops the entries
  after it, as undo in an editor does. Typing more into the field the last
  applied entry changed joins that entry.
- **Private values stay.** A password field's, or one inside
  `data-agent-secret`, reads `"[redacted]"` in the history, so stepping back
  never puts it back and reports it as not put back.
- **One at a time.** `seek()` and `undoSource()` run in call order, each from
  where the last left the page.

`createHistory` needs the agent `createAgent` returned, or a spread copy of
it: it writes through that agent's own `act`, and throws for any other
object.

## stageChanges

```ts
stageChanges(agent: Agent, changes: StagedChange[]): Promise<Staged>
```

Tries values on the page's controls, such as an agent's suggestion shown on
the real form while a person looks at it, and returns how to take them back.
Each change names a component's `ref` or label, a `key` (`value` by default)
and the `value`; it goes on through `act()` with the key's `set<Key>`
action. A change whose component isn't found, doesn't take that action, or
that a step refused, is skipped.

```ts
const staged = await stageChanges(agent, [
  { ref: 'Display name', value: 'Initech' },
  { ref: 'Alerts', key: 'checked', value: true },
]);
if (await confirmSuggestion()) staged.accept();
else await staged.revert();
```

`staged.applied` lists the changes that went on, each with the value it
replaced (`before`). `staged.revert()` puts those back, last first, once,
and resolves with the ones it didn't put back:

- a private field's, whose value before reads `"[redacted]"`;
- one a step refused;
- one someone changed after staging began, even back to the staged value:
  their edit stays. That holds for an edit made while a value waits on
  `allow` to go back, too.

`staged.accept()` keeps the values: call it when the person takes the
suggestion. Staging listens for those later edits until `revert()` ends or
`accept()` is called. The first of the two decides: `accept()` once
`revert()` began does nothing, and the rollback still keeps later edits.

## createStagedPreview

```ts
createStagedPreview(agent: Agent, options: StagedPreviewOptions): StagedPreview
```

Tries a list of options on the page's controls, one at a time, like the
presets of a settings form or an assistant's alternatives: pointing at one
puts its values on the real form, and moving away takes them back. It
shows each option with [`stageChanges`](#stagechanges), so `allow` decides,
a controlled component can refuse, and taking an option back keeps a field
someone changed meanwhile. `changesOf(key)` gives an option's values, as
`stageChanges` takes them.

```ts
const presets = {
  compact: [
    { ref: 'Density', value: 'compact' },
    { ref: 'Font size', value: 12 },
  ],
  roomy: [{ ref: 'Density', value: 'roomy' }],
};
const staged = createStagedPreview(agent, {
  changesOf: (key) => presets[key] ?? [],
});
```

| Member        | Description                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `show(key)`   | Puts an option's values on, taking the last option's off first, so an option never leaves a value it doesn't set. `null` only takes them off.           |
| `choose(key)` | Keeps an option's values, as when the person picks it, putting them on first when another option or none shows. A later `show(null)` takes nothing off. |
| `clear()`     | Takes the values shown off: `show(null)`.                                                                                                               |
| `shownKey()`  | The option whose values are on the page, or `null`.                                                                                                     |
| `applied()`   | The changes the option shown put on, each with the value it replaced.                                                                                   |

Each of `show()`, `choose()` and `clear()` resolves once the page shows
what was asked last, with the values that didn't go back on the way, as
`revert()` reports them. Putting values on waits on the bridge, so asks
made meanwhile wait too, and only the last one is carried out: a pointer
that crosses five presets while the first goes on shows the fifth, not
each in turn.

It pairs with [`createPreview`](./dom.md#createpreview), which turns a
hover, a slide or the arrow keys into a preview: send each preview and
each choice on.

```ts
const preview = createPreview(ctx, {
  item: 'preset',
  onPreviewChange: (key) => void staged.show(key),
  onChoose: (key) => void staged.choose(key),
});
```

## createUndoStack

```ts
createUndoStack<State>(initial: State, options?: UndoStackOptions | (() => UndoStackOptions)): UndoStack<State>
```

An undo stack for any state, DOM-free: a board's columns, a drawing, a form
you write yourself. Record the state after each edit, and show what
`undo()` and `redo()` return.

```ts
const stack = createUndoStack(columns);
stack.record(next); // after each change
if (matchesShortcut(event, 'mod+z')) show(stack.undo() ?? columns);
if (matchesShortcut(event, 'mod+shift+z')) show(stack.redo() ?? columns);
```

| Option       | Description                                                                          |
| ------------ | ------------------------------------------------------------------------------------ |
| `limit`      | How many entries are kept, besides the first state. 100 by default.                  |
| `groupDelay` | Milliseconds of pause after which a group's edit starts a new entry. 500 by default. |

Pass a function to read the options on every edit, so a limit set later
applies.

| Member                           | Description                                                                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `record(state, { group, time })` | Records the state after an edit. Edits of one `group` (`'insert'`, `'delete'`) within `groupDelay` of each other join the last entry. An edit after `undo()` drops the entries after it. |
| `seal()`                         | Ends the open group, so the next edit starts an entry, like after a caret jump.                                                                                                          |
| `undo()`, `redo()`               | Step back or forward and return the state to show, or `undefined` at an end.                                                                                                             |
| `canUndo()`, `canRedo()`         | Whether there is an entry that way.                                                                                                                                                      |
| `map(update)`                    | Rewrites every entry, like a renamed tag changing everywhere without an entry of its own.                                                                                                |
| `reset(state)`                   | Starts over from `state`, like after a controlled value from outside.                                                                                                                    |
