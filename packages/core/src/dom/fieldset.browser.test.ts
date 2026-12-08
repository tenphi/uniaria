import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import { createFieldsetDisabled } from './fieldset';
import { partElement } from './types';

function probe() {
  const definition = defineBehavior({
    name: 'probe',
    parts: ['root'],
    props: {},
    setup(ctx) {
      const isDisabled = createFieldsetDisabled(ctx, () =>
        partElement(ctx, 'root'),
      );
      return { isDisabled };
    },
    expose: ({ api }) => ({ isDisabled: api.isDisabled() }),
    connect: () => ({ root: { attrs: {} } }),
  });
  return createInstance(definition);
}

const containers: HTMLElement[] = [];

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  containers.push(container);
  return container;
}

afterEach(() => {
  for (const container of containers.splice(0)) container.remove();
});

/** Lets a mutation observer's callback and the flush after it run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function started(container: HTMLElement) {
  const instance = probe();
  instance.attach('root', container.querySelector<HTMLElement>('#probe'));
  instance.start();
  return instance;
}

describe('createFieldsetDisabled', () => {
  it('reads a disabled fieldset around the element on start', () => {
    const container = render(
      '<fieldset disabled><div><span id="probe"></span></div></fieldset>',
    );
    const instance = started(container);
    expect(instance.getState().isDisabled).toBe(true);
  });

  it('is false outside any fieldset, and in an enabled one', () => {
    expect(started(render('<span id="probe"></span>')).getState()).toEqual({
      isDisabled: false,
    });
    expect(
      started(
        render('<fieldset><span id="probe"></span></fieldset>'),
      ).getState().isDisabled,
    ).toBe(false);
  });

  it('follows the fieldset as its disabled changes', async () => {
    const container = render('<fieldset><span id="probe"></span></fieldset>');
    const instance = started(container);
    const fieldset = container.querySelector('fieldset')!;

    fieldset.disabled = true;
    await settle();
    expect(instance.getState().isDisabled).toBe(true);

    fieldset.disabled = false;
    await settle();
    expect(instance.getState().isDisabled).toBe(false);
  });

  it('leaves an element in the first legend enabled, not in a later one', async () => {
    const container = render(
      '<fieldset disabled>' +
        '<legend id="first"></legend><legend id="second"></legend>' +
        '</fieldset>',
    );
    const probeElement = document.createElement('span');
    probeElement.id = 'probe';
    container.querySelector('#first')!.append(probeElement);
    const instance = started(container);
    expect(instance.getState().isDisabled).toBe(false);

    // Moved to the second legend: the observer sees it leave the first.
    container.querySelector('#second')!.append(probeElement);
    await settle();
    expect(instance.getState().isDisabled).toBe(true);
  });

  it('follows nested sets, the outer one disabling the inner', async () => {
    const container = render(
      '<fieldset id="outer"><fieldset id="inner">' +
        '<span id="probe"></span></fieldset></fieldset>',
    );
    const instance = started(container);
    const outer = container.querySelector<HTMLFieldSetElement>('#outer')!;
    const inner = container.querySelector<HTMLFieldSetElement>('#inner')!;

    outer.disabled = true;
    await settle();
    expect(instance.getState().isDisabled).toBe(true);

    inner.disabled = true;
    outer.disabled = false;
    await settle();
    expect(instance.getState().isDisabled).toBe(true);

    inner.disabled = false;
    await settle();
    expect(instance.getState().isDisabled).toBe(false);
  });

  it("doesn't count the element's own disabled", () => {
    const container = render('<fieldset id="probe" disabled></fieldset>');
    expect(started(container).getState().isDisabled).toBe(false);
  });

  it('follows the element moving out of the set', async () => {
    const container = render(
      '<fieldset disabled><div id="box"><span id="probe"></span></div>' +
        '</fieldset><div id="outside"></div>',
    );
    const instance = started(container);
    expect(instance.getState().isDisabled).toBe(true);

    container
      .querySelector('#outside')!
      .append(container.querySelector('#box')!);
    await settle();
    expect(instance.getState().isDisabled).toBe(false);
  });

  it('stops following once stopped, and reads again on start', async () => {
    const container = render(
      '<fieldset disabled><span id="probe"></span></fieldset>',
    );
    const instance = started(container);
    expect(instance.getState().isDisabled).toBe(true);

    instance.stop();
    expect(instance.getState().isDisabled).toBe(false);
    container.querySelector('fieldset')!.disabled = false;
    container.querySelector('fieldset')!.disabled = true;
    await settle();
    expect(instance.getState().isDisabled).toBe(false);

    instance.start();
    expect(instance.getState().isDisabled).toBe(true);
  });

  it('waits a microtask for an element that is not connected yet', async () => {
    const fieldset = document.createElement('fieldset');
    fieldset.disabled = true;
    const element = document.createElement('span');
    const instance = probe();
    instance.attach('root', element);
    instance.start();
    expect(instance.getState().isDisabled).toBe(false);

    fieldset.append(element);
    document.body.append(fieldset);
    await settle();
    expect(instance.getState().isDisabled).toBe(true);
    instance.stop();
    fieldset.remove();
  });
});
