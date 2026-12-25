/**
 * UniAria's own components against their WAI-ARIA patterns with
 * `checkPattern`, as custom elements, in the markup their documentation
 * shows.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import { checkPattern, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './combobox';
import './command-list';
import './dialog';
import './drawer';
import './listbox';
import './menu';
import './popover';
import './radio';
import './radio-group';
import './rating';
import './select';
import './switch';
import './tabs';
import './tag-field';
import './tag-group';
import './toast-region';
import './toggle-button';
import './toolbar';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

/** Waits for what an element schedules once it connects. */
const settle = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

describe('checkPattern on UniAria elements', () => {
  it('listbox', async () => {
    const root = render(`
      <uni-listbox disabled-keys='["cherry"]'>
        <div data-uni="listbox">
          <span data-element="Label">Fruit</span>
          <div data-element="List">
            <div data-element="Option" data-key="apple">Apple</div>
            <div data-element="Option" data-key="banana">Banana</div>
            <div data-element="Option" data-key="cherry">Cherry</div>
            <div data-element="Option" data-key="kiwi">Kiwi</div>
            <div data-element="Option" data-key="mango">Mango</div>
          </div>
        </div>
      </uni-listbox>`);
    await settle();
    await checkPattern(root, 'listbox');
  });

  it('multi-select listbox', async () => {
    const root = render(`
      <uni-listbox selection-mode="multiple">
        <div data-uni="listbox">
          <span data-element="Label">Toppings</span>
          <div data-element="List">
            <div data-element="Option" data-key="cheese">Cheese</div>
            <div data-element="Option" data-key="mushrooms">Mushrooms</div>
            <div data-element="Option" data-key="olives">Olives</div>
          </div>
        </div>
      </uni-listbox>`);
    await settle();
    await checkPattern(root, 'listbox');
  });

  it('listbox with selected options, where focus enters', async () => {
    const selections = [
      ['single', ['banana']],
      // Focus enters on the first selected in the list, not in the value.
      ['multiple', ['cherry', 'banana']],
    ] as const;
    for (const [mode, value] of selections) {
      const root = render(`
        <uni-listbox selection-mode="${mode}">
          <div data-uni="listbox">
            <span data-element="Label">Fruit</span>
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
              <div data-element="Option" data-key="banana">Banana</div>
              <div data-element="Option" data-key="cherry">Cherry</div>
            </div>
          </div>
        </uni-listbox>`);
      root.querySelector('uni-listbox')!.defaultValue = [...value];
      await settle();
      expect(root.querySelectorAll('[aria-selected=true]')).toHaveLength(
        value.length,
      );
      await checkPattern(root, 'listbox');
      root.remove();
    }
  });

  it('tabs, automatic and manual', async () => {
    for (const activation of ['automatic', 'manual']) {
      const root = render(`
        <uni-tabs keyboard-activation="${activation}" disabled-keys='["yarn"]'>
          <div data-uni="tabs">
            <div data-element="List" aria-label="Installation">
              <button data-element="Tab" data-key="npm">npm</button>
              <button data-element="Tab" data-key="pnpm">pnpm</button>
              <button data-element="Tab" data-key="yarn">yarn</button>
              <button data-element="Tab" data-key="bun">bun</button>
            </div>
            <div data-element="Panel" data-key="npm">Run npm install.</div>
            <div data-element="Panel" data-key="pnpm">Run pnpm add.</div>
            <div data-element="Panel" data-key="yarn">Run yarn add.</div>
            <div data-element="Panel" data-key="bun">Run bun add.</div>
          </div>
        </uni-tabs>`);
      await settle();
      await checkPattern(root, 'tabs');
      root.remove();
    }
  });

  it('toolbar, with a separator and a group', async () => {
    const root = render(`
      <uni-toolbar>
        <div data-uni="toolbar" aria-label="Text formatting">
          <uni-toggle-button>
            <button data-uni="toggle-button">Bold</button>
          </uni-toggle-button>
          <uni-toggle-button>
            <button data-uni="toggle-button">Italic</button>
          </uni-toggle-button>
          <div role="separator" aria-orientation="vertical"></div>
          <div role="group" aria-label="Alignment">
            <button type="button">Left</button>
            <button type="button">Center</button>
            <button type="button">Right</button>
          </div>
        </div>
      </uni-toolbar>`);
    await settle();
    await checkPattern(root, 'toolbar');
  });

  it('tag group, selectable and removable', async () => {
    const root = render(`
      <uni-tag-group selection-mode="multiple" allows-removing disabled-keys='["cherry"]'>
        <div data-uni="tag-group">
          <span data-element="Label">Fruit</span>
          <div data-element="List">
            <div data-element="Tag" data-key="apple">
              <div data-element="TagCell" data-key="apple">
                <span data-element="TagLabel" data-key="apple">Apple</span>
                <button data-element="TagRemove" data-key="apple">×</button>
              </div>
            </div>
            <div data-element="Tag" data-key="banana">
              <div data-element="TagCell" data-key="banana">
                <span data-element="TagLabel" data-key="banana">Banana</span>
                <button data-element="TagRemove" data-key="banana">×</button>
              </div>
            </div>
            <div data-element="Tag" data-key="cherry">
              <div data-element="TagCell" data-key="cherry">Cherry</div>
            </div>
          </div>
        </div>
      </uni-tag-group>`);
    await settle();
    await checkPattern(root, 'tag-group');
  });

  it('tag field, its tags below the input, the last one locked', async () => {
    const root = render(`
      <uni-tag-field disabled-keys='["root"]'>
        <div data-uni="tag-field">
          <label data-element="Label">Recipients</label>
          <div data-element="Wrapper"><input data-element="Input" /></div>
          <div data-element="TagList">
            <div data-element="Tag" data-key="ana">
              <div data-element="TagCell" data-key="ana">
                ana
                <button data-element="TagRemove" data-key="ana">×</button>
              </div>
            </div>
            <div data-element="Tag" data-key="bo">
              <div data-element="TagCell" data-key="bo">
                bo
                <button data-element="TagRemove" data-key="bo">×</button>
              </div>
            </div>
            <div data-element="Tag" data-key="root">
              <div data-element="TagCell" data-key="root">
                root
                <button data-element="TagRemove" data-key="root">×</button>
              </div>
            </div>
          </div>
        </div>
      </uni-tag-field>`);
    root.querySelector('uni-tag-field')!.defaultValue = ['ana', 'bo', 'root'];
    await settle();
    // Backspace in the input skips the locked tag.
    await checkPattern(root, 'tag-field');
    await checkPattern(root, 'tag-group');
  });

  it('tag field with no tag, its tag list hidden', async () => {
    const root = render(`
      <uni-tag-field>
        <div data-uni="tag-field">
          <label data-element="Label">Recipients</label>
          <div data-element="Wrapper"><input data-element="Input" /></div>
          <div data-element="TagList"></div>
        </div>
      </uni-tag-field>`);
    await settle();
    await checkPattern(root, 'tag-field');
  });

  it('toast region', async () => {
    const root = render(`
      <uni-toast-region><div data-uni="toast-region"></div></uni-toast-region>`);
    const queue = createToastQueue();
    const id = queue.add({
      title: 'Message deleted',
      action: { label: 'Undo' },
    });
    root.querySelector('[data-uni]')!.innerHTML = `
      <div data-element="Toast" data-key="${id}">
        <strong data-element="ToastTitle" data-key="${id}">Message deleted</strong>
        <button data-element="ToastAction" data-key="${id}">Undo</button>
        <button data-element="ToastClose" data-key="${id}">×</button>
      </div>`;
    root.querySelector('uni-toast-region')!.queue = queue;
    await settle();
    await checkPattern(root, 'toast-region');
  });

  it('radio group', async () => {
    const root = render(`
      <uni-radio-group name="plan">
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
              <input data-element="Input" type="radio" checked />
              <span data-element="Label">Pro</span>
            </label>
          </uni-radio>
          <uni-radio value="team">
            <label data-uni="radio">
              <input data-element="Input" type="radio" />
              <span data-element="Label">Team</span>
            </label>
          </uni-radio>
          <uni-radio value="enterprise" disabled>
            <label data-uni="radio">
              <input data-element="Input" type="radio" />
              <span data-element="Label">Enterprise</span>
            </label>
          </uni-radio>
        </div>
      </uni-radio-group>`);
    await settle();
    await checkPattern(root, 'radio-group');
  });

  it('rating with a value, and a button that takes it back', async () => {
    const root = render(`
      <uni-rating default-value="2">
        <div data-uni="rating">
          <span data-element="Label">Quality</span>
          ${[1, 2, 3]
            .map(
              (star) => `<span data-element="Star" data-key="${star}">
                <input data-element="Input" data-key="${star}" type="radio" />
              </span>`,
            )
            .join('')}
          <button data-element="Clear" type="button">×</button>
        </div>
      </uni-rating>`);
    await settle();
    await checkPattern(root, 'radio-group');
  });

  it('radio group with none checked, after a disabled radio', async () => {
    const root = render(`
      <uni-radio-group name="plan">
        <div data-uni="radio-group">
          <span data-element="Label">Plan</span>
          <uni-radio value="free" disabled>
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
          <uni-radio value="team">
            <label data-uni="radio">
              <input data-element="Input" type="radio" />
              <span data-element="Label">Team</span>
            </label>
          </uni-radio>
        </div>
      </uni-radio-group>`);
    await settle();
    await checkPattern(root, 'radio-group');
  });

  it('switch', async () => {
    const root = render(`
      <uni-switch>
        <label data-uni="switch">
          <span data-element="Label">Wi-Fi</span>
          <input data-element="Input" type="checkbox" name="wifi" checked />
          <span data-element="Indicator"><span data-element="Thumb"></span></span>
        </label>
      </uni-switch>`);
    await settle();
    await checkPattern(root, 'switch');
  });

  it('checkbox', async () => {
    const root = render(`
      <uni-checkbox>
        <div data-uni="checkbox">
          <label data-element="Wrapper">
            <input data-element="Input" type="checkbox" />
            <span data-element="Indicator"></span>
            <span data-element="Label">Accept the terms</span>
          </label>
          <p data-element="Description">We keep them short.</p>
        </div>
      </uni-checkbox>`);
    await settle();
    await checkPattern(root, 'checkbox');
  });

  it('dialog, opened', async () => {
    const root = render(`
      <uni-dialog>
        <button data-uni-part="dialog-trigger">Delete file…</button>
        <dialog data-uni="dialog">
          <h2 data-element="Title">Delete “report.pdf”?</h2>
          <p data-element="Description">It stays in the trash for 30 days.</p>
          <button data-element="Close">Cancel</button>
          <button>Delete</button>
        </dialog>
      </uni-dialog>`);
    await settle();
    root.querySelector('uni-dialog')!.open();
    await settle();
    await checkPattern(root, 'dialog');
    // The trigger names no dialog, as in the APG's examples, so the check
    // can't tell where focus returns: Escape gives it back to the trigger.
    expect(document.activeElement).toBe(root.querySelector('button'));
  });

  it('dialog, closing with an animation', async () => {
    const root = render(`
      <style>
        .fades { transition: opacity 200ms }
        .fades[data-exiting] { opacity: 0 }
      </style>
      <uni-dialog>
        <button data-uni-part="dialog-trigger">Delete file…</button>
        <dialog data-uni="dialog" class="fades">
          <h2 data-element="Title">Delete “report.pdf”?</h2>
          <button data-element="Close">Cancel</button>
        </dialog>
      </uni-dialog>`);
    await settle();
    root.querySelector('uni-dialog')!.open();
    await settle();
    await checkPattern(root, 'dialog');
    expect(document.activeElement).toBe(root.querySelector('button'));
  });

  it('drawer, opened, as a dialog', async () => {
    const root = render(`
      <uni-drawer>
        <button data-uni-part="drawer-trigger">Filters</button>
        <dialog data-uni="drawer">
          <div data-element="Handle"></div>
          <h2 data-element="Title">Filters</h2>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-drawer>`);
    await settle();
    root.querySelector('uni-drawer')!.open();
    await settle();
    await checkPattern(root, 'dialog');
  });

  it('combobox', async () => {
    const root = render(`
      <uni-combobox>
        <div data-uni="combobox">
          <label data-element="Label">Fruit</label>
          <div data-element="Wrapper">
            <input data-element="Input" placeholder="Type to search" />
            <button data-element="Button"></button>
          </div>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
              <div data-element="Option" data-key="banana">Banana</div>
              <div data-element="Option" data-key="cherry">Cherry</div>
            </div>
          </div>
        </div>
      </uni-combobox>`);
    await settle();
    await checkPattern(root, 'combobox');
  });

  it('checkbox group, each of its checkboxes', async () => {
    const root = render(`
      <uni-checkbox-group name="notify">
        <div data-uni="checkbox-group">
          <span data-element="Label">Notifications</span>
          <uni-checkbox value="email">
            <label data-uni="checkbox">
              <input data-element="Input" type="checkbox" checked />
              <span data-element="Label">Email</span>
            </label>
          </uni-checkbox>
          <uni-checkbox value="sms">
            <label data-uni="checkbox">
              <input data-element="Input" type="checkbox" />
              <span data-element="Label">SMS</span>
            </label>
          </uni-checkbox>
        </div>
      </uni-checkbox-group>`);
    await settle();
    await checkPattern(root, 'checkbox');
  });

  it('popover, opened, as a dialog', async () => {
    const root = render(`
      <uni-popover>
        <button data-uni-part="popover-trigger">Size</button>
        <div data-uni="popover">
          <h3 data-element="Title">Image size</h3>
          <label>Width <input value="1280" /></label>
          <button data-element="Close">Apply</button>
        </div>
      </uni-popover>`);
    await settle();
    root.querySelector('uni-popover')!.open();
    await settle();
    await checkPattern(root, 'dialog');
  });

  it('non-modal popover, opened, as a dialog', async () => {
    const root = render(`
      <uni-popover non-modal>
        <button data-uni-part="popover-trigger">Share</button>
        <div data-uni="popover">
          <h3 data-element="Title">Share</h3>
          <button>Copy link</button>
        </div>
      </uni-popover>
      <button>After</button>`);
    await settle();
    root.querySelector('uni-popover')!.open();
    await settle();
    await checkPattern(root, 'dialog');
  });

  const SELECT = `
    <uni-select placeholder="Pick a fruit">
      <div data-uni="select">
        <span data-element="Label">Fruit</span>
        <button data-element="Trigger"><span data-element="Value"></span></button>
        <div data-element="Popover">
          <div data-element="List">
            <div data-element="Option" data-key="apple">Apple</div>
            <div data-element="Option" data-key="banana">Banana</div>
            <div data-element="Option" data-key="cherry">Cherry</div>
          </div>
        </div>
      </div>
    </uni-select>`;

  it('select, whose open list is a listbox', async () => {
    const root = render(SELECT);
    await settle();
    root.querySelector('uni-select')!.open();
    await settle();
    await checkPattern(root.querySelector('[role=listbox]')!, 'listbox');
  });

  // Select moves DOM focus into its list where the APG's select-only
  // combobox keeps it on the trigger with aria-activedescendant, a
  // deliberate deviation (Select spec, Resolved questions 1): VoiceOver on
  // iOS and TalkBack ignore aria-activedescendant. That is the one problem.
  it('select, as a combobox, differs only where its spec deviates', async () => {
    const root = render(SELECT);
    await settle();
    await expect(checkPattern(root, 'combobox')).rejects.toThrow(
      /^checkPattern found 1 problem with the combobox pattern:\n- button#\S+\[role=combobox\]: ArrowDown moved DOM focus to div#\S+-banana\[role=option\]; it stays on the combobox/,
    );
  });

  it('menu button, opened', async () => {
    const root = render(`
      <uni-menu>
        <button data-uni-part="menu-trigger">Actions</button>
        <div data-uni="menu">
          <div data-element="List">
            <div data-element="Item" data-key="rename">Rename</div>
            <div data-element="Item" data-key="duplicate">Duplicate</div>
            <div data-element="Item" data-key="move">Move</div>
            <div data-element="Item" data-key="archive">Archive</div>
          </div>
        </div>
      </uni-menu>`);
    await settle();
    root.querySelector('uni-menu')!.open();
    await settle();
    await checkPattern(root, 'menu');
  });

  it('command list, a menu its search field drives', async () => {
    const root = render(`
      <uni-command-list disabled-keys='["print"]'>
        <div data-uni="command-list">
          <label data-element="Label">Search commands</label>
          <input data-element="Input" type="search" />
          <div data-element="List">
            <div data-element="Item" data-key="new">New file</div>
            <div data-element="Item" data-key="print">Print</div>
            <a data-element="Item" data-key="docs" data-href="#docs">Docs</a>
          </div>
        </div>
      </uni-command-list>`);
    await settle();
    root.querySelector('input')!.focus();
    await checkPattern(root, 'menu');
  });

  it('menu with a group of radios and one of checkboxes', async () => {
    const root = render(`
      <uni-menu>
        <button data-uni-part="menu-trigger">View</button>
        <div data-uni="menu">
          <div data-element="List">
            <div data-element="Group" data-key="sort">
              <span data-element="GroupLabel">Sort by</span>
              <div data-element="Item" data-key="name">Name</div>
              <div data-element="Item" data-key="date">Date</div>
            </div>
            <div data-element="Group" data-key="show">
              <span data-element="GroupLabel">Show</span>
              <div data-element="Item" data-key="hidden">Show hidden files</div>
            </div>
          </div>
        </div>
      </uni-menu>`);
    await settle();
    const element = root.querySelector('uni-menu')!;
    element.items = [
      {
        key: 'sort',
        selectionMode: 'single',
        items: [
          { key: 'name', textValue: 'Name' },
          { key: 'date', textValue: 'Date' },
        ],
      },
      {
        key: 'show',
        selectionMode: 'multiple',
        items: [{ key: 'hidden', textValue: 'Show hidden files' }],
      },
    ];
    element.open();
    await settle();
    await checkPattern(root, 'menu');
  });
});
