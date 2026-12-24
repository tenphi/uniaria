/**
 * CommandList in the consumer's own Dialog or Popover, from the
 * CommandPalette spec approved by @tenphi on 2026-12-24
 * (`packages/core/src/components/command-palette/spec.md`, Keyboard): Escape
 * does one step at a time, so it clears the text and leaves the overlay
 * open, and only the next one closes it.
 *
 * Phase 48.
 */

import { defineConformance, h, nested } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import type { DialogProps, DialogState } from '../dialog/types';
import { itemMarkup, typeText } from '../menu/fixtures';
import type { PopoverProps, PopoverState } from '../popover/types';
import { COMMANDS, PHASE, sendRepeat } from './fixtures';

/** A command list as the content of another component. */
const commands = () =>
  nested(
    'command-list',
    { items: COMMANDS },
    h(
      'div',
      { part: 'root' },
      h('label', { part: 'label' }, 'Search commands'),
      h('input', { part: 'input', type: 'search' }),
      h('div', { part: 'list' }, ...itemMarkup(COMMANDS)),
    ),
  );

const field = (mounted: Pick<Mounted<unknown, unknown>, 'container'>) =>
  mounted.container.querySelector<HTMLInputElement>('input[type=search]')!;

const TITLE =
  'Escape clears the text of a command list and leaves the overlay open, held too; the next one closes it';

export const commandListDialogConformance = defineConformance<
  DialogProps,
  DialogState
>('dialog', ({ scenario, group }) => {
  group('command list', () => {
    scenario(
      TITLE,
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h(
            'dialog',
            { part: 'root', 'aria-label': 'Commands' },
            commands(),
          ),
          props: { defaultOpen: true },
        });
        const input = field(mounted);
        input.focus();
        await typeText(keyboard, 'bil');
        await keyboard.press('Escape');
        expect(input.value).toBe('');
        sendRepeat(input, 'Escape');
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );
  });
});

export const commandListPopoverConformance = defineConformance<
  PopoverProps,
  PopoverState
>('popover', ({ scenario, group }) => {
  group('command list', () => {
    scenario(
      TITLE,
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: [
            h('button', { part: 'trigger', type: 'button' }, 'Commands'),
            h('div', { part: 'root', 'aria-label': 'Commands' }, commands()),
          ],
          props: { defaultOpen: true },
        });
        const input = field(mounted);
        input.focus();
        await typeText(keyboard, 'bil');
        await keyboard.press('Escape');
        expect(input.value).toBe('');
        sendRepeat(input, 'Escape');
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );
  });
});
