import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

import './checkbox';
import './checkbox-group';
import './popover';
import './select';
import './switch';
import './tabs';

/** The marker warnings, as they read without the `[uniaria]` prefix. */
const MARKER =
  /isn't one of its parts|is a part of|sits outside the root|isn't its root's marker|has no data-key|repeats an earlier one/;

let spy: MockInstance<typeof console.warn>;
const containers: HTMLElement[] = [];

/** The marker warnings logged since the test started. */
const warnings = () =>
  spy.mock.calls
    .map(([message]) => String(message).replace('[uniaria] ', ''))
    .filter((message) => MARKER.test(message));

function mount(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  containers.push(container);
  return container;
}

const tick = () => new Promise((resolve) => setTimeout(resolve));

// Each test makes its own mistakes: a warning shows once per page, and the
// file's tests share one.
beforeEach(() => {
  spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const container of containers.splice(0)) container.remove();
  spy.mockRestore();
});

describe('marker warnings', () => {
  it('suggests the part a data-element misspells, in letters or in case', () => {
    mount(`
      <uni-select>
        <button data-element="trigger">Region</button>
        <div data-element="List">
          <div data-element="Optoin" data-key="tokyo">Tokyo</div>
        </div>
      </uni-select>`);
    expect(warnings()).toEqual([
      'select: data-element="trigger" isn\'t one of its parts, so it is left alone. Did you mean data-element="Trigger"?',
      'select: data-element="Optoin" isn\'t one of its parts, so it is left alone. Did you mean data-element="Option"?',
    ]);
  });

  it('names the component whose part a data-element is', () => {
    mount(`
      <uni-select>
        <button data-element="Trigger">Region</button>
        <div data-element="Tab" data-key="tokyo">Tokyo</div>
      </uni-select>`);
    expect(warnings()).toEqual([
      'select: data-element="Tab" is a part of tabs, not of select, so it is left alone.',
    ]);
  });

  it('says how a part outside the root is marked', () => {
    mount(`
      <uni-popover>
        <button data-element="Trigger">Details</button>
        <div data-uni="popover">Panel</div>
      </uni-popover>`);
    expect(warnings()).toEqual([
      'popover: its trigger part sits outside the root, so it is marked data-uni-part="popover-trigger", not data-element="Trigger".',
    ]);
  });

  it('suggests the data-uni-part a marker misspells', () => {
    mount(`
      <uni-popover>
        <button data-uni-part="popover-triger">Details</button>
        <div data-uni="popover">Panel</div>
      </uni-popover>`);
    expect(warnings()).toEqual([
      'popover: data-uni-part="popover-triger" isn\'t one of its parts, so it is left alone. Did you mean data-uni-part="popover-trigger"?',
    ]);
  });

  it('suggests the root marker a data-uni misspells', () => {
    mount(`
      <uni-switch>
        <label data-uni="swtich">
          <input data-element="Input" type="checkbox" />
          Wi-Fi
        </label>
      </uni-switch>`);
    expect(warnings()).toEqual([
      'switch: data-uni="swtich" isn\'t its root\'s marker, so it has no root. Did you mean data-uni="switch"?',
    ]);
  });

  it('reports an item part without a data-key', () => {
    mount(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List">
            <button data-element="Tab">Account</button>
          </div>
        </div>
      </uni-tabs>`);
    expect(warnings()).toEqual([
      'tabs: the Tab part has no data-key, so it is left alone.',
    ]);
  });

  it('leaves a sub-element of the consumer’s own alone', () => {
    mount(`
      <uni-switch>
        <label data-uni="switch">
          <span data-element="Label">Bluetooth</span>
          <input data-element="Input" type="checkbox" />
          <span data-element="Indicator"><span data-element="Thumb"></span></span>
          <span data-element="Icon"></span>
        </label>
      </uni-switch>`);
    expect(warnings()).toEqual([]);
  });

  it('leaves the parts of a nested element, or of another component’s root, to them', () => {
    mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">
          <span data-element="Label">Notify me</span>
          <uni-checkbox>
            <label data-uni="checkbox">
              <input data-element="Input" type="checkbox" value="email" />
              <span data-element="Indicator"></span>
              <span data-element="Labl">Email</span>
            </label>
          </uni-checkbox>
          <label data-uni="checkbox">
            <input data-element="Input" type="checkbox" value="sms" />
            <span data-element="Indicator"></span>
            SMS
          </label>
        </div>
      </uni-checkbox-group>`);
    // Only the nested checkbox reports its own misspelled label.
    expect(warnings()).toEqual([
      'checkbox: data-element="Labl" isn\'t one of its parts, so it is left alone. Did you mean data-element="Label"?',
    ]);
  });

  it('leaves the root’s own data-element, which names it in the component around it', () => {
    mount(`
      <button data-uni-part="popover-trigger">Section</button>
      <uni-popover>
        <div data-uni="popover" data-element="Panel" popover="manual">
          <a href="#">Guide</a>
        </div>
      </uni-popover>`);
    expect(warnings()).toEqual([]);
  });

  it('leaves another component’s part name in a part’s content to the content', () => {
    mount(`
      <uni-popover>
        <button data-uni-part="popover-trigger">
          <span data-element="Indicator"></span>
          Details
        </button>
        <div data-uni="popover">Panel</div>
      </uni-popover>
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Examples">
            <button data-element="Tab" data-key="a">A</button>
          </div>
          <div data-element="Panel" data-key="a">
            <aside class="callout"><p data-element="Title">Note</p><p>Body</p></aside>
          </div>
        </div>
      </uni-tabs>`);
    expect(warnings()).toEqual([]);
  });

  it('still suggests the part a data-element misspells inside a part', () => {
    mount(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Examples">
            <button data-element="Tab" data-key="a">A</button>
            <button data-element="tab" data-key="b">B</button>
          </div>
        </div>
      </uni-tabs>`);
    expect(warnings()).toEqual([
      'tabs: data-element="tab" isn\'t one of its parts, so it is left alone. Did you mean data-element="Tab"?',
    ]);
  });

  it('reports each mistake once per page, however often it scans', async () => {
    const markup = `
      <uni-select>
        <button data-element="Trigger">Region</button>
        <div data-element="Lsit"></div>
      </uni-select>`;
    const first = mount(markup);
    mount(markup);
    const host = first.querySelector('uni-select')!;
    host.querySelector('button')!.setAttribute('data-element', 'Value');
    await tick();
    host.querySelector('button')!.setAttribute('data-element', 'Trigger');
    await tick();
    expect(warnings()).toEqual([
      'select: data-element="Lsit" isn\'t one of its parts, so it is left alone. Did you mean data-element="List"?',
    ]);
  });

  it('reports a mistake made after it connected', async () => {
    const container = mount(`
      <uni-select>
        <button data-element="Trigger">Region</button>
      </uni-select>`);
    expect(warnings()).toEqual([]);
    const empty = document.createElement('div');
    empty.setAttribute('data-element', 'Emtpy');
    container.querySelector('uni-select')!.append(empty);
    await tick();
    expect(warnings()).toEqual([
      'select: data-element="Emtpy" isn\'t one of its parts, so it is left alone. Did you mean data-element="Empty"?',
    ]);
  });
});
