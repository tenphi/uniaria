import { createAgent } from '@uniaria/core/agent';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import type { UniChangeEvent } from './define-element';
import './slider';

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

const mark = (at: number) =>
  `<i class="mark" data-at="${at}" style="left: ${at}%"></i>`;

const thumb = (part: 'Thumb' | 'EndThumb', input: 'Input' | 'EndInput') =>
  `<div class="thumb" data-element="${part}"><input data-element="${input}" type="range" /></div>`;

function render(attributes: string, options: { isRange?: boolean } = {}) {
  const container = document.createElement('div');
  container.innerHTML = `${STYLE}
    <form>
      <uni-slider ${attributes}>
        <div class="root" data-uni="slider">
          <span data-element="Label">Price</span>
          <div class="track" data-element="Track">
            ${[20, 30, 60, 70, 75].map(mark).join('')}
            ${thumb('Thumb', 'Input')}
            ${options.isRange ? thumb('EndThumb', 'EndInput') : ''}
          </div>
        </div>
      </uni-slider>
      <button type="reset">Reset</button>
    </form>`;
  document.body.append(container);
  const host = container.querySelector('uni-slider')!;
  const at = (percent: number) =>
    container.querySelector<HTMLElement>(`[data-at="${percent}"]`)!;
  return { container, host, at };
}

/** Each change's value and reason, and each commit, in order. */
function record(host: Element) {
  const changes: { value: unknown; reason: string }[] = [];
  const commits: unknown[] = [];
  const commitReasons: string[] = [];
  host.addEventListener('valuechange', (event) => {
    const change = event as UniChangeEvent;
    changes.push({ value: change.detail, reason: change.reason });
  });
  host.addEventListener('valuecommit', (event) => {
    const commit = event as UniChangeEvent;
    commits.push(commit.detail);
    commitReasons.push(commit.reason);
  });
  return { changes, commits, commitReasons };
}

const input = (host: Element, part = 'Input') =>
  host.querySelector<HTMLInputElement>(`[data-element="${part}"]`)!;

