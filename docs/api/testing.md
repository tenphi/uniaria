---
title: Testing
description: '@uniaria/testing: conformance suites, adapters and screen-reader helpers.'
---

`@uniaria/testing` is how UniAria checks that a component behaves the same in
every adapter. A component's behavior is described once, as a _conformance
suite_ of scenarios that mount it, drive it with real mouse, keyboard and
touch input, and check the DOM, focus, events, state and what a screen reader
says. Each adapter implements one `mount` function, and every suite runs
against it in Chromium, Firefox and WebKit.

Use it to:

- **Write an adapter** for another framework, and prove it with the same
  suites the React and custom-element adapters pass.
- **Test your own components**: write suites for your definitions, use
  the real-input and spoken-output helpers in ordinary browser tests, or
  check a rendered widget against its WAI-ARIA pattern with
  [`checkPattern`](#checking-a-pattern).

It is a development dependency. To test a definition's logic without a
browser, you don't need it: drive an instance with
[`createInstance`](./core.md#testing-a-definition-in-node) in Node.

## Entries

| Entry                       | Runs in                     | Exports                                                                                                                                                       |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@uniaria/testing`          | Anywhere, Node included     | `defineConformance`; the templates `h`, `nested`, `rows` and `VIRTUALIZER`; `renderTemplate`, `templateParts`, `partSelector`, `partName`; the contract types |
| `@uniaria/testing/browser`  | Vitest browser mode         | `runConformance`; `pointer`, `keyboard`, `touch`, `releaseInput`, `isTouchSupported`; `emulateMedia`; `spokenPhrases`; `checkPattern` and the `Pattern` type  |
| `@uniaria/testing/commands` | Node, in your Vitest config | `uniCommands`, `screenReaderCommands`                                                                                                                         |

It needs Vitest 5 (a peer dependency) with browser mode and its Playwright
provider: real input goes through Playwright, never through synthetic
`dispatchEvent` calls, so scenarios see the browser's own event sequences.
Spoken output comes from
[`@guidepup/virtual-screen-reader`](https://github.com/guidepup/virtual-screen-reader),
a dependency. Real screen readers need
[`@guidepup/guidepup`](https://www.guidepup.dev), an optional peer.

## Writing a suite

```ts
defineConformance<Props, State>(
  component: string,
  define: (builder: { scenario; group }) => void,
): ConformanceSuite<Props, State>
```

A suite is data: the component's definition name and a tree of scenarios. It
names the component by string and never imports a definition or an adapter,
so it can be written from a spec before the implementation exists.

```ts
import { defineConformance, h } from '@uniaria/testing';
import { expect } from 'vitest';

import type { DisclosureProps, DisclosureState } from './types';

export const disclosureConformance = defineConformance<
  DisclosureProps,
  DisclosureState
>('disclosure', ({ scenario, group }) => {
  const markup = [
    h('button', { part: 'trigger' }, 'Shipping'),
    h('div', { part: 'panel' }, 'Ships in 2 days'),
  ];

  group('keyboard', () => {
    scenario('Enter expands and collapses', async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: markup,
        events: ['expandedChange'],
      });
      mounted.part('trigger').focus();

      await keyboard.press('Enter');

      expect(mounted.part('trigger').getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(mounted.part('panel').hidden).toBe(false);
      expect(mounted.state().isExpanded).toBe(true);
      expect(mounted.events).toEqual([
        { name: 'expandedChange', detail: true },
      ]);
    });
  });

  scenario('a press renders nothing', async ({ mount, pointer }) => {
    const mounted = await mount({ template: markup });
    const renders = mounted.renderCount();
    await pointer.click(mounted.part('trigger'));
    expect(mounted.state().isExpanded).toBe(true);
    expect(mounted.renderCount()).toBe(renders);
  });
});
```

- `scenario(name, run, options?)` adds a scenario; `group(name, define)`
  nests scenarios under a name.
- `options.phase` (default `1`) tags the roadmap phase whose features a
  scenario needs. A run declares the phase its adapter has reached, and later
  scenarios are skipped, not failed.
- `options.needs` lists input beyond mouse and keyboard: `'touch'` (only
  Chromium takes it; skipped elsewhere) or `'screenReader'` (runs only in a
  real-screen-reader run).
- Event names are camelCase, as in the definition (`expandedChange`); props
  are the definition's (`defaultExpanded`, `isDisabled`).

### Templates

A template is the consumer's markup, described without a framework. Each
adapter renders it its own way: React spreads part props onto the elements,
custom elements wrap them in the host.

| Helper                                   | Description                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `h(tag, attrs?, ...children)`            | An element. `part` in `attrs` names the UniAria part; every other key is an attribute the consumer owns, with its DOM name (`class`, `for`, `aria-label`). Children are nodes or text.                                                                                                     |
| `nested(component, props?, ...children)` | Another component inside, such as a checkbox in its group. React renders it with its own `useBehavior()` inside its owner's `OwnerProvider`; custom elements wrap its children in `<uni-checkbox>`. Parts in its children are its own.                                                     |
| `rows(render)`                           | Rows rendered from the component's state, as its consumer renders them: a virtualized list's from `keys` and `sections` (`renderedKeys`, `renderedSections`), a toast region's from `toasts`. `rows(({ keys }) => keys.map((key) => h('div', { part: 'option', 'data-key': key }, key)))`. |
| `VIRTUALIZER`                            | Stands for `virtualizer` from `@uniaria/core/virtual` in a scenario's props; each adapter passes the real one.                                                                                                                                                                             |

### The scenario context

Each scenario receives:

| Member                  | Description                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount(options)`        | Mounts the suite's component through the adapter under test: `template`, `props`, and the `events` to record. Returns a `Mounted`.                  |
| `create(name, ...args)` | Calls a function that ships beside the component, such as `createToastQueue`, from the run's `exports`, and returns its result.                     |
| `pointer`               | Real mouse input at an element's center: `down`, `up`, `move`, `moveOutside` (24 px below), `click`, `wheel`. It can hold a button while moving.    |
| `keyboard`              | Real keys to the focused element: `down`, `up`, `press`, and `tab({ isBackward })`. Key names follow Playwright: `Enter`, `Space`, `ArrowDown`.     |
| `touch`                 | One finger: `down`, `move`, `moveOutside`, `up`, `tap`. Only in scenarios that declare `needs: ['touch']`.                                          |
| `spoken()`              | Reads the whole document with the virtual screen reader and returns every phrase, from `document` to `end of document`.                             |
| `listen()`              | Starts hearing live regions. The function it returns gives what they announced since, each phrase prefixed with its politeness: `assertive: Saved`. |
| `screenReader`          | A real screen reader. Only in scenarios that declare `needs: ['screenReader']`. See [real screen readers](#real-screen-readers).                    |

`Mounted` is what a scenario asserts on:

| Member                                    | Description                                                                                                                                                                                                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `container`                               | The element the adapter rendered into.                                                                                                                                                                                                                          |
| `part(name = 'root')`                     | The element of a part of the mounted component, by `partSelector()`: the root by `data-uni`, a part outside the root by `data-uni-part`, any other part by `data-element` inside the root. Throws unless exactly one matches, so a missing marker fails loudly. |
| `parts(name)`                             | Every element of a part, for item parts.                                                                                                                                                                                                                        |
| `events`, `eventNames()`, `clearEvents()` | The recorded events, in order: `{ name, detail }`.                                                                                                                                                                                                              |
| `state()`                                 | What the definition's `expose()` returns now.                                                                                                                                                                                                                   |
| `setProps(props)`                         | Merges new props, the way the adapter's consumers pass them; resolves once the DOM shows them.                                                                                                                                                                  |
| `call(action, ...args)`                   | Calls one of the component's public [actions](./core.md#actions), such as `'open'`, with `args`, the way the adapter's consumers do; resolves with what it returned, awaited, once the DOM shows the result.                                                    |
| `renderCount()`                           | How many times the framework rendered the owning component. `0` for custom elements.                                                                                                                                                                            |

The runner cleans up after every scenario: it releases held buttons, keys and
fingers, unmounts, removes the container, blurs the focused element and empties
live regions.

## The mount contract

An adapter implements one function. The runner owns everything else:
containers, part lookup, the event log, input, spoken output, cleanup and
skipping.

```ts
interface ConformanceAdapter {
  readonly name: string; // 'react', 'elements'; appears in test names
  mount(request: MountRequest): Promise<AdapterMount>;
}
```

| `MountRequest`          | Description                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `component`             | The definition name: `'checkbox-group'`. The adapter maps it to its definition or element.                                                                                            |
| `props`                 | The starting props, to apply the way the adapter's consumers do (React props, element properties).                                                                                    |
| `template`              | The consumer's markup, as template nodes.                                                                                                                                             |
| `events`                | The component's events to observe, camelCase.                                                                                                                                         |
| `record(event, detail)` | Call it whenever one of `events` fires: the React callback's argument, or the DOM event's `detail`. Record only this component's own events, not a nested component's that bubble up. |
| `container`             | An empty element attached to `document.body`. Render into it.                                                                                                                         |

| `AdapterMount`          | Description                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setProps(props)`       | Merges props as consumers update them. Resolves once the DOM reflects them.                                                                                                    |
| `call(action, ...args)` | Calls a public action with `args` the way consumers do: the React handle's `actions`, the element's method. Resolves with what it returned, awaited, once the DOM reflects it. |
| `state()`               | The object `expose()` returns now: `instance.getState()`.                                                                                                                      |
| `renderCount()`         | Framework renders of the component that owns the instance, the first included; `0` without renders.                                                                            |
| `unmount()`             | Removes everything rendered and stops the instance.                                                                                                                            |

Attribute changes must be visible as soon as the interaction that caused them
resolves, since scenarios assert right after an awaited input. The shared
[binder](./dom.md#for-adapter-authors) writes synchronously after each flush,
so an adapter built on it gets this for free.

`renderTemplate(nodes, document, component, options?)` turns a template of
`component` into real DOM, for adapters that render plain markup. It marks
the parts as you would for the custom elements: the root with `data-uni`, a
part outside the root with `data-uni-part`, the others with `data-element`.
Its options: `outsideParts(component)` names a component's parts outside its
root (its definition's `outsideParts`), `host` creates the element for a
nested component, `rowsIn` places `rows()`, and `decorate` adds attributes
to part elements. `templateParts(nodes)` lists a template's own part
elements. `partSelector(component, part)` is a part's CSS selector: inside
the component's root, minus nested roots, or anywhere no root is around it,
as in a component rendered without its root. `partName(element, component)`
is the part an element is, if any. `isNested` and
`isRows` tell node kinds apart.

### A minimal adapter

The adapters UniAria tests itself with aren't exported. To run suites for
your own components, implement `mount` for them. This one runs any suite
whose template has no nested components or rows, through custom elements
registered with an `acme` prefix:

```ts
import { domEventName } from '@uniaria/core';
import type { AnyDefinition } from '@uniaria/core';
import type { UniElement } from '@uniaria/elements';
import { renderTemplate } from '@uniaria/testing';
import type { ConformanceAdapter } from '@uniaria/testing';

import './elements'; // defines <acme-disclosure> and the rest

export const acmeElements: ConformanceAdapter = {
  name: 'acme-elements',
  async mount({ component, props, template, events, record, container }) {
    const host = document.createElement(
      `acme-${component}`,
    ) as UniElement<AnyDefinition>;
    Object.assign(host, props);
    for (const name of events) {
      host.addEventListener(domEventName(name), (event) => {
        // Events bubble: a nested component's aren't this one's.
        if (event.target === host) record(name, (event as CustomEvent).detail);
      });
    }
    const { outsideParts = [] } = host.instance.definition;
    host.append(
      renderTemplate(template, document, component, {
        outsideParts: () => outsideParts,
      }),
    );
    container.append(host);
    return {
      async setProps(next) {
        Object.assign(host, next);
      },
      async call(action, ...args) {
        // The element's own method, as consumers call it.
        const methods = host as unknown as Record<
          string,
          (...args: readonly unknown[]) => unknown
        >;
        return await methods[action]!(...args);
      },
      state: () => host.instance.getState() as Record<string, unknown>,
      renderCount: () => 0,
      async unmount() {
        container.replaceChildren();
      },
    };
  },
};
```

## Running suites

Register the input commands in a Vitest browser project, then run the suites
against your adapter from a `*.browser.test.ts` file:

```ts
// vitest.config.ts
import { uniCommands } from '@uniaria/testing/commands';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      commands: uniCommands,
      instances: [
        { browser: 'chromium' },
        { browser: 'firefox' },
        { browser: 'webkit' },
      ],
    },
  },
});
```

```ts
// conformance.browser.test.ts
import { runConformance } from '@uniaria/testing/browser';

