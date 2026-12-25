/*
 * Portions adapted from UI SDK (packages/core/test/check-pattern.test.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * `checkPattern` on hand-written widgets, with real keys: markup that
 * follows its APG pattern passes, and markup broken the ways patterns break
 * fails with every problem in one error. UniAria's own components are
 * checked in `@uniaria/elements`.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { releaseInput } from '../conformance/input';
import { checkPattern } from './check-pattern';
import type { Pattern } from './check-pattern';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render(
  markup: string,
  parent: ParentNode = document.body,
): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = markup.trim();
  parent.append(container);
  return container.firstElementChild as HTMLElement;
}

/** An open shadow root on a new element in the page. */
function shadowRoot(): ShadowRoot {
  const host = document.createElement('div');
  document.body.append(host);
  return host.attachShadow({ mode: 'open' });
}

/** The element that has focus in the tree `el` is in. */
const activeIn = (el: Element): Element | null =>
  (el.getRootNode() as Document | ShadowRoot).activeElement;

interface RoveOptions {
  readonly next?: string;
  readonly previous?: string;
  /** Whether Home and End move too. */
  readonly hasHomeEnd?: boolean;
  /** Whether arrows wrap past the ends, else stop there. */
  readonly shouldWrap?: boolean;
  readonly onMove?: (item: HTMLElement) => void;
}

/**
 * Roving focus done by hand: arrows, and Home and End unless left out, move
 * focus and the tab stop among `selector`'s items, wrapping unless told not
 * to, and `onMove` runs on the item they reach.
 */
function rove(
  container: HTMLElement,
  selector: string,
  {
    next = 'ArrowDown',
    previous = 'ArrowUp',
    hasHomeEnd = true,
    shouldWrap = true,
    onMove,
  }: RoveOptions = {},
): HTMLElement {
  container.addEventListener('keydown', (event) => {
    const items = [...container.querySelectorAll<HTMLElement>(selector)];
    const index = items.indexOf(activeIn(container) as HTMLElement);
    const moves: Record<string, number> = {
      [next]: index + 1,
      [previous]: index - 1,
      ...(hasHomeEnd ? { Home: 0, End: items.length - 1 } : {}),
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const target = shouldWrap
      ? items[(move + items.length) % items.length]!
      : items[Math.min(Math.max(move, 0), items.length - 1)]!;
    for (const item of items) item.tabIndex = item === target ? 0 : -1;
    target.focus();
    onMove?.(target);
  });
  return container;
}

/** The error `checkPattern` throws, as text. */
async function problemsOf(root: Element, pattern: Pattern): Promise<string> {
  const error = await checkPattern(root, pattern).then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(Error);
  return (error as Error).message;
}

/**
 * A disclosure button that toggles its panel on click, which Enter and Space
 * send.
 */
function disclosure(markup: string): HTMLElement {
  const root = render(markup);
  const button = root.querySelector('button, input')!;
  const panel = root.querySelector<HTMLElement>('[data-panel]');
  button.addEventListener('click', () => {
    const isExpanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!isExpanded));
    if (panel) panel.hidden = isExpanded;
  });
  return root;
}

/**
 * Tabs with automatic activation: a tab that takes focus is selected and shows
 * its panel.
 */
function tabs(
  listAttributes: string,
  parent: ParentNode = document.body,
): HTMLElement {
  const root = render(
    `
    <div>
      <div role="tablist" ${listAttributes}>
        <button role="tab" id="tab-a" aria-selected="true" aria-controls="panel-a" tabindex="0">Account</button>
        <button role="tab" id="tab-b" aria-selected="false" aria-controls="panel-b" tabindex="-1">Password</button>
        <button role="tab" id="tab-c" aria-selected="false" aria-controls="panel-c" tabindex="-1">Billing</button>
      </div>
      <div role="tabpanel" id="panel-a" aria-labelledby="tab-a">Account panel</div>
      <div role="tabpanel" id="panel-b" aria-labelledby="tab-b" hidden>Password panel</div>
      <div role="tabpanel" id="panel-c" aria-labelledby="tab-c" hidden>Billing panel</div>
    </div>`,
    parent,
  );
  const tree = root.getRootNode() as Document | ShadowRoot;
  rove(root.querySelector('[role=tablist]')!, '[role=tab]', {
    next: 'ArrowRight',
    previous: 'ArrowLeft',
    onMove: (tab) => {
      for (const other of root.querySelectorAll('[role=tab]')) {
        const isActive = other === tab;
        other.setAttribute('aria-selected', String(isActive));
        const panel = tree.getElementById(
          other.getAttribute('aria-controls')!,
        )!;
        panel.hidden = !isActive;
      }
    },
  });
  return root;
}

function toolbar(hasHomeEnd: boolean): HTMLElement {
  return rove(
    render(`
      <div role="toolbar" aria-label="Format">
        <button type="button" tabindex="-1">Bold</button>
        <button type="button" tabindex="0">Italic</button>
        <button type="button" tabindex="-1">Underline</button>
      </div>`),
    'button',
    { next: 'ArrowRight', previous: 'ArrowLeft', hasHomeEnd },
  );
}

/**
 * A tag group of Apple, Banana and Cherry: rows of a named grid, each
 * named and holding its cell, Banana's with a remove button that keeps out
 * of the tab order. Every arrow, Home and End move between them.
 */
