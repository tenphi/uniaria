import { afterEach, expect, it } from 'vitest';

import { createOwnProperty } from './own-property';

afterEach(() => document.body.replaceChildren());

it('registers in each page an iframe loads, whose window stays the same', async () => {
  const frame = document.createElement('iframe');
  const load = (html: string) =>
    new Promise((resolve) => {
      frame.addEventListener('load', resolve, { once: true });
      frame.srcdoc = html;
      if (!frame.isConnected) document.body.append(frame);
    });
  const register = createOwnProperty({ name: '--own-test', syntax: '*' });
  const views = new Set<unknown>();
  for (const page of ['one', 'two']) {
    await load(`<title>${page}</title><p><b></b></p>`);
    const doc = frame.contentDocument!;
    expect(doc.title).toBe(page);
    views.add(doc.defaultView);
    const outer = doc.querySelector('p')!;
    for (let time = 0; time < 2; time++) {
      register(outer);
    }
    outer.style.setProperty('--own-test', '1');
    const read = (element: Element) =>
      frame
        .contentWindow!.getComputedStyle(element)
        .getPropertyValue('--own-test');
    expect(read(outer), page).toBe('1');
    expect(read(doc.querySelector('b')!), page).toBe('');
  }
  expect(views.size).toBe(1);
});