import { myAdapter } from './adapter';
import { disclosureConformance } from './disclosure.conformance';

runConformance(myAdapter, [disclosureConformance], { phase: 1 });
```

`runConformance(adapter, suites, options?)` registers one `describe` per suite
(`disclosure (my-adapter)`) and one test per scenario.

| Option         | Default     | Description                                                                                                                                       |
| -------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `phase`        | every phase | The highest roadmap phase the adapter implements. Later scenarios are skipped.                                                                    |
| `exports`      | none        | Functions the scenarios call through `create()`, by name: `{ createToastQueue }`.                                                                 |
| `screenReader` | `false`     | Runs only the scenarios that need a real screen reader, with the machine's screen reader started for the file. Without it they aren't registered. |

UniAria's own suites, one per component, live in the repository's
`conformance` folder. They aren't published yet, so run them against a new
adapter from a checkout of the repository; they are how the React and
custom-element adapters are judged, and they are changed only with the
author's approval. See [Testing](../contributing/testing.md) in Contributing.

### Input in your own tests

`pointer`, `keyboard` and `touch` work in any browser test, not only in
scenarios, as long as `uniCommands` are registered. Call `releaseInput()`
after each test so a held button or key doesn't leak into the next. After a
touch, it also waits until the page stops taking mouse events for the ones
iOS emulates after a touch (half a second), so the next test's mouse
hovers. `isTouchSupported()` resolves to whether the browser takes touch
input (Chromium only).

```ts
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

