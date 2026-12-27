/**
 * CommandList's highlight, from the CommandPalette spec approved by @tenphi
 * on 2026-12-24 (`packages/core/src/components/command-palette/spec.md`, The
 * highlight): one command is highlighted while focus is in, so Enter does
 * what the person sees; typing, the keys and the mouse move it; items that
 * change under it; results that answer an older text; and the waits before a
 * screen reader is told of it.
 *
 * Phase 48. `highlighted()` reads what shows, `told()` what a screen reader
 * is told.
 */

import { defineConformance } from '@uniaria/testing';
import { expect, vi } from 'vitest';

import {
  byId,
  chord,
  details,
  pause,
  typeText,
  watchKeys,
} from '../menu/fixtures';
import {
  COMMANDS,
  EVENTS,
  KEYS,
  MANY,
  PHASE,
  highlighted,
  input,
  item,
  list,
  paste,
  retype,
  sendKey,
  shownKeys,
  told,
} from './fixtures';
import type { CommandListProps, CommandListState } from './types';

/** Texts whose owner hasn't answered yet (#751). */
const ON_ITS_WAY = { phase: 85 } as const;

/** Runs `act` within the second an answer counts for, however slow the page is. */
const inTime = async (act: () => Promise<void>) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    await act();
  } finally {
    vi.useRealTimers();
  }
};

export const commandListHighlightConformance = defineConformance<
  CommandListProps,
  CommandListState