describe('the reasons a change reports', () => {
  it('drag for a thumb, press for the track, step for a key', async () => {
    const { host, at } = render('default-value="50"');
    const { changes, commits, commitReasons } = record(host);
    await pointer.down(host.querySelector('.thumb')!);
    await pointer.move(at(70));
    await pointer.up();
    await pointer.click(at(30));
    input(host).focus();
    await keyboard.press('ArrowRight');
    // The test pointer moves in two steps.
    expect(changes).toEqual([
      { value: 60, reason: 'drag' },
      { value: 70, reason: 'drag' },
      { value: 30, reason: 'press' },
      { value: 31, reason: 'step' },
    ]);
    expect(commits).toEqual([70, 30, 31]);
    // A commit carries the reason of the change that ended.
    expect(commitReasons).toEqual(['drag', 'press', 'step']);
  });

  it('a tap on the track commits with the pointer as its source, as its change', async () => {
    const { host, at } = render('default-value="50"');
    const sources: string[] = [];
    for (const type of ['valuechange', 'valuecommit']) {
      host.addEventListener(type, (event) =>
        sources.push(`${type} ${(event as UniChangeEvent).source}`),
      );
    }
    await pointer.click(at(30));
    expect(sources).toEqual(['valuechange mouse', 'valuecommit mouse']);
  });

  it('a key still held when a press comes commits its own move, and the press its own', async () => {
    const { host, at } = render('default-value="50"');
    const { commits, commitReasons } = record(host);
    input(host).focus();
    await keyboard.down('ArrowRight');
    await keyboard.down('ArrowRight');
    await pointer.down(at(30));
    expect(commits).toEqual([52]);
    await keyboard.up('ArrowRight');
    // The press is still dragging.
    expect(host.instance.getState().isDragging).toBe(true);
    await pointer.up();
    expect(commits).toEqual([52, 30]);
    expect(commitReasons).toEqual(['step', 'press']);
  });

  it('drag for Escape, back to where the drag started, with no commit', async () => {
    const { host, at } = render('default-value="50"');
    const { changes, commits } = record(host);
    await pointer.down(host.querySelector('.thumb')!);
    await pointer.move(at(70));
    await keyboard.press('Escape');
    await pointer.up();
    expect(changes).toEqual([
      { value: 60, reason: 'drag' },
      { value: 70, reason: 'drag' },
      { value: 50, reason: 'drag' },
    ]);
    expect(commits).toEqual([]);
  });

  it('drag for the window losing focus, back to where the drag started, with no commit', async () => {
    const { host, at } = render('default-value="50"');
    const { changes, commits } = record(host);
    await pointer.down(host.querySelector('.thumb')!);
    await pointer.move(at(70));
    window.dispatchEvent(new FocusEvent('blur'));
    await pointer.up();
    expect(changes).toEqual([
      { value: 60, reason: 'drag' },
      { value: 70, reason: 'drag' },
      { value: 50, reason: 'drag' },
    ]);
    expect(commits).toEqual([]);
  });

  it('puts back a track press that never moved when the window loses focus', async () => {
    const { host, at } = render('default-value="50"');
    const { changes, commits } = record(host);
    await pointer.down(at(30));
    window.dispatchEvent(new FocusEvent('blur'));
    await pointer.up();
    expect(changes).toEqual([
      { value: 30, reason: 'press' },
      { value: 50, reason: 'drag' },
    ]);
    expect(commits).toEqual([]);
  });

  it('commits what a drag reached when the browser cancels the pointer', () => {
    const { host, at } = render('default-value="50"');
    const { changes, commits } = record(host);
    const send = (type: string, target: Element, on: EventTarget = target) => {
      const box = target.getBoundingClientRect();
      on.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 9,
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          buttons: 1,
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: box.left + box.width / 2,
          clientY: box.top + box.height / 2,
        }),
      );
    };
    send('pointerdown', host.querySelector('.thumb')!);
    send('pointermove', at(70), document);
    send('pointercancel', at(70), document);
    expect(changes).toEqual([{ value: 70, reason: 'drag' }]);
    expect(commits).toEqual([70]);
  });

  it('commits a track press that never moved when the element goes, and no release after', async () => {
    const { host, at } = render('default-value="50"');
    const { commits, commitReasons } = record(host);
    await pointer.down(at(30));
    host.remove();
    expect(commits).toEqual([30]);
    expect(commitReasons).toEqual(['press']);
    await pointer.up();
    expect(commits).toEqual([30]);
  });

  it('commits what a held key moved when it stops', async () => {
    const { host } = render('default-value="50"');
    const { commits, commitReasons } = record(host);
    input(host).focus();
    await keyboard.down('ArrowRight');
    await keyboard.down('ArrowRight');
    // Stopped with focus still on the input, as an adapter may stop it
    // first: removing the element commits as focus leaves in Chromium.
    host.instance.stop();
    expect(commits).toEqual([52]);
    expect(commitReasons).toEqual(['step']);
    await keyboard.up('ArrowRight');
    expect(commits).toEqual([52]);
  });

  it("input for a screen reader's adjustment, which commits at once", () => {
    const { host } = render('default-value="50"');
    const { changes, commits } = record(host);
    const range = input(host);
    range.value = '60';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(changes).toEqual([{ value: 60, reason: 'input' }]);
    expect(commits).toEqual([60]);
  });

  it('reset for a form reset, which commits nothing', async () => {
    const { host, container, at } = render('default-value="50" name="price"');
    const { changes, commits } = record(host);
    await pointer.click(at(70));
    await pointer.click(container.querySelector('button')!);
    expect(changes).toEqual([
      { value: 70, reason: 'press' },
      { value: 50, reason: 'reset' },
    ]);
    expect(commits).toEqual([70]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(input(host).value).toBe('50');
  });
});

