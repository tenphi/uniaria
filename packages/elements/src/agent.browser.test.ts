import { createAgent } from '@uniaria/core/agent';
import type { AgentComponent } from '@uniaria/core/agent';
import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UniChangeEvent } from './define-element';
import './button';
import './checkbox';
import './checkbox-group';
import './dialog';
import './number-field';
import './radio';
import './radio-group';
import './select';
import './switch';
import './text-field';
import './tooltip';

/** Forgets the components earlier tests left, which the bridge remembers. */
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

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

const NAME = `
  <uni-text-field id="name">
    <div data-uni="text-field">
      <label data-element="Label">Display name</label>
      <input data-element="Input" value="Acme" />
    </div>
  </uni-text-field>`;

const SWITCH = (label: string, attributes = '') => `
  <uni-switch ${attributes}>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">${label}</span>
    </label>
  </uni-switch>`;

const REGION = `
  <uni-select id="region">
    <div data-uni="select">
      <span data-element="Label">Region</span>
      <button data-element="Trigger"><span data-element="Value"></span></button>
      <div data-element="Popover">
        <div data-element="List">
          <div data-element="Option" data-key="fra">Frankfurt</div>
          <div data-element="Option" data-key="iad">Virginia</div>
        </div>
      </div>
    </div>
  </uni-select>`;

const PLAN = `
  <uni-radio-group id="plan" name="plan">
    <div data-uni="radio-group">
      <span data-element="Label">Plan</span>
      <uni-radio value="free">
        <label data-uni="radio">
          <input data-element="Input" type="radio" />
          <span data-element="Label">Free</span>
        </label>
      </uni-radio>
      <uni-radio value="pro">
        <label data-uni="radio">
          <input data-element="Input" type="radio" />
          <span data-element="Label">Pro</span>
        </label>
      </uni-radio>
    </div>
  </uni-radio-group>`;

const SEATS = `
  <uni-number-field id="seats" min-value="1" max-value="10" default-value="2">
    <div data-uni="number-field">
      <label data-element="Label">Seats</label>
      <button data-element="Decrement">−</button>
      <input data-element="Input" />
      <button data-element="Increment">+</button>
    </div>
  </uni-number-field>`;

const CHANNELS = `
  <uni-checkbox-group id="channels">
    <div data-uni="checkbox-group">
      <span data-element="Label">Channels</span>
      <uni-checkbox value="email">
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" />
          <span data-element="Label">Email</span>
        </label>
      </uni-checkbox>
      <uni-checkbox value="push">
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" />
          <span data-element="Label">Push</span>
        </label>
      </uni-checkbox>
    </div>
  </uni-checkbox-group>`;

const SAVE = `
  <uni-button id="save">
    <button data-uni="button">Save</button>
  </uni-button>`;

const DELETE = `
  <uni-dialog id="delete">
    <button data-uni-part="dialog-trigger">Delete project</button>
    <dialog data-uni="dialog">
      <h2 data-element="Title">Delete “Acme”?</h2>
      <p data-element="Description">It can't be undone.</p>
      <button data-element="Close">Cancel</button>
      <uni-button id="confirm">
        <button data-uni="button">Delete</button>
      </uni-button>
    </dialog>
  </uni-dialog>`;

/** The component a snapshot lists under `label`. */
const byLabel = (components: AgentComponent[], label: string) =>
  components.find((component) => component.label === label);

