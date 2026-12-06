import { createAgent, elementOf, observe } from '@uniaria/core/agent';
import type { ObservedChange } from '@uniaria/core/agent';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './combobox';
import './number-field';
import './slider';
import './splitter';
import './switch';
import './tabs';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for('@uniaria/agent-memory/v1')
  ];
});

// A 200 px track at a fixed place, and marks that take no pointer, so a
// press on one lands on the track at that percentage.
const STYLE = `
  <style>
    .root { position: fixed; left: 40px; top: 40px; width: 200px }
    .track { position: relative; height: 20px }
    .thumb { position: absolute; top: 0; left: var(--slider-position); width: 16px; height: 20px; translate: -50% 0 }
    .mark { position: absolute; top: 0; width: 2px; height: 20px; translate: -50% 0; pointer-events: none }
  </style>`;

const SLIDER = `
  <uni-slider default-value="50">
    <div class="root" data-uni="slider">
      <span data-element="Label">Price</span>
      <div class="track" data-element="Track">
        <i class="mark" data-at="30" style="left: 30%"></i>
        <i class="mark" data-at="70" style="left: 70%"></i>
        <div class="thumb" data-element="Thumb"><input data-element="Input" type="range" /></div>
      </div>
    </div>
  </uni-slider>`;

const SWITCH = `
  <uni-switch>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">Wi-Fi</span>
    </label>
  </uni-switch>`;

function render(html: string) {
  const container = document.createElement('div');
  container.innerHTML = `${STYLE}${html}`;
  document.body.append(container);
  const host = container.querySelector('uni-slider');
  return {
    container,
    thumb: host?.querySelector<HTMLElement>('.thumb') ?? null,
    range: host?.querySelector<HTMLInputElement>('input') ?? null,
    at30: host?.querySelector<HTMLElement>('[data-at="30"]') ?? null,
    at70: host?.querySelector<HTMLElement>('[data-at="70"]') ?? null,
  };
}

/** A slider drag from 50 to 70, which the test pointer moves in two steps. */
async function drag(thumb: HTMLElement, to: HTMLElement) {
  await pointer.down(thumb);
  await pointer.move(to);
  await pointer.up();
}

const brief = (changes: readonly ObservedChange[]) =>
  changes.map(({ key, previous, value, reason, source }) => ({
    key,
    previous,
    value,
    reason,
    source,
  }));

describe('subscribe and observe settle what a component commits', () => {
  it("report a person's drag and key once, at the commit, and an agent's change at once", async () => {
    const { thumb, range, at70 } = render(SLIDER);
    const agent = createAgent();
    const subscribed: ObservedChange[] = [];
    const observed: ObservedChange[] = [];
    const stops = [
      agent.subscribe((change) => subscribed.push(change)),
      observe((change) => observed.push(change)),
    ];
    await drag(thumb!, at70!);
    range!.focus();
    await keyboard.press('ArrowRight');
    await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [40] }],
    });
    for (const stop of stops) stop();
    const expected = [
      {
        key: 'value',
        previous: 50,
        value: 70,
        reason: 'drag',
        source: 'mouse',
      },
      {
        key: 'value',
        previous: 70,
        value: 71,
        reason: 'step',
        source: 'keyboard',
      },
      { key: 'value', previous: 71, value: 40, source: 'agent' },
    ];
    expect(brief(subscribed)).toMatchObject(expected);
    expect(brief(observed)).toMatchObject(expected);
    expect(subscribed[0]).toMatchObject({
      component: 'slider',
      label: 'Price',
    });
  });

  it('reports a drag put back with Escape as nothing', async () => {
    const { thumb, at70 } = render(SLIDER);
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await pointer.down(thumb!);
    await pointer.move(at70!);
    await keyboard.press('Escape');
    await pointer.up();
    stop();
    expect(changes).toEqual([]);
  });

  it("starts a commit after a change no person made between a person's steps", async () => {
    const { thumb, at30, at70 } = render(SLIDER);
    const agent = createAgent();
    const changes: ObservedChange[] = [];
    const stop = agent.subscribe((change) => changes.push(change));
    await pointer.down(thumb!);
    await pointer.move(at70!);
    // The agent sets the value while the drag is still on.
    await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [40] }],
    });
    await pointer.move(at30!);
    await pointer.up();
    stop();
    expect(brief(changes)).toMatchObject([
      { previous: 70, value: 40, source: 'agent' },
      { previous: 40, value: 30, reason: 'drag', source: 'mouse' },
    ]);
  });

  it('hears every step with isLive, and no commits', async () => {
    const { thumb, at70 } = render(SLIDER);
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change), { isLive: true });
    await drag(thumb!, at70!);
    stop();
    expect(brief(changes)).toMatchObject([
      { previous: 50, value: 60, reason: 'drag' },
      { previous: 60, value: 70, reason: 'drag' },
    ]);
  });
});

