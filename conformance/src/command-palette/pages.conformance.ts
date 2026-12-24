/**
 * CommandPalette's pages, from the spec approved by @tenphi on 2026-12-24
 * (`packages/core/src/components/command-palette/spec.md`), the last of its
 * Build steps: what the dialog adds to CommandList's. A command that opens a
 * page keeps the palette open; Escape goes back before it closes; it starts
 * over on its first page; an agent opens it on a page.
 *
 * Phase 50.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  PAGED,
  PAGES_PHASE as PHASE,
  pageRows,
} from '../command-list/fixtures';
import { activeElement, details, typeText } from '../menu/fixtures';
import type { CommandPaletteProps, CommandPaletteState } from './types';

type MountedPalette = Mounted<CommandPaletteProps, CommandPaletteState>;

const EVENTS = ['openChange', 'action', 'inputChange', 'pageChange'];

/** A palette titled "Commands" with a back button before its field. */
const palette = () => [
  h('button', { part: 'trigger' }, 'Search'),
  h(
    'dialog',
    { part: 'root' },
    h('h2', { part: 'title' }, 'Commands'),
    h('button', { part: 'back' }, 'Back'),
    h('input', { part: 'input', type: 'search' }),
    h('div', { part: 'list' }, ...pageRows(PAGED)),
    h('p', { part: 'empty' }, 'No commands match'),
  ),
];

const root = (mounted: MountedPalette) =>
  mounted.part('root') as HTMLDialogElement;
const input = (mounted: MountedPalette) =>
  mounted.part('input') as HTMLInputElement;
/** Where the person is: the page and the text. */
const place = (mounted: MountedPalette) => [
  mounted.state().page,
  input(mounted).value,
];
const closed = (mounted: MountedPalette) =>
  expect.poll(() => root(mounted).open).toBe(false);

/** Opens it and then "Change theme" by its text. */
async function openTheme(
  mounted: MountedPalette,
  keyboard: Parameters<typeof typeText>[0],
): Promise<void> {
  await mounted.call('open');
  await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
  await typeText(keyboard, 'the');
  await keyboard.press('Enter');
}

export const commandPalettePagesConformance = defineConformance<
  CommandPaletteProps,
  CommandPaletteState
>('command-palette', ({ scenario, group }) => {
  group('pages', () => {
    scenario(
      'a command that opens a page keeps the palette open, and one on the page closes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: PAGED },
          events: EVENTS,
        });
        await openTheme(mounted, keyboard);
        expect(place(mounted)).toEqual(['theme', '']);
        expect(mounted.state().isOpen).toBe(true);
        expect(root(mounted).hasAttribute('data-page')).toBe(true);
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(details(mounted, 'action')).toEqual(['dark']);
      },
      PHASE,
    );

    scenario(
      'Escape clears the text, goes back a page and then closes; isKeyboardDismissDisabled stops only the last step',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: PAGED, isKeyboardDismissDisabled: true },
        });
        await openTheme(mounted, keyboard);
        await typeText(keyboard, 'd');
        const steps = [];
        for (let step = 0; step < 4; step++) {
          await keyboard.press('Escape');
          steps.push(place(mounted));
        }
        expect(steps).toEqual([
          ['theme', ''],
          [null, 'the'],
          [null, ''],
          [null, ''],
        ]);
        expect(mounted.state().isOpen).toBe(true);
        await mounted.setProps({ isKeyboardDismissDisabled: false });
        await keyboard.press('Escape');
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'once closed, it starts over on its default page with its default text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: PAGED, defaultInputValue: 'e' },
        });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await typeText(keyboard, 'li');
        expect(place(mounted)).toEqual(['theme', 'li']);
        await mounted.call('close');
        await closed(mounted);
        await expect.poll(() => place(mounted)).toEqual([null, 'e']);

        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(place(mounted)).toEqual([null, 'e']);
        // The first match, not the command that opened the page.
        expect(mounted.state().focusedKey).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'it asks the owner of the page and of the text for the defaults, once',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: PAGED, page: 'theme', inputValue: 'li' },
          events: EVENTS,
        });
        await mounted.call('open');
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        mounted.clearEvents();
        await mounted.call('close');
        await closed(mounted);
        await expect.poll(() => details(mounted, 'pageChange')).toEqual([null]);
        expect(details(mounted, 'inputChange')).toEqual(['']);
        // Its answers come one after the other, and ask for nothing more.
        await mounted.setProps({ page: null });
        await mounted.setProps({ inputValue: '' });
        expect(place(mounted)).toEqual([null, '']);
        expect(details(mounted, 'pageChange')).toEqual([null]);
        expect(details(mounted, 'inputChange')).toEqual(['']);
      },
      PHASE,
    );

    scenario(
      'an agent opens a closed palette on a page, and runs a command of another page without opening it',
      async ({ mount }) => {
        const mounted = await mount({
          template: palette(),
          props: { items: PAGED },
          events: EVENTS,
        });
        const activate = (name: string) =>
          createAgent().act({
            steps: [{ ref: 'Search', action: 'activate', args: [name] }],
          });
        expect((await activate('Dark')).ok).toBe(true);
        expect(details(mounted, 'action')).toEqual(['dark']);
        expect(mounted.state()).toMatchObject({ isOpen: false, page: null });
        expect((await activate('Contrast')).ok).toBe(true);
        expect(mounted.state()).toMatchObject({
          isOpen: true,
          page: 'contrast',
        });
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(details(mounted, 'action')).toEqual(['dark']);
      },
      PHASE,
    );
  });
});
