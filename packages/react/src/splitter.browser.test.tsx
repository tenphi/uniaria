/**
 * Splitter in React where the conformance suite doesn't look: a focused
 * handle that a render disables. React removes its `tabindex` in the
 * commit. Chromium blurs it there, and React sends no `focusout` for that
 * blur; Firefox and WebKit keep focus on it, with no blur at all, so once
 * it is enabled again, `focus()` on it does nothing.
 */

import type { SplitterPanel } from '@uniaria/core/splitter';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useSplitter } from './splitter';

const PANELS: readonly SplitterPanel[] = [{ key: 'files' }, { key: 'editor' }];

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
});

interface SplitProps {
  readonly isDisabled?: boolean;
  readonly disabledHandleKeys?: readonly string[];
}

function Split({ isDisabled, disabledHandleKeys }: SplitProps) {
  const split = useSplitter({
    panels: PANELS,
    isDisabled,
    disabledHandleKeys,
  });
  return (
    <div {...split.parts.root}>
      <div {...split.getItemProps('panel', 'files')}>Files</div>
      <div {...split.getItemProps('handle', 'files')} aria-label="Files" />
      <div {...split.getItemProps('panel', 'editor')}>Editor</div>
    </div>
  );
}

function render(props: SplitProps): void {
  if (!root) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  }
  flushSync(() => root!.render(<Split {...props} />));
}

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('Splitter in React', () => {
  it.each([
    ['the handle', { disabledHandleKeys: ['files'] }],
    ['the splitter', { isDisabled: true }],
  ] as const)(
    'a focused handle stops being focused when a render disables %s',
    async (_name, disabled) => {
      render({});
      const handle = container!.querySelector<HTMLElement>(
        '[data-element="Handle"]',
      )!;
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
      render(disabled);
      await nextFrame();
      expect(handle.hasAttribute('tabindex')).toBe(false);
      expect(handle.hasAttribute('data-disabled')).toBe(true);
      expect(handle.hasAttribute('data-focused')).toBe(false);
      // Chromium blurred it; Firefox and WebKit didn't.
      const hasKeptFocus = document.activeElement === handle;

      // Enabled again, it shows the focus it kept at once, and focus it
      // gets again once focused.
      render({});
      expect(handle.hasAttribute('data-focused')).toBe(hasKeptFocus);
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
    },
  );
});
