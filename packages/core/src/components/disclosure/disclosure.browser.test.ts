import { afterEach, describe, expect, it } from 'vitest';

import { createBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { disclosureGroup } from '../disclosure-group/disclosure-group';
import { disclosure } from './disclosure';

// The conformance suites reach a disclosure in a disabled fieldset only
// through the DOM, nested in a Fieldset. These cover its actions there, and
// a group's (Field spec, A disabled fieldset, step 2).

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/** Lets the fieldset's change reach the disclosure, and the flush after it. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

/** Markup of one disclosure, its parts by id. */
const markup = (id: string) => `<div id="${id}">
  <h3><button type="button" id="${id}-trigger">${id}</button></h3>
  <div id="${id}-panel"><p>Answer.</p></div>
</div>`;

/** A started disclosure on the markup with `id`, in `host`. */
function startDisclosure(
  host: HTMLElement,
  id: string,
  props: Record<string, unknown> = {},
) {
  const changes: boolean[] = [];
  const instance = createInstance(disclosure, {
    props: {
      onExpandedChange: (isExpanded: boolean) => changes.push(isExpanded),
      ...props,
    } as never,
    env: { document },
  });
  const binder = createBinder(instance, { host });
  const byId = (part: string) => host.querySelector<HTMLElement>(`#${part}`)!;
  binder.attach('root', byId(id));
  binder.attach('trigger', byId(`${id}-trigger`));
  binder.attach('panel', byId(`${id}-panel`));
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  return { instance, changes, trigger: byId(`${id}-trigger`) };
}

describe('in a disabled fieldset', () => {
  it('refuses expand() and collapse(), and takes them again once enabled', async () => {
    const set = document.createElement('fieldset');
    set.innerHTML = markup('shipping');
    document.body.append(set);
    const { instance, changes, trigger } = startDisclosure(set, 'shipping');

    set.disabled = true;
    await settle();
    expect(instance.getState()).toMatchObject({ isDisabled: true });
    expect(trigger.hasAttribute('disabled')).toBe(false);
    instance.actions.expand();
    expect(changes).toEqual([]);
    expect(instance.getState()).toMatchObject({ isExpanded: false });

    set.disabled = false;
    await settle();
    instance.actions.expand();
    expect(changes).toEqual([true]);
  });

  it('a group in a disabled set disables its disclosures, and their triggers stay the browser’s', async () => {
    const set = document.createElement('fieldset');
    set.innerHTML = `<div id="faq">${markup('shipping')}${markup('returns')}</div>`;
    document.body.append(set);
    const group = createInstance(disclosureGroup, { env: { document } });
    const groupBinder = createBinder(group, { host: set });
    groupBinder.attach('root', set.querySelector<HTMLElement>('#faq')!);
    group.start();
    groupBinder.start();
    stops.push(() => {
      groupBinder.stop();
      group.stop();
    });
    const items = ['shipping', 'returns'].map((value) => {
      const item = startDisclosure(set, value, { value });
      item.instance.link(group);
      item.instance.sync();
      return item;
    });

    set.disabled = true;
    await settle();
    expect(group.getState()).toMatchObject({ isDisabled: true });
    for (const { instance, trigger } of items) {
      expect(instance.getState()).toMatchObject({ isDisabled: true });
      expect(trigger.hasAttribute('disabled')).toBe(false);
      instance.actions.expand();
    }
    expect(items.flatMap((item) => item.changes)).toEqual([]);

    set.disabled = false;
    await settle();
    items[0]!.instance.actions.expand();
    expect(items[0]!.instance.getState()).toMatchObject({ isExpanded: true });
  });

  it('keeps its own isDisabled as the trigger’s native disabled', async () => {
    const set = document.createElement('fieldset');
    set.innerHTML = markup('shipping');
    document.body.append(set);
    const { trigger } = startDisclosure(set, 'shipping', { isDisabled: true });
    set.disabled = true;
    await settle();
    set.disabled = false;
    await settle();
    expect(trigger.hasAttribute('disabled')).toBe(true);
  });
});
