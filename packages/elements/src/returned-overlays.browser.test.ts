/**
 * Custom-element overlays whose host is moved, or was out of the page (#622):
 * what the person does next works as if nothing had moved.
 */

import { announce } from '@uniaria/core/dom';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './dialog';
import './menu';
import './popover';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { open(): void; close(): void; isOpen: boolean };

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const host = (id: string) => $<Host>(`${id}-host`);
const isShown = (id: string) => $(id).matches(':popover-open, :modal');
const active = () => document.activeElement?.id || 'body';
/** Two frames settle what a move or a close starts. */
const settle = async () => {
  for (let frame = 0; frame < 4; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};

const PANEL = 'non-modal dismissable="false"';
interface Overlay {
  readonly attributes?: string;
  readonly content?: string;
  /** Side by side, so a press reaches each. */
  readonly left?: number;
  readonly hasTrigger?: boolean;
}
function overlay(
  kind: 'dialog' | 'popover',
  id: string,
  { attributes = '', content = '', left = 20, hasTrigger }: Overlay = {},
) {
  const tag = kind === 'dialog' ? 'dialog' : 'div';
  return `<uni-${kind} id="${id}-host" ${attributes}>
    ${hasTrigger ? `<button data-uni-part="${kind}-trigger" id="${id}-trigger">${id}</button>` : ''}
    ${kind === 'popover' ? `<span data-uni-part="popover-anchor" style="position: fixed; top: 60px; left: ${left}px; width: 10px; height: 10px"></span>` : ''}
    <${tag} data-uni="${kind}" id="${id}" aria-label="${id}" style="width: 160px; padding: 0; margin: 0">
      <input id="${id}-1" aria-label="1" style="width: 60px" /><input id="${id}-2" aria-label="2" style="width: 60px" />${content}
    </${tag}></uni-${kind}>`;
}
const rows = (...each: string[]) =>
  `<ul id="list">${each.map((row, at) => `<li id="row${at}">${row}</li>`).join('')}</ul>`;
const moveRow = async (id = 'row0') => {
  $('list').append($(id));
  await settle();
};
async function open(id: string) {
  host(id).open();
  await expect.poll(() => isShown(id)).toBe(true);
  await settle();
}

describe('a non-modal popover over a modal one', () => {
  it.each(['click', 'Tab'])(
    'takes the keys in each of its fields after both moved (%s)',
    async (how) => {
      document.body.innerHTML = rows(
        overlay('popover', 'A', { attributes: 'dismissable="false"' }) +
          overlay('popover', 'B', { attributes: PANEL, left: 300 }),
        'b',
      );
      await open('A');
      await open('B');
      $('B-1').focus();
      await moveRow();
      expect([isShown('A'), isShown('B'), active()]).toEqual([
        true,
        true,
        'B-1',
      ]);
      if (how === 'click') await pointer.click($('B-2'));
      else await keyboard.press('Tab');
      await expect.poll(active).toBe('B-2');
      await keyboard.press('x');
      expect($<HTMLInputElement>('B-2').value).toBe('x');
      expect($<HTMLInputElement>('B-1').value).toBe('');
    },
  );
});

it.each(['dialog', 'popover'] as const)(
  'a %s that closes over a moved modal popover gives focus back to its field',
  async (kind) => {
    document.body.innerHTML =
      rows(overlay('popover', 'A'), 'b') +
      // A trigger behind A, though the app opens it by code.
      overlay(kind, 'C', { hasTrigger: true, left: 300 });
    await open('A');
    $('A-2').focus();
    await keyboard.press('x');
    await open('C');
    await moveRow();
    expect([isShown('A'), isShown('C')]).toEqual([false, true]);
    await keyboard.press('Escape');
    await expect.poll(() => isShown('A')).toBe(true);
    await expect.poll(active).toBe('A-2');
    await keyboard.press('y');
    expect($<HTMLInputElement>('A-2').value).toBe('xy');
  },
);

it.each(['dialog', 'popover'] as const)(
  'a moved %s with a closed menu inside keeps the focus of its root',
  async (kind) => {
    document.body.innerHTML = rows(
      overlay(kind, 'A', {
        content: `<uni-menu><button data-uni-part="menu-trigger">M</button>
          <div data-uni="menu"><div data-element="List"><div data-element="Item" data-key="a">a</div></div></div></uni-menu>`,
      }),
      'b',
    );
    await open('A');
    expect(active()).toBe('A');
    // Out and back: the menu stops before the outer one starts again.
    const row = $('row0');
    row.remove();
    $('list').append(row);
    await settle();
    expect([isShown('A'), active()]).toEqual([true, 'A']);
    await keyboard.press('Escape');
    await expect.poll(() => host('A').isOpen).toBe(false);
  },
);

it.each(['dialog', 'popover'] as const)(
  'a %s closed and opened anew while out of the page is a new one',
  async (kind) => {
    document.body.innerHTML = `<button id="one">1</button><button id="two">2</button>${rows(overlay(kind, 'A'))}
      ${overlay('popover', 'C', { attributes: PANEL, left: 300 })}`;
    $('one').focus();
    await open('A');
    $('A-2').focus();
    const row = $('row0');
    const own = host('A');
    row.remove();
    await settle();
    own.close();
    await open('C');
    $('two').focus();
    own.open();
    $('list').append(row);
    await settle();
    // Opened last, so it is over C, with focus in its first place.
    expect([isShown('A'), active()]).toEqual([true, 'A']);
    host('C').close();
    await expect.poll(() => isShown('C')).toBe(false);
    own.close();
    await expect.poll(() => isShown('A')).toBe(false);
    await expect.poll(active).toBe('two');
  },
);

it('an announcement goes to the dialog on top, not to a moved one under it', async () => {
  document.body.innerHTML =
    rows(overlay('dialog', 'A'), 'b') + overlay('dialog', 'C');
  await open('A');
  await open('C');
  announce('one');
  const region = () =>
    document.querySelector<HTMLElement>('[data-uni-live-announcer]');
  await expect.poll(() => region()?.closest('dialog')?.id).toBe('C');
  await moveRow();
  announce('two');
  await settle();
  expect([isShown('A'), isShown('C')]).toEqual([false, true]);
  expect(region()!.closest('dialog')?.id).toBe('C');
  expect(region()!.checkVisibility()).toBe(true);
});

it('a popover in what was a popover before is shown again as it moves', async () => {
  document.body.innerHTML = overlay('popover', 'A', {
    attributes: PANEL,
    content: overlay('popover', 'B', { attributes: PANEL, left: 300 }),
  });
  await open('A');
  const panel = $('A');
  panel.removeAttribute('data-uni');
  await settle();
  panel.removeAttribute('popover');
  await settle();
  expect(panel.checkVisibility()).toBe(true);
  await open('B');
  panel.append(host('B'));
  await settle();
  expect([host('B').isOpen, isShown('B')]).toEqual([true, true]);
});

it('a native invoker closes a popover whose host was moved', async () => {
  document.body.innerHTML = `<button id="invoker" popovertarget="A">Open</button>${rows(
    `<uni-popover id="A-host" non-modal><div data-uni="popover" id="A" aria-label="A"><input id="A-1" aria-label="1" /></div></uni-popover>`,
    'b',
  )}`;
  await settle();
  await pointer.click($('invoker'));
  await expect.poll(() => isShown('A')).toBe(true);
  await moveRow();
  expect(isShown('A')).toBe(true);
  const changes: unknown[] = [];
  host('A').addEventListener('openchange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  await pointer.click($('invoker'));
  await settle();
  expect([host('A').isOpen, changes]).toEqual([false, [false]]);
});

it('a dialog moved without its host is not drawn while it waits', async () => {
  document.body.innerHTML = overlay('dialog', 'A') + overlay('dialog', 'C');
  const place = document.createElement('section');
  host('A').append(place);
  await open('A');
  await open('C');
  place.append($('A'));
  await settle();
  expect([host('A').isOpen, $('A').checkVisibility()]).toEqual([true, false]);
  await keyboard.press('Escape');
  await expect.poll(() => isShown('A')).toBe(true);
  expect(isShown('C')).toBe(false);
});