describe('observe', () => {
  it('hears only components inside within, read at each change', async () => {
    const { container } = render(`<section>${SWITCH}</section>${SWITCH}`);
    const [inside, outside] = container.querySelectorAll('input');
    let root: Element | null = null;
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change), {
      within: () => root,
    });
    await pointer.click(inside!);
    root = container.querySelector('section');
    await pointer.click(inside!);
    await pointer.click(outside!);
    stop();
    expect(brief(changes)).toMatchObject([
      { key: 'checked', previous: true, value: false, source: 'mouse' },
    ]);
  });

  it('reports a key read from the state the change moves: the tab shown', async () => {
    const { container } = render(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Settings">
            <button data-element="Tab" data-key="general">General</button>
            <button data-element="Tab" data-key="email">Email</button>
          </div>
          <div data-element="Panel" data-key="general">General settings</div>
          <div data-element="Panel" data-key="email">Email settings</div>
        </div>
      </uni-tabs>`);
    const agent = createAgent();
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await pointer.click(container.querySelectorAll('button')[1]!);
    await agent.act({
      steps: [{ ref: 'Settings', action: 'setValue', args: ['General'] }],
    });
    stop();
    expect(brief(changes)).toMatchObject([
      { key: 'value', previous: 'general', value: 'email', source: 'mouse' },
      { key: 'value', previous: 'email', value: 'general', source: 'agent' },
    ]);
  });

  it("reports each key one change moves: a splitter's layout and what it collapsed", async () => {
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
    const agent = createAgent();
    const [splitter] = agent.snapshot();
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await agent.act({
      steps: [{ ref: splitter!.ref, action: 'collapse', args: ['files'] }],
    });
    stop();
    expect(brief(changes)).toMatchObject([
      { key: 'layout', value: { files: 0, editor: 100 } },
      { key: 'collapsed', previous: [], value: ['files'] },
    ]);
  });

  it('reports the value an empty number field had: null', async () => {
    render(`
      <uni-number-field>
        <div data-uni="number-field">
          <label data-element="Label">Seats</label>
          <input data-element="Input" />
        </div>
      </uni-number-field>`);
    const agent = createAgent();
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await agent.act({
      steps: [{ ref: 'Seats', action: 'setValue', args: [5] }],
    });
    stop();
    expect(brief(changes)).toMatchObject([
      { key: 'value', previous: null, value: 5, source: 'agent' },
    ]);
  });

  it("reports an autocomplete's query, an agent's and a person's", async () => {
    const { container } = render(`
      <uni-combobox>
        <div data-uni="combobox">
          <label data-element="Label">Fruit</label>
          <div data-element="Wrapper">
            <input data-element="Input" />
            <button data-element="Button"></button>
          </div>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
              <div data-element="Option" data-key="banana">Banana</div>
            </div>
          </div>
        </div>
      </uni-combobox>`);
    const agent = createAgent();
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await agent.act({
      steps: [{ ref: 'Fruit', action: 'setQuery', args: ['ban'] }],
    });
    container.querySelector('input')!.focus();
    await keyboard.press('End');
    await keyboard.press('Backspace');
    stop();
    const queries = brief(changes).filter((change) => change.key === 'query');
    expect(queries).toMatchObject([
      { previous: '', value: 'ban', source: 'agent' },
      { previous: 'ban', value: 'ba', source: 'keyboard' },
    ]);
  });

  it('hears a component that mounts and changes before the code waits', async () => {
    const { container } = render(SWITCH);
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    container.querySelector('input')!.click();
    const later = document.createElement('div');
    later.innerHTML = SWITCH.replace('Wi-Fi', 'Bluetooth');
    document.body.append(later);
    later.querySelector('input')!.click();
    await new Promise(requestAnimationFrame);
    stop();
    expect(changes.map(({ label, key, value }) => [label, key, value])).toEqual(
      [
        ['Wi-Fi', 'checked', true],
        ['Bluetooth', 'checked', true],
      ],
    );
  });

  it('leaves out a component inside data-agent-hidden', async () => {
    const { container } = render(`<div data-agent-hidden>${SWITCH}</div>`);
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await pointer.click(container.querySelector('input')!);
    stop();
    expect(changes).toEqual([]);
  });
});

describe('elementOf', () => {
  it("finds a component's root by its ref, and nothing for an unknown ref", async () => {
    const { container } = render(SWITCH);
    const changes: ObservedChange[] = [];
    const stop = observe((change) => changes.push(change));
    await pointer.click(container.querySelector('input')!);
    stop();
    expect(elementOf(changes[0]!.ref)).toBe(
      container.querySelector('[data-uni="switch"]'),
    );
    expect(elementOf('c999')).toBeUndefined();
  });
});
