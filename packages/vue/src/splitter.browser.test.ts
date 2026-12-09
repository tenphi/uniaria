/**
 * Splitter in Vue where the conformance suite doesn't look: a focused
 * handle that a render disables. Vue's patch removes its `tabindex` before
 * it sets the render's other attributes. Chromium blurs it there, in the
 * middle of the patch; Firefox and WebKit keep focus on it, with no blur at
 * all, so once it is enabled again, `focus()` on it does nothing.
 */

import type { SplitterPanel } from '@uniaria/core/splitter';
import type { App, PropType } from 'vue';
import { createApp, defineComponent, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useSplitter } from './splitter';

const PANELS: readonly SplitterPanel[] = [{ key: 'files' }, { key: 'editor' }];

let app: App | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  app?.unmount();
  app = undefined;
  container?.remove();
  container = undefined;
});

interface SplitProps {
  readonly isDisabled?: boolean;
  readonly disabledHandleKeys?: readonly string[];
}

/** Takes its props from its parent, so a change renders it again. */
const Split = defineComponent({
  props: {
    isDisabled: { type: Boolean, default: undefined },
    disabledHandleKeys: {
      type: Array as PropType<readonly string[]>,
      default: undefined,
    },
  },
  setup(props) {
    const split = useSplitter(() => ({
      panels: PANELS,
      isDisabled: props.isDisabled,
      disabledHandleKeys: props.disabledHandleKeys,
    }));
    return () =>
      h('div', split.parts.root, [
        h('div', split.getItemProps('panel', 'files'), 'Files'),
        h('div', {
          ...split.getItemProps('handle', 'files'),
          'aria-label': 'Files',
        }),
        h('div', split.getItemProps('panel', 'editor'), 'Editor'),
      ]);
  },
});

const props = shallowRef<SplitProps>({});

async function render(next: SplitProps): Promise<void> {
  props.value = next;
  if (!app) {
    container = document.createElement('div');
    document.body.append(container);
    app = createApp({ render: () => h(Split, props.value) });
    app.mount(container);
  }
  await nextTick();
}

describe('Splitter in Vue', () => {
  it.each([
    ['the handle', { disabledHandleKeys: ['files'] }],
    ['the splitter', { isDisabled: true }],
  ] as const)(
    'a focused handle stops being focused when a render disables %s',
    async (_name, disabled) => {
      await render({});
      const handle = container!.querySelector<HTMLElement>(
        '[data-element="Handle"]',
      )!;
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
      await render(disabled);
      expect(handle.hasAttribute('tabindex')).toBe(false);
      expect(handle.hasAttribute('data-disabled')).toBe(true);
      expect(handle.hasAttribute('data-focused')).toBe(false);
      // Chromium blurred it; Firefox and WebKit didn't.
      const hasKeptFocus = document.activeElement === handle;

      // Enabled again, it shows the focus it kept at once, and focus it
      // gets again once focused.
      await render({});
      expect(handle.hasAttribute('data-focused')).toBe(hasKeptFocus);
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
    },
  );
});
