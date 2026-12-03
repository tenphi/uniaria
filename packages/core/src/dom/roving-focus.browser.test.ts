import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createListCollection } from '../collections';
import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { createRovingFocus } from './roving-focus';

interface Tool {
  key: string;
  isDisabled?: boolean;
}

/** A toolbar, as the custom components guide builds it. */
const toolbar = defineBehavior({
  name: 'toolbar',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    items: prop<readonly Tool[]>([]),
    orientation: prop<'horizontal' | 'vertical'>('horizontal'),
    isWrapping: prop(false),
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
      onMove: (key) => ctx.props.selected.set(key),
    });
    return { roving };
  },
  expose: ({ api }) => ({ focusedKey: api.roving.focusedKey() }),
  connect: () => ({ root: { attrs: { role: 'toolbar' } } }),
  connectItem: ({ api }, _part, key) => api.roving.itemProps(key),
});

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
) {
  const instance = createInstance(toolbar, {
    props: { items: tools, ...props } as never,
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
  return { instance, buttons, tabIndexes };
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
