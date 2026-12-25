/**
 * CommandList's pages, from the CommandPalette spec approved by @tenphi on
 * 2026-12-24 (`packages/core/src/components/command-palette/spec.md`,
 * Pages), the last of its Build steps: a command that opens a page in place
 * of the list. Opening and going back with keys, a press and the actions;
 * the text and the highlight on the way; an owner of `page` that refuses or
 * answers late; pages that load, or whose command leaves; what is said; the
 * agent bridge.
 *
 * Phase 50.
 */

import { createAgent } from '@uniaria/core/agent';
import { VIRTUALIZER, defineConformance, h, rows } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  activeElement,
  byId,
  chord,
  details,
  pause,
  referencedText,
  typeText,
} from '../menu/fixtures';
import {
  PAGED,
  PAGES_PHASE as PHASE,
  highlighted,
  input,
  item,
  list,
  pageRows,
  part,
  sendRepeat,
  shownKeys,
  told,
} from './fixtures';
import type { ListOptions, MountedList } from './fixtures';
import type { CommandItem, CommandListProps, CommandListState } from './types';

const READER = { ...PHASE, needs: ['screenReader'] } as const;

const EVENTS = ['action', 'inputChange', 'pageChange'];
const FIRST = ['new-file', 'theme', 'move', 'billing'];
const THEME = ['light', 'dark', 'contrast'];

const paged = (
  items: readonly CommandItem[] = PAGED,
  options: ListOptions & { isFlat?: boolean } = {},
) =>
  list({
    hasBack: true,
    ...options,
    rows: pageRows(items, { isFlat: options.isFlat }),
  });

/** Forty commands, of which four fit at once; the 30th opens forty more. */
const LONG: readonly CommandItem[] = Array.from({ length: 40 }, (_, index) => ({
  key: `item-${index}`,
  textValue: `Item ${index}`,
  ...(index === 29
    ? {
        pageItems: Array.from({ length: 40 }, (_each, at) => ({
          key: `sub-${at}`,
          textValue: `Sub ${at}`,
        })),
      }
    : {}),
}));

const back = (mounted: MountedList) => mounted.part('back');
const text = (mounted: MountedList) => input(mounted).value;
const changes = (mounted: MountedList) => details(mounted, 'pageChange');

/** Which page is open, by what shows and by the state. */
function openPage(mounted: MountedList): string | null {
  const { page } = mounted.state();
  for (const name of ['root', 'list']) {
    expect(mounted.part(name).hasAttribute('data-page'), name).toBe(
      page !== null,
    );
  }
  expect(back(mounted).hidden).toBe(page === null);
  return page;
}

export const commandListPagesConformance = defineConformance<
  CommandListProps,
  CommandListState
