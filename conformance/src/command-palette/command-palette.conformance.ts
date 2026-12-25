/**
 * CommandPalette conformance, from the spec approved by @tenphi on 2026-12-24
 * (`packages/core/src/components/command-palette/spec.md`), the second of its
 * Build steps: CommandList in a native modal dialog. What names it; opening
 * from the trigger, the shortcut, `open()` and `isOpen`, with focus in the
 * field; closing after a command, on Escape one step at a time, and the other
 * ways; starting over once closed; where focus goes back to; an owner that
 * answers late or refuses; public state, render counts, spoken output and the
 * agent bridge. CommandList's suite covers the list.
 *
 * Phase 49.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import { COMMANDS, KEYS, sendRepeat } from '../command-list/fixtures';
import type { CommandItem } from '../command-list/types';
import {
  activeElement,
  byId,
  chord,
  deferred,
  details,
  itemMarkup,
  pause,
  referencedText,
  typeText,
  watchLinkClicks,
} from '../menu/fixtures';
import type { CommandPaletteProps, CommandPaletteState } from './types';

type MountedPalette = Mounted<CommandPaletteProps, CommandPaletteState>;

const PHASE = { phase: 49 } as const;
/** The list becomes a menu a moment after the palette shows (#536). */
const LATE_MENU = { phase: 58 } as const;
const READER = { ...PHASE, needs: ['screenReader'] } as const;

const EVENTS = ['openChange', 'dismiss', 'inputChange', 'action'];
const SHORTCUT = 'ctrl+k';
/** An exit no scenario outwaits: it ends the animation itself. */
const EXIT = `@keyframes cp-fade { to { opacity: 0 } }
  .cp-exits[data-exiting] { animation: cp-fade 60s linear forwards }`;

interface PaletteOptions {
  readonly items?: readonly CommandItem[];
  readonly hasTrigger?: boolean;
  readonly hasLabel?: boolean;
  /** Give it an exit animation, which `endExit()` ends. */
  readonly hasExit?: boolean;
  /** Markup in the dialog, before the field. */
  readonly before?: readonly TemplateNode[];
  /** Markup on the page, after the palette. */
  readonly page?: readonly TemplateNode[];
}

/**
 * A palette titled "Commands" with a close button before its field, on a page
 * with a text field, `#before`.
 */
function palette({
  items = COMMANDS,
  hasTrigger = true,
  hasLabel = false,
  hasExit = false,
  before = [h('button', { part: 'close' }, 'Close')],
  page = [],
}: PaletteOptions = {}): TemplateNode[] {
  return [
    h('style', null, EXIT),
    h('input', { id: 'before', 'aria-label': 'Before' }),
    ...(hasTrigger ? [h('button', { part: 'trigger' }, 'Search')] : []),
    h(
      'dialog',
      { part: 'root', class: hasExit ? 'cp-exits' : 'cp' },
      h('h2', { part: 'title' }, 'Commands'),
      ...before,
      ...(hasLabel ? [h('label', { part: 'label' }, 'Search commands')] : []),
      h('input', { part: 'input', type: 'search' }),
      h('div', { part: 'list' }, ...itemMarkup(items)),
      h('p', { part: 'empty' }, 'No commands match'),
    ),
    ...page,
  ];
}

const root = (mounted: MountedPalette) =>
  mounted.part('root') as HTMLDialogElement;
const input = (mounted: MountedPalette) =>
  mounted.part('input') as HTMLInputElement;
const item = (mounted: MountedPalette, key: string) =>
  mounted.container.querySelector<HTMLElement>(
    `${partSelector('command-palette', 'item')}[data-key="${key}"]`,
  )!;
const shownKeys = (mounted: MountedPalette) =>
  mounted
    .parts('item')
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.key!);
const opens = (mounted: MountedPalette) => details(mounted, 'openChange');
const actions = (mounted: MountedPalette) => details(mounted, 'action');
const reasons = (mounted: MountedPalette) =>
  details(mounted, 'dismiss').map(
    (each) => (each as { reason: string }).reason,
  );