function tagGroup(row: (key: string, name: string) => string): HTMLElement {
  const root = render(`
    <div role="grid" aria-label="Fruit">${['Apple', 'Banana', 'Cherry']
      .map((name) => row(name.toLowerCase(), name))
      .join('')}
    </div>`);
  root.querySelector<HTMLElement>('[role=row]')!.tabIndex = 0;
  rove(root, '[role=row]', { next: 'ArrowRight', previous: 'ArrowLeft' });
  return rove(root, '[role=row]', { hasHomeEnd: false });
}

interface TagFieldOptions {
  /** The input's attributes, a label's `for` its id. */
  readonly inputAttributes?: string;
  /** The tag list's attributes; it is `hidden` with no tag unless given. */
  readonly listAttributes?: string;
  /** Whether Backspace in the empty input removes the last tag. */
  readonly shouldBackspaceRemove?: boolean;
}

/**
 * A tag field for recipients: an input and a named grid of `names` as
 * tags, each with a remove button that keeps out of the tab order, the
 * first tag the tab stop. Backspace in the empty input focuses the last
 * tag, or removes it when told to.
 */
function tagField(
  names: readonly string[],
  {
    inputAttributes = 'id="to"',
    listAttributes = names.length ? '' : 'hidden',
    shouldBackspaceRemove = false,
  }: TagFieldOptions = {},
): HTMLElement {
  const root = render(`
    <div>
      <label for="to">Recipients</label>
      <div role="grid" aria-label="Recipients" ${listAttributes}>${names
        .map(
          (name, index) => `
        <div role="row" id="${name.toLowerCase()}" aria-label="${name}" tabindex="${index ? -1 : 0}">
          <div role="gridcell">${name}<button type="button" tabindex="-1" aria-label="Remove ${name}">×</button></div>
        </div>`,
        )
        .join('')}
      </div>
      <input ${inputAttributes} />
    </div>`);
  const input = root.querySelector('input')!;
  input.addEventListener('keydown', (event) => {
    const last = [...root.querySelectorAll<HTMLElement>('[role=row]')].at(-1);
    if (event.key !== 'Backspace' || input.value || !last) return;
    event.preventDefault();
    if (shouldBackspaceRemove) last.remove();
    else last.focus();
  });
  return root;
}

/**
 * A radio group of Small, Medium and Large, whose radios `checked` checks,
 * with the checked one, else the one at `stop`, taking Tab. Arrows and
 * Space check the radio they reach.
 */
function radioGroup(checked: readonly boolean[], stop = 0): HTMLElement {
  const tabStop = checked.includes(true) ? checked.indexOf(true) : stop;
  const radios = ['Small', 'Medium', 'Large'].map(
    (name, index) =>
      `<div role="radio" aria-checked="${checked[index] ?? false}" tabindex="${index === tabStop ? 0 : -1}">${name}</div>`,
  );
  const root = render(
    `<div role="radiogroup" aria-label="Size">${radios.join('')}</div>`,
  );
  const check = (radio: HTMLElement) => {
    for (const other of root.querySelectorAll('[role=radio]')) {
      other.setAttribute('aria-checked', String(other === radio));
    }
  };
  // Right and Left move too, as the pattern's arrows do.
  rove(root, '[role=radio]', { hasHomeEnd: false, onMove: check });
  rove(root, '[role=radio]', {
    next: 'ArrowRight',
    previous: 'ArrowLeft',
    hasHomeEnd: false,
    onMove: check,
  });
  root.addEventListener('keydown', (event) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    check(event.target as HTMLElement);
  });
  return root;
}

/** A menubar of three items, which `options` move among. */
function menubar(options: RoveOptions): HTMLElement {
  return rove(
    render(`
      <div role="menubar" aria-label="Editor">
        <div role="menuitem" tabindex="0">File</div>
        <div role="menuitem" tabindex="-1">Edit</div>
        <div role="menuitem" tabindex="-1">View</div>
      </div>`),
    '[role=menuitem]',
    { next: 'ArrowRight', previous: 'ArrowLeft', ...options },
  );
}

/**
 * An open menu and the button that opens it, whose Enter runs an item's
 * action into `actions`. `options` move among its items, which typeahead
 * reaches too.
 */
function menuButton(actions: string[], options?: RoveOptions): HTMLElement {
  const root = render(`
    <div>
      <button type="button" id="edit" aria-haspopup="menu" aria-expanded="true" aria-controls="edit-menu">Edit</button>
      <div role="menu" id="edit-menu" aria-labelledby="edit">
        <div role="menuitem" tabindex="-1">Cut</div>
        <div role="menuitem" tabindex="-1">Copy</div>
        <div role="menuitem" tabindex="-1">Paste</div>
      </div>
    </div>`);
  const trigger = root.querySelector<HTMLElement>('#edit')!;
  const menu = root.querySelector<HTMLElement>('[role=menu]')!;
  const items = [...menu.querySelectorAll<HTMLElement>('[role=menuitem]')];
  const setOpen = (isOpen: boolean) => {
    menu.hidden = !isOpen;
    trigger.setAttribute('aria-expanded', String(isOpen));
    (isOpen ? items[0]! : trigger).focus();
  };
  trigger.addEventListener('click', () =>
    setOpen(trigger.getAttribute('aria-expanded') !== 'true'),
  );
  rove(menu, '[role=menuitem]', options);
  menu.addEventListener('keydown', (event) => {
    const item = event.target as HTMLElement;
    const match = items.find((other) =>
      other.textContent!.toLowerCase().startsWith(event.key),
    );
    if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      actions.push(item.textContent!);
      setOpen(false);
    } else if (event.key.length === 1 && match) {
      match.focus();
    }
  });
  items[0]!.focus();
  return root;
}

