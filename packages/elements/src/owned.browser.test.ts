/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

import './autocomplete';
import './button';
import './checkbox';
import './checkbox-group';
import './combobox';
import './dialog';
import './field';
import './file-field';
import './form';
import './listbox';
import './number-field';
import './popover';
import './radio';
import './radio-group';
import './select';
import './slider';
import './splitter';
import './switch';
import './tabs';
import './text-field';
import './toggle-button';
import './tooltip';

/** The warning about attributes UniAria owns, without the prefix. */
const OWNED = /is written by UniAria/;

let spy: MockInstance<typeof console.warn>;
const containers: HTMLElement[] = [];

const warnings = () =>
  spy.mock.calls
    .map(([message]) => String(message).replace('[uniaria] ', ''))
    .filter((message) => OWNED.test(message));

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

describe('attributes UniAria owns in the markup', () => {
  it('lets the page hide a part that shows only later', async () => {
    // As the docs write it, for the time before the script, in which a
    // person chose a file.
    const template = document.createElement('template');
    template.innerHTML = `<uni-file-field><div data-uni="file-field">
      <label data-element="Trigger"><input data-element="Input" type="file" /></label>
      <button data-element="Clear" hidden>Clear</button></div></uni-file-field>`;
    const data = new DataTransfer();
    data.items.add(new File(['a'], 'a.txt'));
    template.content.querySelector('input')!.files = data.files;
    const container = mount('');
    container.append(template.content);
    await tick();
    expect(
      container.querySelector<HTMLElement>('[data-element="Clear"]')!.hidden,
    ).toBe(false);
    expect(warnings()).toEqual([]);
  });

  it('warns about a state attribute with another value, once', async () => {
    const container = mount(`
      <uni-toggle-button>
        <button data-uni="toggle-button" aria-pressed="true">Bold</button>
      </uni-toggle-button>`);
    const expected = [
      'toggle-button: "aria-pressed" on the root part is written by UniAria as "false", but the markup has "true". Set the matching attribute or property on <uni-toggle-button> instead, or drop it from the markup.',
    ];
    expect(warnings()).toEqual(expected);
    const root = container.querySelector('[data-uni]')!;
    expect(root.getAttribute('aria-pressed')).toBe('false');

    // A re-scan, and the host taken off the page and back while its state
    // changes, compare the element no more.
    const icon = document.createElement('span');
    icon.setAttribute('data-element', 'Icon');
    root.append(icon);
    await tick();
    const host = container.querySelector('uni-toggle-button')!;
    host.remove();
    host.setAttribute('default-selected', '');
    container.append(host);
    await tick();
    expect(warnings()).toEqual(expected);
  });

  it('leaves an attribute alone that holds the value UniAria writes', () => {
    mount(`
      <uni-toggle-button>
        <button data-uni="toggle-button" type="button" aria-pressed="false">
          Italic
        </button>
      </uni-toggle-button>`);
    expect(warnings()).toEqual([]);
  });

  it('warns about an attribute UniAria removes', () => {
    mount(`
      <uni-button>
        <button data-uni="button" aria-disabled="true">Save</button>
      </uni-button>`);
    expect(warnings()).toEqual([
      'button: "aria-disabled" on the root part is written by UniAria, which removes it, but the markup has "true". Set the matching attribute or property on <uni-button> instead, or drop it from the markup.',
    ]);
  });

  it('leaves values the element reads from its parts alone', () => {
    mount(`
      <uni-button>
        <a data-uni="button" href="#guide">Read the guide</a>
      </uni-button>
      <uni-checkbox>
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" name="terms" checked />
          <span data-element="Label">Accept the terms</span>
        </label>
      </uni-checkbox>
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">Name</label>
          <input data-element="Input" name="name" value="Ada" />
        </div>
      </uni-text-field>`);
    expect(warnings()).toEqual([]);
  });

  it('compares an item part’s id, and not a named part’s, once a list', () => {
    mount(`
      <uni-listbox>
        <div data-uni="listbox" id="my-listbox">
          <span data-element="Label" id="my-label">Fruit</span>
          <div data-element="List" id="fruit">
            <div data-element="Option" data-key="apple" id="apple">Apple</div>
            <div data-element="Option" data-key="banana" id="banana">Banana</div>
            <div data-element="Option" data-key="cherry">Cherry</div>
          </div>
        </div>
      </uni-listbox>`);
    expect(warnings()).toEqual([
      'listbox: "id" on the option part is written by UniAria as "fruit-option-apple", but the markup has "apple". Set the matching attribute or property on <uni-listbox> instead, or drop it from the markup.',
    ]);
  });

  it('compares an item part once, when rows swap keys too', async () => {
    const container = mount(`
      <uni-listbox>
        <div data-uni="listbox">
          <div data-element="List" id="vegetables">
            <div data-element="Option" data-key="leek">Leek</div>
            <div data-element="Option" data-key="onion">Onion</div>
          </div>
        </div>
      </uni-listbox>`);
    const [first, second] = container.querySelectorAll('[data-key]');
    expect(first!.id).toBe('vegetables-option-leek');
    // An index-keyed list rendering its rows in another order: each row
    // still holds the id written for its old key as it takes the other.
    first!.setAttribute('data-key', 'onion');
    first!.textContent = 'Onion';
    second!.setAttribute('data-key', 'leek');
    second!.textContent = 'Leek';
    await tick();
    expect(first!.id).toBe('vegetables-option-onion');
    expect(second!.id).toBe('vegetables-option-leek');
    expect(warnings()).toEqual([]);
  });
});

// The live demos' markup, as the site's pages show it before their scripts
// run.
describe('the documentation’s demos', () => {
  const demos = Object.entries(
    import.meta.glob<string>('../../../docs/**/demos/*.html', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, html]) => [path.replace('../../../', ''), html] as const);

  it('finds the demos', () => {
    expect(demos.length).toBeGreaterThan(20);
  });

  it.each(demos)('%s sets no attribute UniAria owns', async (_, html) => {
    mount(html);
    await tick();
    expect(warnings()).toEqual([]);
  });
});
