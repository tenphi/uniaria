/**
 * `isExiting` in the public state of what opens a popover (#643): closed, but
 * still shown until the exit animation ends. Content that is rendered only
 * while it shows needs it.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import './combobox';
import './date-picker';
import './menu';
import './popover';
import './select';
import './tag-field';

const page = document.createElement('main');

beforeEach(() => {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes leave { to { opacity: 0; } }
    .is-animated [data-exiting] { animation: leave 60ms; }`;
  document.head.append(style);
  document.body.append(page);
  return () => style.remove();
});

afterEach(() => {
  page.remove();
  page.className = '';
  page.replaceChildren();
});

type Host = HTMLElement & {
  open(): void;
  close(): void;
  instance: {
    getState(): { readonly isOpen: boolean; readonly isExiting: boolean };
    subscribe(listener: () => void): () => void;
  };
};

const OPTIONS =
  '<div data-element="List"><div data-element="Option" data-key="a">Ann</div></div>';
const HOSTS = {
  popover: `<uni-popover><button data-uni-part="popover-trigger">Open</button><div data-uni="popover" aria-label="More">Hi</div></uni-popover>`,
  select: `<uni-select><div data-uni="select">
    <span data-element="Label">Name</span>
    <button data-element="Trigger"><span data-element="Value"></span></button>
    <div data-element="Popover">${OPTIONS}</div></div></uni-select>`,
  menu: `<uni-menu><button data-uni-part="menu-trigger">Actions</button>
    <div data-uni="menu"><div data-element="List"><div data-element="Item" data-key="a">Copy</div></div></div></uni-menu>`,
  combobox: `<uni-combobox><div data-uni="combobox">
    <label data-element="Label">Name</label><input data-element="Input" />
    <div data-element="Popover">${OPTIONS}</div></div></uni-combobox>`,
  'tag-field': `<uni-tag-field has-suggestions><div data-uni="tag-field">
    <label data-element="Label">Names</label>
    <div data-element="Wrapper"><input data-element="Input" /></div>
    <div data-element="Popover">${OPTIONS}</div></div></uni-tag-field>`,
  'date-picker': `<uni-date-picker today="2026-12-23"><div data-uni="date-picker">
    <span data-element="Label">Due</span>
    <div data-element="Wrapper"><span data-element="StartInput"><input data-element="Segment" data-key="0" /></span>
      <button data-element="Trigger">▾</button></div>
    <div data-element="Popover"><div data-element="Calendar">Days</div></div></div></uni-date-picker>`,
} as const;

describe.each(Object.entries(HOSTS))('%s', (_name, html) => {
  // Without an animation the exit ends at once, but it is one: as Popover's.
  it.each([
    ['with an exit animation', 'is-animated'],
    ['without one', ''],
  ])('%s', async (_case, className) => {
    page.className = className;
    page.innerHTML = html;
    const host = page.firstElementChild as Host;
    await new Promise((resolve) => setTimeout(resolve, 20));
    const seen: string[] = [];
    const read = () => {
      const { isOpen, isExiting } = host.instance.getState();
      expect(typeof isExiting).toBe('boolean');
      const now = isOpen ? 'open' : isExiting ? 'exiting' : 'closed';
      if (now !== seen.at(-1)) seen.push(now);
    };
    read();
    const stop = host.instance.subscribe(read);
    host.open();
    await expect.poll(() => seen.at(-1)).toBe('open');
    await new Promise((resolve) => setTimeout(resolve, 50));
    host.close();
    await expect.poll(() => seen.at(-1)).toBe('closed');
    expect(seen).toEqual(['closed', 'open', 'exiting', 'closed']);
    stop();
  });
});
