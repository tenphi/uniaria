import { bindable, defineBehavior } from '@uniaria/core';
import { createAgent } from '@uniaria/core/agent';
import type { ObservedChange } from '@uniaria/core/agent';
import { changeOf } from '@uniaria/core/dom';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import { defineElement } from './define-element';
import './dialog';
import './switch';
import './tabs';
import './text-field';

const forget = () => {
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
};

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  forget();
});

/**
 * A collapsible section, as an app might define one: it hides what it
 * holds while closed, and tells the bridge so (`reveals`).
 */
const collapsible = defineBehavior({
  name: 'test-collapsible',
  parts: ['root', 'trigger', 'panel'],
  props: { isOpen: bindable(false) },
  setup(ctx) {
    const setOpen = (isOpen: boolean) =>
      ctx.props.isOpen.set(isOpen, changeOf('action'));
    return { setOpen };
  },
  expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
  connect: ({ props, api, ids }) => ({
    root: { attrs: {} },
    trigger: {
      attrs: {
        id: ids.trigger,
        'aria-expanded': String(props.isOpen.get()),
        'aria-controls': ids.panel,
      },
      on: { click: () => api.setOpen(!props.isOpen.get()) },
    },
    panel: {
      attrs: {
        id: ids.panel,
        role: 'region',
        'aria-labelledby': ids.trigger,
        hidden: props.isOpen.get() ? undefined : '',
      },
    },
  }),
  agent: {
    kind: 'collapsible',
    state: { open: (state) => state.isOpen },
    actions: {
      setOpen: {
        args: ['boolean'],
        run: (api, [isOpen]) => api.setOpen(isOpen as boolean),
      },
    },
    reveals: true,
  },
});
defineElement(collapsible);

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

const SWITCH = (label: string) => `
  <uni-switch>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">${label}</span>
    </label>
  </uni-switch>`;

const SECTION = (title: string, content: string) => `
  <uni-test-collapsible>
    <div data-uni="test-collapsible">
      <button data-element="Trigger">${title}</button>
      <div data-element="Panel">${content}</div>
    </div>
  </uni-test-collapsible>`;

const isOpen = (container: HTMLElement, title: string) =>
  [...container.querySelectorAll('[data-element="Trigger"]')]
    .find((trigger) => trigger.textContent === title)!
    .getAttribute('aria-expanded') === 'true';

describe('closed places', () => {
  it('ends a snapshot with what is closed, and finds a component behind it', async () => {
    const container = render(
      SECTION('Billing', SWITCH('Auto renew')) +
        SECTION('Email', SWITCH('Digest')),
    );
    const agent = createAgent();
    expect(agent.snapshot().at(-1)).toMatchObject({
      ref: 'closed',
      component: 'closed',
      closed: ['Billing', 'Email'],
    });
    const result = await agent.act({
      steps: [{ ref: 'Auto renew', action: 'setChecked', args: [true] }],
    });
    expect(result.error).toBeUndefined();
    // The way to it stays open; the other place went back.
    expect(isOpen(container, 'Billing')).toBe(true);
    expect(isOpen(container, 'Email')).toBe(false);
    expect(container.querySelector('input')!.checked).toBe(true);
  });

  it('takes the place first, when two places hold one label', async () => {
    const container = render(
      SECTION('Email', SWITCH('Deploy failures')) +
        SECTION('Slack', SWITCH('Deploy failures')),
    );
    const agent = createAgent();
    const ambiguous = await agent.act({
      steps: [{ ref: 'Deploy failures', action: 'setChecked', args: [true] }],
    });
    expect(ambiguous.error?.message).toMatch(
      /^"Deploy failures" is in 2 closed sections: Email, Slack\. Put the one you mean first, like "Email > Deploy failures"\./,
    );
    const placed = await agent.act({
      steps: [
        { ref: 'Slack > Deploy failures', action: 'setChecked', args: [true] },
      ],
    });
    expect(placed.error).toBeUndefined();
    const [email, slack] = container.querySelectorAll('input');
    expect(email!.checked).toBe(false);
    expect(slack!.checked).toBe(true);
  });

  it('lists what closed places hold with query({ closed: true })', async () => {
    const container = render(SECTION('Billing', SWITCH('Auto renew')));
    const found = await createAgent().query({ closed: true });
    expect(found).toContainEqual(
      expect.objectContaining({
        component: 'switch',
        label: 'Auto renew',
        offPage: true,
        section: 'Billing',
      }),
    );
    // Looking opens nothing for good.
    expect(isOpen(container, 'Billing')).toBe(false);
  });

  it('says what is behind closed places when a step names nothing', async () => {
    render(SECTION('Billing', SWITCH('Auto renew')));
    const result = await createAgent().act({
      steps: [{ ref: 'Renewal', action: 'setChecked', args: [true] }],
    });
    expect(result.error?.message).toContain(
      'Behind what is closed: Billing: Auto renew.',
    );
  });
});