>('command-list', ({ scenario, group }) => {
  group('pages: opening one', () => {
    scenario(
      'only the open page shows: its commands, its page part, and the list named after it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        expect(openPage(mounted)).toBe(null);
        expect(shownKeys(mounted)).toEqual(FIRST);
        expect(part(mounted, 'page', 'theme').hidden).toBe(true);
        expect(back(mounted).getAttribute('tabindex')).toBe('-1');
        const marked = mounted
          .parts('item')
          .filter((each) => each.hasAttribute('data-page'))
          .map((each) => each.dataset.key);
        expect(marked).toEqual(['theme', 'move', 'contrast']);

        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        expect(openPage(mounted)).toBe('theme');
        expect(mounted.state()).toMatchObject({
          page: 'theme',
          pageName: 'Change theme',
          renderedKeys: THEME,
        });
        expect(shownKeys(mounted)).toEqual(THEME);
        expect(part(mounted, 'page', 'theme').hidden).toBe(false);
        expect(part(mounted, 'page', 'contrast').hidden).toBe(true);
        expect(referencedText(mounted.part('list'), 'aria-labelledby')).toBe(
          'Search commands | Change theme',
        );
        expect(referencedText(input(mounted), 'aria-labelledby')).not.toContain(
          'Change theme',
        );
      },
      PHASE,
    );

    scenario(
      'Enter and a press open it: the text empties, the first command is highlighted, and no action is reported',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'the');
        expect(highlighted(mounted)).toBe('theme');
        // With a modifier it is the app's, as on any command but a link.
        await chord(keyboard, ['Control'], 'Enter');
        expect(openPage(mounted)).toBe(null);
        await keyboard.press('Enter');
        expect(openPage(mounted)).toBe('theme');
        expect(text(mounted)).toBe('');
        expect(highlighted(mounted)).toBe('light');

        await pointer.click(item(mounted, 'contrast'));
        expect(openPage(mounted)).toBe('contrast');
        expect(shownKeys(mounted)).toEqual(['high', 'normal']);
        expect(highlighted(mounted)).toBe('high');
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(changes(mounted)).toEqual(['theme', 'contrast']);
        expect(details(mounted, 'action')).toEqual([]);

        await keyboard.press('Enter');
        expect(details(mounted, 'action')).toEqual(['high']);
        expect(openPage(mounted)).toBe('contrast');
      },
      PHASE,
    );

    scenario(
      'typing filters the open page only, and a group shows with its page',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, defaultPage: 'move' },
        });
        expect(openPage(mounted)).toBe('move');
        expect(part(mounted, 'group', 'folders').hidden).toBe(false);
        input(mounted).focus();
        // "Billing" and "Light" have an "i" too.
        await typeText(keyboard, 'i');
        expect(shownKeys(mounted)).toEqual(['inbox', 'archive']);
        await typeText(keyboard, 'n');
        expect(shownKeys(mounted)).toEqual(['inbox']);
        await mounted.call('back');
        expect(part(mounted, 'group', 'folders').hidden).toBe(true);
        expect(shownKeys(mounted)).toEqual(FIRST);
      },
      PHASE,
    );

    scenario(
      'the page parts are optional',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(PAGED, { isFlat: true }),
          props: { items: PAGED },
        });
        expect(shownKeys(mounted)).toEqual(FIRST);
        input(mounted).focus();
        await typeText(keyboard, 'move');
        await keyboard.press('Enter');
        expect(shownKeys(mounted)).toEqual(['inbox', 'archive']);
        await keyboard.press('Backspace');
        expect(shownKeys(mounted)).toEqual(['move']);
      },
      PHASE,
    );

    scenario(
      'a disabled command opens none',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, disabledKeys: ['theme'] },
          events: EVENTS,
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('theme');
        await keyboard.press('Enter');
        await pointer.click(item(mounted, 'theme'));
        expect(openPage(mounted)).toBe(null);
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );
  });

  group('pages: going back', () => {
    scenario(
      'Backspace in an empty field, Escape and the back button bring back the text, and highlight the command that opened the page',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        for (const way of ['Backspace', 'Escape', 'back']) {
          await typeText(keyboard, 'e');
          // "New file", "Change theme" and "Move to" have one.
          await keyboard.press('ArrowDown');
          expect(highlighted(mounted), way).toBe('theme');
          await keyboard.press('Enter');
          expect(openPage(mounted), way).toBe('theme');
          expect(text(mounted), way).toBe('');

          if (way === 'back') await pointer.click(back(mounted));
          else await keyboard.press(way);
          expect(openPage(mounted), way).toBe(null);
          expect(text(mounted), way).toBe('e');
          expect(input(mounted).selectionStart, way).toBe(1);
          expect(highlighted(mounted), way).toBe('theme');
          expect(activeElement(mounted), way).toBe(input(mounted));
          await pointer.moveOutside(mounted.part('root'));
          await keyboard.press('Escape');
          expect(text(mounted), way).toBe('');
        }
        expect(changes(mounted)).toEqual([
          'theme',
          null,
          'theme',
          null,
          'theme',
          null,
        ]);
      },
      PHASE,
    );

    scenario(
      'one step at a time: Escape clears the text first, and a page above comes before the first one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        const leaves = () => {
          const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
          });
          input(mounted).dispatchEvent(event);
          return !event.defaultPrevented;
        };
        input(mounted).focus();
        await typeText(keyboard, 'ch');
        await keyboard.press('Enter');
        await typeText(keyboard, 'co');
        await keyboard.press('Enter');
        await typeText(keyboard, 'n');
        expect(openPage(mounted)).toBe('contrast');

        expect(leaves()).toBe(false);
        expect([openPage(mounted), text(mounted)]).toEqual(['contrast', '']);
        expect(leaves()).toBe(false);
        expect([openPage(mounted), text(mounted)]).toEqual(['theme', 'co']);
        expect(highlighted(mounted)).toBe('contrast');
        expect(leaves()).toBe(false);
        expect(leaves()).toBe(false);
        expect([openPage(mounted), text(mounted)]).toEqual([null, 'ch']);
        expect(highlighted(mounted)).toBe('theme');
        expect(leaves()).toBe(false);
        // Nothing is left to do: a dialog around it may close.
        expect(leaves()).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a held key does not leave the page, nor does Backspace with a text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, defaultPage: 'theme' },
        });
        input(mounted).focus();
        await typeText(keyboard, 'd');
        await keyboard.press('Backspace');
        expect([openPage(mounted), text(mounted)]).toEqual(['theme', '']);
        sendRepeat(input(mounted), 'Backspace');
        sendRepeat(input(mounted), 'Escape');
        expect(openPage(mounted)).toBe('theme');
        await keyboard.press('Backspace');
        expect(openPage(mounted)).toBe(null);
        await keyboard.press('Backspace');
        expect(openPage(mounted)).toBe(null);
      },
      PHASE,
    );

    for (const isVirtual of [false, true]) {
      scenario(
        `the highlight is in view on a long page, and again on the way back${isVirtual ? ', virtualized' : ''}`,
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: isVirtual
              ? list({
                  hasBack: true,
                  hasScroller: true,
                  rows: [
                    rows(({ keys }) =>
                      keys.map((key) =>
                        h(
                          'div',
                          { part: 'item', 'data-key': key, class: 'mc-item' },
                          key,
                        ),
                      ),
                    ),
                  ],
                })
              : paged(LONG, { hasScroller: true }),
            props: {
              items: LONG,
              ...(isVirtual ? { virtualizer: VIRTUALIZER, itemSize: 24 } : {}),
            },
          });
          await pointer.moveOutside(mounted.part('root'));
          const view = mounted.part('scroller');
          /** The highlight, once it is on `key` and in view. */
          const isInView = (key: string) =>
            expect
              .poll(
                () => {
                  if (mounted.state().focusedKey !== key) return 'elsewhere';
                  const element = mounted
                    .parts('item')
                    .find((each) => each.dataset.key === key);
                  if (!element) return 'not rendered';
                  const box = element.getBoundingClientRect();
                  const { top, bottom } = view.getBoundingClientRect();
                  return box.top >= top - 0.5 && box.bottom <= bottom + 0.5
                    ? 'in view'
                    : 'out of view';
                },
                { message: key },
              )
              .toBe('in view');
          input(mounted).focus();
          for (let step = 0; step < 11; step++) {
            await keyboard.press('ArrowUp');
          }
          await isInView('item-29');
          expect(view.scrollTop).toBeGreaterThan(300);
          await keyboard.press('Enter');
          await isInView('sub-0');
          expect(view.scrollTop).toBeLessThan(24);
          await keyboard.press('ArrowUp');
          await isInView('sub-39');
          await keyboard.press('Backspace');
          await isInView('item-29');
        },
        PHASE,
      );
    }

    scenario(
      'opened again, a page starts empty',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, defaultPage: 'theme' },
        });
        input(mounted).focus();
        await typeText(keyboard, 'da');
        await mounted.call('back');
        expect([openPage(mounted), text(mounted)]).toEqual([null, '']);
        expect(highlighted(mounted)).toBe('theme');
        await keyboard.press('Enter');
        expect([openPage(mounted), text(mounted)]).toEqual(['theme', '']);
        expect(highlighted(mounted)).toBe('light');
      },
      PHASE,
    );

    scenario(
      'openPage() and back() go there too, and do nothing without a page to go to',
      async ({ mount }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        await mounted.call('openPage', 'contrast');
        expect(openPage(mounted)).toBe('contrast');
        await mounted.call('back');
        expect(openPage(mounted)).toBe('theme');
        await mounted.call('back');
        await mounted.call('back');
        expect(openPage(mounted)).toBe(null);
        expect(changes(mounted)).toEqual(['contrast', 'theme', null]);
      },
      PHASE,
    );
  });

  group('pages: an owner, and items that change', () => {
    scenario(
      'an owner that refuses leaves the page, the text and the highlight; one that answers late changes them then',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, page: null },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'the');
        await keyboard.press('Enter');
        await pause(50);
        expect(changes(mounted)).toEqual(['theme']);
        expect([openPage(mounted), text(mounted)]).toEqual([null, 'the']);
        expect(highlighted(mounted)).toBe('theme');

        await mounted.setProps({ page: 'theme' });
        expect([openPage(mounted), text(mounted)]).toEqual(['theme', '']);
        expect(highlighted(mounted)).toBe('light');
        await keyboard.press('Backspace');
        expect(openPage(mounted)).toBe('theme');
        await mounted.setProps({ page: null });
        expect([openPage(mounted), text(mounted)]).toEqual([null, 'the']);
        expect(highlighted(mounted)).toBe('theme');
      },
      PHASE,
    );

    scenario(
      'a page that loads is empty and busy, then highlights its first command',
      async ({ mount, keyboard }) => {
        const withPage = (pageItems: readonly CommandItem[]) => [
          { key: 'new-file', textValue: 'New file' },
          { key: 'move', textValue: 'Move to', pageItems },
        ];
        const inbox = { key: 'inbox', textValue: 'Inbox' };
        const mounted = await mount({
          template: paged(withPage([inbox])),
          props: { items: withPage([]) },
        });
        input(mounted).focus();
        await typeText(keyboard, 'move');
        await keyboard.press('Enter');
        await mounted.setProps({ isLoading: true });
        expect(openPage(mounted)).toBe('move');
        expect(mounted.state().isEmpty).toBe(true);
        expect(mounted.part('list').getAttribute('aria-busy')).toBe('true');
        expect(highlighted(mounted)).toBe(null);
        await mounted.setProps({ items: withPage([inbox]), isLoading: false });
        expect(shownKeys(mounted)).toEqual(['inbox']);
        expect(highlighted(mounted)).toBe('inbox');
      },
      PHASE,
    );

    scenario(
      'a page whose command leaves shows the first one, and is back with it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'the');
        await keyboard.press('Enter');
        mounted.clearEvents();
        await mounted.setProps({
          items: PAGED.filter(({ key }) => key !== 'theme'),
        });
        expect([openPage(mounted), text(mounted)]).toEqual([null, 'the']);
        await mounted.setProps({ items: PAGED });
        expect([openPage(mounted), text(mounted)]).toEqual(['theme', '']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('pages: what is said', () => {
    scenario(
      "a page's name and how many commands it has are said as it opens, and the count alone back on the first one",
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        const heard = await listen();
        const last = async () => (await heard()).at(-1);
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await expect
          .poll(last)
          .toBe('polite: Change theme, 3 options available');
        await typeText(keyboard, 'li');
        await expect.poll(last).toBe('polite: 1 option available');
        await keyboard.press('Escape');
        await keyboard.press('Escape');
        await expect.poll(last).toBe('polite: 4 options available');

        await mounted.setProps({
          optionCountAnnouncement: (count) => `${count} Befehle`,
        });
        await keyboard.press('Enter');
        await expect.poll(last).toBe('polite: Change theme, 3 Befehle');
        await mounted.setProps({
          pageAnnouncement: (name, count) => `${name}: ${count}`,
        });
        // As many commands as before are said again: it is another list.
        await mounted.call('openPage', 'contrast');
        await expect.poll(last).toBe('polite: Contrast: 2');
        await mounted.call('openPage', 'move');
        await expect.poll(last).toBe('polite: Move to: 2');
      },
      PHASE,
    );

    scenario(
      'a page that loads says its name once its commands are there',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        const heard = await listen();
        input(mounted).focus();
        await mounted.setProps({ isLoading: true });
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await pause(100);
        expect(await heard()).toEqual([]);
        await mounted.setProps({ isLoading: false });
        await expect
          .poll(heard)
          .toEqual(['polite: Change theme, 3 options available']);
      },
      PHASE,
    );

    scenario(
      'a screen reader is told of the highlight one second after a page opens or closes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        expect(told(mounted)).toBe('theme');
        for (const [key, target] of [
          ['Enter', 'light'],
          ['Backspace', 'theme'],
        ] as const) {
          let isShown = false;
          let toldAt: number | undefined;
          const watcher = new MutationObserver(() => {
            if (highlighted(mounted) === target) isShown = true;
            if (isShown && told(mounted) === target) {
              toldAt ??= performance.now();
            }
          });
          watcher.observe(mounted.container, {
            subtree: true,
            attributeFilter: ['data-focused', 'aria-activedescendant'],
          });
          // From before the key: an observer hears that the page shows only
          // once the task is over, when the second has begun.
          const from = performance.now();
          await keyboard.press(key);
          await expect
            .poll(() => toldAt, { timeout: 3000, message: key })
            .toBeDefined();
          watcher.disconnect();
          expect(toldAt! - from, key).toBeGreaterThanOrEqual(990);
        }
      },
      PHASE,
    );

    scenario(
      'reads the page in the name of the menu',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED, defaultPage: 'theme' },
        });
        const phrases = await spoken();
        expect(phrases).toContain(
          'menu, Search commands Change theme, orientated vertically',
        );
        expect(
          phrases.filter((phrase) => phrase.startsWith('menuitem, ')),
        ).toEqual([
          'menuitem, Light, position 1, set size 3',
          'menuitem, Dark, position 2, set size 3',
          'menuitem, Contrast, position 3, set size 3',
        ]);
        expect(openPage(mounted)).toBe('theme');
      },
      PHASE,
    );

    scenario(
      'opening a page and going back never re-render the owner',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        input(mounted).focus();
        await typeText(keyboard, 'the');
        await keyboard.press('Enter');
        await typeText(keyboard, 'da');
        await keyboard.press('Escape');
        await keyboard.press('Backspace');
        await expect.poll(() => text(mounted)).toBe('the');
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('pages: agent bridge', () => {
    scenario(
      'every command of every page is listed; activate opens a page, and runs a command of another one',
      async ({ mount }) => {
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
          events: EVENTS,
        });
        const entry = () =>
          createAgent()
            .snapshot()
            .find(
              (each) => each.component === 'command-list' && !each.offPage,
            )!;
        const activate = (name: string) =>
          createAgent().act({
            steps: [
              { ref: 'Search commands', action: 'activate', args: [name] },
            ],
          });
        // Too many to list: the snapshot counts them, and a query has them.
        const found = await createAgent().query({ within: 'Search commands' });
        const keys = (
          found as { items?: { value: string }[] }[]
        )[0]!.items!.map((each) => each.value);
        expect(new Set(keys)).toEqual(
          new Set([...FIRST, ...THEME, 'high', 'normal', 'inbox', 'archive']),
        );
        expect(keys).toHaveLength(11);
        expect((await activate('Dark')).ok).toBe(true);
        expect(details(mounted, 'action')).toEqual(['dark']);
        expect(openPage(mounted)).toBe(null);
        expect((await activate('Contrast')).ok).toBe(true);
        expect(openPage(mounted)).toBe('contrast');
        expect(entry()).toMatchObject({ page: 'contrast' });
        expect(details(mounted, 'action')).toEqual(['dark']);
      },
      PHASE,
    );
  });

  // The spec's Expected spoken output, on the real component.
  group('pages: real screen readers', () => {
    scenario(
      "opening a page reads its name, then its first command; going back reads the count, then the page's command",
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            open: /Change theme, 3 options available[\s\S]*Light menu item \(1 of 3\)/,
            back: /4 options available[\s\S]*Change theme menu item \(2 of 4\)/,
          },
          nvda: {
            open: /Change theme, 3 options available[\s\S]*Light, 1 of 3/,
            back: /4 options available[\s\S]*Change theme, 2 of 4/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: paged(),
          props: { items: PAGED },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.press('ArrowDown');
        await screenReader.spoken();
        for (const [key, target, pattern] of [
          ['Enter', 'light', heard.open],
          ['Backspace', 'theme', heard.back],
        ] as const) {
          await screenReader.press(key);
          // The count comes one second before the command, and what is
          // told may be said later still: collected until both were.
          let phrases = '';
          await expect
            .poll(async () => (phrases += await screenReader.spoken()), {
              timeout: 10_000,
              message: key,
            })
            .toMatch(pattern);
          expect(told(mounted)).toBe(target);
        }
      },
      READER,
    );
  });
});