>('command-list', ({ scenario, group }) => {
  group('the highlight', () => {
    scenario(
      'the first enabled command is highlighted while focus is in, before any key, and comes back with the focus',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, disabledKeys: ['new-file'] },
        });
        await pointer.moveOutside(mounted.part('root'));
        expect(highlighted(mounted)).toBe(null);
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('new-folder');
        // No key moved it there, so it shows no visible focus of its own.
        expect(
          item(mounted, 'new-folder').hasAttribute('data-focus-visible'),
        ).toBe(false);

        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('rename');
        expect(item(mounted, 'rename').hasAttribute('data-focus-visible')).toBe(
          true,
        );
        byId(mounted, 'after').focus();
        expect(highlighted(mounted)).toBe(null);
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('rename');
        expect(item(mounted, 'rename').hasAttribute('data-focus-visible')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'typing, deleting and pasting highlight the best match',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await typeText(keyboard, 'n');
        // Every match but the disabled "Print" could be; the first one is.
        expect(highlighted(mounted)).toBe('new-file');
        await typeText(keyboard, 'g');
        expect(highlighted(mounted)).toBe('billing');
        await keyboard.press('Backspace');
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('new-folder');
        await keyboard.press('Backspace');
        expect(highlighted(mounted)).toBe('new-file');
        paste(mounted, 'theme');
        await expect.poll(() => highlighted(mounted)).toBe('theme');
        paste(mounted, 'zz');
        await expect.poll(() => shownKeys(mounted)).toEqual([]);
        expect(highlighted(mounted)).toBe(null);
      },
      PHASE,
    );

    scenario(
      'the arrows reach a disabled command and wrap around; shouldFocusWrap false stops at the ends',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        const keys = watchKeys(mounted);
        const visited: (string | null)[] = [];
        for (let step = 0; step < 6; step++) {
          await keyboard.press('ArrowDown');
          visited.push(highlighted(mounted));
        }
        expect(visited).toEqual([...KEYS.slice(1), KEYS[0]]);
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('theme');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('print');
        keys.stop();
        expect(keys.prevented).toEqual({ ArrowDown: true, ArrowUp: true });

        await mounted.setProps({ shouldFocusWrap: false });
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('theme');
      },
      PHASE,
    );

    scenario(
      'Page Down and Page Up move it by a page, to a disabled command too, and it scrolls into view',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({ items: MANY, hasScroller: true }),
          props: { items: MANY, disabledKeys: ['item-4'] },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('PageDown');
        expect(highlighted(mounted)).toBe('item-4');
        await keyboard.press('PageDown');
        expect(highlighted(mounted)).toBe('item-8');
        const view = mounted.part('scroller').getBoundingClientRect();
        const box = item(mounted, 'item-8').getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(view.top - 1);
        expect(box.bottom).toBeLessThanOrEqual(view.bottom + 1);
        await keyboard.press('PageUp');
        expect(highlighted(mounted)).toBe('item-4');
        // At an end it stays: only the arrows wrap.
        await keyboard.press('PageUp');
        await keyboard.press('PageUp');
        expect(highlighted(mounted)).toBe('item-0');
      },
      PHASE,
    );

    scenario(
      'the best match scrolls back into view as typing changes it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({ items: MANY, hasScroller: true }),
          props: { items: MANY },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('item-19');
        const scroller = mounted.part('scroller');
        expect(scroller.scrollTop).toBeGreaterThan(0);
        await typeText(keyboard, 'i');
        expect(highlighted(mounted)).toBe('item-0');
        await expect.poll(() => scroller.scrollTop).toBe(0);
      },
      PHASE,
    );

    scenario(
      'Home, End, the arrows left and right, and keys with a modifier are left to the field, and leave it where it is',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, defaultInputValue: 'n' },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        const at = highlighted(mounted);
        expect(at).toBe('new-folder');
        const keys = watchKeys(mounted);
        for (const key of ['Home', 'End', 'ArrowLeft', 'ArrowRight']) {
          await keyboard.press(key);
          expect(highlighted(mounted), key).toBe(at);
          expect(keys.prevented[key], key).toBe(false);
        }
        for (const modifier of ['Shift', 'Control', 'Alt', 'Meta']) {
          await chord(keyboard, [modifier], 'ArrowDown');
          expect(highlighted(mounted), modifier).toBe(at);
          expect(keys.prevented.ArrowDown, modifier).toBe(false);
        }
        keys.stop();
        expect(input(mounted).value).toBe('n');
      },
      PHASE,
    );

    scenario(
      'the mouse moves it as the mouse moves, after a key too, but never to a disabled command, and only while focus is in',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        byId(mounted, 'before').focus();
        await pointer.move(item(mounted, 'rename'));
        const rename = item(mounted, 'rename');
        expect(rename.hasAttribute('data-hovered')).toBe(true);
        expect(highlighted(mounted)).toBe(null);

        // A mouse that rests takes nothing, wherever the highlight goes.
        input(mounted).focus();
        await pause(100);
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('ArrowDown');
        await typeText(keyboard, 'n');
        await pause(100);
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('Backspace');
        await keyboard.press('ArrowDown');

        await pointer.move(item(mounted, 'billing'));
        expect(highlighted(mounted)).toBe('billing');
        expect(
          item(mounted, 'billing').hasAttribute('data-focus-visible'),
        ).toBe(false);
        await pointer.move(item(mounted, 'print'));
        expect(item(mounted, 'print').hasAttribute('data-hovered')).toBe(false);
        expect(highlighted(mounted)).toBe('billing');
        // The mouse leaving the list leaves the highlight, too.
        await pointer.move(item(mounted, 'billing'));
        await pointer.move(byId(mounted, 'beside'));
        expect(highlighted(mounted)).toBe('billing');
      },
      PHASE,
    );

    scenario(
      'the arrows with every command disabled reach them; nothing is highlighted before',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, disabledKeys: KEYS },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        expect(highlighted(mounted)).toBe(null);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual([]);
      },
      PHASE,
    );
  });

  group('commands that change', () => {
    scenario(
      'new commands keep the highlight on one the person moved to, wherever it went, else the first one has it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await mounted.setProps({ items: COMMANDS.slice(1) });
        expect(highlighted(mounted)).toBe('new-folder');
        await mounted.setProps({ items: COMMANDS });
        expect(highlighted(mounted)).toBe('new-file');

        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('rename');
        await mounted.setProps({ items: [...COMMANDS].reverse() });
        expect(highlighted(mounted)).toBe('rename');
      },
      PHASE,
    );

    scenario(
      'the highlighted command leaving gives it to the first one, for good',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        await mounted.setProps({
          items: COMMANDS.filter((each) => each.key !== 'rename'),
        });
        expect(highlighted(mounted)).toBe('new-file');
        await mounted.setProps({ items: COMMANDS });
        expect(highlighted(mounted)).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'a command turned disabled keeps the highlight the person gave it, and runs nothing; the first one passes it on',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await mounted.setProps({ disabledKeys: ['new-file'] });
        expect(highlighted(mounted)).toBe('new-folder');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('rename');
        await mounted.setProps({ disabledKeys: ['rename'] });
        expect(highlighted(mounted)).toBe('rename');
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'commands that arrive late are highlighted as they come',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: [] },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        expect(highlighted(mounted)).toBe(null);
        await mounted.setProps({ items: COMMANDS });
        expect(highlighted(mounted)).toBe('new-file');
        await expect
          .poll(() => told(mounted), { timeout: 2000 })
          .toBe('new-file');
      },
      PHASE,
    );
  });

  group('results that answer an older text', () => {
    scenario(
      'filter false: while new results load nothing is highlighted, so Enter runs nothing; then the first one is',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, filter: false },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('new-file');
        await typeText(keyboard, 'b');
        // As React and Vue pass it: a render after the text.
        await mounted.setProps({ isLoading: true });
        expect(highlighted(mounted)).toBe(null);
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual([]);

        // A screen reader hears how many there are first: it is told of the
        // highlight half a second after it shows. Measured from before the
        // results come: an observer hears that it shows only once the task is
        // over, and on a busy machine the wait has long begun.
        let toldAt: number | undefined;
        const watcher = new MutationObserver(() => {
          if (told(mounted) === 'billing') toldAt ??= performance.now();
        });
        watcher.observe(input(mounted), {
          attributeFilter: ['aria-activedescendant'],
        });
        const from = performance.now();
        await mounted.setProps({ items: COMMANDS.slice(3), isLoading: false });
        expect(highlighted(mounted)).toBe('billing');
        await expect.poll(() => toldAt, { timeout: 3000 }).toBeDefined();
        watcher.disconnect();
        expect(toldAt! - from).toBeGreaterThanOrEqual(490);
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual(['billing']);
      },
      PHASE,
    );

    scenario(
      'filter false: an older result runs when the person moves to it or presses it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, filter: false },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'b');
        await mounted.setProps({ isLoading: true });
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual(['new-file']);
        await typeText(keyboard, 'i');
        expect(highlighted(mounted)).toBe(null);
        await pointer.click(item(mounted, 'rename'));
        await expect
          .poll(() => details(mounted, 'action'))
          .toEqual(['new-file', 'rename']);
      },
      PHASE,
    );

    scenario(
      'a load without new text, or with a filter of its own, leaves the highlight',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, filter: false },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await mounted.setProps({ isLoading: true });
        expect(highlighted(mounted)).toBe('new-file');
        await mounted.setProps({ filter: 'contains' });
        await typeText(keyboard, 'b');
        expect(highlighted(mounted)).toBe('billing');
      },
      PHASE,
    );
  });

  group('what a screen reader is told', () => {
    scenario(
      'of the highlight a second after focus came in, though it shows and runs at once',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        let toldAt: number | undefined;
        const watcher = new MutationObserver(() => {
          if (told(mounted) !== null) toldAt ??= performance.now();
        });
        watcher.observe(input(mounted), {
          attributeFilter: ['aria-activedescendant'],
        });
        const from = performance.now();
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('new-file');
        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual(['new-file']);
        await expect.poll(() => toldAt, { timeout: 3000 }).toBeDefined();
        watcher.disconnect();
        expect(told(mounted)).toBe('new-file');
        expect(toldAt! - from).toBeGreaterThanOrEqual(990);
      },
      PHASE,
    );

    scenario(
      'of the best match half a second after the last letter',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        expect(told(mounted)).toBe('new-folder');
        let typedAt = 0;
        let waited: number | undefined;
        input(mounted).addEventListener('input', () => {
          typedAt = performance.now();
        });
        const watcher = new MutationObserver(() => {
          if (told(mounted) === 'billing') {
            waited ??= performance.now() - typedAt;
          }
        });
        watcher.observe(input(mounted), {
          attributeFilter: ['aria-activedescendant'],
        });
        await typeText(keyboard, 'bil');
        expect(highlighted(mounted)).toBe('billing');
        await expect.poll(() => waited, { timeout: 2000 }).toBeDefined();
        watcher.disconnect();
        expect(waited!).toBeGreaterThanOrEqual(490);
      },
      PHASE,
    );

    scenario(
      'at once of a command an arrow key reached',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        expect(told(mounted)).toBe('new-folder');
        await typeText(keyboard, 'n');
        await keyboard.press('ArrowDown');
        expect(told(mounted)).toBe('new-folder');
        await keyboard.press('ArrowUp');
        expect(told(mounted)).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'of nothing sooner because the mouse moved: it changes what the wait ends with',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        const seen: { key: string | null; at: number }[] = [];
        const watcher = new MutationObserver(() =>
          seen.push({ key: told(mounted), at: performance.now() }),
        );
        watcher.observe(input(mounted), {
          attributeFilter: ['aria-activedescendant'],
        });
        const from = performance.now();
        input(mounted).focus();
        await pointer.move(item(mounted, 'rename'));
        expect(highlighted(mounted)).toBe('rename');
        await expect
          .poll(() => told(mounted), { timeout: 3000 })
          .toBe('rename');
        watcher.disconnect();
        // The first thing told waited its second, however late the mouse was.
        expect(seen[0]!.at - from).toBeGreaterThanOrEqual(990);
        expect(seen.at(-1)!.key).toBe('rename');
        await pointer.move(item(mounted, 'billing'));
        expect(told(mounted)).toBe('billing');
      },
      PHASE,
    );

    scenario(
      'of nothing once focus left, and after a new wait when it comes back',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        byId(mounted, 'after').focus();
        await pause(1200);
        expect(told(mounted)).toBe(null);
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('new-file');
        expect(told(mounted)).toBe(null);
        await expect
          .poll(() => told(mounted), { timeout: 3000 })
          .toBe('new-file');
        byId(mounted, 'after').focus();
        expect(told(mounted)).toBe(null);
      },
      PHASE,
    );
  });

  group('Escape and Tab', () => {
    scenario(
      'Escape clears the text and highlights the first command; on an empty field it is left to the page',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'bil');
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        expect(keys.prevented.Escape).toBe(true);
        expect(input(mounted).value).toBe('');
        expect(shownKeys(mounted)).toEqual(KEYS);
        expect(highlighted(mounted)).toBe('new-file');
        expect(details(mounted, 'inputChange')).toEqual(['b', 'bi', 'bil', '']);
        await keyboard.press('Escape');
        expect(keys.prevented.Escape).toBe(false);
        keys.stop();
        expect(details(mounted, 'inputChange')).toHaveLength(4);
      },
      PHASE,
    );

    scenario(
      'a held Escape does one step: its repeats go nowhere',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        input(mounted).focus();
        await typeText(keyboard, 'bil');
        await keyboard.press('Escape');
        expect(input(mounted).value).toBe('');
        expect(
          sendKey(mounted, 'Escape', { repeat: true }).defaultPrevented,
        ).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a text its owner holds clears only as the owner clears it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, inputValue: 'bil' },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('Escape');
        expect(details(mounted, 'inputChange')).toEqual(['']);
        expect(input(mounted).value).toBe('bil');
        expect(highlighted(mounted)).toBe('billing');
        await mounted.setProps({ inputValue: '' });
        expect(input(mounted).value).toBe('');
        expect(highlighted(mounted)).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'Escape empties the text for good, though its owner still has to answer what was typed',
      async ({ mount, keyboard, pointer }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: list(),
            props: { items: COMMANDS, inputValue: '' },
            events: EVENTS,
          });
          await pointer.moveOutside(mounted.part('root'));
          input(mounted).focus();
          await typeText(keyboard, 'bi');
          await keyboard.press('Escape');
          const asked = details(mounted, 'inputChange') as string[];
          expect(asked).toEqual(['b', 'bi', '']);
          for (const inputValue of asked) {
            expect(input(mounted).value).toBe('');
            await mounted.setProps({ inputValue });
          }
          expect(input(mounted).value).toBe('');
          expect(highlighted(mounted)).toBe('new-file');
        });
      },
      ON_ITS_WAY,
    );

    scenario(
      'typed text stays while its owner answers late, and what it matches is highlighted at once',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, inputValue: '' },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'bi');
        expect(input(mounted).value).toBe('bi');
        expect(shownKeys(mounted)).toEqual(['billing']);
        expect(highlighted(mounted)).toBe('billing');
        await pause(300);
        await mounted.setProps({ inputValue: 'b' });
        expect(input(mounted).value).toBe('bi');
        await mounted.setProps({ inputValue: 'bi' });
        expect(input(mounted).value).toBe('bi');
        expect(details(mounted, 'inputChange')).toEqual(['b', 'bi']);

        // Never taken: the field shows the owner's text once focus leaves.
        await typeText(keyboard, 'l');
        expect(input(mounted).value).toBe('bil');
        byId(mounted, 'after').focus();
        await expect.poll(() => input(mounted).value).toBe('bi');
      },
      PHASE,
    );

    scenario(
      'Tab moves on from the field, past the list, and Shift+Tab goes back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ hasScroller: true, items: MANY }),
          props: { items: MANY },
          events: EVENTS,
        });
        const active = () => mounted.container.ownerDocument.activeElement;
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(active()).toBe(input(mounted));
        await keyboard.tab();
        expect(active()).toBe(byId(mounted, 'after'));
        await chord(keyboard, ['Shift'], 'Tab');
        expect(active()).toBe(input(mounted));
        expect(details(mounted, 'focusChange')).toEqual([true, false, true]);
        expect(details(mounted, 'action')).toEqual([]);
        await retype(mounted, keyboard, 'item 1');
        expect(highlighted(mounted)).toBe('item-1');
      },
      PHASE,
    );
  });
});
