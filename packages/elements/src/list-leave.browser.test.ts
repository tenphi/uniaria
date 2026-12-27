/**
 * A page removes the focused item of a list just as a person leaves it (#726):
 * focus goes where they sent it, and moves on to the next item only where the
 * item goes with focus still in it. React's test of the same name has more.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './listbox';
import './tabs';
import './tag-group';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

describe.each([
  ['listbox', 'Option', 'c'],
  ['tag-group', 'Tag', 'c'],
  ['tabs', 'Tab', 'a'],
])('uni-%s', (name, part, following) => {
  const show = async () => {
    document.body.innerHTML = `<button id="before">Before</button><uni-${name}><div data-uni="${name}"><div data-element="List" aria-label="L">${[
      'a',
      'b',
      'c',
    ]
      .map(
        (key) =>
          `<div data-element="${part}" data-key="${key}" id="${key}">${key}</div>`,
      )
      .join('')}</div></div></uni-${name}><button id="after">After</button>`;
    await settle();
    const list = document.querySelector(`uni-${name}`)!;
    const item = list.querySelector<HTMLElement>('[data-key="b"]')!;
    item.focus();
    await settle();
    expect(document.activeElement).toBe(item);
    return { list, item };
  };

  it.each(
    (name === 'tabs'
      ? ['blur', 'focusout']
      : ['blur', 'focusout', 'focuschange']
    ).flatMap((event) =>
      ['Tab', 'Shift+Tab', 'a click'].map((how) => [event, how] as const),
    ),
  )('removed on %s: %s goes on', async (event, how) => {
    const { list, item } = await show();
    list.addEventListener(event, () => item.remove(), {
      capture: true,
      once: true,
    });
    const to = how === 'Shift+Tab' ? 'before' : 'after';
    if (how === 'a click') await pointer.click(document.getElementById(to)!);
    else {
      if (how === 'Shift+Tab') await keyboard.down('Shift');
      await keyboard.press('Tab');
      if (how === 'Shift+Tab') await keyboard.up('Shift');
    }
    await settle();
    expect(item.isConnected).toBe(false);
    expect(document.activeElement?.id).toBe(to);
  });

  it('removed with focus in it: focus moves on', async () => {
    const { item } = await show();
    item.remove();
    await settle();
    expect(document.activeElement?.textContent).toBe(following);
  });
});