/** Closed for good: its exit is over too. */
const closed = (mounted: MountedPalette) =>
  expect.poll(() => root(mounted).open).toBe(false);

/** Ends the exit animation of a palette that is closing. */
function endExit(mounted: MountedPalette): void {
  const animations = root(mounted).getAnimations();
  expect(animations.length).toBeGreaterThan(0);
  for (const animation of animations) animation.finish();
}

export const commandPaletteConformance = defineConformance<
  CommandPaletteProps,
  CommandPaletteState
>('command-palette', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the title names the dialog, and the field and the list too without a label',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, defaultOpen: true },
        });
        await expect.poll(() => root(mounted).open).toBe(true);
        for (const name of ['root', 'input', 'list']) {
          expect(
            referencedText(mounted.part(name), 'aria-labelledby'),
            name,
          ).toBe('Commands');
        }
        await expect
          .poll(() => mounted.part('list').getAttribute('role'))
          .toBe('menu');
        expect(input(mounted).hasAttribute('role')).toBe(false);
        expect(mounted.part('trigger').hasAttribute('aria-keyshortcuts')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'a label names the field and the list, and the title only the dialog',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette({ hasLabel: true }),
          props: { items: COMMANDS, defaultOpen: true },
        });
        expect(referencedText(root(mounted), 'aria-labelledby')).toBe(
          'Commands',
        );
        expect(referencedText(mounted.part('list'), 'aria-labelledby')).toBe(
          'Search commands',
        );
        expect(input(mounted).labels![0]!.textContent).toBe('Search commands');
        expect(referencedText(input(mounted), 'aria-labelledby')).toBe(
          'Search commands',
        );
      },
      PHASE,
    );
  });

  group('opening', () => {
    scenario(
      'the trigger opens it with focus in the field, past what comes before it, and the first command highlighted',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        expect(root(mounted).open).toBe(false);
        expect(mounted.state()).toMatchObject({
          isOpen: false,
          focusedKey: null,
        });
        await pointer.click(mounted.part('trigger'));
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(root(mounted).matches(':modal')).toBe(true);
        expect(root(mounted).hasAttribute('data-open')).toBe(true);
        expect(opens(mounted)).toEqual([true]);
        expect(mounted.state()).toMatchObject({
          isOpen: true,
          focusedKey: 'new-file',
        });
      },
      PHASE,
    );

    scenario(
      'open() and isOpen open it, and close() closes it',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await mounted.call('close');
        await closed(mounted);
        expect(opens(mounted)).toEqual([true, false]);
        expect(reasons(mounted)).toEqual([]);
        await mounted.setProps({ isOpen: true });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(opens(mounted)).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      "the consumer's own autofocus on another element wins",
      async ({ mount }) => {
        const mounted = await mount({
          template: palette({
            before: [
              h('button', { id: 'first', 'data-autofocus': '' }, 'First'),
            ],
          }),
          props: { items: COMMANDS },
        });
        await mounted.call('open');
        await expect
          .poll(() => activeElement(mounted))
          .toBe(byId(mounted, 'first'));
      },
      PHASE,
    );
  });

  group('the shortcut', () => {
    scenario(
      'it opens the palette from anywhere, a text field too, and closes it again; the trigger names it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT, isDismissable: false },
          events: EVENTS,
        });
        await expect
          .poll(() => mounted.part('trigger').getAttribute('aria-keyshortcuts'))
          .toBe('Control+K');
        byId(mounted, 'before').focus();
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await chord(keyboard, ['Control'], 'k');
        await closed(mounted);
        expect(opens(mounted)).toEqual([true, false]);
        // As a second press of a button, not a dismissal.
        expect(reasons(mounted)).toEqual([]);
        expect((byId(mounted, 'before') as HTMLInputElement).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'held down, it toggles once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await keyboard.down('Control');
        await keyboard.down('k');
        await keyboard.down('k');
        await keyboard.down('k');
        await keyboard.up('k');
        await keyboard.up('Control');
        await pause(50);
        expect(opens(mounted)).toEqual([true]);
        expect(mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );

    scenario(
      'it follows the prop, and does nothing while the palette is disabled',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT, isDisabled: true },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await chord(keyboard, ['Control'], 'k');
        await pause(50);
        expect(opens(mounted)).toEqual([]);
        await mounted.setProps({ isDisabled: false, shortcut: 'ctrl+j' });
        await chord(keyboard, ['Control'], 'k');
        await pause(50);
        expect(opens(mounted)).toEqual([]);
        await chord(keyboard, ['Control'], 'j');
        await expect.poll(() => mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a dialog that only fades out pauses it no longer, and leaves focus in the palette as it goes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette({
            page: [
              nested(
                'dialog',
                null,
                h('button', { part: 'trigger', id: 'open' }, 'Rename'),
                h(
                  'dialog',
                  { part: 'root', class: 'cp-exits', 'aria-label': 'Rename' },
                  h('input', {
                    id: 'name',
                    'aria-label': 'Name',
                    'data-autofocus': '',
                  }),
                ),
              ),
            ],
          }),
          props: { items: COMMANDS, shortcut: SHORTCUT },
        });
        byId(mounted, 'open').focus();
        await keyboard.press('Enter');
        const other = byId(mounted, 'name').closest('dialog')!;
        await expect
          .poll(() => activeElement(mounted))
          .toBe(byId(mounted, 'name'));
        await keyboard.press('Escape');
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(other.open).toBe(true);

        await expect.poll(() => other.getAnimations().length).toBe(1);
        other.getAnimations()[0]!.finish();
        await expect.poll(() => other.open).toBe(false);
        await pause(50);
        expect(activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await expect
          .poll(() => activeElement(mounted))
          .toBe(byId(mounted, 'open'));
      },
      PHASE,
    );

    scenario(
      'another modal dialog on the page pauses it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette({
            page: [
              nested(
                'dialog',
                { defaultOpen: true },
                h(
                  'dialog',
                  { part: 'root', 'aria-label': 'Other' },
                  h('input', { id: 'other', 'aria-label': 'Other field' }),
                ),
              ),
            ],
          }),
          props: { items: COMMANDS, shortcut: SHORTCUT },
          events: EVENTS,
        });
        byId(mounted, 'other').focus();
        await chord(keyboard, ['Control'], 'k');
        await pause(50);
        expect(opens(mounted)).toEqual([]);
        await keyboard.press('Escape');
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );
  });

  group('closing', () => {
    scenario(
      'a command that ran closes it, from Enter or a press, after its action',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
          events: ['openChange', 'action', 'dismiss'],
        });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Enter');
        await closed(mounted);
        expect(mounted.eventNames()).toEqual([
          'openChange',
          'action',
          'openChange',
        ]);
        await mounted.call('open');
        await pointer.click(item(mounted, 'billing'));
        await closed(mounted);
        expect(actions(mounted)).toEqual(['new-file', 'billing']);
        expect(reasons(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a link closes it too',
      async ({ mount, keyboard }) => {
        const items = [{ key: 'docs', textValue: 'Docs', href: '#docs' }];
        const mounted = await mount({
          template: palette({ items }),
          props: { items },
          events: EVENTS,
        });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        const links = watchLinkClicks(mounted);
        await keyboard.press('Enter');
        links.stop();
        await closed(mounted);
        expect(links.clicks).toMatchObject([{ key: 'docs', href: '#docs' }]);
      },
      PHASE,
    );

    scenario(
      'a disabled command keeps it open, and so does shouldCloseOnSelect false, for the next command',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette(),
          props: {
            items: COMMANDS,
            defaultOpen: true,
            shouldCloseOnSelect: false,
          },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await pointer.click(item(mounted, 'print'));
        await typeText(keyboard, 'new');
        await keyboard.press('Enter');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await pause(50);
        expect(actions(mounted)).toEqual(['new-file', 'new-folder']);
        expect(input(mounted).value).toBe('new');
        expect(mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a command that waits keeps it open until it is done, and a failed one keeps it open',
      async ({ mount, keyboard }) => {
        const works = [deferred(), deferred()];
        let runs = 0;
        const mounted = await mount({
          template: palette(),
          props: {
            items: COMMANDS,
            defaultOpen: true,
            onAction: () => works[runs++]!.promise,
          },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          isOpen: true,
          pendingKeys: ['new-file'],
        });
        works[0]!.reject(new Error('Offline'));
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        await pause(50);
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Enter');
        works[1]!.resolve();
        await closed(mounted);
        expect(actions(mounted)).toEqual(['new-file', 'new-file']);
      },
      PHASE,
    );

    scenario(
      'a palette closed and opened again meanwhile is not closed by a late answer',
      async ({ mount, keyboard }) => {
        const work = deferred();
        const mounted = await mount({
          template: palette(),
          props: {
            items: COMMANDS,
            defaultOpen: true,
            onAction: () => work.promise,
          },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Enter');
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.call('open');
        expect(mounted.state().pendingKeys).toEqual(['new-file']);
        work.resolve();
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        await pause(50);
        expect(mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );

    scenario(
      'Escape does one step at a time, held too: it clears the text, then closes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, defaultOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        await keyboard.press('Escape');
        sendRepeat(input(mounted), 'Escape');
        expect(input(mounted).value).toBe('');
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(reasons(mounted)).toEqual(['escape']);
      },
      PHASE,
    );

    scenario(
      'isKeyboardDismissDisabled stops only the last step; the close button still closes',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette(),
          props: {
            items: COMMANDS,
            defaultOpen: true,
            isKeyboardDismissDisabled: true,
          },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        await keyboard.press('Escape');
        expect(input(mounted).value).toBe('');
        await keyboard.press('Escape');
        await pause(50);
        expect(mounted.state().isOpen).toBe(true);
        await pointer.click(mounted.part('close'));
        await closed(mounted);
        expect(reasons(mounted)).toEqual(['close']);
      },
      PHASE,
    );

    scenario(
      'a press on the backdrop closes it at once, text or not, and does nothing when it is not dismissable',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette({ hasExit: true }),
          props: {
            items: COMMANDS,
            defaultOpen: true,
            isDismissable: false,
          },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        mounted.clearEvents();
        // At the top of the page, so the press lands on the backdrop.
        await pointer.click(byId(mounted, 'before'));
        await pause(50);
        expect(mounted.events).toEqual([]);
        expect(mounted.state().isOpen).toBe(true);

        await mounted.setProps({ isDismissable: true });
        await pointer.click(byId(mounted, 'before'));
        expect(mounted.state().isOpen).toBe(false);
        expect(mounted.eventNames()).toEqual(['dismiss', 'openChange']);
        expect(reasons(mounted)).toEqual(['outside']);
        expect(input(mounted).value).toBe('bil');
        endExit(mounted);
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'nothing runs while it is closing, so a second Enter or press runs no second command',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette({ hasExit: true }),
          props: { items: COMMANDS, defaultOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          isOpen: false,
          isExiting: true,
        });
        await keyboard.press('Enter');
        await pointer.click(item(mounted, 'billing'));
        await pause(50);
        expect(actions(mounted)).toEqual(['new-file']);
        endExit(mounted);
        await closed(mounted);
      },
      PHASE,
    );
  });

  group('starting over', () => {
    scenario(
      'once closed and its exit is over, the text is back to its default; not before, so nobody sees the list change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette({ hasExit: true }),
          props: { items: COMMANDS, defaultOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        await keyboard.press('Enter');
        await pause(50);
        expect(mounted.state().isExiting).toBe(true);
        expect(shownKeys(mounted)).toEqual(['billing']);
        endExit(mounted);
        await closed(mounted);
        await expect.poll(() => input(mounted).value).toBe('');
        expect(shownKeys(mounted)).toEqual(KEYS);
        expect(details(mounted, 'inputChange')).toEqual(['b', 'bi', 'bil', '']);
        await mounted.call('open');
        await expect.poll(() => mounted.state().focusedKey).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'opened again during its exit, it keeps its text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette({ hasExit: true }),
          props: { items: COMMANDS, defaultOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        await mounted.call('close');
        expect(mounted.state().isExiting).toBe(true);
        await mounted.call('open');
        await pause(50);
        expect(mounted.state()).toMatchObject({
          isOpen: true,
          isExiting: false,
          inputValue: 'bil',
        });
        expect(shownKeys(mounted)).toEqual(['billing']);
      },
      PHASE,
    );

    scenario(
      'it asks the owner of a text for the default one, once, and what is typed before the answer stays',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, defaultOpen: true, inputValue: 'bil' },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await mounted.call('close');
        await closed(mounted);
        await expect.poll(() => details(mounted, 'inputChange')).toEqual(['']);
        // The owner answers 300 ms later; meanwhile the person is back.
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'a');
        expect(input(mounted).value).toBe('a');
        await pause(300);
        await mounted.setProps({ inputValue: '' });
        expect(input(mounted).value).toBe('a');
        await mounted.setProps({ inputValue: 'a' });
        expect(input(mounted).value).toBe('a');
        expect(input(mounted).selectionStart).toBe(1);
        expect(details(mounted, 'inputChange')).toEqual(['', 'a']);
      },
      PHASE,
    );

    scenario(
      'an owner that keeps it open leaves the text and the highlight as they are',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, isOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'new');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await pause(50);
        expect(opens(mounted)).toEqual([false]);
        expect(root(mounted).open).toBe(true);
        expect(input(mounted).value).toBe('new');
        expect(mounted.state().focusedKey).toBe('new-folder');
        await pause(250);
        await mounted.setProps({ isOpen: false });
        await closed(mounted);
        await expect.poll(() => input(mounted).value).toBe('');
      },
      PHASE,
    );
  });

  group('focus after closing', () => {
    scenario(
      'opened by its shortcut, focus goes back to where it was; opened by the trigger, to the trigger',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT },
        });
        byId(mounted, 'before').focus();
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await expect
          .poll(() => activeElement(mounted))
          .toBe(byId(mounted, 'before'));

        await pointer.click(mounted.part('trigger'));
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await expect
          .poll(() => activeElement(mounted))
          .toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'opened by its shortcut with focus nowhere, it goes to the trigger',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT },
        });
        (activeElement(mounted) as HTMLElement | null)?.blur();
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await expect
          .poll(() => activeElement(mounted))
          .toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'a command that opens another dialog gets focus there, and back to where the palette returns it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette({
            page: [
              nested(
                'dialog',
                null,
                // Hidden, so focus can't go back to it.
                h(
                  'button',
                  { part: 'trigger', id: 'more', hidden: '' },
                  'More',
                ),
                h(
                  'dialog',
                  { part: 'root', 'aria-label': 'Rename' },
                  h('input', {
                    id: 'name',
                    'aria-label': 'Name',
                    'data-autofocus': '',
                  }),
                ),
              ),
            ],
          }),
          props: {
            items: COMMANDS,
            shortcut: SHORTCUT,
            onAction: () => byId(mounted, 'more').click(),
          },
        });
        for (const from of ['trigger', 'before']) {
          const start =
            from === 'trigger'
              ? mounted.part('trigger')
              : byId(mounted, 'before');
          start.focus();
          if (from === 'trigger') await keyboard.press('Enter');
          else await chord(keyboard, ['Control'], 'k');
          await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
          await keyboard.press('Enter');
          await closed(mounted);
          await expect
            .poll(() => activeElement(mounted), { message: from })
            .toBe(byId(mounted, 'name'));
          await keyboard.press('Escape');
          await expect
            .poll(() => activeElement(mounted), { message: from })
            .toBe(start);
        }
      },
      PHASE,
    );

    scenario(
      'opened by its owner after the shortcut had opened and closed it, focus goes to the trigger',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT, isOpen: false },
          events: ['openChange'],
        });
        byId(mounted, 'before').focus();
        await chord(keyboard, ['Control'], 'k');
        expect(opens(mounted)).toEqual([true]);
        // The first opening is the shortcut's, the second the owner's own.
        for (const target of ['before', 'trigger']) {
          await mounted.setProps({ isOpen: true });
          await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
          await keyboard.press('Escape');
          await mounted.setProps({ isOpen: false });
          await expect
            .poll(() => activeElement(mounted), { message: target })
            .toBe(
              target === 'before'
                ? byId(mounted, 'before')
                : mounted.part('trigger'),
            );
          byId(mounted, 'before').focus();
        }
      },
      PHASE,
    );

    scenario(
      'shouldRestoreFocus false leaves focus where the browser puts it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: {
            items: COMMANDS,
            shortcut: SHORTCUT,
            shouldRestoreFocus: false,
          },
        });
        // With focus nowhere it would go to the trigger (above).
        (activeElement(mounted) as HTMLElement | null)?.blur();
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await closed(mounted);
        await pause(50);
        expect(activeElement(mounted)).not.toBe(mounted.part('trigger'));
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'isDisabled disables the trigger, and data attributes follow the dialog and the list',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, isDisabled: true },
        });
        expect((mounted.part('trigger') as HTMLButtonElement).disabled).toBe(
          true,
        );
        expect(input(mounted).disabled).toBe(true);
        await mounted.setProps({ isDisabled: false, defaultOpen: true });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'zz');
        expect(root(mounted).hasAttribute('data-empty')).toBe(true);
        expect(root(mounted).hasAttribute('data-disabled')).toBe(false);
        expect(mounted.part('trigger').hasAttribute('data-open')).toBe(true);
      },
      PHASE,
    );

    scenario(
      'opening, typing, running and closing never re-render the owner',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS, shortcut: SHORTCUT },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await chord(keyboard, ['Control'], 'k');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await typeText(keyboard, 'bil');
        await keyboard.press('Enter');
        await closed(mounted);
        await expect.poll(() => input(mounted).value).toBe('');
        expect(actions(mounted)).toEqual(['billing']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('the menu role', () => {
    // A hidden menu that shows is reported as a menu that opened, and NVDA
    // then often leaves out the search field (#536).
    scenario(
      'the list becomes a menu a moment after the palette shows, each time, and is none while it is closed',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
        });
        const list = mounted.part('list');
        expect(list.hasAttribute('role')).toBe(false);
        for (let time = 1; time <= 2; time++) {
          let isShown = false;
          let menuAt: number | undefined;
          let isToldFirst: boolean | undefined;
          const watcher = new MutationObserver(() => {
            if (root(mounted).open) isShown = true;
            if (isShown && list.getAttribute('role') === 'menu') {
              menuAt ??= performance.now();
              isToldFirst ??= input(mounted).hasAttribute(
                'aria-activedescendant',
              );
            }
          });
          watcher.observe(mounted.container, {
            subtree: true,
            attributeFilter: ['open', 'role'],
          });
          // From before the call: an observer hears that it shows only once
          // the task is over, when the moment has begun.
          const from = performance.now();
          await mounted.call('open');
          await expect
            .poll(() => menuAt, { message: `opening ${time}` })
            .toBeDefined();
          watcher.disconnect();
          expect(menuAt! - from).toBeGreaterThanOrEqual(90);
          // Before a screen reader is told of a command, a second later.
          expect(isToldFirst).toBe(false);
          await mounted.call('close');
          await closed(mounted);
          await expect.poll(() => list.hasAttribute('role')).toBe(false);
        }
      },
      LATE_MENU,
    );

    scenario(
      'an arrow key right after opening makes it a menu at once, and it stays one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
        });
        const list = mounted.part('list');
        const roles: (string | null)[] = [];
        const watcher = new MutationObserver(() => {
          if (input(mounted).hasAttribute('aria-activedescendant')) {
            roles.push(list.getAttribute('role'));
          }
        });
        watcher.observe(mounted.container, {
          subtree: true,
          attributeFilter: ['aria-activedescendant', 'role'],
        });
        await mounted.call('open');
        await keyboard.press('ArrowDown');
        await expect.poll(() => roles.length).toBeGreaterThan(0);
        await keyboard.press('b');
        await expect.poll(() => shownKeys(mounted)).not.toContain('new-file');
        watcher.disconnect();
        expect(new Set(roles)).toEqual(new Set(['menu']));
        expect(list.getAttribute('role')).toBe('menu');
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the dialog, the search field and the commands in it',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: palette({ hasLabel: true }),
          props: { items: COMMANDS, defaultOpen: true },
        });
        await expect.poll(() => root(mounted).open).toBe(true);
        await expect
          .poll(() => mounted.part('list').getAttribute('role'))
          .toBe('menu');
        const phrases = await spoken();
        for (const start of [
          'dialog, Commands',
          'searchbox, Search commands',
          'menu, Search commands',
          'menuitem, New file, position 1, set size 6',
        ]) {
          expect(
            phrases.some((phrase) => phrase.startsWith(start)),
            start,
          ).toBe(true);
        }
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    scenario(
      'a closed palette lists its commands; activate runs one without opening it, and setOpen opens it',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        const listed = () =>
          createAgent({ includeClosed: true } as never)
            .snapshot()
            .find((entry) => entry.component === 'command-list');
        const act = (action: string, args: unknown[]) =>
          createAgent().act({
            steps: [{ ref: 'Search', action, args }],
          } as never);
        const result = await act('activate', ['Billing']);
        expect(result.error).toBeUndefined();
        expect(actions(mounted)).toEqual(['billing']);
        expect(opens(mounted)).toEqual([]);
        await act('setOpen', [true]);
        await expect.poll(() => mounted.state().isOpen).toBe(true);
        expect(listed()).toMatchObject({
          open: true,
          actions: expect.arrayContaining(['setOpen', 'activate']),
        });
        expect(listed()!.items!.map((each) => each.value)).toEqual(KEYS);
      },
      PHASE,
    );
  });

  // The spec's Expected spoken output, on the real component. NVDA left out
  // the search field once in four openings on plain HTML.
  group('real screen readers', () => {
    scenario(
      'opening reads the dialog, the search field, then the highlighted command, each time',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            field: /Search commands search text field/,
            first: /New file menu item \(1 of 6\)/,
          },
          nvda: {
            field: /Search commands.*edit/,
            first: /New file, 1 of 6/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: palette({ hasLabel: true }),
          props: { items: COMMANDS },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        for (let time = 1; time <= 4; time++) {
          mounted.part('trigger').focus();
          await screenReader.spoken();
          await screenReader.press('Enter');
          await expect
            .poll(() => input(mounted).getAttribute('aria-activedescendant'), {
              timeout: 5000,
            })
            .toBe(item(mounted, 'new-file').id);
          // What is told may be said later still: collected until it was.
          let phrases = '';
          await expect
            .poll(async () => (phrases += await screenReader.spoken()), {
              timeout: 10_000,
              message: `opening ${time}`,
            })
            .toMatch(heard.first);
          expect.soft(phrases, `opening ${time}`).toMatch(/Commands/);
          expect.soft(phrases, `opening ${time}`).toMatch(heard.field);
          await mounted.call('close');
          await closed(mounted);
        }
      },
      READER,
    );
  });
});
