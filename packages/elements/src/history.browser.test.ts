import { createAgent } from '@uniaria/core/agent';
import {
  createHistory,
  describeEntry,
  stageChanges,
} from '@uniaria/core/history';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import './number-field';
import './select';
import './slider';
import './splitter';
import './switch';
import './text-field';

/** Forgets the components earlier tests left, which the bridge remembers. */
const forget = () => {
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
};

const stops: (() => void)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0)) stop();
  await releaseInput();
  document.body.replaceChildren();
  forget();
});

const NAME = `
  <uni-text-field>
    <div data-uni="text-field">
      <label data-element="Label">Display name</label>
      <input data-element="Input" value="Acme" />
    </div>
  </uni-text-field>`;

const REGION = `
  <uni-select>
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

const ALERTS = `
  <uni-switch>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">Alerts</span>
    </label>
  </uni-switch>`;

const PIN = `
  <uni-text-field>
    <div data-uni="text-field">
      <label data-element="Label">PIN</label>
      <input data-element="Input" type="password" value="1234" />
    </div>
  </uni-text-field>`;

// A 200 px track at a fixed place, with a mark at 70% that takes no
// pointer, so a drag to it ends at 70.
const PRICE = `
  <uni-slider default-value="50">
    <div data-uni="slider" style="position: fixed; left: 40px; top: 40px; width: 200px">
      <span data-element="Label">Price</span>
      <div data-element="Track" style="position: relative; height: 20px">
        <i data-at="70" style="position: absolute; left: 70%; width: 2px; height: 20px; translate: -50% 0; pointer-events: none"></i>
        <div class="thumb" data-element="Thumb" style="position: absolute; left: var(--slider-position); width: 16px; height: 20px; translate: -50% 0">
          <input data-element="Input" type="range" />
        </div>
      </div>
    </div>
  </uni-slider>`;

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

/** An agent and a history of the page, stopped after the test. */
function record(options: Parameters<typeof createHistory>[1] = {}) {
  const agent = createAgent();
  const history = createHistory(agent, options);
  stops.push(() => history.destroy());
  return { agent, history };
}

/** A component's input, found by its label's text. */
const input = (label: string) =>
  [...document.querySelectorAll('[data-element="Label"]')]
    .find((each) => each.textContent?.trim() === label)!
    .closest('[data-uni]')!
    .querySelector('input')!;

/** Types at the end of a field, as a person who clicked into it. */
const typeAtEnd = async (label: string, text: string) => {
  await userEvent.click(input(label));
  await userEvent.keyboard(`{End}${text}`);
};

describe('createHistory', () => {
  it('records a person’s typing as one entry and an agent’s change as another', async () => {
    render(NAME + REGION);
    const { agent, history } = record();
    await typeAtEnd('Display name', ' Inc');
    const result = await agent.act({
      steps: [{ ref: 'Region', action: 'setValue', args: ['Virginia'] }],
    });
    expect(result.ok).toBe(true);
    expect(history.position()).toBe(2);
    expect(history.entries()).toMatchObject([
      {
        label: 'Display name',
        key: 'value',
        previous: 'Acme',
        value: 'Acme Inc',
        source: 'keyboard',
        reason: 'input',
      },
      {
        label: 'Region',
        key: 'value',
        previous: null,
        value: 'iad',
        source: 'agent',
        reason: 'action',
      },
    ]);
    expect(history.entries().map(describeEntry)).toEqual([
      'You set Display name to Acme Inc',
      'Agent set Region to iad',
    ]);
  });

  it('puts the page back with seek(), and forward again', async () => {
    render(NAME + REGION);
    const { agent, history } = record();
    await typeAtEnd('Display name', '!');
    await agent.act({
      steps: [{ ref: 'Region', action: 'setValue', args: ['Virginia'] }],
    });
    expect(await history.seek(0)).toEqual([]);
    expect(input('Display name').value).toBe('Acme');
    expect(agent.snapshot().find((c) => c.label === 'Region')?.value).toBe(
      null,
    );
    expect(history.position()).toBe(0);
    // Putting values back records nothing new.
    expect(history.entries()).toHaveLength(2);
    expect(await history.seek(1)).toEqual([]);
    expect(input('Display name').value).toBe('Acme!');
    expect(agent.snapshot().find((c) => c.label === 'Region')?.value).toBe(
      null,
    );
    await history.seek(2);
    expect(agent.snapshot().find((c) => c.label === 'Region')?.value).toBe(
      'iad',
    );
  });

  it('drops the entries a change made after stepping back replaces', async () => {
    render(NAME + ALERTS);
    const { history } = record();
    await typeAtEnd('Display name', '!');
    await userEvent.click(input('Alerts'));
    await history.seek(0);
    expect(input('Display name').value).toBe('Acme');
    expect(input('Alerts').checked).toBe(false);
    await userEvent.click(input('Alerts'));
    expect(history.position()).toBe(1);
    expect(history.entries()).toMatchObject([{ label: 'Alerts', value: true }]);
  });

  it('folds more typing in the same field into the entry before it', async () => {
    render(NAME + ALERTS);
    const { history } = record();
    await typeAtEnd('Display name', '!');
    await userEvent.click(input('Alerts'));
    await history.seek(1);
    await typeAtEnd('Display name', '?');
    expect(history.position()).toBe(1);
    expect(history.entries()).toMatchObject([
      { label: 'Display name', previous: 'Acme', value: 'Acme!?' },
    ]);
  });

  it('undoes only what the agent did, keeping a person’s later changes', async () => {
    render(NAME + REGION + ALERTS);
    const { agent, history } = record();
    await agent.act({
      steps: [
        { ref: 'Region', action: 'setValue', args: ['Virginia'] },
        { ref: 'Display name', action: 'setValue', args: ['Initech'] },
      ],
    });
    await userEvent.click(input('Alerts'));
    expect(await history.undoSource('agent')).toEqual([]);
    expect(input('Display name').value).toBe('Acme');
    expect(input('Alerts').checked).toBe(true);
    expect(agent.snapshot().find((c) => c.label === 'Region')?.value).toBe(
      null,
    );
    expect(history.entries().map((entry) => !!entry.isReverted)).toEqual([
      true,
      true,
      false,
    ]);
    // Stepping over an undone entry leaves its value as it is.
    await history.seek(2);
    expect(input('Display name').value).toBe('Acme');
  });

  it('gives way to a change a person makes while a write waits on allow', async () => {
    render(NAME);
    let isAsking = false;
    let answer: ((isAllowed: boolean) => void) | undefined;
    const agent = createAgent({
      allow: () =>
        isAsking
          ? new Promise<boolean>((resolve) => {
              answer = resolve;
            })
          : true,
    });
    const history = createHistory(agent);
    stops.push(() => history.destroy());
    await typeAtEnd('Display name', '!');
    isAsking = true;
    const seeking = history.seek(0);
    await vi.waitFor(() => expect(answer).toBeDefined());
    await typeAtEnd('Display name', '?');
    answer!(true);
    expect(await seeking).toEqual([
      { ref: expect.any(String), key: 'value', value: 'Acme' },
    ]);
    expect(input('Display name').value).toBe('Acme!?');
    expect(history.position()).toBe(1);
    expect(history.entries()).toMatchObject([
      { previous: 'Acme!', value: 'Acme!?' },
    ]);
  });

  it('never puts back a private value, and says so', async () => {
    render(PIN);
    const { history } = record();
    await typeAtEnd('PIN', '5');
    expect(history.entries()[0]).toMatchObject({
      value: '[redacted]',
      previous: '[redacted]',
      isRedacted: true,
    });
    const failed = await history.seek(0);
    expect(failed).toHaveLength(1);
    expect(input('PIN').value).toBe('12345');
    expect(history.position()).toBe(1);
  });

  it('hears only the components inside `within`', async () => {
    const panel = render(NAME);
    render(ALERTS);
    const { history } = record({ within: () => panel });
    await userEvent.click(input('Alerts'));
    await typeAtEnd('Display name', '!');
    expect(history.entries().map((entry) => entry.label)).toEqual([
      'Display name',
    ]);
  });

  it('keeps every keystroke without coalescing, and forgets with clear()', async () => {
    render(NAME);
    const { history } = record({ shouldCoalesce: false });
    await typeAtEnd('Display name', 'ab');
    expect(history.entries().map((entry) => entry.value)).toEqual([
      'Acmea',
      'Acmeab',
    ]);
    history.clear();
    expect(history.entries()).toEqual([]);
    expect(history.position()).toBe(0);
  });

  it('records a slider’s drag as one entry, which one step undoes', async () => {
    const container = render(PRICE);
    const { history } = record({ shouldCoalesce: false });
    await pointer.down(container.querySelector('.thumb')!);
    await pointer.move(container.querySelector('[data-at="70"]')!);
    await pointer.up();
    expect(history.entries()).toMatchObject([
      { label: 'Price', previous: 50, value: 70, reason: 'drag' },
    ]);
    await history.seek(0);
    expect(input('Price').value).toBe('50');
  });

  it('undoes a change only in letter case or spaces', async () => {
    render(NAME);
    const { history } = record();
    const field = input('Display name');
    field.value = 'ACME ';
    field.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText' }),
    );
    expect(history.entries()).toMatchObject([
      { previous: 'Acme', value: 'ACME ' },
    ]);
    expect(await history.seek(0)).toEqual([]);
    expect(field.value).toBe('Acme');
    expect(await history.seek(1)).toEqual([]);
    expect(field.value).toBe('ACME ');
  });

  it('undoes an agent’s change to a slider with no default value', async () => {
    render(`
      <uni-slider>
        <div data-uni="slider">
          <span data-element="Label">Volume</span>
          <div data-element="Track">
            <div data-element="Thumb"><input data-element="Input" type="range" /></div>
          </div>
        </div>
      </uni-slider>`);
    const { agent, history } = record();
    await agent.act({
      steps: [{ ref: 'Volume', action: 'setValue', args: [40] }],
    });
    expect(history.entries()).toMatchObject([{ previous: 0, value: 40 }]);
    expect(await history.seek(0)).toEqual([]);
    expect(agent.snapshot()[0]).toMatchObject({ value: 0 });
  });

  it('undoes a splitter’s collapse', async () => {
    render(`
      <uni-splitter>
        <div data-uni="splitter" style="width: 402px; height: 100px">
          <nav data-element="Panel" data-key="files" data-default-size="100px"
            data-min-size="40px" data-collapsible>Files</nav>
          <div data-element="Handle" data-key="files" aria-label="Files"
            style="flex: none; width: 2px"></div>
          <main data-element="Panel" data-key="editor">Editor</main>
        </div>
      </uni-splitter>`);
    const { agent, history } = record({ keys: ['layout'] });
    const [splitter] = agent.snapshot();
    const before = splitter!.layout;
    await agent.act({
      steps: [{ ref: splitter!.ref, action: 'collapse', args: ['files'] }],
    });
    expect(history.entries()).toMatchObject([
      { key: 'layout', previous: before, value: { files: 0, editor: 100 } },
    ]);
    expect(await history.seek(0)).toEqual([]);
    expect(agent.snapshot()[0]).toMatchObject({
      layout: before,
      collapsed: [],
    });
  });

  it('undoes an agent’s number in an empty field back to empty', async () => {
    render(`
      <uni-number-field>
        <div data-uni="number-field">
          <label data-element="Label">Seats</label>
          <input data-element="Input" />
        </div>
      </uni-number-field>`);
    const { agent, history } = record();
    await agent.act({
      steps: [{ ref: 'Seats', action: 'setValue', args: [5] }],
    });
    expect(input('Seats').value).toBe('5');
    expect(history.entries()).toMatchObject([{ previous: null, value: 5 }]);
    expect(await history.seek(0)).toEqual([]);
    expect(input('Seats').value).toBe('');
  });

  it('works with a spread agent, and refuses an object that isn’t one', () => {
    const agent = createAgent();
    const history = createHistory({ ...agent });
    history.destroy();
    expect(() =>
      createHistory({ ...agent, act: async () => agent.act({ steps: [] }) }),
    ).toThrow(/createAgent/);
  });
});

describe('stageChanges', () => {
  it('stages a value only its letter case tells apart', async () => {
    render(NAME);
    const agent = createAgent();
    const staged = await stageChanges(agent, [
      { ref: 'Display name', value: 'ACME' },
    ]);
    expect(input('Display name').value).toBe('ACME');
    expect(await staged.revert()).toEqual([]);
    expect(input('Display name').value).toBe('Acme');
  });

  it('puts values on the controls, and takes them back', async () => {
    render(NAME + REGION + ALERTS);
    const agent = createAgent();
    const staged = await stageChanges(agent, [
      { ref: 'Display name', value: 'Initech' },
      { ref: 'Alerts', key: 'checked', value: true },
      { ref: 'Nowhere', value: 'x' },
    ]);
    expect(staged.applied).toMatchObject([
      { key: 'value', before: 'Acme', value: 'Initech' },
      { key: 'checked', before: false, value: true },
    ]);
    expect(input('Display name').value).toBe('Initech');
    expect(input('Alerts').checked).toBe(true);
    expect(await staged.revert()).toEqual([]);
    expect(input('Display name').value).toBe('Acme');
    expect(input('Alerts').checked).toBe(false);
    expect(await staged.revert()).toEqual([]);
  });

  it('keeps a field someone edited after staging, and reports it', async () => {
    render(NAME + ALERTS);
    const staged = await stageChanges(createAgent(), [
      { ref: 'Display name', value: 'Initech' },
      { ref: 'Alerts', key: 'checked', value: true },
    ]);
    await typeAtEnd('Display name', '!');
    expect(await staged.revert()).toMatchObject([
      { key: 'value', before: 'Acme', value: 'Initech' },
    ]);
    expect(input('Display name').value).toBe('Initech!');
    expect(input('Alerts').checked).toBe(false);
  });

  it('counts an edit undone back to the staged value as an edit', async () => {
    render(NAME + ALERTS);
    const staged = await stageChanges(createAgent(), [
      { ref: 'Display name', value: 'Initech' },
      { ref: 'Alerts', key: 'checked', value: true },
    ]);
    await typeAtEnd('Display name', '!');
    await userEvent.keyboard('{Backspace}');
    expect(input('Display name').value).toBe('Initech');
    expect(await staged.revert()).toMatchObject([
      { key: 'value', before: 'Acme' },
    ]);
    expect(input('Display name').value).toBe('Initech');
    expect(input('Alerts').checked).toBe(false);
  });

  it('gives way to an edit made while the revert waits on allow', async () => {
    render(NAME + ALERTS);
    let isAsking = false;
    const answers: ((isAllowed: boolean) => void)[] = [];
    const agent = createAgent({
      allow: () =>
        isAsking
          ? new Promise<boolean>((resolve) => answers.push(resolve))
          : true,
    });
    const staged = await stageChanges(agent, [
      { ref: 'Display name', value: 'Initech' },
      { ref: 'Alerts', key: 'checked', value: true },
    ]);
    isAsking = true;
    const reverting = staged.revert();
    // Last change first: Alerts, then the name, which waits while the
    // person types in it.
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]!(true);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    await typeAtEnd('Display name', '!');
    answers[1]!(true);
    expect(await reverting).toMatchObject([{ key: 'value', before: 'Acme' }]);
    expect(input('Display name').value).toBe('Initech!');
    expect(input('Alerts').checked).toBe(false);
  });

  it('keeps a later edit when accept() comes while the revert waits on allow', async () => {
    render(NAME);
    let isAsking = false;
    const answers: ((isAllowed: boolean) => void)[] = [];
    const agent = createAgent({
      allow: () =>
        isAsking
          ? new Promise<boolean>((resolve) => answers.push(resolve))
          : true,
    });
    const staged = await stageChanges(agent, [
      { ref: 'Display name', value: 'Initech' },
    ]);
    isAsking = true;
    const reverting = staged.revert();
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    // The first decision wins: the rollback goes on, still hearing edits.
    staged.accept();
    await typeAtEnd('Display name', '!');
    expect(input('Display name').value).toBe('Initech!');
    answers[0]!(true);
    expect(await reverting).toMatchObject([{ key: 'value', before: 'Acme' }]);
    expect(input('Display name').value).toBe('Initech!');
  });

  it('keeps the values and stops listening once accepted', async () => {
    render(NAME);
    const agent = createAgent();
    let stops = 0;
    // A spread agent keeps its own `act`, and with it the bridge's guard.
    const counted = {
      ...agent,
      subscribe: (listener: Parameters<typeof agent.subscribe>[0]) => {
        const stop = agent.subscribe(listener);
        return () => {
          stops++;
          stop();
        };
      },
    };
    const staged = await stageChanges(counted, [
      { ref: 'Display name', value: 'Initech' },
    ]);
    expect(stops).toBe(0);
    staged.accept();
    expect(stops).toBe(1);
    expect(await staged.revert()).toEqual([]);
    expect(stops).toBe(1);
    expect(input('Display name').value).toBe('Initech');
  });
});
