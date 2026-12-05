import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createListCollection } from '../collections';
import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { createRovingFocus } from './roving-focus';
import type { RovingFocusOptions } from './roving-focus';

interface Tool {
  key: string;
  isDisabled?: boolean;
}

/** A toolbar, as the custom components guide builds it. */
const defineToolbar = (
  extra: Pick<RovingFocusOptions, 'move' | 'fallback'> = {},
) =>
  defineBehavior({
    name: 'toolbar',
    parts: ['root'],
    itemParts: ['item'],
    props: {
      items: prop<readonly Tool[]>([]),
      orientation: prop<'horizontal' | 'vertical'>('horizontal'),
      isWrapping: prop(false),
      isFocusableWhenDisabled: prop(false),
      selected: bindable<string | null>(null),
    },
    setup(ctx) {
      const collection = ctx.memo(
        () => [ctx.props.items()] as const,
        (items) =>
          createListCollection(items, {
            getKey: (item) => item.key,
            getTextValue: (item) => item.key,
            isDisabled: (item) => item.isDisabled ?? false,
            getChildren: () => undefined,
          }),
      );
      const roving = createRovingFocus(ctx, {
        collection,
        element: (key) => ctx.itemElement('item', key) as HTMLElement | null,
        root: () => ctx.element('root') as Element | null,
        axis: ctx.props.orientation,
        isWrapping: ctx.props.isWrapping,
        initialKey: () => ctx.props.selected.get(),
        isFocusableWhenDisabled: ctx.props.isFocusableWhenDisabled,
        onMove: (key) => ctx.props.selected.set(key),
        ...extra,
      });
      return { roving };
    },
    expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
    connect: () => ({ root: { attrs: { role: 'toolbar' } } }),
    connectItem: ({ api }, _part, key) => api.roving.itemProps(key),
  });