describe('snapshot', () => {
  it('lists each component with its kind, label, state, items and actions', () => {
    render(NAME + SWITCH('Auto renew') + REGION + PLAN + SEATS + SAVE);
    const components = createAgent().snapshot();
    expect(components.map((component) => component.component)).toEqual([
      'input',
      'switch',
      'select',
      'radio',
      'number-input',
      'button',
    ]);
    expect(byLabel(components, 'Display name')).toMatchObject({
      component: 'input',
      value: 'Acme',
      actions: ['setValue', 'clear'],
    });
    expect(byLabel(components, 'Auto renew')).toMatchObject({
      checked: false,
      actions: ['setChecked'],
    });
    expect(byLabel(components, 'Region')).toMatchObject({
      open: false,
      value: null,
      items: [
        { value: 'fra', label: 'Frankfurt' },
        { value: 'iad', label: 'Virginia' },
      ],
      actions: ['setOpen', 'setValue', 'clear'],
    });
    expect(byLabel(components, 'Plan')).toMatchObject({
      value: null,
      items: [
        { value: 'free', label: 'Free' },
        { value: 'pro', label: 'Pro' },
      ],
    });
    expect(byLabel(components, 'Seats')).toMatchObject({
      value: 2,
      min: 1,
      max: 10,
      actions: ['setValue', 'increment', 'decrement', 'clear'],
    });
    expect(byLabel(components, 'Save')).toMatchObject({
      component: 'button',
      actions: ['press'],
    });
    // Refs are c<N>, and a component keeps its ref while it is on the page.
    expect(components.every(({ ref }) => /^c\d+$/.test(ref))).toBe(true);
    expect(
      createAgent()
        .snapshot()
        .map(({ ref }) => ref),
    ).toEqual(components.map(({ ref }) => ref));
  });

  it('lists a closed dialog by its trigger, and an open one by its title', async () => {
    render(DELETE);
    const agent = createAgent();
    const [closed] = agent.snapshot();
    expect(closed).toMatchObject({
      component: 'dialog',
      label: 'Delete project',
      open: false,
      actions: ['setOpen', 'press'],
    });
    (document.querySelector('#delete') as unknown as { open(): void }).open();
    await vi.waitFor(() =>
      expect(byLabel(agent.snapshot(), 'Delete “Acme”?')).toMatchObject({
        open: true,
        text: ['Delete “Acme”?', "It can't be undone."],
        buttons: ['Cancel', 'Delete'],
      }),
    );
  });

  it('leaves out what is hidden from agents, and redacts what is secret', () => {
    render(`
      <div data-agent-hidden>${SWITCH('Internal flag')}</div>
      <div data-agent-secret>${NAME}</div>
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">Password</label>
          <input data-element="Input" type="password" value="hunter2" />
        </div>
      </uni-text-field>`);
    const components = createAgent().snapshot();
    expect(byLabel(components, 'Internal flag')).toBeUndefined();
    expect(byLabel(components, 'Display name')?.value).toBe('[redacted]');
    expect(byLabel(components, 'Password')?.value).toBe('[redacted]');
  });

  it('keeps text inside a data-agent-secret region out of names and overlay text', () => {
    render(`
      ${SWITCH('Card ending <span data-agent-secret>4242</span>')}
      <uni-dialog default-open>
        <button data-uni-part="dialog-trigger">Show codes</button>
        <dialog data-uni="dialog">
          <h2 data-element="Title">Recovery</h2>
          <p data-element="Description">Your code is <code data-agent-secret>ABCD-1234</code></p>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-dialog>`);
    const text = JSON.stringify(createAgent().snapshot());
    expect(text).toContain('Card ending');
    expect(text).toContain('Your code is');
    expect(text).not.toContain('4242');
    expect(text).not.toContain('ABCD-1234');
  });

  it('gives a component a ref of its own after another with its name moves back', async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const agent = createAgent();
    const first = render(SWITCH('Wi-Fi'));
    await frame();
    expect(agent.snapshot().map((c) => c.ref)).toEqual(['c1']);
    first.remove();
    await frame();
    agent.snapshot();
    document.body.append(first);
    await frame();
    expect(agent.snapshot().map((c) => c.ref)).toEqual(['c1']);
    const second = render(SWITCH('Wi-Fi'));
    await frame();
    const refs = agent.snapshot().map((c) => c.ref);
    expect(refs).toHaveLength(2);
    expect(new Set(refs).size).toBe(2);
    const result = await agent.act({
      steps: [{ ref: refs[1]!, action: 'setChecked', args: [true] }],
    });
    expect(result.ok).toBe(true);
    expect(first.querySelector('input')!.checked).toBe(false);
    expect(second.querySelector('input')!.checked).toBe(true);
  });

  it('lists a tooltip with setOpen alone: it holds no buttons', () => {
    render(`
      <uni-tooltip>
        <button data-uni-part="tooltip-trigger">Save</button>
        <div data-uni="tooltip">Saves the draft</div>
      </uni-tooltip>`);
    expect(createAgent().snapshot()).toMatchObject([
      {
        component: 'tooltip',
        label: 'Save',
        open: false,
        actions: ['setOpen'],
      },
    ]);
  });

  it('shows a disabled component with no actions', () => {
    render(SWITCH('Auto renew', 'disabled'));
    expect(createAgent().snapshot()[0]).toMatchObject({
      disabled: true,
      actions: [],
    });
  });
});

