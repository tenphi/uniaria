---
name: uniaria-build
description: Builds interfaces with UniAria's headless components in React, Vue or custom elements, styled with plain CSS or Tasty. Covers choosing components and rendering their parts, styling from part markers and state attributes, building a component UniAria doesn't ship with defineBehavior and checking it with checkPattern, making an interface usable by AI agents with the agent bridge, and testing. Use whenever a project has @uniaria/* installed, or the user mentions UniAria.
---

# Build with UniAria

UniAria is a library of headless component behaviors: state, keyboard, focus, ARIA, dismissal and selection, written once and rendered in React, Vue and custom elements. It renders no styles and no elements of its own: you write the markup, spread each part's props on it, and style it from the attributes UniAria writes. Its state never re-renders your components.

## Read first

The docs of the installed version ship in `@uniaria/core`, as Markdown:

- The index is `node_modules/@uniaria/core/docs/llms.txt`, or `.harnesspm/docs/uniaria/llms.txt` where the project uses harnesspm. Read it first.
- Then read only the pages your task needs: a component's page (`components/select.md`), and the guide on what you're doing (`guide/styling.md`, `guide/forms.md`).
- The docs and the `.d.ts` types are the API. Don't read `dist/*.js`. When they don't answer, write a small test that tries it.

If no `@uniaria` package is installed, install `@uniaria/core` with one adapter: `@uniaria/react`, `@uniaria/vue` or `@uniaria/elements`.

## Pick your path

1. **Build an interface from UniAria's components**, like a settings form or a picker: [references/build-interface.md](references/build-interface.md).
2. **Build a component UniAria doesn't ship**, like a disclosure, an accordion or a toolbar: [references/create-component.md](references/create-component.md).

Most interfaces need only path 1. Every path then goes on:

3. **Style it**: [references/styling.md](references/styling.md).
4. **Make it agent-ready**: [references/agent-ready.md](references/agent-ready.md).
5. **Test it**: [references/testing.md](references/testing.md).

## Rules for every path

- **Import from entries.** `@uniaria/react/select`, `@uniaria/vue/select`, `@uniaria/elements/select`, `@uniaria/core/select`. Never a package's `src` or `dist` paths.
- **Spread every part, once.** Each part's props go on its element: `{...select.parts.trigger}` in React, `v-bind` in Vue, `data-uni` and `data-element` markers on elements. Merge your own handlers and refs with `mergeProps` in React. Never write ARIA state, `data-*` state or `id`s UniAria writes.
- **Never read state to style.** Style from the part markers and state attributes (`[data-open]`, `[data-selected]`). Read state (`useSelectState(select, (s) => s.isOpen)`) only when the render's content must change.
- **Default or controlled.** Start with `default<Name>` (`defaultValue`), or control `<name>` (`value`) with `on<Name>Change(value, details)`. A controlled value changes only when you pass it back. `details` has `reason`, `source`, `event` and `cancel()`.
- **Name every control.** Render its `label` part, or give the root `aria-label` when there's no visible text.
- **Overlays stay mounted.** Dialog, Popover, Tooltip and the popups of Select and Combobox live in the top layer: render them once, unconditionally, and open them through state, never with `{isOpen && …}` or a portal.
- **Items are data.** Pass `items` with `getKey` and `getTextValue` (or `{ key, textValue }` objects), render each option with `getItemProps('option', key)` (`data-key` on elements), and key lists by item key, never by index. The named hooks take the item's type from `items`, so `getKey: (fruit) => fruit.id` typechecks; with `useBehavior` or on elements, annotate it (`fruit: Fruit`).
- **Don't hand-roll what UniAria ships.** A `div` with `role="dialog"`, `"listbox"`, `"combobox"`, `"radiogroup"`, `"switch"`, `"tablist"` or `"tooltip"` next to an installed UniAria package is almost always a bug: use the component.
- **Comments are rare.** Only for a browser quirk, an APG rule or a trade-off, in one or two lines.

## When you're done

1. **Typecheck** the app (`tsc --noEmit -p <config>`, `vue-tsc` for Vue).
2. **Run the tests** (see testing.md), with `checkPattern` on every widget you built yourself.
3. **Report** each command you ran with its exit code, what you couldn't check, and anything the docs or types got wrong.

## When UniAria has a bug

If a component does what its page says it won't, or an error comes from inside `@uniaria/*`, work around it so the task finishes, then offer: "This looks like a bug in UniAria: <one sentence>. Want me to report it? I'll show you the issue before I file it." Never file without a yes. [references/report-a-bug.md](references/report-a-bug.md) has the steps.