afterEach(releaseInput);

it('keeps the press while the pointer comes back', async () => {
  const button = document.querySelector('button')!;
  await pointer.down(button);
  await pointer.moveOutside(button);
  await pointer.move(button);
  expect(button.hasAttribute('data-pressed')).toBe(true);
  await pointer.up();
});
```

### Media features

`emulateMedia()` sets media features for the whole page through Playwright,
so a test can check forced colors (Chromium only), `prefers-contrast: more`,
reduced motion or a color scheme. It needs `uniCommands` registered, and
resolves once the page has restyled, so computed styles already follow. The
page outlives a test, so end what you set: `null` ends a feature's
emulation, and puts reduced motion back to `no-preference`.

```ts
import { emulateMedia } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

afterEach(() => emulateMedia({ forcedColors: null }));

it('keeps the focus ring in forced colors', async () => {
  await emulateMedia({ forcedColors: 'active' });
  expect(matchMedia('(forced-colors: active)').matches).toBe(true);
});
```

## Checking a pattern

`checkPattern(root, pattern)` checks a rendered widget against its
[WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/)
pattern, the way a keyboard and screen-reader user meets it. It works on any
widget, built on UniAria or not, and throws one error that lists every
problem it found, each with its element and the rule it breaks, or resolves
when there are none.

```ts
checkPattern(root: Element, pattern: Pattern): Promise<void>
```

`root` is the widget's element or one around it, in the page or inside a
shadow root; a trigger that names its popup with `aria-controls` finds a
popup rendered elsewhere. Open a menu or a dialog before checking it.

It checks, in order:

- **Structure:** roles, required states (`aria-selected`, `aria-checked`,
  `aria-expanded`), accessible names, id references that point at an element
  in the page (`aria-controls`, `aria-labelledby`, `aria-describedby`,
  `aria-activedescendant`, `aria-owns`), widgets a composite can't own, and
  one tab stop per composite.
- **Keys:** the pattern's keys, pressed with real input from the focused
  element: arrows by `aria-orientation`, swapped right to left; Home and End;
  typeahead; Escape; Enter and Space. WebKit doesn't swap a native range
  input's Left and Right, so they aren't checked there right to left.
- **Focus:** after every key, focus must not fall to `<body>` or land inside
  `inert` or `aria-hidden` content. A key that drops focus to the body stops
  the check, since every later key would go there. Tab may move focus out
  of a non-modal dialog and out of the page, as it does past the page's
  last stop.

| Pattern                 | Checks                                                                                                                                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listbox`               | Options with `aria-selected` or `aria-checked`; focus enters on the selected one, else the first; arrows, Home and End; Space selects (toggles if multi-select); typeahead.                                                                                                |
| `menu`                  | An open menu and its button (`aria-haspopup`, `aria-expanded`); arrows, typeahead, Home and End unless arrows wrap; Escape closes it; Enter opens it and activates an item.                                                                                                |
| `menubar`               | A name; arrows, and Home and End unless they wrap; the arrow across the bar opens an item's menu with focus inside, and Escape closes it.                                                                                                                                  |
| `tabs`                  | A named tab list, one selected tab on the tab stop, panels labelled by their tabs; wrapping arrows, Home and End; Enter and Space activate.                                                                                                                                |
| `radio-group`           | One checked radio on the tab stop, else the first radio; Space checks; every arrow moves, checks and wraps. A button among them may stand there if Tab skips it, as a rating's to clear it.                                                                                |
| `toolbar`               | A name; one tab stop, or Tab leaving from either end; arrows along its orientation, Home and End; separators across it.                                                                                                                                                    |
| `tag-group`             | A named grid of tags (the grid pattern, as TagGroup's): every row named and holding a gridcell, every button in it named; one tab stop; every arrow, Home and End move.                                                                                                    |
| `tag-field`             | A named input and a named grid of tags, hidden while empty: every tag named and holding a gridcell, every button in it named; one tab stop; Backspace in the empty input focuses the last tag that can be removed, without removing it. Check its arrows with `tag-group`. |
| `toast-region`          | A named region with toasts, each a named `group` (or `alertdialog`) that takes focus, and every button in them named. Show a toast before you check it. The APG has no toast pattern.                                                                                      |
| `tree`                  | Branches with `aria-expanded`; Up, Down, Home and End; Right and Left expand, enter, leave and collapse a branch; typeahead.                                                                                                                                               |
| `dialog`, `alertdialog` | An open, named dialog with focus inside; Tab and Shift+Tab wrap inside a modal one; Escape closes it and gives focus back. An alert dialog has `aria-describedby`.                                                                                                         |
| `disclosure`            | Buttons with `aria-expanded`, which Enter and Space toggle.                                                                                                                                                                                                                |
| `accordion`             | Header buttons in headings, each expanded one naming its panel; Enter and Space toggle.                                                                                                                                                                                    |
| `combobox`              | A named tab stop with `aria-expanded`; Down opens its popup; Down and Up move the active option while DOM focus stays on it; Escape closes the popup.                                                                                                                      |
| `slider`                | Every slider's name and value; arrows raise and lower it, Home and End go to its bounds.                                                                                                                                                                                   |
| `switch`                | Every switch's name and `aria-checked`, which Space toggles.                                                                                                                                                                                                               |
| `checkbox`              | Every checkbox's name and checked state, which Space toggles.                                                                                                                                                                                                              |

A listbox that is a combobox's popup follows the combobox's keys instead:
it needs no name, tab stop or focus of its own, and its arrows are checked
only between its ends, where they may give focus back to the combobox.
Home and End may move the caret, so they aren't checked, and typeahead is
checked only when the combobox isn't editable, since typing in one that is
types in it.

A dialog that makes the page behind it inert is modal, so it needs
`aria-modal="true"`, as the APG's modal dialog has, for screen readers to
know the rest is out of reach. A `<dialog>` opened with `showModal()` is
modal without it, since the browser says so itself.

It holds widgets to more than the APG's letter in these places:

- **Home and End are required** in a listbox, tabs and a toolbar, where the
  APG makes them optional.
- **Typeahead is required** in a listbox, a menu and a tree, where the APG
  recommends it (listbox, tree) or makes it optional (menu). Every UniAria
  component with a list of items has it.
- **Space selects the focused option** in a listbox whose selection doesn't
  follow focus, where the APG names no key for it in a single-select list.
  In a multi-select list it toggles the option, as the APG's recommended
  model does; a list that toggles with Control+Space instead, as its
  alternative model does, fails.

It puts focus and state back where it can: arrows return to the item that
had focus, toggles are pressed again, and a popup a key closed is opened
again. A menu check presses Enter on an item, which runs its action, so give
the menu actions that are safe in a test. Focus going back to a trigger on
Escape is checked when the trigger names its popup with `aria-controls`; a
dialog trigger that names none, as in the APG's examples, gets only the
body check, so assert where focus went yourself.

Names and roles are approximations read from the DOM and computed styles
(`role` and the implicit roles of common elements; `aria-labelledby`,
`aria-label`, labels, an image's alt or a button input's value, content and
`title`), since a page can't read the
browser's accessibility tree. An element that `display: none` or
`visibility: hidden` hides counts for no role, tab stop, item or open popup,
as browsers and screen readers skip it. To check what is actually spoken,
use [spoken output](#spoken-output).

It needs Vitest browser mode with `uniCommands` registered, as `keyboard`
does (see [Running suites](#running-suites)). Call `releaseInput()` after
each test.

```ts
import '@uniaria/elements/listbox';
import { checkPattern, releaseInput } from '@uniaria/testing/browser';
import { afterEach, it } from 'vitest';

afterEach(releaseInput);

it('follows the listbox pattern', async () => {
  document.body.innerHTML = `
    <uni-listbox>
      <div data-uni="listbox">
        <span data-element="Label">Fruit</span>
        <div data-element="List">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
          <div data-element="Option" data-key="cherry">Cherry</div>
        </div>
      </div>
    </uni-listbox>`;
  await checkPattern(document.querySelector('uni-listbox')!, 'listbox');
});
```

A widget that breaks the pattern fails with every problem at once. For a
hand-written toolbar of three buttons, Bold, Italic and Underline, whose
arrows move focus but Home and End don't, checked from Italic:

```text
checkPattern found 2 problems with the toolbar pattern:
- button "Italic": Home should move focus to the first control, button "Bold", but focus stayed (APG toolbar).
- button "Italic": End should move focus to the last control, button "Underline", but focus stayed (APG toolbar).
```

## Spoken output

Every scenario can check what a screen reader would say, with the virtual
screen reader that runs on every push. It reads the accessibility tree the
browser exposes, so phrases follow its format: `button, Save, disabled`.

- `spoken()` in a scenario, or `spokenPhrases(container?)` from
  `@uniaria/testing/browser` in any browser test, reads from the start of the
  container (the body by default) to its end and returns every phrase.
- `listen()` hears live regions, such as the
  [announcer](./dom.md#live-announcer)'s: a region speaks only when its
  content changes after listening starts. Listening lasts until the scenario
  ends, and `spoken()` can't run meanwhile.

From NumberField's suite, where a step announces the new value:

```ts
scenario(
  'a step announces the new text',
  async ({ mount, keyboard, listen }) => {
    const mounted = await mount({
      template: h(
        'div',
        { part: 'root' },
        h('label', { part: 'label' }, 'Quantity'),
        h('input', { part: 'input' }),
      ),
      props: { defaultValue: 0 },
    });
    mounted.part('input').focus();
    const heard = await listen();
    await keyboard.press('ArrowDown');
    await expect.poll(heard).toEqual(['assertive: −1']);
  },
);
```

## Real screen readers

Scenarios that declare `needs: ['screenReader']` run against VoiceOver on
macOS or NVDA on Windows, in headed Chromium, through
[Guidepup](https://www.guidepup.dev). Keys go through the operating system,
so the screen reader hears them as a user's. Running them takes over the
machine's screen reader and keyboard, so UniAria runs them nightly in CI, not
locally.

`screenReader` in the scenario context has:

| Member               | Description                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `name`               | `'voiceover'` or `'nvda'`.                                                                                             |
| `startFrom(element)` | Clicks `element` (a text field before the component), waits for the speech, and forgets it: start from there with Tab. |
| `press(key)`         | Presses a key through the screen reader and waits until it stops speaking.                                             |
| `type(text)`         | Types text, a key per character, and waits after each until the screen reader stops speaking.                          |
| `next()`             | Moves the screen reader's own cursor to the next item.                                                                 |
| `readFocus()`        | What the screen reader holds for the focused element, a check that holds when the speech on arrival is cut short.      |
| `spoken()`           | What it said since `startFrom` or the last call, each key's phrases joined with `/`.                                   |

`spoken()` holds everything a key made the screen reader say, a live region
read after the key's own speech included. VoiceOver runs with its hints
("Speak instructions for using the item") off, so what it says is the page,
not how to use VoiceOver.

NVDA starts in the page and in browse mode, as a person has it, and switches
to focus mode by itself in a field. When a start can't get there, it fails and
says which mode NVDA is in and what has its focus. `next()` leaves focus mode
first, and fails when NVDA stays in it, since its cursor can't move there.

From `startFrom` until the first key, it also holds what the page has read
out on its own, such as a toast. Nothing waits for that speech, so poll:

```ts
let spoken = '';
await expect
  .poll(async () => (spoken += await screenReader.spoken()), {
    timeout: 10_000,
  })
  .toMatch(/Message deleted/);
```

The screen readers word things differently (`check box` in NVDA, `checkbox` in
VoiceOver), so match what you need to hear, not whole phrases:

```ts
scenario(
  'Tab reads the trigger by name, role and state',
  async ({ mount, screenReader }) => {
    const mounted = await mount({
      template: [
        h('input', { id: 'before', 'aria-label': 'Before' }),
        ...markup,
      ],
    });
    await screenReader.startFrom(
      mounted.container.querySelector<HTMLElement>('#before')!,
    );
    await screenReader.press('Tab');
    expect(await screenReader.spoken()).toMatch(/Shipping.*collapsed/);
  },
  { needs: ['screenReader'] },
);
```

To run them, register `screenReaderCommands` beside `uniCommands` in a
separate project that runs headed Chromium one file at a time, on a machine
prepared with `@guidepup/setup`, and call
`runConformance(adapter, suites, { screenReader: true })` from its test file.
