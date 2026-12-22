import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createHostBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { menu } from './menu';

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
};
let isHeld = false;

const ITEMS = [
  { key: 'docs', textValue: 'Docs', href: '#docs' },
  { key: 'blog', textValue: 'Blog', href: '#blog' },
  { key: 'help', textValue: 'Help' },
];

const MARKUP = `<style>
  #trigger { position: fixed; left: 20px; top: 20px; width: 120px; height: 30px; margin: 0 }
  #popup { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
  #popup a, #popup div { display: block; height: 24px }
</style>
<button id="trigger">Open</button>
<div id="popup">
  <div id="list">
    <a data-key="docs">Docs</a>
    <a data-key="blog">Blog</a>
    <div data-key="help">Help</div>
  </div>
</div>`;

const stops: (() => void)[] = [];

afterEach(async () => {
  if (isHeld) await mouse.uniPointerUp('left');
  isHeld = false;
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  history.replaceState(null, '', location.pathname + location.search);
});

/** An item's element, by its key: UniAria gives items their ids. */
const item = (key: string) =>
  document.querySelector<HTMLElement>(`[data-key="${key}"]`)!;

/**
 * A started menu of two links and an action, its listeners delegated from
 * a host as the custom element does. React and Vue bind them through their
 * own events (their adapters' tests).
 */
function start() {
  const host = document.createElement('uni-menu');
  host.innerHTML = MARKUP;
  document.body.append(host);
  const actions: string[] = [];
  const opens: boolean[] = [];
  const instance = createInstance(menu, {
    props: {
      items: ITEMS,
      onAction: (key: string) => actions.push(key),
      onOpenChange: (isOpen: boolean) => opens.push(isOpen),
    } as never,
    env: { document },
  });
  const binder = createHostBinder(instance, host);
  const byId = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
  binder.attach('trigger', byId('trigger'));
  binder.attach('root', byId('popup'));
  binder.attach('list', byId('list'));
  for (const { key } of ITEMS) binder.attachItem('item', key, item(key));
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  return { host, byId, actions, opens };
}

describe('Menu, press, drag and release', () => {
  it('opens a link that press, drag and release from the trigger ends on, once (#321)', async () => {
    const { byId, actions, opens } = start();
    const hashChanges: string[] = [];
    const onHashChange = () => hashChanges.push(location.hash);
    window.addEventListener('hashchange', onHashChange);
    stops.push(() => window.removeEventListener('hashchange', onHashChange));
    const clicks: EventTarget[] = [];
    const onClick = (event: MouseEvent) => {
      if (event.target) clicks.push(event.target);
    };
    document.addEventListener('click', onClick, true);
    stops.push(() => document.removeEventListener('click', onClick, true));

    await mouse.uniPointerDown('#trigger', 'left');
    isHeld = true;
    await expect.poll(() => byId('popup').matches(':popover-open')).toBe(true);
    expect(item('docs').getAttribute('href')).toBe('#docs');
    await mouse.uniPointerMove('[data-key="docs"]', 'center');
    await mouse.uniPointerUp('left');
    isHeld = false;

    await expect.poll(() => location.hash).toBe('#docs');
    await expect.poll(() => byId('popup').matches(':popover-open')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(hashChanges).toEqual(['#docs']);
    // The link's own click, and none from the browser on it.
    expect(clicks.filter((target) => target === item('docs'))).toHaveLength(1);
    expect(actions).toEqual([]);
    expect(opens).toEqual([true, false]);
  });

  it("lets the link's click handler keep it from opening, as a client router does", async () => {
    const { byId, actions } = start();
    const prevented: string[] = [];
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a');
      if (!link) return;
      prevented.push(link.dataset.key!);
      event.preventDefault();
    };
    document.addEventListener('click', onClick);
    stops.push(() => document.removeEventListener('click', onClick));

    await mouse.uniPointerDown('#trigger', 'left');
    isHeld = true;
    await expect.poll(() => byId('popup').matches(':popover-open')).toBe(true);
    await mouse.uniPointerMove('[data-key="blog"]', 'center');
    await mouse.uniPointerUp('left');
    isHeld = false;

    await expect.poll(() => byId('popup').matches(':popover-open')).toBe(false);
    expect(prevented).toEqual(['blog']);
    expect(location.hash).toBe('');
    expect(actions).toEqual([]);
  });

  it('still runs an action item that a drag ends on', async () => {
    const { byId, actions } = start();
    await mouse.uniPointerDown('#trigger', 'left');
    isHeld = true;
    await expect.poll(() => byId('popup').matches(':popover-open')).toBe(true);
    await mouse.uniPointerMove('[data-key="help"]', 'center');
    await mouse.uniPointerUp('left');
    isHeld = false;
    await expect.poll(() => actions).toEqual(['help']);
    expect(location.hash).toBe('');
  });
});