const toolbar = defineToolbar();

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function render(
  props: Record<string, unknown>,
  tools: readonly Tool[] = [
    { key: 'bold' },
    { key: 'italic', isDisabled: true },
    { key: 'underline' },
    { key: 'strike' },
  ],
  dir = 'ltr',
  definition = toolbar,
) {
  let items = tools;
  const instance = createInstance(definition, {
    props: { items, ...props } as never,
  });
  const binder = createBinder(instance);
  const root = document.createElement('div');
  root.dir = dir;
  document.body.append(root);
  binder.attach('root', root);
  const buttons = new Map<string, HTMLButtonElement>();
  for (const tool of tools) {
    const button = document.createElement('button');
    button.textContent = tool.key;
    root.append(button);
    binder.attachItem('item', tool.key, button);
    buttons.set(tool.key, button);
    for (const type of ['focusin', 'focusout', 'keydown'] as const) {
      button.addEventListener(type, (event) => {
        const on = instance.connectItem('item', tool.key).on as Record<
          string,
          (event: Event) => void
        >;
        on[type]?.(event);
      });
    }
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const tabIndexes = () =>
    [...buttons.values()].map((button) => button.getAttribute('tabindex'));
  /** New items, as an adapter applies them. */
  const setItems = (next: readonly Tool[]) => {
    items = next;
    instance.setProps({ items, ...props } as never);
    instance.sync();
  };
  /** Removes an item's element, as an adapter does when its item goes. */
  const removeElement = (key: string) => {
    buttons.get(key)!.remove();
    binder.attachItem('item', key, null);
  };
  /** Removes an item: its element first, then the data, as React does. */
  const remove = (key: string) => {
    removeElement(key);
    setItems(items.filter((tool) => tool.key !== key));
  };
  return { instance, buttons, tabIndexes, setItems, removeElement, remove };
}

describe('createRovingFocus', () => {
  it('keeps one item in the Tab order and moves it with the arrows', async () => {
    const { buttons, tabIndexes } = render({});
    expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    buttons.get('bold')!.focus();
    // The disabled item is skipped.
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    await vi.waitFor(() =>
      expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']),
    );
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(buttons.get('strike'));
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(buttons.get('bold'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(buttons.get('bold'));
  });

  it('moves nothing for a key an IME composition owns', () => {
    const { buttons } = render({});
    buttons.get('bold')!.focus();
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    buttons.get('bold')!.dispatchEvent(event);
    expect(document.activeElement).toBe(buttons.get('bold'));
    expect(event.defaultPrevented).toBe(false);
  });

  it('scrolls the item it focuses just into view', async () => {
    const { buttons } = render({});
    const root = buttons.get('bold')!.parentElement!;
    Object.assign(root.style, {
      display: 'flex',
      width: '150px',
      overflowX: 'auto',
    });
    for (const button of buttons.values()) {
      button.style.flex = '0 0 100px';
    }
    buttons.get('bold')!.focus();
    // To `underline`, past the disabled item.
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    // Its end meets the scroller's; Chromium's own scroll would center it.
    const underline = buttons.get('underline')!.getBoundingClientRect();
    expect(Math.round(underline.right)).toBe(
      Math.round(root.getBoundingClientRect().right),
    );
  });

  it('wraps, follows right to left and reports moves', async () => {
    const onSelectedChange = vi.fn();
    const { buttons } = render(
      { isWrapping: true, onSelectedChange },
      undefined,
      'rtl',
    );
    buttons.get('bold')!.focus();
    // Right to left, Left moves forward.
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('strike'));
    expect(onSelectedChange.mock.calls.map(([key]) => key)).toEqual([
      'underline',
      'bold',
      'strike',
    ]);
  });

  it('enters at the initial key and takes the vertical arrows when vertical', async () => {
    const { buttons, tabIndexes } = render({
      orientation: 'vertical',
      defaultSelected: 'underline',
    });
    expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
    buttons.get('underline')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(buttons.get('strike'));
  });
});

describe('createRovingFocus: disabled items that take focus', () => {
  it('keeps disabled items in the arrow order, the tab stop on an enabled one', async () => {
    const { buttons, tabIndexes } = render({ isFocusableWhenDisabled: true }, [
      { key: 'bold', isDisabled: true },
      { key: 'italic' },
      { key: 'strike' },
    ]);
    expect(tabIndexes()).toEqual(['-1', '0', '-1']);
    buttons.get('italic')!.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(buttons.get('bold'));
    await vi.waitFor(() => expect(tabIndexes()).toEqual(['0', '-1', '-1']));
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(buttons.get('strike'));
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(buttons.get('bold'));
  });

  it('puts the tab stop on the first item when every one is disabled', () => {
    const { tabIndexes } = render({ isFocusableWhenDisabled: true }, [
      { key: 'bold', isDisabled: true },
      { key: 'italic', isDisabled: true },
    ]);
    expect(tabIndexes()).toEqual(['0', '-1']);
  });
});

describe('createRovingFocus: a custom move', () => {
  const keys = ['a', 'b', 'c', 'd'];
  /** Two columns: Up and Down move a row, other keys are left alone. */
  const grid = defineToolbar({
    move(key, event) {
      const index = keys.indexOf(key);
      if (event.key === 'ArrowDown') return keys[index + 2] ?? key;
      if (event.key === 'ArrowUp') return keys[index - 2] ?? key;
      if (event.key === 'End' && event.ctrlKey) return keys.at(-1);
      return null;
    },
  });

  it('moves focus where it says, and leaves other keys alone', async () => {
    const onKey = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    document.addEventListener('keydown', onKey);
    try {
      const { buttons } = render(
        {},
        [
          { key: 'a' },
          { key: 'b' },
          { key: 'c', isDisabled: true },
          { key: 'd' },
        ],
        'ltr',
        grid,
      );
      buttons.get('b')!.focus();
      await userEvent.keyboard('{ArrowDown}');
      expect(document.activeElement).toBe(buttons.get('d'));
      await userEvent.keyboard('{ArrowRight}');
      expect(document.activeElement).toBe(buttons.get('d'));
      expect(onKey.mock.results.at(-1)?.value).toBe(false);
      // Ctrl reaches it too.
      buttons.get('a')!.focus();
      await userEvent.keyboard('{Control>}{End}{/Control}');
      expect(document.activeElement).toBe(buttons.get('d'));
      // An item that can't take focus is ignored, and the key still taken.
      buttons.get('a')!.focus();
      await userEvent.keyboard('{ArrowDown}');
      expect(document.activeElement).toBe(buttons.get('a'));
      expect(onKey.mock.results.at(-1)?.value).toBe(true);
    } finally {
      document.removeEventListener('keydown', onKey);
    }
  });
});

describe('createRovingFocus: focus recovery', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('moves focus to the next item when the focused one goes', async () => {
    const { buttons, remove, tabIndexes } = render({});
    buttons.get('underline')!.focus();
    remove('underline');
    await settle();
    expect(document.activeElement).toBe(buttons.get('strike'));
    await vi.waitFor(() =>
      expect(tabIndexes()).toEqual(['-1', '-1', null, '0']),
    );
  });

  it('moves it to the previous enabled item when the last one goes', async () => {
    const { buttons, remove } = render({});
    buttons.get('strike')!.focus();
    remove('strike');
    await settle();
    // The disabled item is skipped.
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('recovers when the data changes before the element goes', async () => {
    const { buttons, setItems, removeElement } = render({});
    buttons.get('bold')!.focus();
    setItems([{ key: 'italic', isDisabled: true }, { key: 'underline' }]);
    removeElement('bold');
    removeElement('strike');
    await settle();
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('moves focus off an item that is disabled while it has it', async () => {
    const { buttons, setItems } = render({});
    buttons.get('underline')!.focus();
    setItems([
      { key: 'bold' },
      { key: 'italic', isDisabled: true },
      { key: 'underline', isDisabled: true },
      { key: 'strike' },
    ]);
    await settle();
    expect(document.activeElement).toBe(buttons.get('strike'));
  });

  it('leaves focus that went elsewhere meanwhile', async () => {
    const { buttons, remove } = render({});
    const outside = document.createElement('input');
    document.body.append(outside);
    buttons.get('underline')!.focus();
    remove('underline');
    outside.focus();
    await settle();
    expect(document.activeElement).toBe(outside);
  });

  it('keeps focus on a disabled item that can take it', async () => {
    const { buttons, setItems } = render({ isFocusableWhenDisabled: true });
    buttons.get('underline')!.focus();
    setItems([
      { key: 'bold' },
      { key: 'italic', isDisabled: true },
      { key: 'underline', isDisabled: true },
      { key: 'strike' },
    ]);
    await settle();
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('sends focus where `fallback` says', async () => {
    const add = document.createElement('button');
    const lost: unknown[] = [];
    const withFallback = defineToolbar({
      fallback: (each) => {
        lost.push({ key: each.key, index: each.index });
        return add;
      },
    });
    const { buttons, remove } = render({}, undefined, 'ltr', withFallback);
    document.body.append(add);
    buttons.get('underline')!.focus();
    remove('underline');
    await settle();
    expect(document.activeElement).toBe(add);
    expect(lost).toEqual([{ key: 'underline', index: 2 }]);
  });
});
