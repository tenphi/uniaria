import { describe, expect, it } from 'vitest';

import { createInstance } from '../../runtime';
import { menu } from './menu';

const VIEW = [
  {
    key: 'sort',
    textValue: 'Sort by',
    selectionMode: 'single',
    items: [
      { key: 'name', textValue: 'Name' },
      { key: 'date', textValue: 'Date' },
    ],
  },
  {
    key: 'show',
    textValue: 'Show',
    selectionMode: 'multiple',
    items: [{ key: 'hidden', textValue: 'Show hidden files' }],
  },
  { key: 'refresh', textValue: 'Refresh' },
];

const options = (props: Record<string, unknown> = {}) =>
  createInstance(menu, {
    props: { items: VIEW, defaultOpen: true, ...props } as never,
  });

describe('the trigger and the popup', () => {
  it('says the trigger opens a menu, and controls it while open', () => {
    const closed = options({ defaultOpen: false });
    expect(closed.connect().trigger.attrs).toMatchObject({
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
      'aria-controls': undefined,
    });
    const open = options();
    expect(open.connect().trigger.attrs).toMatchObject({
      'aria-expanded': 'true',
      'aria-controls': open.ids.list,
    });
  });

  it('makes the popup a presentation around the menu', () => {
    const open = options();
    const { root, list } = open.connect();
    expect(root.attrs).toMatchObject({
      role: 'presentation',
      'aria-labelledby': undefined,
      tabindex: undefined,
    });
    expect(list.attrs).toMatchObject({ role: 'menu', id: open.ids.list });
  });

  it('opens and closes through its actions', () => {
    const changes: unknown[] = [];
    const instance = options({
      defaultOpen: false,
      onOpenChange: (isOpen: boolean) => changes.push(isOpen),
    });
    instance.actions.open();
    expect(instance.getState().isOpen).toBe(true);
    instance.actions.close();
    expect(instance.getState().isOpen).toBe(false);
    expect(changes).toEqual([true, false]);
  });
});

describe('closing after an item runs, by press', () => {
  it('closes for an action or a radio, and stays for a checkbox', () => {
    for (const [key, isOpenAfter] of [
      ['refresh', false],
      ['date', false],
      ['hidden', true],
    ] as const) {
      const instance = options();
      instance.batch(() => instance.api.list.api.activate(key));
      expect(instance.getState().isOpen, key).toBe(isOpenAfter);
    }
  });

  it('follows `shouldCloseOnSelect` where it is set', () => {
    const keepsOpen = options({ shouldCloseOnSelect: false });
    keepsOpen.batch(() => keepsOpen.api.list.api.activate('refresh'));
    expect(keepsOpen.getState().isOpen).toBe(true);
    const closes = options({ shouldCloseOnSelect: true });
    closes.batch(() => closes.api.list.api.activate('hidden'));
    expect(closes.getState()).toMatchObject({
      isOpen: false,
      value: ['hidden'],
    });
  });

  it('reports the action, then closes, so a wait could keep it open', () => {
    const order: string[] = [];
    const instance = options({
      onOpenChange: (isOpen: boolean) => order.push(`open ${isOpen}`),
      onValueChange: (value: string[]) => order.push(`value ${value}`),
      onAction: (key: string) => order.push(`action ${key}`),
    });
    instance.batch(() => instance.api.list.api.activate('name'));
    expect(order).toEqual(['value name', 'action name', 'open false']);
  });
});
