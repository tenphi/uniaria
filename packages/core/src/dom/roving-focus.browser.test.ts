import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createListCollection } from '../collections';
import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { createHostBinder } from './host-binder';
import { createRovingFocus, PENDING_MS } from './roving-focus';
import type { RovingFocusOptions, RovingLayout } from './roving-focus';
import { mergePartProps } from './types';

interface Tool {
  key: string;
  textValue?: string;
  isDisabled?: boolean;
}

/** A toolbar, as the custom components guide builds it. */
const defineToolbar = (
  extra: Pick<
    RovingFocusOptions,
    'move' | 'fallback' | 'onMove' | 'root' | 'layout'
  > = {},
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
      allowsTypeahead: prop(false),
      allowsPageKeys: prop(false),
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
        allowsTypeahead: ctx.props.allowsTypeahead,
        allowsPageKeys: ctx.props.allowsPageKeys,
        onMove: (key) => ctx.props.selected.set(key),
        ...extra,
      });
      return { roving };
    },
    expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
    connect: ({ api }) => {
      const root = api.roving.rootProps();
      return { root: { ...root, attrs: { role: 'toolbar', ...root.attrs } } };
    },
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
  parent: ParentNode = document.body,
) {
  let items = tools;
  const instance = createInstance(definition, {
    props: { items, ...props } as never,
  });
  const binder = createBinder(instance);
  const root = document.createElement('div');
  root.dir = dir;
  parent.append(root);
  binder.attach('root', root);
  root.addEventListener('focusin', (event) => {
    const on = instance.connect().root?.on as
      Record<string, (event: Event) => void> | undefined;
    on?.focusin?.(event);
  });
  const buttons = new Map<string, HTMLButtonElement>();
  /** Renders an item's element, as an adapter does. */
  const add = (key: string) => {
    const button = document.createElement('button');
    button.textContent = key;
    root.append(button);
    binder.attachItem('item', key, button);
    buttons.set(key, button);
    for (const type of ['focusin', 'focusout', 'keydown'] as const) {
      button.addEventListener(type, (event) => {
        const on = instance.connectItem('item', key).on as Record<
          string,
          (event: Event) => void
        >;
        on[type]?.(event);
      });
    }
  };
  for (const tool of tools) add(tool.key);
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
  return {
    instance,
    root,
    buttons,
    tabIndexes,
    setItems,
    add,
    removeElement,
    remove,
  };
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

  it('without a root, follows the reading direction of the items', async () => {
    const rootless = defineToolbar({ root: undefined });
    const { buttons } = render({}, undefined, 'rtl', rootless);
    buttons.get('bold')!.focus();
    // The items are right to left, so Left moves forward.
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('bold'));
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

/** The toolbar in the short form: its item part and its items. */
const shortToolbar = defineBehavior({
  name: 'toolbar',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    items: prop<readonly Tool[]>([]),
    isWrapping: prop(false),
    allowsTypeahead: prop(false),
  },
  setup: (ctx) => ({
    roving: createRovingFocus(ctx, {
      part: 'item',
      items: ctx.props.items,
      isWrapping: ctx.props.isWrapping,
      allowsTypeahead: ctx.props.allowsTypeahead,
    }),
  }),
  connect: ({ api }) => ({
    root: mergePartProps(api.roving.rootProps(), {
      attrs: { role: 'toolbar' },
    }),
  }),
  connectItem: ({ api }, _part, key) => api.roving.itemProps(key),
});

describe('createRovingFocus: by part, over items', () => {
  const renderShort = (
    props: Record<string, unknown> = {},
    tools?: readonly Tool[],
    dir?: string,
  ) => render(props, tools, dir, shortToolbar as unknown as typeof toolbar);

  it('reads the items with the default accessors and finds them by part', async () => {
    const { buttons, tabIndexes } = renderShort();
    // `isDisabled` is read without an accessor.
    expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    buttons.get('bold')!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(buttons.get('strike'));
    await vi.waitFor(() =>
      expect(tabIndexes()).toEqual(['-1', '-1', '-1', '0']),
    );
  });

  it('takes the root part as its root: its direction, and focus on it', async () => {
    const { root, buttons } = renderShort(
      { isWrapping: true },
      undefined,
      'rtl',
    );
    expect(root.getAttribute('role')).toBe('toolbar');
    expect(root.getAttribute('tabindex')).toBe('-1');
    buttons.get('bold')!.focus();
    // Right to left, as the root reads, Left moves forward.
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(buttons.get('underline'));
    buttons.get('underline')!.blur();
    root.focus();
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('builds the collection again when the items change', async () => {
    const { buttons, tabIndexes, setItems, add } = renderShort();
    buttons.get('bold')!.focus();
    setItems([{ key: 'bold' }, { key: 'italic' }, { key: 'underline' }]);
    // Enabled now, so the arrow stops on it.
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('italic'));
    setItems([{ key: 'italic' }, { key: 'code' }]);
    add('code');
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(buttons.get('code'));
    await vi.waitFor(() => expect(tabIndexes()).toContain('0'));
  });

  it('matches typeahead against textValue', async () => {
    const { buttons } = renderShort({ allowsTypeahead: true }, [
      { key: 'b', textValue: 'Bold' },
      { key: 'i', textValue: 'Italic' },
    ]);
    buttons.get('b')!.focus();
    await userEvent.keyboard('i');
    expect(document.activeElement).toBe(buttons.get('i'));
  });

  it('takes exactly one of items or collection, and of part or element', () => {
    // Compiled, never run: the type is the check.
    const check = () =>
      defineBehavior({
        name: 'check',
        parts: ['root'],
        itemParts: ['item'],
        props: { items: prop<readonly Tool[]>([]) },
        setup: (ctx) => ({
          // @ts-expect-error: both items and a collection.
          both: createRovingFocus(ctx, {
            part: 'item',
            items: ctx.props.items,
            collection: () => createListCollection(ctx.props.items()),
          }),
          // @ts-expect-error: neither a part nor an element.
          neither: createRovingFocus(ctx, { items: ctx.props.items }),
          keyless: createRovingFocus(ctx, {
            part: 'item',
            // @ts-expect-error: items without a key.
            items: () => [{ id: 'a' }],
          }),
          custom: createRovingFocus(ctx, {
            items: ctx.props.items,
            element: (key) => ctx.itemElement('item', key) as HTMLElement,
          }),
        }),
        connect: () => ({ root: { attrs: {} } }),
        connectItem: () => ({ attrs: {} }),
      });
    expect(check).toBeTypeOf('function');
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

describe('createRovingFocus: Page keys', () => {
  const rows = Array.from({ length: 20 }, (_, index) => ({
    key: `row${index}`,
  }));
  /** A list of 20-pixel rows in a root 100 pixels tall. */
  const list = (props: Record<string, unknown>, isScrolling = true) => {
    const rendered = render({ orientation: 'vertical', ...props }, rows);
    const root = rendered.buttons.get('row0')!.parentElement!;
    root.style.cssText = isScrolling
      ? 'height: 100px; overflow: auto; padding: 0; border: 0'
      : 'padding: 0; border: 0';
    for (const button of rendered.buttons.values()) {
      button.style.cssText =
        'display: block; height: 20px; margin: 0; padding: 0; border: 0';
    }
    return rendered;
  };
  const focused = () => (document.activeElement as HTMLElement).textContent;

  it('moves by the visible height of the root', async () => {
    const { buttons } = list({ allowsPageKeys: true });
    buttons.get('row0')!.focus();
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe('row4');
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe('row8');
    await userEvent.keyboard('{PageUp}');
    expect(focused()).toBe('row4');
    await userEvent.keyboard('{PageUp}{PageUp}');
    expect(focused()).toBe('row0');
  });

  it('moves by the visible width across, right to left too', async () => {
    for (const dir of ['ltr', 'rtl']) {
      document.body.replaceChildren();
      const { root, buttons } = render(
        { orientation: 'horizontal', allowsPageKeys: true },
        rows,
        dir,
      );
      root.style.cssText =
        'display: flex; width: 100px; overflow: auto; padding: 0; border: 0';
      for (const button of buttons.values()) {
        button.style.cssText =
          'flex: 0 0 20px; min-width: 0; height: 20px; margin: 0; padding: 0; border: 0; overflow: hidden';
      }
      buttons.get('row0')!.focus();
      await userEvent.keyboard('{PageDown}');
      expect(focused(), dir).toBe('row4');
      await userEvent.keyboard('{PageDown}');
      expect(focused(), dir).toBe('row8');
      await userEvent.keyboard('{PageUp}');
      expect(focused(), dir).toBe('row4');
    }
  });

  it('skips disabled rows and stops at the last one', async () => {
    const { buttons, setItems } = list({ allowsPageKeys: true });
    setItems(
      rows.map((row) =>
        row.key === 'row4' ? { ...row, isDisabled: true } : row,
      ),
    );
    buttons.get('row0')!.focus();
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe('row5');
    for (let press = 0; press < 6; press++) {
      await userEvent.keyboard('{PageDown}');
    }
    expect(focused()).toBe('row19');
  });

  it('goes to the first or last row when the root doesn’t scroll', async () => {
    const { buttons } = list({ allowsPageKeys: true }, false);
    buttons.get('row3')!.focus();
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe('row19');
    await userEvent.keyboard('{PageUp}');
    expect(focused()).toBe('row0');
  });

  it('takes Page keys a move leaves alone, as a tree’s', async () => {
    const rendered = render(
      { orientation: 'vertical', allowsPageKeys: true },
      rows,
      'ltr',
      defineToolbar({ move: () => undefined }),
    );
    rendered.buttons.get('row2')!.focus();
    await userEvent.keyboard('{PageDown}');
    // The root doesn't scroll here, so the last row.
    expect(focused()).toBe('row19');
  });

  it('leaves Page keys alone unless asked', () => {
    const { buttons } = list({});
    const row = buttons.get('row0')!;
    row.focus();
    const event = new KeyboardEvent('keydown', {
      key: 'PageDown',
      bubbles: true,
      cancelable: true,
    });
    row.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(row);
  });
});

describe('createRovingFocus: a layout', () => {
  /** A hundred 20-pixel rows a virtualizer lays out, ten rendered. */
  const rows = Array.from({ length: 100 }, (_, index) => ({
    key: `row${index}`,
  }));
  const scrolled: string[] = [];
  const layout: RovingLayout = {
    span: (key) =>
      key.startsWith('row')
        ? { start: Number(key.slice(3)) * 20, size: 20 }
        : undefined,
    view: 100,
    content: 2000,
    scrollTo: (key) => scrolled.push(key),
  };
  const virtualized = defineToolbar({ layout: () => layout });
  const list = () => {
    scrolled.length = 0;
    const rendered = render(
      { orientation: 'vertical', allowsPageKeys: true },
      rows,
      'ltr',
      virtualized,
    );
    for (const key of rendered.buttons.keys()) {
      if (Number(key.slice(3)) >= 10) rendered.removeElement(key);
    }
    return rendered;
  };

  it('pages by the layout, to rows that aren’t rendered', async () => {
    const { instance, buttons, add } = list();
    buttons.get('row0')!.focus();
    await userEvent.keyboard('{PageDown}');
    expect(document.activeElement).toBe(buttons.get('row4'));
    // A rendered row scrolls by its position too.
    expect(scrolled).toEqual(['row4']);
    await userEvent.keyboard('{PageDown}{PageDown}');
    // Not rendered: the tab stop, scrolled to, focused once it attaches.
    expect(instance.api.roving.tabStop()).toBe('row12');
    expect(scrolled.at(-1)).toBe('row12');
    add('row12');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('row12')),
    );
  });

  it('moves focus to the next row of the old order when the focused one goes, rendered or not', async () => {
    const { instance, buttons, add, remove } = list();
    // Focused far from the rendered rows, as after scrolling away.
    add('row50');
    buttons.get('row50')!.focus();
    scrolled.length = 0;
    remove('row50');
    await new Promise((resolve) => setTimeout(resolve));
    // Not the rendered row9: row51, scrolled to and focused once it renders.
    expect(instance.api.roving.tabStop()).toBe('row51');
    expect(scrolled).toEqual(['row51']);
    add('row51');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('row51')),
    );
  });

  it('scrolls to a row End moves to before it renders', async () => {
    const { instance, buttons } = list();
    buttons.get('row0')!.focus();
    await userEvent.keyboard('{End}');
    expect(instance.api.roving.tabStop()).toBe('row99');
    expect(scrolled).toEqual(['row99']);
    expect(document.activeElement).toBe(buttons.get('row0'));
  });
});

describe('createRovingFocus: modifiers', () => {
  const tools = [
    { key: 'bold' },
    { key: 'italic' },
    { key: 'underline' },
    { key: 'strike' },
  ];
  /** A key event the browser acts on no further, so Alt+Left can't go back. */
  const keydown = (
    target: Element,
    key: string,
    modifiers: KeyboardEventInit = {},
  ) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...modifiers,
    });
    target.dispatchEvent(event);
    return event;
  };
  const platform = (name: string) =>
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(name);
  afterEach(() => vi.restoreAllMocks());

  it('moves with Shift and Ctrl, and tells onMove what they ask', () => {
    platform('Win32');
    const onMove = vi.fn();
    const { buttons } = render(
      { allowsTypeahead: true },
      tools,
      'ltr',
      defineToolbar({ onMove }),
    );
    buttons.get('bold')!.focus();
    expect(
      keydown(buttons.get('bold')!, 'ArrowRight', { shiftKey: true }),
    ).toHaveProperty('defaultPrevented', true);
    expect(document.activeElement).toBe(buttons.get('italic'));
    expect(onMove).toHaveBeenLastCalledWith('italic', expect.anything(), {
      isExtending: true,
      isFocusOnly: false,
    });
    keydown(buttons.get('italic')!, 'ArrowRight', { ctrlKey: true });
    expect(document.activeElement).toBe(buttons.get('underline'));
    expect(onMove).toHaveBeenLastCalledWith('underline', expect.anything(), {
      isExtending: false,
      isFocusOnly: true,
    });
    keydown(buttons.get('underline')!, 'Home', {
      ctrlKey: true,
      shiftKey: true,
      view: window,
    });
    expect(document.activeElement).toBe(buttons.get('bold'));
    expect(onMove).toHaveBeenLastCalledWith('bold', expect.anything(), {
      isExtending: true,
      isFocusOnly: false,
    });
    // A capital letter typed with Shift extends nothing.
    keydown(buttons.get('bold')!, 'S', { shiftKey: true });
    expect(document.activeElement).toBe(buttons.get('strike'));
    expect(onMove).toHaveBeenLastCalledWith('strike', expect.anything(), {
      isExtending: false,
      isFocusOnly: false,
    });
  });

  it('leaves the modifiers the page keeps alone', () => {
    platform('Win32');
    const { buttons } = render({}, tools);
    const bold = buttons.get('bold')!;
    bold.focus();
    // Alt with Right goes forward, and Meta is the Windows key.
    expect(keydown(bold, 'ArrowRight', { altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(
      keydown(bold, 'ArrowRight', { metaKey: true }).defaultPrevented,
    ).toBe(false);
    expect(document.activeElement).toBe(bold);
  });

  it('leaves the keys of a text field inside an item to it', async () => {
    const { buttons } = render({ allowsTypeahead: true }, tools);
    const input = document.createElement('input');
    buttons.get('italic')!.append(input);
    input.focus();
    await userEvent.keyboard('{ArrowRight}{Shift>}{ArrowLeft}{/Shift}s');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('s');
  });

  it('moves focus alone with Alt on a Mac, and leaves Command alone', () => {
    platform('MacIntel');
    const onMove = vi.fn();
    const { buttons } = render({}, tools, 'ltr', defineToolbar({ onMove }));
    const bold = buttons.get('bold')!;
    bold.focus();
    expect(
      keydown(bold, 'ArrowRight', { metaKey: true }).defaultPrevented,
    ).toBe(false);
    expect(
      keydown(bold, 'ArrowRight', { ctrlKey: true }).defaultPrevented,
    ).toBe(false);
    expect(document.activeElement).toBe(bold);
    keydown(bold, 'ArrowRight', { altKey: true });
    expect(document.activeElement).toBe(buttons.get('italic'));
    expect(onMove).toHaveBeenLastCalledWith('italic', expect.anything(), {
      isExtending: false,
      isFocusOnly: true,
    });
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

  it('prefers an enabled item when disabled ones can take focus', async () => {
    const { buttons, remove } = render({ isFocusableWhenDisabled: true });
    buttons.get('bold')!.focus();
    remove('bold');
    await settle();
    // Italic is next, but disabled.
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('moves the tab stop to a neighbour when the item focused last goes', async () => {
    const { instance, buttons, remove } = render({});
    const outside = document.createElement('input');
    document.body.append(outside);
    buttons.get('underline')!.focus();
    outside.focus();
    remove('underline');
    await settle();
    expect(instance.api.roving.tabStop()).toBe('strike');
    expect(buttons.get('strike')!.getAttribute('tabindex')).toBe('0');
    // The last item: the previous enabled one, past the disabled one.
    buttons.get('strike')!.focus();
    outside.focus();
    remove('strike');
    expect(instance.api.roving.tabStop()).toBe('bold');
    expect(document.activeElement).toBe(outside);
  });

  it('moves focus off an item disabled while it has it, in a shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const { buttons, setItems } = render({}, undefined, 'ltr', toolbar, shadow);
    buttons.get('underline')!.focus();
    setItems([
      { key: 'bold' },
      { key: 'italic', isDisabled: true },
      { key: 'underline', isDisabled: true },
      { key: 'strike' },
    ]);
    await settle();
    // The document's active element is the host there, never the item.
    expect(shadow.activeElement).toBe(buttons.get('strike'));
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

  it('moves the tab stop where `fallback` says when the item focused last goes', async () => {
    // The rule would take Underline, the previous enabled item.
    for (const [choice, expected] of [
      ['bold', 'bold'],
      // `null` forgets it: the first item takes the tab stop.
      [null, 'bold'],
      // `undefined` keeps the rule.
      [undefined, 'underline'],
    ] as const) {
      const chosen: { element?: HTMLElement | null } = {};
      const withFallback = defineToolbar({ fallback: () => chosen.element });
      const { instance, buttons, remove } = render(
        {},
        undefined,
        'ltr',
        withFallback,
      );
      const outside = document.createElement('input');
      document.body.append(outside);
      chosen.element =
        choice === null || choice === undefined ? choice : buttons.get(choice);
      buttons.get('strike')!.focus();
      outside.focus();
      remove('strike');
      await settle();
      expect(instance.api.roving.tabStop()).toBe(expected);
      expect(document.activeElement).toBe(outside);
      document.body.replaceChildren();
    }
  });
});

describe('createRovingFocus: an item that renders later', () => {
  /** Two items a page: Down from the second names the next page's first. */
  const pager = defineToolbar({
    move: (key, event) =>
      event.key === 'ArrowDown' ? ({ b: 'c', d: 'e' }[key] ?? key) : null,
  });
  const page = (...keys: string[]) => keys.map((key) => ({ key }));

  it('focuses the item a move names once it renders', async () => {
    const onSelectedChange = vi.fn();
    const { buttons, setItems, add, removeElement, tabIndexes } = render(
      { onSelectedChange },
      page('a', 'b'),
      'ltr',
      pager,
    );
    buttons.get('b')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    // `onMove` hears it, so the definition can turn the page.
    expect(onSelectedChange.mock.calls.at(-1)?.[0]).toBe('c');
    expect(document.activeElement).toBe(buttons.get('b'));
    // The next page renders, as a framework does after the change.
    removeElement('a');
    removeElement('b');
    setItems(page('c', 'd'));
    add('c');
    add('d');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('c')),
    );
    expect(tabIndexes().slice(2)).toEqual(['0', '-1']);
  });

  it('leaves focus that went elsewhere before the item rendered', async () => {
    const { buttons, setItems, add } = render({}, page('a', 'b'), 'ltr', pager);
    const outside = document.createElement('input');
    document.body.append(outside);
    buttons.get('b')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    outside.focus();
    setItems(page('a', 'b', 'c'));
    add('c');
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(outside);
  });

  it('leaves focus that went elsewhere in the same shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const { buttons, setItems, add } = render(
      {},
      page('a', 'b'),
      'ltr',
      pager,
      shadow,
    );
    const outside = document.createElement('input');
    shadow.append(outside);
    buttons.get('b')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    // The document's active element is the host before and after.
    outside.focus();
    setItems(page('a', 'b', 'c'));
    add('c');
    await new Promise((resolve) => setTimeout(resolve));
    expect(shadow.activeElement).toBe(outside);
  });

  it('focuses an item `focus()` names once its element attaches', async () => {
    const { instance, buttons, add, removeElement } = render(
      {},
      page('a', 'b', 'c'),
      'ltr',
    );
    // A virtualized row: an item with no element yet.
    removeElement('c');
    buttons.get('a')!.focus();
    instance.api.roving.focus('c');
    expect(instance.api.roving.tabStop()).toBe('c');
    expect(document.activeElement).toBe(buttons.get('a'));
    add('c');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('c')),
    );
  });

  it('waits for a disabled item `focus()` names to be enabled', async () => {
    const { instance, buttons, setItems } = render({}, [
      { key: 'a' },
      { key: 'b', isDisabled: true },
      { key: 'c' },
    ]);
    buttons.get('a')!.focus();
    instance.api.roving.focus('b');
    expect(document.activeElement).toBe(buttons.get('a'));
    setItems([{ key: 'a' }, { key: 'b' }, { key: 'c' }]);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('b')),
    );
  });

  it('gives up after a while, and the tab stop goes back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const { instance, buttons, add, removeElement } = render(
        {},
        page('a', 'b'),
        'ltr',
      );
      removeElement('b');
      buttons.get('a')!.focus();
      instance.api.roving.focus('b');
      expect(instance.api.roving.tabStop()).toBe('b');
      vi.advanceTimersByTime(PENDING_MS);
      expect(instance.api.roving.tabStop()).toBe('a');
      add('b');
      expect(document.activeElement).toBe(buttons.get('a'));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('createRovingFocus: typeahead', () => {
  it('moves focus to the item whose text starts with what was typed', async () => {
    const onSelectedChange = vi.fn();
    const { buttons } = render({ allowsTypeahead: true, onSelectedChange });
    buttons.get('bold')!.focus();
    await userEvent.keyboard('s');
    expect(document.activeElement).toBe(buttons.get('strike'));
    expect(onSelectedChange.mock.calls.at(-1)?.[0]).toBe('strike');
    // A typo keeps focus where it is; the disabled item is never found.
    await userEvent.keyboard('x');
    expect(document.activeElement).toBe(buttons.get('strike'));
  });

  it('reports a query in progress, and is off by default', async () => {
    const onKey = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    document.addEventListener('keydown', onKey);
    try {
      const typing = render({ allowsTypeahead: true });
      typing.buttons.get('bold')!.focus();
      await userEvent.keyboard('u');
      const last = onKey.mock.calls.at(-1)![0];
      expect(typing.instance.api.roving.isSearching(last.timeStamp)).toBe(true);
      expect(onKey.mock.results.at(-1)?.value).toBe(true);
      document.body.replaceChildren();
      const plain = render({});
      plain.buttons.get('bold')!.focus();
      await userEvent.keyboard('s');
      expect(document.activeElement).toBe(plain.buttons.get('bold'));
      expect(onKey.mock.results.at(-1)?.value).toBe(false);
    } finally {
      document.removeEventListener('keydown', onKey);
    }
  });
});

describe('createRovingFocus: the root', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('stays out of the Tab order unless no item can take focus', async () => {
    const { root, setItems } = render({});
    expect(root.getAttribute('tabindex')).toBe('-1');
    setItems([]);
    await vi.waitFor(() => expect(root.getAttribute('tabindex')).toBe('0'));
  });

  it('sends focus on itself to the tab stop', async () => {
    const { root, buttons } = render({ selected: 'underline' });
    root.focus();
    expect(document.activeElement).toBe(buttons.get('underline'));
  });

  it('sends focus on itself to the tab stop setTabStop names', async () => {
    const { instance, root, buttons, tabIndexes } = render({});
    instance.api.roving.setTabStop('strike');
    await vi.waitFor(() =>
      expect(tabIndexes()).toEqual(['-1', '-1', '-1', '0']),
    );
    expect(document.activeElement).toBe(document.body);
    root.focus();
    expect(document.activeElement).toBe(buttons.get('strike'));
  });

  it('sends focus it holds to the first item that arrives', async () => {
    const { root, buttons, setItems, add } = render({}, []);
    root.focus();
    expect(document.activeElement).toBe(root);
    setItems([{ key: 'bold' }, { key: 'italic' }]);
    add('bold');
    add('italic');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttons.get('bold')),
    );
    expect(root.getAttribute('tabindex')).toBe('-1');
  });

  it('leaves focus elsewhere when items arrive', async () => {
    const { buttons, setItems, add } = render({}, []);
    setItems([{ key: 'bold' }]);
    add('bold');
    await settle();
    await settle();
    expect(document.activeElement).not.toBe(buttons.get('bold'));
  });

  it('takes focus when the last item goes', async () => {
    const { root, buttons, remove } = render({}, [{ key: 'bold' }]);
    buttons.get('bold')!.focus();
    remove('bold');
    await settle();
    expect(document.activeElement).toBe(root);
    expect(root.getAttribute('tabindex')).toBe('0');
  });
});

