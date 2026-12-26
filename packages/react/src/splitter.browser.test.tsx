/**
 * Splitter in React where the conformance suite doesn't look: a focused
 * handle that a render disables, and a key held while a controlled layout
 * lags behind. React removes a disabled handle's `tabindex` in the commit.
 * Chromium blurs it there, and React sends no `focusout` for that blur;
 * Firefox and WebKit keep focus on it, with no blur at all, so once it is
 * enabled again, `focus()` on it does nothing.
 */

import type { ValueStorage } from '@uniaria/core/preferences';
import type { SplitterLayout, SplitterPanel } from '@uniaria/core/splitter';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useSplitter } from './splitter';

const PANELS: readonly SplitterPanel[] = [{ key: 'files' }, { key: 'editor' }];

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
});

interface SplitProps {
  readonly isDisabled?: boolean;
  readonly disabledHandleKeys?: readonly string[];
  readonly layout?: SplitterLayout;
  readonly storage?: ValueStorage;
  readonly onLayoutChange?: (layout: SplitterLayout | undefined) => void;
  readonly onLayoutCommit?: (layout: SplitterLayout) => void;
}

function Split({ storage, ...props }: SplitProps) {
  const split = useSplitter({
    panels: PANELS,
    ...props,
    storageKey: storage ? 'ide' : undefined,
    storage,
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

describe('Splitter in React with a controlled layout that lags behind', () => {
  it('a key held and released before the layout catches up commits, and saves, what it reached, then the last layout it asked for', async () => {
    const texts = new Map<string, string>();
    const storage: ValueStorage = {
      get: (key) => texts.get(key) ?? null,
      set: (key, value) => {
        texts.set(key, value);
        return true;
      },
      remove: (key) => texts.delete(key),
    };
    const log: string[] = [];
    const entry = (name: string) => (layout: SplitterLayout | undefined) =>
      log.push(`${name} ${layout?.files}`);
    const given = {
      storage,
      onLayoutChange: entry('change'),
      onLayoutCommit: entry('commit'),
    };
    render({ ...given, layout: { files: 50, editor: 50 } });
    const handle = container!.querySelector<HTMLElement>(
      '[data-element="Handle"]',
    )!;
    handle.focus();
    await keyboard.down('ArrowRight');
    expect(log).toEqual(['change 51']);
    // The app passes back the first step while the key repeats.
    render({ ...given, layout: { files: 51, editor: 49 } });
    await keyboard.down('ArrowRight');
    await keyboard.down('ArrowRight');
    // Each repeat steps from the layout shown.
    expect(log).toEqual(['change 51', 'change 52', 'change 52']);
    expect(handle.getAttribute('aria-valuenow')).toBe('51');
    await keyboard.up('ArrowRight');
    const reached = ['change 51', 'change 52', 'change 52', 'commit 51'];
    expect(log).toEqual(reached);
    // An earlier step coming back commits nothing; the last one does.
    render({ ...given, layout: { files: 51, editor: 49 } });
    expect(log).toEqual(reached);
    render({ ...given, layout: { files: 52, editor: 48 } });
    expect(log).toEqual([...reached, 'commit 52']);
    expect(handle.getAttribute('aria-valuenow')).toBe('52');
    expect(JSON.parse(texts.get('ide')!)).toEqual({
      'files,editor': { files: 52, editor: 48 },
    });
  });
});
