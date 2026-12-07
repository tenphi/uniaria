/**
 * Menu's press, drag and release in React, whose own events reach the
 * parts, where the custom element's are delegated from its root (core's
 * `menu.browser.test.ts`).
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useMenu } from './menu';

const ITEMS = [
  { key: 'docs', textValue: 'Docs', href: '#docs' },
  { key: 'help', textValue: 'Help' },
];

let root: Root | undefined;
let container: HTMLElement | undefined;

function render(node: ReactNode): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
  history.replaceState(null, '', location.pathname + location.search);
});

function Menu(props: { readonly onAction: (key: string) => void }) {
  const ui = useMenu({ items: ITEMS, onAction: props.onAction });
  return (
    <>
      <style>{`
        .trigger { position: fixed; left: 20px; top: 20px; width: 120px; height: 30px; margin: 0 }
        .popup { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
        .popup a, .popup div { display: block; height: 24px }
      `}</style>
      <button className="trigger" {...ui.parts.trigger}>
        Open
      </button>
      <div className="popup" {...ui.parts.root}>
        <div {...ui.parts.list}>
          <a {...ui.getItemProps('item', 'docs')}>Docs</a>
          <div {...ui.getItemProps('item', 'help')}>Help</div>
        </div>
      </div>
    </>
  );
}

describe('Menu, press, drag and release', () => {
  it('opens a link it ends on, once (#321)', async () => {
    const actions: string[] = [];
    const element = render(<Menu onAction={(key) => actions.push(key)} />);
    const popup = element.querySelector<HTMLElement>('.popup')!;
    const link = element.querySelector<HTMLElement>('a')!;
    const hashChanges: string[] = [];
    const onHashChange = () => hashChanges.push(location.hash);
    window.addEventListener('hashchange', onHashChange);
    let linkClicks = 0;
    const onClick = (event: MouseEvent) => {
      if (event.target === link) linkClicks += 1;
    };
    document.addEventListener('click', onClick, true);
    try {
      await pointer.down(element.querySelector('.trigger')!);
      await expect.poll(() => popup.matches(':popover-open')).toBe(true);
      expect(link.getAttribute('href')).toBe('#docs');
      await pointer.move(link);
      await pointer.up();
      await expect.poll(() => location.hash).toBe('#docs');
      await expect.poll(() => popup.matches(':popover-open')).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 100));
    } finally {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onClick, true);
    }
    expect(hashChanges).toEqual(['#docs']);
    expect(linkClicks).toBe(1);
    expect(actions).toEqual([]);
  });
});
