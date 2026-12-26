/**
 * Overlays that open again while they still play their exit animation: open
 * is open, so focus goes inside as on any opening.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, expect, it } from 'vitest';

import './command-palette';
import './date-picker';
import './dialog';
import './menu';
import './popover';
import './select';

// Far longer than a test, which ends it itself where it must end: a busy
// machine never misses it (#644).
const EXIT = `
  @keyframes leave { to { opacity: 0; } }
  #popup[data-exiting] { animation: leave 600s; }`;

beforeEach(() => {
  const style = document.createElement('style');
  style.textContent = EXIT;
  document.head.append(style);
  return () => style.remove();
});

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { open(): void; isOpen: boolean };

const DAYS = [0, 1, 2, 3, 4, 5]
  .map(
    (week) =>
      `<tr data-element="Week" data-key="${week}">${[0, 1, 2, 3, 4, 5, 6]
        .map((at) => {
          const key = week * 7 + at;
          return `<td data-element="Day" data-key="${key}"><span data-element="DayNumber" data-key="${key}"></span></td>`;
        })
        .join('')}</tr>`,
  )
  .join('');

const PAGES = {
  select: `
    <uni-select id="host"><div data-uni="select">
      <span data-element="Label">Region</span>
      <button data-element="Trigger" id="trigger"><span data-element="Value"></span></button>
      <div data-element="Popover" id="popup"><div data-element="List">
        <div data-element="Option" data-key="a">Frankfurt</div>
        <div data-element="Option" data-key="b">Virginia</div>
      </div></div>
    </div></uni-select>`,
  menu: `
    <uni-menu id="host">
      <button data-uni-part="menu-trigger" id="trigger">Actions</button>
      <div data-uni="menu" id="popup"><div data-element="List">
        <div data-element="Item" data-key="a">Rename</div>
        <div data-element="Item" data-key="b">Delete</div>
      </div></div>
    </uni-menu>`,
  popover: `
    <uni-popover id="host">
      <button data-uni-part="popover-trigger" id="trigger">Open</button>
      <div data-uni="popover" id="popup" aria-label="More"><button>In</button></div>
    </uni-popover>`,
  dialog: `
    <uni-dialog id="host">
      <button data-uni-part="dialog-trigger" id="trigger">Open</button>
      <dialog data-uni="dialog" id="popup" aria-label="More"><button>In</button></dialog>
    </uni-dialog>`,
  'command-palette': `
    <uni-command-palette id="host">
      <button data-uni-part="command-palette-trigger" id="trigger">Search</button>
      <dialog data-uni="command-palette" id="popup">
        <h2 data-element="Title">Commands</h2>
        <input data-element="Input" aria-label="Search" />
        <div data-element="List" aria-label="Commands">
          <div data-element="Item" data-key="a">New file</div>
        </div>
      </dialog>
    </uni-command-palette>`,
  'date-picker': `
    <uni-date-picker locale="en-US" today="2026-12-23" id="host">
      <div data-uni="date-picker">
        <span data-element="Label">Due date</span>
        <div data-element="Wrapper">
          <span data-element="StartInput">
            <input data-element="Segment" data-key="0">
            <input data-element="Segment" data-key="1">
            <input data-element="Segment" data-key="2">
          </span>
          <button data-element="Trigger" id="trigger">▾</button>
        </div>
        <div data-element="Popover" id="popup"><div data-element="Calendar">
          <h2 data-element="Heading"></h2>
          <table data-element="Grid" data-key="0"><tbody>${DAYS}</tbody></table>
        </div></div>
      </div>
    </uni-date-picker>`,
} as const;

const find = <T extends HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** The exit animations that run on an overlay now. */
const exits = (popup: HTMLElement) =>
  popup
    .getAnimations()
    .filter(
      (animation) => (animation as CSSAnimation).animationName === 'leave',
    );
/** Ends the exit of the overlay that closes, once it runs. */
const endExit = async () => {
  await expect.poll(() => exits(find('popup')).length).toBe(1);
  exits(find('popup'))[0]!.finish();
};

for (const [name, html] of Object.entries(PAGES)) {
  it(`a ${name} opened again while it closes takes focus`, async () => {
    document.body.innerHTML = html;
    const host = find<Host>('host');
    const popup = find('popup');
    const isInside = () => popup.contains(document.activeElement);
    find('trigger').focus();
    host.open();
    await expect.poll(isInside).toBe(true);
    await keyboard.press('Escape');
    await expect.poll(() => host.isOpen).toBe(false);
    expect(popup.hasAttribute('data-exiting')).toBe(true);
    const cutShort = exits(popup);
    expect(cutShort).toHaveLength(1);
    host.open();
    await expect.poll(isInside).toBe(true);
    // Also once the exit it cut short has ended.
    // Not awaited: in WebKit the promise of one that was cancelled before may
    // never settle.
    cutShort[0]!.finish();
    await pause(50);
    expect(host.isOpen).toBe(true);
    expect(isInside()).toBe(true);
    // Closed for good, focus goes back.
    await keyboard.press('Escape');
    await endExit();
    await expect.poll(() => document.activeElement?.id).toBe('trigger');
  });
}

it.each(['select', 'menu'] as const)(
  'the arrow keys go on in a %s opened again with one while it closes',
  async (name) => {
    document.body.innerHTML = PAGES[name];
    const key = () => document.activeElement?.getAttribute('data-key');
    find('trigger').focus();
    await keyboard.press('ArrowDown');
    await expect.poll(key).toBe('a');
    await keyboard.press('Escape');
    // At once for a select, a task later for a menu.
    await expect.poll(() => document.activeElement?.id).toBe('trigger');
    expect(find('popup').hasAttribute('data-exiting')).toBe(true);
    await keyboard.press('ArrowDown');
    await expect.poll(key).toBe('a');
    await keyboard.press('ArrowDown');
    expect(key()).toBe('b');
  },
);

it('a popover two buttons share goes back to the one that opened it again', async ({
  skip,
}) => {
  const setUp = async () => {
    document.body.innerHTML = `
      <button id="a">A</button><button id="b">B</button><button id="c">C</button>
      <uni-popover id="host" non-modal>
        <div data-uni="popover" id="popup" aria-label="More"><button id="in">In</button></div>
      </uni-popover>`;
    const host = find<Host>('host');
    for (const id of ['a', 'b']) {
      find(id).addEventListener('click', () => host.open());
    }
    const isInside = () => find('popup').contains(document.activeElement);
    await pointer.click(find('a'));
    await expect.poll(isInside).toBe(true);
    // The press closes it, and the click opens it again.
    await pointer.click(find('b'));
    await expect.poll(() => host.isOpen).toBe(true);
    await expect.poll(isInside).toBe(true);
    await pause(100);
  };
  // WebKit focuses no button on a click, so there is none to go back to.
  document.body.innerHTML = '<button id="a">A</button>';
  await pointer.click(find('a'));
  if (document.activeElement !== find('a')) skip();
  await setUp();
  await keyboard.press('Escape');
  await endExit();
  await expect.poll(() => document.activeElement?.id).toBe('b');
  await setUp();
  find('in').focus();
  await keyboard.tab();
  await endExit();
  await expect.poll(() => document.activeElement?.id).toBe('c');
  await setUp();
  find('in').focus();
  await keyboard.tab({ isBackward: true });
  await endExit();
  await expect.poll(() => document.activeElement?.id).toBe('b');
});
