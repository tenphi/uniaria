/**
 * What a mounted component costs while the user is elsewhere: nothing. A
 * page-wide listener that changes an idle instance's state makes every key
 * press cost more with each component on the page: Button once followed the
 * input modality for a description it didn't have, and a thousand buttons
 * all ran again for each switch between the mouse and the keyboard.
 */

import { afterEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createBinder } from '../dom';
import { createInstance } from '../runtime';
import { definitions } from './definitions.fixture';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it.each(definitions)(
  'a key press or a press elsewhere changes nothing in an idle %s',
  async (_name, definition) => {
    // A root alone lacks parts some components warn about.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const elsewhere = document.createElement('button');
    elsewhere.textContent = 'Elsewhere';
    const root = document.createElement('div');
    document.body.append(elsewhere, root);

    const instance = createInstance(definition, { props: { items: [] } });
    const binder = createBinder(instance);
    if (definition.parts.includes('root')) binder.attach('root', root);
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });

    await userEvent.click(elsewhere);
    let changes = 0;
    stops.push(instance.subscribe(() => changes++));
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.click(elsewhere);
    await userEvent.keyboard('{ArrowDown}');
    expect(changes).toBe(0);
  },
);
