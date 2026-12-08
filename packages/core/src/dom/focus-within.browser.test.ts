import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { markRecoverable } from './focus-recovery';
import { createFocusWithin } from './focus-within';

const group = defineBehavior({
  name: 'group',
  parts: ['root'],
  props: { isDisabled: prop(false) },
  setup(ctx) {
    return createFocusWithin(ctx, {
      part: 'root',
      isDisabled: ctx.props.isDisabled,
    });
  },
  expose: ({ api }) => ({
    isFocusWithin: api.isFocusWithin(),
    isFocusVisible: api.isFocusVisible(),
  }),
  connect: () => ({ root: { attrs: {} } }),
});

function mount(props: { isDisabled?: boolean } = {}) {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-uni="group" tabindex="-1">
      <button id="one">One</button><button id="two">Two</button>
    </div>
    <button id="outside">Outside</button>`;
  document.body.append(host);
  const root = host.querySelector<HTMLElement>('[data-uni="group"]')!;
  const instance = createInstance(group, { props });
  instance.attach('root', root);
  instance.start();
  const byId = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
  return {
    root,
    instance,
    byId,
    isFocusWithin: () => instance.getState().isFocusWithin,
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

/** Past the two tasks focus within waits after a removal. */
const settle = async () => {
  for (let task = 0; task < 3; task++) {
    await new Promise((resolve) => setTimeout(resolve));
  }
};

describe('createFocusWithin', () => {
  it('is visible after keyboard input inside, not after a click', async () => {
    const { byId, instance } = mount();
    const state = () => instance.getState();

    await userEvent.click(byId('one'));
    expect(state()).toEqual({ isFocusWithin: true, isFocusVisible: false });

    await userEvent.keyboard('{ArrowDown}');
    expect(state()).toEqual({ isFocusWithin: true, isFocusVisible: true });

    // Focus moving inside takes the modality it came by.
    await userEvent.click(byId('two'));
    expect(state()).toEqual({ isFocusWithin: true, isFocusVisible: false });

    byId('outside').focus();
    expect(state()).toEqual({ isFocusWithin: false, isFocusVisible: false });
  });

  it('holds while focus moves inside, and ends when it leaves', () => {
    const { root, byId, instance, isFocusWithin } = mount();
    const changes: boolean[] = [];
    instance.subscribe(() => changes.push(isFocusWithin()));

    byId('one').focus();
    byId('two').focus();
    root.focus();
    expect(isFocusWithin()).toBe(true);
    expect(changes).toEqual([true]);

    byId('outside').focus();
    expect(isFocusWithin()).toBe(false);
    byId('one').focus();
    byId('one').blur();
    expect(isFocusWithin()).toBe(false);
  });

  it('ends when the focused element is removed and focus lands outside', () => {
    // Chromium fires focusout on removal; WebKit doesn't, and the document
    // focusin ends it there.
    const { byId, isFocusWithin } = mount();
    byId('one').focus();
    byId('one').remove();
    byId('outside').focus();
    expect(isFocusWithin()).toBe(false);
  });

  it('stays within when the list of a removed item moves focus back inside', async () => {
    // Chromium fires focusout for nowhere as the focused element is removed,
    // while it is still in the page; recovery then focuses another item.
    const { root, byId, instance, isFocusWithin } = mount();
    const changes: boolean[] = [];
    instance.subscribe(() => changes.push(isFocusWithin()));
    markRecoverable(byId('one'));

    byId('one').focus();
    byId('one').remove();
    await Promise.resolve();
    byId('two').focus();
    await settle();
    expect(changes).toEqual([true]);

    // Or a task after the removal, as Tabs moves it.
    const three = document.createElement('button');
    root.append(three);
    markRecoverable(byId('two'));
    byId('two').remove();
    setTimeout(() => three.focus());
    await settle();
    expect(changes).toEqual([true]);
    expect(isFocusWithin()).toBe(true);
  });

  it('ends once when nothing moves focus back inside', async () => {
    const { root, byId, instance, isFocusWithin } = mount();
    const changes: boolean[] = [];
    instance.subscribe(() => changes.push(isFocusWithin()));
    let hasFocusOut = false;
    root.addEventListener('focusout', () => (hasFocusOut = true));
    markRecoverable(byId('one'));

    byId('one').focus();
    byId('one').remove();
    await settle();
    // Where the removal fires a focusout, focus within ends now; elsewhere
    // when focus lands outside.
    expect(isFocusWithin()).toBe(!hasFocusOut);
    byId('outside').focus();
    expect(changes).toEqual([true, false]);

    // Focus leaving an item for nowhere while it stays ends it too.
    markRecoverable(byId('two'));
    byId('two').focus();
    byId('two').blur();
    await settle();
    expect(isFocusWithin()).toBe(false);
    expect(changes).toEqual([true, false, true, false]);

    // The window losing focus keeps the item focused, and ends it at once.
    byId('two').focus();
    byId('two').dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: null }),
    );
    expect(isFocusWithin()).toBe(false);
  });

  it('stays off while disabled, and ends when disabled', () => {
    const { byId, instance, isFocusWithin } = mount({ isDisabled: true });
    byId('one').focus();
    expect(isFocusWithin()).toBe(false);

    byId('outside').focus();
    instance.setProps({ isDisabled: false });
    instance.sync();
    byId('one').focus();
    expect(isFocusWithin()).toBe(true);
    instance.setProps({ isDisabled: true });
    instance.sync();
    expect(isFocusWithin()).toBe(false);
  });

  it('picks up focus already inside when the part arrives', () => {
    const host = document.createElement('div');
    host.innerHTML = '<div><button>In</button></div>';
    document.body.append(host);
    const root = host.firstElementChild as HTMLElement;
    root.querySelector('button')!.focus();
    const instance = createInstance(group);
    instance.start();
    instance.attach('root', root);
    expect(instance.getState().isFocusWithin).toBe(true);
    instance.stop();
    expect(instance.getState().isFocusWithin).toBe(false);
  });

  it('works inside a shadow root, where the document sees the host', () => {
    const outer = document.createElement('div');
    document.body.append(outer);
    const shadow = outer.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <div><button id="one">One</button><button id="two">Two</button></div>
      <button id="beside">Beside</button>`;
    const byId = (id: string) => shadow.querySelector<HTMLElement>(`#${id}`)!;
    const root = byId('one').parentElement!;
    const outside = document.createElement('button');
    document.body.append(outside);
    const instance = createInstance(group);
    instance.attach('root', root);
    instance.start();
    const changes: boolean[] = [];
    instance.subscribe(() => changes.push(instance.getState().isFocusWithin));

    byId('one').focus();
    byId('two').focus();
    expect(changes).toEqual([true]);
    byId('beside').focus();
    byId('one').focus();
    outside.focus();
    expect(changes).toEqual([true, false, true, false]);

    // Focus already inside when the part arrives.
    instance.attach('root', null);
    byId('two').focus();
    instance.attach('root', root);
    expect(instance.getState().isFocusWithin).toBe(true);
    instance.stop();
  });

  it('counts several parts as one, with nothing around them', () => {
    const pair = defineBehavior({
      name: 'pair',
      parts: ['input', 'popup'],
      props: {},
      setup: (ctx) => createFocusWithin(ctx, { part: ['input', 'popup'] }),
      expose: ({ api }) => ({ isFocusWithin: api.isFocusWithin() }),
      connect: () => ({ input: { attrs: {} }, popup: { attrs: {} } }),
    });
    const host = document.createElement('div');
    host.innerHTML = `
      <input id="input"><button id="between">Between</button>
      <div id="popup"><button id="option">Option</button></div>`;
    document.body.append(host);
    const byId = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
    const instance = createInstance(pair);
    instance.attach('input', byId('input'));
    instance.attach('popup', byId('popup'));
    instance.start();
    const changes: boolean[] = [];
    instance.subscribe(() => changes.push(instance.getState().isFocusWithin));

    byId('input').focus();
    byId('option').focus();
    byId('input').focus();
    expect(changes).toEqual([true]);
    byId('between').focus();
    expect(changes).toEqual([true, false]);

    // A part going away leaves focus within the others.
    byId('option').focus();
    instance.attach('input', null);
    expect(instance.getState().isFocusWithin).toBe(true);
    instance.attach('popup', null);
    expect(instance.getState().isFocusWithin).toBe(false);
    instance.stop();
  });
});
