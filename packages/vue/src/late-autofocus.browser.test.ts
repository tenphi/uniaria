/**
 * `data-autofocus` on content that is rendered only while an overlay is open
 * (#645), in Vue, which renders it a microtask after the overlay opened.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { App, Component, VNodeChild } from 'vue';
import { createApp, h } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useCommandPalette, useCommandPaletteState } from './command-palette';
import { useDialog, useDialogState } from './dialog';
import { useDrawer, useDrawerState } from './drawer';
import { usePopover, usePopoverState } from './popover';

let app: App | undefined;

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

interface Shown {
  readonly isOpen: boolean;
  readonly isExiting: boolean;
}
const isShown = (state: Shown) => state.isOpen || state.isExiting;

const page = (
  tag: string,
  trigger: object,
  root: object,
  content: () => VNodeChild,
) => [
  h('button', trigger, 'Open'),
  h(tag, { ...root, 'aria-label': 'Over', id: 'root' }, [content()]),
];
const field = () =>
  h('input', { id: 'field', 'aria-label': 'Name', 'data-autofocus': '' });

const PAGES: Record<string, Component> = {
  Dialog: {
    setup() {
      const ui = useDialog();
      const isRendered = useDialogState(ui, isShown);
      return () =>
        page('dialog', ui.parts.trigger, ui.parts.root, () =>
          isRendered.value ? field() : null,
        );
    },
  },
  Drawer: {
    setup() {
      const ui = useDrawer();
      const isRendered = useDrawerState(ui, isShown);
      return () =>
        page('dialog', ui.parts.trigger, ui.parts.root, () =>
          isRendered.value ? field() : null,
        );
    },
  },
  Popover: {
    setup() {
      const ui = usePopover();
      const isRendered = usePopoverState(ui, isShown);
      return () =>
        page('div', ui.parts.trigger, ui.parts.root, () =>
          isRendered.value ? field() : null,
        );
    },
  },
  CommandPalette: {
    setup() {
      const ui = useCommandPalette({ items: [{ key: 'a', textValue: 'A' }] });
      const isRendered = useCommandPaletteState(ui, isShown);
      return () =>
        page('dialog', ui.parts.trigger, ui.parts.root, () =>
          isRendered.value
            ? h('div', [
                h('input', {
                  ...ui.parts.input,
                  id: 'field',
                  'aria-label': 'Search',
                }),
                h('div', { ...ui.parts.list, 'aria-label': 'Commands' }, [
                  h('div', ui.getItemProps('item', 'a'), 'A'),
                ]),
              ])
            : null,
        );
    },
  },
};

describe.each(Object.entries(PAGES))('%s', (_name, component) => {
  it('focuses its marked field, each time it opens', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    app = createApp(component);
    app.mount(container);
    const trigger = container.querySelector('button')!;
    for (let time = 0; time < 2; time++) {
      await pointer.click(trigger);
      await expect.poll(() => document.activeElement?.id).toBe('field');
      await keyboard.press('Escape');
      await expect.poll(() => document.activeElement).toBe(trigger);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
});