/**
 * A listbox whose selection follows focus, with arrows, Home, End and
 * typeahead. `state` says which option is selected.
 */
function listbox(
  markup: string,
  state: 'aria-selected' | 'aria-checked' = 'aria-selected',
): HTMLElement {
  const root = render(markup);
  const select = (option: HTMLElement) => {
    for (const other of root.querySelectorAll('[role=option]')) {
      other.setAttribute(state, String(other === option));
    }
  };
  rove(root, '[role=option]', { onMove: select });
  root.addEventListener('keydown', (event) => {
    const match = [...root.querySelectorAll<HTMLElement>('[role=option]')].find(
      (option) => option.textContent!.toLowerCase().startsWith(event.key),
    );
    if (event.key.length !== 1 || !match) return;
    for (const option of root.querySelectorAll<HTMLElement>('[role=option]')) {
      option.tabIndex = option === match ? 0 : -1;
    }
    match.focus();
    select(match);
  });
  return root;
}

describe('widgets that follow their pattern pass', () => {
  it('a disclosure, whose Enter and Space toggle it', async () => {
    const root = disclosure(`
      <div>
        <button type="button" aria-expanded="false" aria-controls="details">Details</button>
        <div id="details" data-panel hidden>Ships in two days.</div>
      </div>`);
    await checkPattern(root, 'disclosure');
    expect(root.querySelector('button')!.getAttribute('aria-expanded')).toBe(
      'false',
    );
  });

  it('a disclosure beside a toggle that styles hide', async () => {
    const root = disclosure(`
      <div>
        <button type="button" aria-expanded="false" aria-controls="details">Details</button>
        <button type="button" aria-expanded="false" style="display: none">Menu</button>
        <div id="details" data-panel hidden>Ships in two days.</div>
      </div>`);
    // The hidden toggle comes first, as a small screen's menu button may.
    root.prepend(root.querySelector('[style]')!);
    await checkPattern(root, 'disclosure');
  });

  it('a disclosure that is a button input, named by its value', async () => {
    const root = disclosure(`
      <div>
        <input type="button" value="Details" aria-expanded="false" aria-controls="details" />
        <div id="details" data-panel hidden>Ships in two days.</div>
      </div>`);
    await checkPattern(root, 'disclosure');
  });

  it('a disclosure named by an element with an empty aria-label', async () => {
    const root = disclosure(`
      <div>
        <h3 id="shipping" aria-label="">Shipping</h3>
        <button type="button" aria-labelledby="shipping" aria-expanded="false"></button>
      </div>`);
    await checkPattern(root, 'disclosure');
  });

  it('a toolbar, with arrows, Home and End', async () => {
    const root = toolbar(true);
    await checkPattern(root, 'toolbar');
    expect(document.activeElement).toBe(root.querySelectorAll('button')[1]);
  });

  it('a tag group, whose arrows, Home and End move between tags', async () => {
    const root = tagGroup(
      (key, name) => `
        <div role="row" id="${key}" aria-labelledby="${key}-label" tabindex="-1">
          <div role="gridcell">
            <span id="${key}-label">${name}</span>
            ${key === 'banana' ? `<button type="button" tabindex="-1" aria-label="Remove" aria-labelledby="${key}-remove ${key}-label" id="${key}-remove">×</button>` : ''}
          </div>
        </div>`,
    );
    await checkPattern(root, 'tag-group');
    expect(document.activeElement).toBe(root.querySelector('#apple'));
  });

  it('a tag field, whose Backspace in the empty input reaches the last tag', async () => {
    const root = tagField(['Ana', 'Bo', 'Cara']);
    await checkPattern(root, 'tag-field');
    // Focus goes back to the input after Backspace.
    expect(document.activeElement).toBe(root.querySelector('input'));
    expect(root.querySelectorAll('[role=row]')).toHaveLength(3);
  });

  it('a tag field with no tag, its tag list hidden', async () => {
    await checkPattern(tagField([]), 'tag-field');
  });

  it('a tag field with text typed, where Backspace edits the text', async () => {
    const root = tagField(['Ana'], { inputAttributes: 'id="to" value="Bo"' });
    await checkPattern(root, 'tag-field');
    expect(root.querySelector('input')!.value).toBe('Bo');
  });

  it('a toolbar with an action shown only on hover, which keys skip', async () => {
    const root = rove(
      render(`
        <div role="toolbar" aria-label="Message">
          <button type="button" tabindex="0">Reply</button>
          <button type="button" tabindex="-1">Forward</button>
          <button type="button" style="visibility: hidden">Delete</button>
        </div>`),
      'button:not([style])',
      { next: 'ArrowRight', previous: 'ArrowLeft' },
    );
    await checkPattern(root, 'toolbar');
  });

  it('a toolbar that leaves its controls in the tab order and moves Tab past them', async () => {
    const root = render(`
      <div role="toolbar" aria-label="Format">
        <button type="button">Bold</button>
        <div role="separator" aria-orientation="vertical"></div>
        <button type="button">Italic</button>
        <button type="button">Underline</button>
      </div>`);
    rove(root, 'button', { next: 'ArrowRight', previous: 'ArrowLeft' });
    for (const button of root.querySelectorAll('button')) button.tabIndex = 0;
    // A focus manager: Tab goes to the edge first, then on from there.
    root.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const buttons = root.querySelectorAll('button');
      buttons[event.shiftKey ? 0 : buttons.length - 1]!.focus();
    });
    await checkPattern(root, 'toolbar');
  });

  it('tabs that activate on focus, with the active tab back after', async () => {
    const root = tabs('aria-label="Settings"');
    await checkPattern(root, 'tabs');
    expect(root.querySelector('#tab-a')!.getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('tabs inside a shadow root, where the document sees only the host', async () => {
    const root = tabs('aria-label="Settings"', shadowRoot());
    await checkPattern(root, 'tabs');
    expect(activeIn(root)).toBe(root.querySelector('#tab-a'));
  });

  it('tabs right to left, whose arrows swap', async () => {
    const root = render(`
      <div dir="rtl">
        <div role="tablist" aria-label="Settings">
          <button role="tab" id="tab-a" aria-selected="true" aria-controls="panel" tabindex="0">Account</button>
          <button role="tab" id="tab-b" aria-selected="false" tabindex="-1">Password</button>
        </div>
        <div role="tabpanel" id="panel" aria-labelledby="tab-a">Panel</div>
      </div>`);
    const list = root.querySelector<HTMLElement>('[role=tablist]')!;
    rove(list, '[role=tab]', {
      next: 'ArrowLeft',
      previous: 'ArrowRight',
      onMove: (tab) => {
        for (const other of list.querySelectorAll('[role=tab]')) {
          other.setAttribute('aria-selected', String(other === tab));
          if (other === tab) other.setAttribute('aria-controls', 'panel');
          else other.removeAttribute('aria-controls');
        }
        root
          .querySelector('[role=tabpanel]')!
          .setAttribute('aria-labelledby', tab.id);
      },
    });
    await checkPattern(root, 'tabs');
  });

  it('a listbox, with selection that follows focus and typeahead', async () => {
    const root = listbox(`
      <div role="listbox" aria-label="Fruit">
        <div role="option" aria-selected="false" tabindex="-1">Apple</div>
        <div role="option" aria-selected="true" tabindex="0">Banana</div>
        <div role="option" aria-selected="false" tabindex="-1">Cherry</div>
      </div>`);
    await checkPattern(root, 'listbox');
    expect(root.querySelector('[aria-selected=true]')!.textContent).toBe(
      'Banana',
    );
  });

  it('a single-select listbox whose options say aria-checked', async () => {
    const root = listbox(
      `
      <div role="listbox" aria-label="Size">
        <div role="option" aria-checked="true" tabindex="0">Small</div>
        <div role="option" aria-checked="false" tabindex="-1">Medium</div>
        <div role="option" aria-checked="false" tabindex="-1">Large</div>
      </div>`,
      'aria-checked',
    );
    await checkPattern(root, 'listbox');
    expect(root.querySelector('[aria-checked=true]')!.textContent).toBe(
      'Small',
    );
  });

  it('a listbox whose option holds a button that styles hide', async () => {
    const root = listbox(`
      <div role="listbox" aria-label="Fruit">
        <div role="option" aria-selected="true" tabindex="0">Apple <button type="button" style="display: none">Remove</button></div>
        <div role="option" aria-selected="false" tabindex="-1">Banana</div>
      </div>`);
    await checkPattern(root, 'listbox');
  });

  it("an open combobox's unnamed listbox, whose keys go to the combobox", async () => {
    const root = render(`
      <div>
        <div role="combobox" tabindex="0" aria-label="Fruit" aria-haspopup="listbox"
          aria-expanded="true" aria-controls="fruit" aria-activedescendant="apple">Apple</div>
        <div role="listbox" id="fruit">
          <div role="option" id="apple" aria-selected="true">Apple</div>
          <div role="option" id="banana" aria-selected="false">Banana</div>
          <div role="option" id="cherry" aria-selected="false">Cherry</div>
        </div>
      </div>`);
    const box = root.querySelector<HTMLElement>('[role=combobox]')!;
    const options = [...root.querySelectorAll('[role=option]')];
    // Selection follows the active option, as in a select-only combobox.
    box.addEventListener('keydown', (event) => {
      const index = options.findIndex(
        (option) => option.id === box.getAttribute('aria-activedescendant'),
      );
      const match = options.findIndex((option) =>
        option.textContent!.toLowerCase().startsWith(event.key),
      );
      const moves: Record<string, number> = {
        ArrowDown: Math.min(index + 1, options.length - 1),
        ArrowUp: Math.max(index - 1, 0),
        Home: 0,
        End: options.length - 1,
      };
      const move =
        event.key.length === 1 && match >= 0 ? match : moves[event.key];
      if (move === undefined) return;
      event.preventDefault();
      const active = options[move]!;
      box.setAttribute('aria-activedescendant', active.id);
      box.textContent = active.textContent;
      for (const option of options) {
        option.setAttribute('aria-selected', String(option === active));
      }
    });
    await checkPattern(root.querySelector('[role=listbox]')!, 'listbox');
    expect(box.getAttribute('aria-activedescendant')).toBe('apple');
  });

  it("an editable combobox's listbox, whose Home, End and letters edit the text", async () => {
    const root = render(`
      <div>
        <input role="combobox" aria-label="Fruit" aria-autocomplete="list"
          aria-expanded="true" aria-controls="fruit" />
        <div role="listbox" id="fruit">
          <div role="option" id="apple" aria-selected="false">Apple</div>
          <div role="option" id="banana" aria-selected="false">Banana</div>
          <div role="option" id="cherry" aria-selected="false">Cherry</div>
        </div>
      </div>`);
    const input = root.querySelector('input')!;
    const options = [...root.querySelectorAll('[role=option]')];
    // Down and Up move the active option, and past either end give focus
    // back to the text, as the APG's editable combobox does.
    input.addEventListener('keydown', (event) => {
      const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
      const step = steps[event.key];
      if (!step) return;
      event.preventDefault();
      const index = options.findIndex(
        (option) => option.id === input.getAttribute('aria-activedescendant'),
      );
      const active =
        options[index < 0 ? (step > 0 ? 0 : options.length - 1) : index + step];
      for (const option of options) {
        option.setAttribute('aria-selected', String(option === active));
      }
      if (active) input.setAttribute('aria-activedescendant', active.id);
      else input.removeAttribute('aria-activedescendant');
    });
    await checkPattern(root.querySelector('[role=listbox]')!, 'listbox');
    expect(input.value).toBe('');
  });

  it('a radio group, whose arrows move and check', async () => {
    const root = radioGroup([false, true, false]);
    await checkPattern(root, 'radio-group');
    expect(root.querySelector('[aria-checked=true]')!.textContent).toBe(
      'Medium',
    );
  });

  it('a radio group with none checked, whose first radio takes Tab', async () => {
    await checkPattern(radioGroup([false, false, false]), 'radio-group');
  });

  it('a menu button and its open menu, with Escape and Enter', async () => {
    const actions: string[] = [];
    const root = menuButton(actions);
    await checkPattern(root, 'menu');
    expect(actions).toEqual(['Cut']);
    expect(root.querySelector<HTMLElement>('[role=menu]')!.hidden).toBe(false);
  });

  it('a menu that a search field drives', async () => {
    const root = render(`<div>
      <input type="search" aria-label="Search commands" aria-controls="commands">
      <div role="menu" id="commands" aria-label="Commands">
        <div role="menuitem" id="new">New</div>
        <div role="menuitem" id="open" aria-disabled="true">Open</div>
        <div role="menuitem" id="save">Save</div>
      </div></div>`);
    const input = root.querySelector('input')!;
    const ids = ['new', 'open', 'save'];
    let at = 0;
    input.addEventListener('keydown', (event) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      at = (at + step + ids.length) % ids.length;
      input.setAttribute('aria-activedescendant', ids[at]!);
    });
    input.focus();
    await checkPattern(root, 'menu');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
  });

  it('a menu whose arrows wrap, without Home and End', async () => {
    const actions: string[] = [];
    await checkPattern(menuButton(actions, { hasHomeEnd: false }), 'menu');
    expect(actions).toEqual(['Cut']);
  });

  it('a menu whose arrows stop at the ends, with Home and End', async () => {
    const actions: string[] = [];
    await checkPattern(menuButton(actions, { shouldWrap: false }), 'menu');
    expect(actions).toEqual(['Cut']);
  });

  it("a menubar in the APG's markup, whose items name no menu", async () => {
    const root = render(`
      <ul role="menubar" aria-label="Site">
        <li role="none">
          <a role="menuitem" href="#about" aria-haspopup="true" aria-expanded="false" tabindex="0">About</a>
          <ul role="menu" aria-label="About" hidden>
            <li role="none"><a role="menuitem" href="#overview" tabindex="-1">Overview</a></li>
            <li role="none"><a role="menuitem" href="#history" tabindex="-1">History</a></li>
          </ul>
        </li>
        <li role="none"><a role="menuitem" href="#blog" tabindex="-1">Blog</a></li>
        <li role="none"><a role="menuitem" href="#contact" tabindex="-1">Contact</a></li>
      </ul>`);
    const about = root.querySelector<HTMLElement>('[aria-haspopup]')!;
    const menu = root.querySelector<HTMLElement>('[role=menu]')!;
    const setOpen = (isOpen: boolean) => {
      menu.hidden = !isOpen;
      about.setAttribute('aria-expanded', String(isOpen));
      (isOpen ? menu.querySelector<HTMLElement>('a')! : about).focus();
    };
    rove(root, ':scope > li > a', {
      next: 'ArrowRight',
      previous: 'ArrowLeft',
    });
    root.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' && event.target === about) setOpen(true);
      if (event.key === 'Escape' && menu.contains(event.target as Node)) {
        setOpen(false);
      }
    });
    await checkPattern(root, 'menubar');
    expect(menu.hidden).toBe(true);
  });

  it('a menubar whose arrows stop at the ends, with Home and End', async () => {
    const root = menubar({ shouldWrap: false });
    await checkPattern(root, 'menubar');
    expect(document.activeElement!.textContent).toBe('File');
  });

  it('a menubar whose arrows wrap, without Home and End', async () => {
    await checkPattern(menubar({ hasHomeEnd: false }), 'menubar');
  });

  it('a non-modal dialog last in the page, whose Tab leaves the page', async () => {
    const root = render(`
      <div>
        <button type="button" aria-controls="share" aria-expanded="true">Share</button>
        <div role="dialog" id="share" aria-label="Share">
          <button type="button">Copy link</button>
          <button type="button">Email</button>
        </div>
      </div>`);
    const trigger = root.querySelector<HTMLElement>('button')!;
    const popup = root.querySelector<HTMLElement>('[role=dialog]')!;
    const setOpen = (isOpen: boolean) => {
      popup.hidden = !isOpen;
      trigger.setAttribute('aria-expanded', String(isOpen));
      (isOpen ? popup.querySelector('button')! : trigger).focus();
    };
    trigger.addEventListener('click', () => setOpen(!!popup.hidden));
    popup.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setOpen(false);
    });
    setOpen(true);
    await checkPattern(root, 'dialog');
    expect(popup.hidden).toBe(false);
  });

  it('a native checkbox and switch, which Space toggles', async () => {
    const root = render(`
      <div>
        <label><input type="checkbox" /> Subscribe</label>
        <label><input type="checkbox" role="switch" checked /> Wi-Fi</label>
      </div>`);
    await checkPattern(root, 'checkbox');
    await checkPattern(root, 'switch');
    const [box, toggle] = root.querySelectorAll('input');
    expect([box!.checked, toggle!.checked]).toEqual([false, true]);
  });

  it('a native range input, as a slider', async () => {
    const root = render(`
      <label>Volume <input type="range" min="0" max="10" value="4" /></label>`);
    await checkPattern(root, 'slider');
    expect(root.querySelector('input')!.value).toBe('4');
  });

  it('a native range input right to left', async () => {
    const root = render(`
      <label dir="rtl">Volume <input type="range" min="0" max="10" value="4" /></label>`);
    await checkPattern(root, 'slider');
    expect(root.querySelector('input')!.value).toBe('4');
  });

  it('a native range input whose step stops short of its max', async () => {
    const root = render(`
      <label>Volume <input type="range" min="0" max="10" step="3" value="3" /></label>`);
    await checkPattern(root, 'slider');
    expect(root.querySelector('input')!.value).toBe('3');
  });
});