describe('tabs', () => {
  const SETTINGS = `
    <uni-tabs>
      <div data-uni="tabs">
        <div data-element="List" aria-label="Settings">
          <button data-element="Tab" data-key="general">General</button>
          <button data-element="Tab" data-key="email">Email</button>
          <button data-element="Tab" data-key="slack">Slack</button>
        </div>
        <div data-element="Panel" data-key="general">${SWITCH('Dark mode')}</div>
        <div data-element="Panel" data-key="email">${SWITCH('Digest')}</div>
        <div data-element="Panel" data-key="slack">${SWITCH('Mentions')}</div>
      </div>
    </uni-tabs>`;

  const shownTab = (container: HTMLElement) =>
    container.querySelector('[data-element="Tab"][aria-selected="true"]')!
      .textContent;

  it('lists its tabs, and the other tabs as closed places', () => {
    render(SETTINGS);
    const snapshot = createAgent().snapshot();
    expect(snapshot).toContainEqual(
      expect.objectContaining({
        component: 'tabs',
        label: 'Settings',
        value: 'general',
        actions: ['setValue'],
      }),
    );
    expect(snapshot.some((component) => component.label === 'Digest')).toBe(
      false,
    );
    expect(snapshot.at(-1)).toMatchObject({
      ref: 'closed',
      closed: ['Email', 'Slack'],
    });
  });

  it('chooses a tab by its label', async () => {
    const container = render(SETTINGS);
    const result = await createAgent().act({
      steps: [{ ref: 'Settings', action: 'setValue', args: ['Slack'] }],
    });
    expect(result.error).toBeUndefined();
    expect(shownTab(container)).toBe('Slack');
  });

  it('opens the tab a component is behind, and leaves it shown', async () => {
    const container = render(SETTINGS);
    const result = await createAgent().act({
      steps: [{ ref: 'Digest', action: 'setChecked', args: [true] }],
    });
    expect(result.error).toBeUndefined();
    expect(shownTab(container)).toBe('Email');
    const [, digest] = container.querySelectorAll('input');
    expect(digest!.checked).toBe(true);
  });

  it('reads every tab with query({ closed: true }) and goes back', async () => {
    const container = render(SETTINGS);
    const found = await createAgent().query({ closed: true });
    expect(found).toContainEqual(
      expect.objectContaining({ label: 'Mentions', section: 'Slack' }),
    );
    expect(shownTab(container)).toBe('General');
  });
});

describe('what left the page', () => {
  it('keeps what a closed dialog held, off the page', async () => {
    const container = render(`
      <uni-dialog id="profile">
        <button data-uni-part="dialog-trigger">Edit profile</button>
        <dialog data-uni="dialog">
          <h2 data-element="Title">Profile</h2>
          <uni-text-field>
            <div data-uni="text-field">
              <label data-element="Label">Nickname</label>
              <input data-element="Input" />
            </div>
          </uni-text-field>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-dialog>`);
    const agent = createAgent();
    const result = await agent.act({
      steps: [
        { ref: 'Edit profile', action: 'setOpen', args: [true] },
        { ref: 'Nickname', action: 'setValue', args: ['Ace'] },
        { ref: 'dialog', action: 'press', args: ['Done'] },
      ],
    });
    expect(result.error).toBeUndefined();
    expect(container.querySelector('dialog')!.open, 'the dialog closed').toBe(
      false,
    );
    expect(
      agent.snapshot().find((component) => component.label === 'Nickname'),
    ).toMatchObject({ value: 'Ace', offPage: true, actions: [] });
    expect(Object.entries(result.values)).toContainEqual([
      expect.stringMatching(/ Nickname$/),
      'Ace',
    ]);
  });

  it('gives a component that comes back the ref it had', () => {
    const container = render(SWITCH('Wi-Fi'));
    const agent = createAgent();
    const [before] = agent.snapshot();
    container.innerHTML = '';
    expect(agent.snapshot()).toMatchObject([
      { ref: before!.ref, offPage: true },
    ]);
    container.innerHTML = SWITCH('Wi-Fi');
    const [after] = agent.snapshot();
    expect(after).toMatchObject({ ref: before!.ref, label: 'Wi-Fi' });
    expect(after!.offPage).toBeUndefined();
  });
});

describe('subscribe', () => {
  it("reports a person's and an agent's changes under the protocol's names", async () => {
    const container = render(SWITCH('Wi-Fi'));
    const agent = createAgent();
    const changes: ObservedChange[] = [];
    const stop = agent.subscribe((change) => changes.push(change));
    await pointer.click(container.querySelector('input')!);
    await agent.act({
      steps: [{ ref: 'Wi-Fi', action: 'setChecked', args: [false] }],
    });
    stop();
    await pointer.click(container.querySelector('input')!);
    expect(changes).toMatchObject([
      {
        component: 'switch',
        label: 'Wi-Fi',
        key: 'checked',
        value: true,
        previous: false,
        reason: 'press',
        source: 'mouse',
      },
      { key: 'checked', value: false, previous: true, source: 'agent' },
    ]);
    expect(changes[0]!.ref).toMatch(/^c\d+$/);
  });
});