describe('the element', () => {
  it('reads a range from JSON in its attribute, and submits both ends', () => {
    const { host, container } = render(
      'default-value="[20, 75]" name="price"',
      {
        isRange: true,
      },
    );
    expect((host as unknown as { value: unknown }).value).toEqual([20, 75]);
    const data = new FormData(container.querySelector('form')!);
    expect(data.getAll('price')).toEqual(['20', '75']);
    expect(input(host, 'EndInput').min).toBe('20');
  });

  it("lays the inputs over the thumbs, and yields to the consumer's styles", () => {
    const { host } = render('default-value="50"');
    const range = input(host);
    expect(range.style.opacity).toBe('0');
    expect(range.style.position).toBe('absolute');
    const grip = host.querySelector<HTMLElement>('.thumb')!;
    expect(grip.style.touchAction).toBe('none');

    const own = render('default-value="50"');
    own.host.remove();
    const owned = own.host.querySelector<HTMLElement>('.thumb')!;
    owned.style.touchAction = 'pan-y';
    input(own.host).style.opacity = '0.5';
    own.container.querySelector('form')!.prepend(own.host);
    expect(owned.style.touchAction).toBe('pan-y');
    expect(input(own.host).style.opacity).toBe('0.5');
    expect(input(own.host).style.position).toBe('absolute');
  });
});

describe('the agent', () => {
  it('lists a range with its bounds and step, and sets both ends', async () => {
    const { host } = render('default-value="[20, 75]"', { isRange: true });
    const { commits } = record(host);
    const agent = createAgent();
    expect(agent.snapshot()).toContainEqual(
      expect.objectContaining({
        component: 'slider',
        label: 'Price',
        value: [20, 75],
        min: 0,
        max: 100,
        step: 1,
        actions: ['setValue'],
      }),
    );
    const result = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[30, 60]] }],
    });
    expect(result.error).toBeUndefined();
    expect((host as unknown as { value: unknown }).value).toEqual([30, 60]);
    expect(commits).toEqual([[30, 60]]);
  });

  it('refuses a number for a range, and a value out of range', async () => {
    render('default-value="[20, 75]"', { isRange: true });
    const agent = createAgent();
    const single = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [40] }],
    });
    expect(single.error?.message).toContain(
      'a list of 2 numbers, one for each thumb',
    );
    const far = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[10, 200]] }],
    });
    expect(far.error?.message).toContain('numbers from 0 to 100, not 200');
  });

  it('takes a list in any order, as the thumbs keep it', async () => {
    const { host } = render('default-value="[20, 75]"', { isRange: true });
    const { commits } = record(host);
    const agent = createAgent();
    const moved = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[60, 30]] }],
    });
    expect(moved.error).toBeUndefined();
    expect((host as unknown as { value: unknown }).value).toEqual([30, 60]);
    expect(commits).toEqual([[30, 60]]);
    const same = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[60, 30]] }],
    });
    expect(same.error).toBeUndefined();
    expect(commits).toHaveLength(1);
  });

  it('says why a list landed elsewhere: the gap, or the steps', async () => {
    const { host } = render(
      'default-value="[20, 75]" min-steps-between-thumbs="10"',
      { isRange: true },
    );
    const agent = createAgent();
    const close = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[50, 55]] }],
    });
    expect(close.error?.message).toContain(
      'took [50,60], not [50,55]: its thumbs stay at least a set distance apart',
    );
    expect(close.error?.message).not.toContain('steps of');
    expect((host as unknown as { value: unknown }).value).toEqual([50, 60]);
    host.setAttribute('step', '5');
    host.setAttribute('min-steps-between-thumbs', '0');
    const between = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[22, 73]] }],
    });
    expect(between.error?.message).toContain(
      'took [20,75], not [22,73]: it moves in steps of 5',
    );
  });

  it('asks a one-thumb list for a list of one number', async () => {
    const { host } = render('default-value="[40]"');
    const agent = createAgent();
    const bare = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [50] }],
    });
    expect(bare.error?.message).toContain('a list of one number');
    expect(bare.error?.message).not.toContain('1 numbers');
    const listed = await agent.act({
      steps: [{ ref: 'Price', action: 'setValue', args: [[50]] }],
    });
    expect(listed.error).toBeUndefined();
    expect((host as unknown as { value: unknown }).value).toEqual([50]);
  });

  it('says where a value between steps landed', async () => {
    const { host } = render('default-value="50" step="5"');
    const result = await createAgent().act({
      steps: [{ ref: 'Price', action: 'setValue', args: [72] }],
    });
    expect(result.error?.message).toContain(
      'took 70, not 72: it moves in steps of 5',
    );
    expect((host as unknown as { value: unknown }).value).toBe(70);
  });
});