describe('broken widgets fail with every problem in one error', () => {
  it('a tablist without a name', async () => {
    expect(await problemsOf(tabs(''), 'tabs')).toBe(
      'checkPattern found 1 problem with the tabs pattern:\n' +
        '- div[role=tablist]: has no accessible name; give it aria-label or aria-labelledby (APG tabs).',
    );
  });

  it('a tag group without a name, a row without a cell and an unnamed remove button', async () => {
    const root = tagGroup(
      (key, name) => `
        <div role="row" tabindex="-1">${
          key === 'cherry'
            ? `<span>${name}</span>`
            : `<div role="gridcell"><span>${name}</span>${key === 'banana' ? '<button type="button" tabindex="-1"></button>' : ''}</div>`
        }</div>`,
    );
    root.removeAttribute('aria-label');
    expect(await problemsOf(root, 'tag-group')).toBe(
      'checkPattern found 3 problems with the tag-group pattern:\n' +
        '- div[role=grid]: has no accessible name; give it aria-label or aria-labelledby (APG grid).\n' +
        '- div[role=row] "Cherry": holds no gridcell; a row\'s content is in its cells, which ARIA requires (APG grid).\n' +
        '- button: has no accessible name; give it aria-label or aria-labelledby (APG grid).',
    );
  });

  it('a tag field with an unnamed input and an empty tag list shown', async () => {
    const root = tagField([], { inputAttributes: '', listAttributes: '' });
    expect(await problemsOf(root, 'tag-field')).toBe(
      'checkPattern found 2 problems with the tag-field pattern:\n' +
        '- input: has no accessible name; give it aria-label or aria-labelledby (APG combobox).\n' +
        "- div[role=grid]: is shown with no tag; hide the tag list while it's empty, since a grid owns at least one row (ARIA).",
    );
  });

  it('a tag field whose Backspace removes the last tag', async () => {
    const root = tagField(['Ana', 'Bo'], { shouldBackspaceRemove: true });
    expect(await problemsOf(root, 'tag-field')).toBe(
      'checkPattern found 1 problem with the tag-field pattern:\n' +
        '- input#to: Backspace in the empty input should move focus to the last tag that can be removed, div#bo[role=row], but focus stayed; it reaches the tags without Shift+Tab.',
    );
  });

  it('a tag field whose tags are each a tab stop', async () => {
    const root = tagField(['Ana', 'Bo']);
    root.querySelector<HTMLElement>('#bo')!.tabIndex = 0;
    expect(await problemsOf(root, 'tag-field')).toBe(
      'checkPattern found 1 problem with the tag-field pattern:\n' +
        '- div[role=grid]: has 2 tab stops (div#ana[role=row], div#bo[role=row]); a composite has one, and arrows move within it (APG grid).',
    );
  });

  it('a toolbar without Home and End', async () => {
    expect(await problemsOf(toolbar(false), 'toolbar')).toBe(
      'checkPattern found 2 problems with the toolbar pattern:\n' +
        '- button "Italic": Home should move focus to the first control, button "Bold", but focus stayed (APG toolbar).\n' +
        '- button "Italic": End should move focus to the last control, button "Underline", but focus stayed (APG toolbar).',
    );
  });

  it('a toolbar without a name, a separator along it and every control a tab stop', async () => {
    const root = render(`
      <div role="toolbar">
        <button type="button">Bold</button>
        <div role="separator"></div>
        <button type="button">Italic</button>
        <hr />
        <button type="button">Underline</button>
      </div>`);
    rove(root, 'button', { next: 'ArrowRight', previous: 'ArrowLeft' });
    for (const button of root.querySelectorAll('button')) button.tabIndex = 0;
    expect(await problemsOf(root, 'toolbar')).toBe(
      'checkPattern found 4 problems with the toolbar pattern:\n' +
        '- div[role=toolbar]: has no accessible name; give it aria-label or aria-labelledby (APG toolbar).\n' +
        '- div[role=separator]: is horizontal in a horizontal toolbar; a separator between its controls runs across them, aria-orientation="vertical" (ARIA: aria-orientation).\n' +
        '- hr: is horizontal in a horizontal toolbar; a separator between its controls runs across them, aria-orientation="vertical" (ARIA: aria-orientation).\n' +
        '- div[role=toolbar]: has 3 tab stops (button "Bold", button "Italic", button "Underline"); a composite has one, and arrows move within it (APG toolbar).',
    );
  });

  it('a menubar whose arrows stop at the ends, without Home and End', async () => {
    const root = menubar({ shouldWrap: false, hasHomeEnd: false });
    const reason = "where arrows don't wrap, Home and End go to the ends";
    expect(await problemsOf(root, 'menubar')).toBe(
      'checkPattern found 2 problems with the menubar pattern:\n' +
        `- div[role=menuitem] "Edit": Home should move focus to the first item, div[role=menuitem] "File", but focus stayed; ${reason} (APG menubar).\n` +
        `- div[role=menuitem] "Edit": End should move focus to the last item, div[role=menuitem] "View", but focus stayed; ${reason} (APG menubar).`,
    );
  });

  it('a listbox whose tab stop is off its selected option', async () => {
    const root = listbox(`
      <div role="listbox" aria-label="Fruit">
        <div role="option" aria-selected="false" tabindex="0">Apple</div>
        <div role="option" aria-selected="true" tabindex="-1">Banana</div>
        <div role="option" aria-selected="false" tabindex="-1">Cherry</div>
      </div>`);
    expect(await problemsOf(root, 'listbox')).toBe(
      'checkPattern found 1 problem with the listbox pattern:\n' +
        '- div[role=option] "Apple": takes focus when the listbox does, but the selected option, div[role=option] "Banana", should (APG listbox).',
    );
  });

  it('a listbox with nothing selected whose tab stop is its last option', async () => {
    const root = listbox(`
      <div role="listbox" aria-label="Fruit">
        <div role="option" aria-selected="false" tabindex="-1">Apple</div>
        <div role="option" aria-selected="false" tabindex="-1">Banana</div>
        <div role="option" aria-selected="false" tabindex="0">Cherry</div>
      </div>`);
    expect(await problemsOf(root, 'listbox')).toBe(
      'checkPattern found 1 problem with the listbox pattern:\n' +
        '- div[role=option] "Cherry": takes focus when the listbox does, but with no option selected, the first, div[role=option] "Apple", should (APG listbox).',
    );
  });

  it('a radio group with a button that takes Tab, and none that it skips', async () => {
    const root = radioGroup([true, false, false]);
    const group = root.matches('[role="radiogroup"]')
      ? root
      : root.querySelector('[role="radiogroup"]')!;
    group.insertAdjacentHTML(
      'beforeend',
      '<button type="button" tabindex="-1">Clear</button>',
    );
    await checkPattern(root, 'radio-group');
    const button = group.querySelector('button')!;
    // Nothing but a named, plain one beside the labels.
    for (const [attribute, value] of [
      ['aria-label', ' '],
      ['aria-haspopup', 'true'],
      ['aria-pressed', 'false'],
      ['aria-expanded', 'false'],
    ] as const) {
      button.setAttribute(attribute, value);
      if (attribute === 'aria-label') button.textContent = '';
      expect(await problemsOf(root, 'radio-group')).toContain(
        attribute === 'aria-label' ? 'has no accessible name' : 'is a button',
      );
      button.removeAttribute(attribute);
      button.textContent = 'Clear';
    }
    const label = document.createElement('label');
    button.replaceWith(label);
    label.append(button);
    expect(await problemsOf(root, 'radio-group')).toContain('is a button');
    label.replaceWith(button);
    button.tabIndex = 0;
    expect(await problemsOf(root, 'radio-group')).toContain(
      '"Clear": is a button inside a radiogroup',
    );
  });

  it('a radio group with none checked, whose Tab goes to its second radio', async () => {
    const root = radioGroup([false, false, false], 1);
    expect(await problemsOf(root, 'radio-group')).toBe(
      'checkPattern found 1 problem with the radio-group pattern:\n' +
        '- div[role=radio] "Medium": takes Tab, but with no radio checked, the first, div[role=radio] "Small", should (APG radio group).',
    );
  });

  it('a menu whose field names no item', async () => {
    const root = render(`<div>
      <input type="search" aria-label="Search commands" aria-controls="commands">
      <div role="menu" id="commands" aria-label="Commands">
        <div role="menuitem">New</div>
      </div></div>`);
    root.querySelector('input')!.focus();
    expect(await problemsOf(root, 'menu')).toContain(
      'should name an item in aria-activedescendant after ArrowDown',
    );
  });

  it('a menubar without a name', async () => {
    const root = menubar({});
    root.removeAttribute('aria-label');
    expect(await problemsOf(root, 'menubar')).toBe(
      'checkPattern found 1 problem with the menubar pattern:\n' +
        '- div[role=menubar]: has no accessible name; give it aria-label or aria-labelledby (APG menubar).',
    );
  });

  it("a switch that can't take focus, after one that can", async () => {
    const root = render(`
      <div>
        <button type="button" role="switch" aria-checked="false">Wi-Fi</button>
        <div role="switch" aria-checked="false">Bluetooth</div>
      </div>`);
    for (const toggle of root.querySelectorAll('[role=switch]')) {
      toggle.addEventListener('keydown', (event) => {
        if ((event as KeyboardEvent).key !== ' ') return;
        event.preventDefault();
        const isOn = toggle.getAttribute('aria-checked') === 'true';
        toggle.setAttribute('aria-checked', String(!isOn));
      });
    }
    expect(await problemsOf(root, 'switch')).toBe(
      'checkPattern found 1 problem with the switch pattern:\n' +
        '- div[role=switch] "Bluetooth": can\'t take focus.',
    );
  });

  it('a modal dialog whose Tab leaves the page', async () => {
    const root = render(`
      <div>
        <button type="button">Delete file…</button>
        <dialog aria-label="Delete file">
          <button type="button">Cancel</button>
          <button type="button">Delete</button>
        </dialog>
      </div>`);
    // Escape gives focus back to the element that had it.
    root.querySelector('button')!.focus();
    root.querySelector('dialog')!.showModal();
    expect(await problemsOf(root, 'dialog')).toBe(
      'checkPattern found 1 problem with the dialog pattern:\n' +
        '- dialog: is modal, but Tab moved focus out of it, out of the page; it wraps inside (APG dialog (modal)).',
    );
  });

  it('a key that drops focus to the body', async () => {
    const root = render(`
      <div role="radiogroup" aria-label="Size">
        <button role="radio" aria-checked="true" tabindex="0">Small</button>
        <button role="radio" aria-checked="false" tabindex="-1">Large</button>
      </div>`);
    root.addEventListener('keydown', (event) => {
      if (event.key.startsWith('Arrow')) (event.target as HTMLElement).remove();
    });
    expect(await problemsOf(root, 'radio-group')).toBe(
      'checkPattern found 1 problem with the radio-group pattern:\n' +
        '- button[role=radio] "Small": after ArrowDown, focus fell to the body; a key never loses focus (APG: keyboard interface).',
    );
  });

  it('an aria-controls that points nowhere', async () => {
    const root = disclosure(`
      <div>
        <button type="button" aria-expanded="true" aria-controls="details">Details</button>
        <div id="detail">More about it.</div>
      </div>`);
    expect(await problemsOf(root, 'disclosure')).toBe(
      'checkPattern found 1 problem with the disclosure pattern:\n' +
        '- button "Details": aria-controls points at "details", which isn\'t in the page; every id reference names a real element (ARIA).',
    );
  });

  it('a disclosure button with no name, whose keys do nothing', async () => {
    const root = render(
      `<div><button type="button" aria-expanded="false"></button></div>`,
    );
    const message = await problemsOf(root, 'disclosure');
    expect(message).toContain(
      '- button: has no accessible name; give it aria-label or aria-labelledby (APG disclosure).',
    );
    expect(message).toContain(
      '- button: Enter should change aria-expanded from "false" (APG disclosure).',
    );
    expect(message).toContain(
      '- button: Space should change aria-expanded from "false" (APG disclosure).',
    );
  });

  it('a listbox with two tab stops, an unnamed list and an option without its state', async () => {
    const root = render(`
      <div role="listbox">
        <div role="option" aria-selected="true" tabindex="0">Apple</div>
        <button role="option" tabindex="0">Banana</button>
      </div>`);
    const message = await problemsOf(root, 'listbox');
    expect(message).toContain('- div[role=listbox]: has no accessible name');
    expect(message).toContain(
      '- button[role=option] "Banana": has no aria-selected',
    );
    expect(message).toContain('- div[role=listbox]: has 2 tab stops');
  });

  it('a toast region with no name, and a toast and buttons with none', async () => {
    const root = render(`
      <div role="region">
        <div role="group" tabindex="0">Saved <button></button></div>
        <div role="group" aria-label="Deleted"><button>Undo</button></div>
      </div>`);
    const message = await problemsOf(root, 'toast-region');
    expect(message).toContain(
      'checkPattern found 4 problems with the toast-region pattern:',
    );
    expect(message).toContain('- div[role=region]: has no accessible name');
    expect(message).toContain('- div[role=group]');
    expect(message).toContain('- button: has no accessible name');
  });

  it('a toast region that is empty', async () => {
    expect(await problemsOf(render('<div></div>'), 'toast-region')).toContain(
      'Show a toast before you check it',
    );
  });

  it('a pattern it does not support says which it does', async () => {
    await expect(
      // @ts-expect-error A grid isn't a pattern it checks, which its type says
      // too.
      checkPattern(render('<div role="grid"></div>'), 'grid'),
    ).rejects.toThrow(
      'checkPattern doesn\'t support "grid" yet. It supports listbox, menu, menubar, tabs, tag-group, tag-field, radio-group',
    );
  });
});