/** Rows that hold buttons of their own, as a grid list or a file list. */
const fileList = defineBehavior({
  name: 'file-list',
  parts: ['root'],
  itemParts: ['row'],
  props: {
    items: prop<readonly string[]>([]),
    orientation: prop<'horizontal' | 'vertical'>('vertical'),
    hasItemControls: prop(true),
  },
  setup(ctx) {
    const collection = ctx.memo(
      () => [ctx.props.items()] as const,
      (items) =>
        createListCollection(items, {
          getKey: (item) => item,
          getTextValue: (item) => item,
          isDisabled: () => false,
          getChildren: () => undefined,
        }),
    );
    const roving = createRovingFocus(ctx, {
      collection,
      element: (key) => ctx.itemElement('row', key) as HTMLElement | null,
      root: () => ctx.element('root') as Element | null,
      axis: ctx.props.orientation,
      hasItemControls: ctx.props.hasItemControls,
    });
    return { roving };
  },
  expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
  connect: ({ api }) => ({ root: api.roving.rootProps() }),
  connectItem: ({ api }, _part, key) => api.roving.itemProps(key),
});

describe('createRovingFocus with controls inside items', () => {
  /** Three rows with Edit and Delete each, between two outside buttons. */
  function mountFiles(
    props: Record<string, unknown> = {},
    dir = 'ltr',
    parent: ParentNode = document.body,
  ) {
    const before = document.createElement('button');
    before.textContent = 'Before';
    const after = document.createElement('button');
    after.textContent = 'After';
    const root = document.createElement('div');
    root.dir = dir;
    const rowsByKey = new Map<string, HTMLElement>();
    for (const key of ['a', 'b', 'c']) {
      const row = document.createElement('div');
      row.dataset.key = key;
      row.innerHTML = `<span>${key}.pdf</span><button>Edit</button><button>Delete</button>`;
      root.append(row);
      rowsByKey.set(key, row);
    }
    // The host the binder delegates from, in the root node given.
    const host = document.createElement('div');
    host.append(before, root, after);
    parent.append(host);
    let items = ['a', 'b', 'c'];
    const instance = createInstance(fileList, {
      props: { items, ...props } as never,
    });
    const binder = createHostBinder(instance, host);
    binder.attach('root', root);
    for (const [key, row] of rowsByKey) binder.attachItem('row', key, row);
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });
    const row = (key: string) => rowsByKey.get(key)!;
    const control = (key: string, name: 'Edit' | 'Delete') =>
      [...row(key).querySelectorAll('button')].find(
        (button) => button.textContent === name,
      )!;
    /** Removes a row: its element first, then the data, as React does. */
    const remove = (key: string) => {
      row(key).remove();
      binder.attachItem('row', key, null);
      items = items.filter((each) => each !== key);
      instance.setProps({ items, ...props } as never);
      instance.sync();
    };
    return { before, after, root, row, control, remove, instance };
  }

  it('moves through a row’s buttons with Left and Right, and around it', async () => {
    const { before, row, control } = mountFiles();
    before.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(row('a'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(control('a', 'Edit'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(control('a', 'Delete'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(row('a'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(control('a', 'Delete'));
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(row('a'));
    // Down from a button moves to the next row.
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(row('b'));
  });

  it('swaps Left and Right right to left', async () => {
    const { row, control } = mountFiles({}, 'rtl');
    row('a').focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(control('a', 'Edit'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(row('a'));
  });

  it('leaves with Tab and Shift+Tab past the buttons, and keeps the tab stop', async () => {
    const { before, after, row, control } = mountFiles();
    row('a').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row('b'));
    await userEvent.tab();
    expect(document.activeElement).toBe(after);
    expect(row('b').getAttribute('tabindex')).toBe('0');
    expect(row('c').getAttribute('tabindex')).toBe('-1');
    // Shift+Tab reaches the last row's button first, and lands on the stop.
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(row('b'));
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(before);
    // From a button inside a row too.
    row('b').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(control('b', 'Edit'));
    await userEvent.tab();
    expect(document.activeElement).toBe(after);
  });

  it('keeps a clicked button focused, and makes its row the tab stop', async () => {
    const { row, control, instance } = mountFiles();
    await userEvent.click(control('c', 'Edit'));
    expect(document.activeElement).toBe(control('c', 'Edit'));
    expect(instance.getState()).toMatchObject({ focusedKey: 'c' });
    expect(row('c').getAttribute('tabindex')).toBe('0');
  });

  it('keeps focus given back to a button in the tab stop’s row', async () => {
    const { after, row, control } = mountFiles();
    row('b').focus();
    await userEvent.keyboard('{ArrowRight}');
    // A menu opened from the button closes and gives focus back.
    after.focus();
    control('b', 'Edit').focus();
    expect(document.activeElement).toBe(control('b', 'Edit'));
  });

  it('goes through an item’s buttons, then on to the next item, across', async () => {
    const { row, control } = mountFiles({ orientation: 'horizontal' });
    row('a').focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(row('b'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(row('a'));
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(control('a', 'Edit'));
    await userEvent.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(row('a'));
  });

  it('recovers focus from a button in a row that goes, in a shadow root too', async () => {
    for (const isInShadow of [false, true]) {
      document.body.replaceChildren();
      const host = document.createElement('div');
      document.body.append(host);
      const parent = isInShadow ? host.attachShadow({ mode: 'open' }) : host;
      const { row, control, remove } = mountFiles({}, 'ltr', parent);
      row('b').focus();
      await userEvent.keyboard('{ArrowRight}');
      expect(control('b', 'Edit').matches(':focus')).toBe(true);
      remove('b');
      await new Promise((resolve) => setTimeout(resolve));
      expect(row('c').matches(':focus'), String(isInShadow)).toBe(true);
    }
  });

  it('leaves its keys to a control that takes them', async () => {
    const { row, control } = mountFiles();
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.value = '50';
    row('a').append(slider);
    control('a', 'Edit').addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') event.preventDefault();
    });
    slider.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(slider);
    expect(Number(slider.value)).toBeGreaterThan(50);
    control('a', 'Edit').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(control('a', 'Edit'));
  });

  it('leaves the buttons to Tab and the arrows to the rows without the option', async () => {
    const { row, control } = mountFiles({ hasItemControls: false });
    row('a').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(row('a'));
    await userEvent.tab();
    expect(document.activeElement).toBe(control('a', 'Edit'));
  });
});