describe('act', () => {
  it('runs every step in one call, through each component, as the agent', async () => {
    const container = render(
      NAME + SWITCH('Auto renew') + REGION + PLAN + SEATS + CHANNELS + SAVE,
    );
    const sources: string[] = [];
    for (const host of container.querySelectorAll(
      'uni-text-field, uni-switch, uni-select, uni-radio-group, uni-number-field, uni-checkbox-group',
    )) {
      host.addEventListener(
        host.localName === 'uni-switch' ? 'selectedchange' : 'valuechange',
        (event) => sources.push((event as UniChangeEvent).source),
      );
    }
    const onSave = vi.fn();
    container.querySelector('#save button')!.addEventListener('click', onSave);
    const result = await createAgent().act({
      steps: [
        { ref: 'Display name', action: 'setValue', args: ['Initech'] },
        { ref: 'Auto renew', action: 'setChecked', args: [true] },
        { ref: 'Region', action: 'setValue', args: ['Virginia'] },
        { ref: 'Plan', action: 'setValue', args: ['Pro'] },
        { ref: 'Seats', action: 'setValue', args: ['5'] },
        { ref: 'Channels', action: 'setValue', args: [['Email', 'Push']] },
        { ref: 'Save', action: 'press' },
      ],
    });
    expect(result.error).toBeUndefined();
    expect(result.ok).toBe(true);
    expect(result.steps).toHaveLength(7);
    expect(result.steps[6]).toMatchObject({ result: 'Pressed "Save".' });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(result.values).toMatchObject({
      [`${result.steps[0]!.ref} Display name`]: 'Initech',
      [`${result.steps[1]!.ref} Auto renew`]: true,
      [`${result.steps[2]!.ref} Region`]: 'iad',
      [`${result.steps[3]!.ref} Plan`]: 'pro',
      [`${result.steps[4]!.ref} Seats`]: 5,
      [`${result.steps[5]!.ref} Channels`]: ['email', 'push'],
    });
    expect(
      container.querySelector<HTMLInputElement>('#name input')!.value,
    ).toBe('Initech');
    expect(
      container.querySelector<HTMLInputElement>('uni-radio[value="pro"] input')!
        .checked,
    ).toBe(true);
    // Every change reports the agent as its source.
    expect(sources.length).toBeGreaterThanOrEqual(6);
    expect(new Set(sources)).toEqual(new Set(['agent']));
  });

  it("leaves a parent checkbox out of its group's items, and its setChecked selects them all", async () => {
    const container = render(
      CHANNELS.replace(
        '<span data-element="Label">Channels</span>',
        `<span data-element="Label">Channels</span>
        <uni-checkbox parent>
          <label data-uni="checkbox">
            <input data-element="Input" type="checkbox" />
            <span data-element="Label">Every channel</span>
          </label>
        </uni-checkbox>`,
      ),
    );
    const agent = createAgent();
    const components = agent.snapshot();
    expect(byLabel(components, 'Channels')).toMatchObject({
      items: [
        { value: 'email', label: 'Email' },
        { value: 'push', label: 'Push' },
      ],
    });
    expect(byLabel(components, 'Every channel')).toMatchObject({
      component: 'checkbox',
      checked: false,
      actions: ['setChecked'],
    });

    const result = await agent.act({
      steps: [{ ref: 'Every channel', action: 'setChecked', args: [true] }],
    });
    expect(result.ok).toBe(true);
    const group = container.querySelector(
      'uni-checkbox-group',
    ) as HTMLElement & {
      value: readonly string[];
    };
    expect(group.value).toEqual(['email', 'push']);
  });

  it('opens a closed dialog to press a button inside it', async () => {
    const container = render(DELETE);
    const onDelete = vi.fn();
    container
      .querySelector('#confirm button')!
      .addEventListener('click', onDelete);
    const result = await createAgent().act({
      steps: [{ ref: 'dialog', action: 'press', args: ['Delete'] }],
    });
    expect(result.ok).toBe(true);
    expect(result.steps[0]!.result).toMatch(
      /^Pressed "Delete", after opening c\d+\.$/,
    );
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('stops at the first step that fails and says what is there', async () => {
    render(NAME + SAVE);
    const result = await createAgent().act({
      steps: [
        { ref: 'Display name', action: 'setValue', args: ['Initech'] },
        { ref: 'Company', action: 'setValue', args: ['x'] },
        { ref: 'Save', action: 'press' },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.steps).toHaveLength(1);
    expect(result.error).toEqual({
      step: 1,
      message:
        'No component "Company" on the page. Its labels: Display name, Save. The steps before this one stay done. Send it again with the step after it, 2 steps in one call.',
    });
  });

  it('refuses a call with the wrong shape before any step runs', async () => {
    render(NAME);
    const result = await createAgent().act({
      steps: [{ ref: 'Display name', action: 'setValue', value: 'x' }],
    } as never);
    expect(result.error?.message).toBe(
      'steps[0] has "value", which a step doesn\'t take: a step is { "ref": "…", "action": "…", "args": […] }. A value goes in "args", like "args": ["x"]. No step ran.',
    );
  });

  it('refuses an item a closed list lacks, and a number outside its range', async () => {
    render(REGION + SEATS);
    const agent = createAgent();
    const region = await agent.act({
      steps: [{ ref: 'Region', action: 'setValue', args: ['Tokyo'] }],
    });
    expect(region.error?.message).toMatch(
      /^No item "Tokyo" in Region \(c\d+\)\. Its items: Frankfurt, Virginia\.$/,
    );
    const seats = await agent.act({
      steps: [{ ref: 'Seats', action: 'setValue', args: [11] }],
    });
    expect(seats.error?.message).toMatch(
      /^setValue on Seats \(c\d+\) takes a number from 1 to 10, not 11\.$/,
    );
  });

  it("says a value the app didn't take didn't take", async () => {
    const container = render(SWITCH('Auto renew'));
    const host = container.querySelector('uni-switch') as HTMLElement & {
      isSelected: boolean;
    };
    // Controlled, and the app never takes a change.
    host.isSelected = false;
    const result = await createAgent().act({
      steps: [{ ref: 'Auto renew', action: 'setChecked', args: [true] }],
    });
    expect(result.error?.message).toMatch(
      /^setChecked on Auto renew \(c\d+\) didn't take: it is still false\.$/,
    );
  });

  it('says a value already set is already so', async () => {
    render(SEATS);
    const result = await createAgent().act({
      steps: [{ ref: 'Seats', action: 'setValue', args: [2] }],
    });
    expect(result.steps[0]!.result).toMatch(
      /^Seats \(c\d+\) is already 2, so nothing changed\.$/,
    );
  });

  it('needs a person for what the page marks', async () => {
    render(`<div data-agent-confirm="Deletes the project">${SAVE}</div>`);
    const refused = await createAgent().act({
      steps: [{ ref: 'Save', action: 'press' }],
    });
    expect(refused.error?.message).toBe(
      'Needs a person: "Deletes the project". Ask them to press "Save" themselves.',
    );
    const allow = vi.fn(() => true);
    const allowed = await createAgent({ allow }).act({
      steps: [{ ref: 'Save', action: 'press' }],
    });
    expect(allowed.ok).toBe(true);
    expect(allow).toHaveBeenCalledWith(
      expect.objectContaining({
        component: 'button',
        action: 'press',
        confirm: 'Deletes the project',
      }),
      expect.anything(),
    );
  });

  it("refuses what the app's allow refuses", async () => {
    render(SWITCH('Auto renew'));
    const result = await createAgent({ allow: () => false }).act({
      steps: [{ ref: 'Auto renew', action: 'setChecked', args: [true] }],
    });
    expect(result.error?.message).toMatch(
      /^The app refused setChecked on c\d+\.$/,
    );
  });

  it('refuses a step on what an open modal dialog covers', async () => {
    render(SAVE + DELETE);
    const agent = createAgent();
    await agent.act({
      steps: [{ ref: 'dialog', action: 'setOpen', args: [true] }],
    });
    const result = await agent.act({
      steps: [{ ref: 'Save', action: 'press' }],
    });
    expect(result.error?.message).toMatch(
      /^Save \(c\d+\) is behind Delete “Acme”\? \(c\d+\), which is open\. Finish that or close it first\.$/,
    );
  });

  it('names both components a label matches', async () => {
    render(SWITCH('Email') + SWITCH('Email'));
    const result = await createAgent().act({
      steps: [{ ref: 'Email', action: 'setChecked', args: [true] }],
    });
    expect(result.error?.message).toMatch(
      /^"Email" names 2 components: c\d+ Email, c\d+ Email\./,
    );
  });
});

describe('query', () => {
  it("finds components by text and kind, and lists a list's items", async () => {
    render(NAME + REGION + PLAN);
    const agent = createAgent();
    const byText = await agent.query({ text: 'region' });
    expect(Array.isArray(byText) && byText.map((c) => c.label)).toEqual([
      'Region',
    ]);
    const byKind = await agent.query({ kind: 'radio' });
    expect(Array.isArray(byKind) && byKind.map((c) => c.label)).toEqual([
      'Plan',
    ]);
    const items = await agent.query({ within: 'Region', text: 'virg' });
    expect(Array.isArray(items) && items[0]!.items).toEqual([
      { value: 'iad', label: 'Virginia' },
    ]);
    expect(await agent.query({})).toEqual({
      error:
        'query takes text, within, kind or closed. snapshot lists what is on the page.',
    });
  });

  it("keeps a private list's item labels out of what it finds and says", async () => {
    render(`<div data-agent-secret>${REGION}</div>`);
    const agent = createAgent();
    const within = await agent.query({ within: 'Region' });
    expect(Array.isArray(within) && within[0]!.items).toEqual([
      { value: 'fra', label: '[redacted]' },
      { value: 'iad', label: '[redacted]' },
    ]);
    expect(await agent.query({ text: 'Virginia' })).toEqual([]);
    expect(await agent.query({ within: 'Region', text: 'Virginia' })).toEqual([
      expect.objectContaining({ items: [] }),
    ]);
    const result = await agent.act({
      steps: [{ ref: 'Region', action: 'setValue', args: ['Berlin'] }],
    });
    expect(result.error?.message).toContain('Its items are private.');
    expect(JSON.stringify(result)).not.toMatch(/Frankfurt|Virginia/);
  });
});
