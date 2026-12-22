# Test it

Interactions belong in a real browser: Vitest browser mode with Playwright, never jsdom, which has no layout, no focus rules and no top layer. `@uniaria/testing` adds real input and the checks below. Read `api/testing.md` for every helper.

## Set up

```sh
pnpm add -D vitest @vitest/browser-playwright @uniaria/testing
```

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
      instances: [{ browser: 'chromium' }],
    },
  },
});
```

## Which tool for what

| To check                                      | Use                                                            |
| --------------------------------------------- | -------------------------------------------------------------- |
| Mouse, touch and keys, as a person makes them | `pointer`, `touch`, `keyboard` from `@uniaria/testing/browser` |
| A widget against its WAI-ARIA pattern         | `checkPattern(root, pattern)`                                  |
| What a screen reader says                     | `spokenPhrases(container?)`                                    |
| That an interaction re-renders nothing        | a render counter in the component, read before and after       |
| That an agent can do the task                 | `createAgent().act()` (agent-ready.md)                         |

Call `releaseInput()` after each test, so a held key or button doesn't leak into the next.

## Check a pattern

`checkPattern(root, pattern)` checks roles, required states, names, id references and one tab stop, then presses the pattern's keys with real input and checks focus never falls to the body. It throws one error listing every problem. Patterns: `listbox`, `menu`, `menubar`, `tabs`, `radio-group`, `toolbar`, `tag-group`, `tag-field`, `tree`, `dialog`, `alertdialog`, `disclosure`, `accordion`, `combobox`, `slider`, `switch`, `checkbox`, `toast-region`. Check a tag field's arrows between its tags with `tag-group` on the same root. Run it on every widget you built yourself, and on a shipped one whose markup you changed. Open a dialog or a menu, and show a toast, before you check it.

```ts
import { defineElement } from '@uniaria/elements';
import { checkPattern, keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import { disclosure } from './disclosure';

defineElement(disclosure, { prefix: 'acme' });
afterEach(releaseInput);

function render() {
  document.body.innerHTML = `
    <acme-disclosure>
      <div data-uni="disclosure">
        <button data-element="Trigger">Shipping</button>
        <div data-element="Panel">Ships in two days.</div>
      </div>
    </acme-disclosure>`;
  return document.querySelector('acme-disclosure')!;
}

it('follows the disclosure pattern', async () => {
  await checkPattern(render(), 'disclosure');
});

it('opens with Enter', async () => {
  const trigger = render().querySelector('button')!;
  trigger.focus();
  await keyboard.press('Enter');
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
});
```

## Re-renders

UniAria's state goes to the DOM without rendering your component. Count renders in a React or Vue test, interact, and expect the same count, unless the component reads that state with `use<Name>State`.

## Break it on purpose

A test that never failed proves little. Once it passes, break the thing it checks (drop a label, remove a key handler) and see it fail with a message you'd understand, then put it back.
