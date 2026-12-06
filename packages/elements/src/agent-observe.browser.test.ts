import { createAgent, elementOf, observe } from '@uniaria/core/agent';
import type { ObservedChange } from '@uniaria/core/agent';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './slider';
import './switch';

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
