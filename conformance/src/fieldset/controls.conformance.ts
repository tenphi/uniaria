/**
 * The other controls in a disabled fieldset, from the Field spec as changed
 * on 2026-12-08 (owner, #362; `packages/core/src/components/field/spec.md`,
 * A disabled fieldset, step 2): every behavior with an `isDisabled` prop
 * that isn't a field follows a disabled `<fieldset>` around it, live, as
 * its own `isDisabled` would disable it. That covers Button, ToggleButton,
 * the triggers composed from Button, Listbox, Tabs, Tree, TagGroup,
 * Splitter, Disclosure, DisclosureGroup, MenuList and Menu. The native
 * `disabled` UniAria writes stays the behavior's own: the browser disables
 * a native control in the set. The first-child legend is exempt, as HTML
 * has it. A Toolbar's buttons each follow the set while the toolbar has
 * no disabled state, and a Tooltip still opens. TextInput and NumberInput
 * used on their own have no element, so tests next to the code cover them.
 *
 * The controls are nested in a Fieldset, whose `isDisabled` disables the
 * set, or in the consumer's own `<fieldset>`. Nested components report no
 * events here, so the scenarios read the DOM and the agent bridge.
 * Everything here is phase 28.
 */

import { createAgent } from '@uniaria/core/agent';
import type { AgentComponent } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  Mounted,
  TemplateComponent,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { FieldsetProps, FieldsetState } from './types';

type MountedFieldset = Mounted<FieldsetProps, FieldsetState>;

const PHASE = { phase: 28 } as const;

/**
 * A Fieldset "Publishing" around `controls`, after its first-child legend.
 * `legend` adds what the legend holds after its text.
 */
function set(
  controls: readonly TemplateNode[],
  legend: readonly TemplateNode[] = [],
): TemplateElement {
  return h(
    'fieldset',
    { part: 'root' },
    h('legend', { part: 'legend' }, 'Publishing', ...legend),
    ...controls,
  );
}

/** A Button on a native `<button>`. */
const button = (
  id: string,
  label: string,
  props: Readonly<Record<string, unknown>> = {},
): TemplateComponent =>
  nested('button', props, h('button', { part: 'root', id }, label));

/** A Button on a `<div>`: a custom widget the browser doesn't disable. */
const divButton = (id: string, label: string): TemplateComponent =>
  nested(
    'button',
    { elementType: 'div' },
    h('div', { part: 'root', id }, label),
  );

/** A ToggleButton on a `<div>`. */
const divToggle = (id: string, label: string): TemplateComponent =>
  nested(
    'toggle-button',
    { elementType: 'div' },
    h('div', { part: 'root', id }, label),
  );

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

/** A Listbox "Fruit" with Apple and Banana, its list `#fruit`. */
const fruit = (): TemplateComponent =>
  nested(
    'listbox',
    { items: FRUIT },
    h(
      'div',
      { part: 'root' },
      h('span', { part: 'label' }, 'Fruit'),
      h(
        'ul',
        { part: 'list', id: 'fruit' },
        ...FRUIT.map((item) =>
          h('li', { part: 'option', 'data-key': item.key }, item.textValue),
        ),
      ),
    ),
  );

/** The element with `id` in the mount. */
function byId(mounted: MountedFieldset, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`No #${id} in the template.`);
  return element;
}

/** The item with `key` inside the element with `id`. */
function itemIn(
  mounted: MountedFieldset,
  id: string,
  key: string,
): HTMLElement {
  const element = byId(mounted, id).querySelector<HTMLElement>(
    `[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No "${key}" in #${id}.`);
  return element;
}

/** The elements with `data-key` inside the element with `id`. */
function itemsIn(mounted: MountedFieldset, id: string): HTMLElement[] {
  return [...byId(mounted, id).querySelectorAll<HTMLElement>('[data-key]')];
}

function activeElement(mounted: MountedFieldset): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** Lets a fieldset's change reach what watches it, so a check that nothing changed means it. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Whether this browser has `hidden="until-found"` and find in page reveals. */
const canFind = () => 'onbeforematch' in HTMLElement.prototype;

/** A closed panel's `hidden`: `until-found` where the browser has it. */
const closedHidden = () => (canFind() ? 'until-found' : '');

const isOpen = (element: Element) => element.matches(':popover-open');

/**
 * An element the set disables natively: the browser's `:disabled`, while
 * UniAria writes no `disabled` or `aria-disabled` on it for the set.
 */
function expectNativelyDisabled(element: HTMLElement, what: string): void {
  expect(element.matches(':disabled'), `${what} :disabled`).toBe(true);
  expect(element.hasAttribute('disabled'), `disabled on ${what}`).toBe(false);
  expect(
    element.hasAttribute('aria-disabled'),
    `aria-disabled on ${what}`,
  ).toBe(false);
}

/**
 * The entries an agent's snapshot lists under `label`, not what earlier
 * scenarios left off the page.
 */
const listed = (label: string): AgentComponent[] =>
  createAgent()
    .snapshot()
    .filter((component) => component.label === label && !component.offPage);

export const fieldsetControlsConformance = defineConformance<
  FieldsetProps,
  FieldsetState
>('fieldset', ({ scenario, group }) => {
  group('buttons in a disabled set', () => {
    scenario(
      'a Button follows it with data-disabled, and the browser disables it',
      async ({ mount }) => {
        const mounted = await mount({
          template: set([button('save', 'Save')]),
        });
        const save = byId(mounted, 'save');
        await nextTask();
        expect(save.hasAttribute('data-disabled')).toBe(false);

        await mounted.setProps({ isDisabled: true });
        await expect.poll(() => save.hasAttribute('data-disabled')).toBe(true);
        expectNativelyDisabled(save, 'the button');

        // The browser enables it with the set, in the same task.
        await mounted.setProps({ isDisabled: false });
        expect(save.matches(':disabled')).toBe(false);
        await expect.poll(() => save.hasAttribute('data-disabled')).toBe(false);
        expect(save.hasAttribute('aria-disabled')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a Button on another element gets aria-disabled, leaves the tab order and takes no hover or press',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: set([divButton('publish', 'Publish')]),
          props: { isDisabled: true },
        });
        const publish = byId(mounted, 'publish');
        await expect
          .poll(() => publish.getAttribute('aria-disabled'))
          .toBe('true');
        expect(publish.hasAttribute('data-disabled')).toBe(true);
        expect(publish.hasAttribute('tabindex')).toBe(false);
        expect(publish.hasAttribute('disabled')).toBe(false);
        publish.focus();
        expect(activeElement(mounted)).not.toBe(publish);
        await pointer.down(publish);
        expect(publish.hasAttribute('data-hovered')).toBe(false);
        expect(publish.hasAttribute('data-pressed')).toBe(false);
        await pointer.up();

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => publish.getAttribute('tabindex')).toBe('0');
        expect(publish.hasAttribute('aria-disabled')).toBe(false);
        expect(publish.hasAttribute('data-disabled')).toBe(false);
        await pointer.down(publish);
        expect(publish.hasAttribute('data-pressed')).toBe(true);
        await pointer.up();
        expect(publish.hasAttribute('data-pressed')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a ToggleButton keeps its pressed state while the set is disabled',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: set([divToggle('bold', 'Bold')]),
          props: { isDisabled: true },
        });
        const bold = byId(mounted, 'bold');
        await expect
          .poll(() => bold.getAttribute('aria-disabled'))
          .toBe('true');
        expect(bold.hasAttribute('data-disabled')).toBe(true);
        expect(bold.hasAttribute('tabindex')).toBe(false);
        await pointer.click(bold);
        await nextTask();
        expect(bold.getAttribute('aria-pressed')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => bold.hasAttribute('aria-disabled')).toBe(false);
        await pointer.click(bold);
        await expect.poll(() => bold.getAttribute('aria-pressed')).toBe('true');
      },
      PHASE,
    );

    scenario(
      'the triggers composed from Button follow it, and the browser disables them',
      async ({ mount }) => {
        const mounted = await mount({
          template: set([
            nested(
              'popover',
              null,
              h('button', { part: 'trigger', id: 'size' }, 'Size'),
              h('div', { part: 'root' }, h('p', null, 'Column size')),
            ),
            nested(
              'dialog',
              null,
              h('button', { part: 'trigger', id: 'delete' }, 'Delete file'),
              h(
                'dialog',
                { part: 'root' },
                h('h2', { part: 'title' }, 'Delete file'),
                h('button', { part: 'close' }, 'Cancel'),
              ),
            ),
          ]),
        });
        await mounted.setProps({ isDisabled: true });
        for (const id of ['size', 'delete']) {
          const trigger = byId(mounted, id);
          await expect
            .poll(() => trigger.hasAttribute('data-disabled'))
            .toBe(true);
          expectNativelyDisabled(trigger, id);
        }

        await mounted.setProps({ isDisabled: false });
        for (const id of ['size', 'delete']) {
          const trigger = byId(mounted, id);
          await expect
            .poll(() => trigger.hasAttribute('data-disabled'))
            .toBe(false);
          expect(trigger.matches(':disabled')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'a Popover trigger on another element opens nothing while the set is disabled',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: set([
            nested(
              'popover',
              null,
              h('span', { part: 'trigger', id: 'size' }, 'Size'),
              h(
                'div',
                { part: 'root', id: 'size-popover' },
                h('p', null, 'Column size'),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const trigger = byId(mounted, 'size');
        const popover = byId(mounted, 'size-popover');
        await expect
          .poll(() => trigger.getAttribute('aria-disabled'))
          .toBe('true');
        expect(trigger.hasAttribute('data-disabled')).toBe(true);
        expect(trigger.hasAttribute('tabindex')).toBe(false);
        await pointer.click(trigger);
        await pause(100);
        expect(isOpen(popover)).toBe(false);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => trigger.getAttribute('tabindex')).toBe('0');
        await pointer.click(trigger);
        await expect.poll(() => isOpen(popover)).toBe(true);
        await pointer.click(trigger);
        await expect.poll(() => isOpen(popover)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a Button in its first-child legend stays enabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: set(
            [divButton('publish', 'Publish')],
            [divButton('all', 'Select all')],
          ),
          props: { isDisabled: true },
        });
        const publish = byId(mounted, 'publish');
        await expect
          .poll(() => publish.getAttribute('aria-disabled'))
          .toBe('true');
        await nextTask();
        const all = byId(mounted, 'all');
        expect(all.hasAttribute('aria-disabled')).toBe(false);
        expect(all.hasAttribute('data-disabled')).toBe(false);
        expect(all.getAttribute('tabindex')).toBe('0');
      },
      PHASE,
    );

    scenario(
      "the consumer's own disabled <fieldset> disables a Button in it",
      async ({ mount }) => {
        const mounted = await mount({
          template: set([
            h('fieldset', { id: 'plain' }, divButton('publish', 'Publish')),
          ]),
        });
        const plain = byId(mounted, 'plain') as HTMLFieldSetElement;
        const publish = byId(mounted, 'publish');

        plain.disabled = true;
        await expect
          .poll(() => publish.getAttribute('aria-disabled'))
          .toBe('true');
        expect(publish.hasAttribute('data-disabled')).toBe(true);
        expect(publish.hasAttribute('tabindex')).toBe(false);
        // Only the consumer's set is disabled, not the Fieldset around it.
        expect(mounted.state()).toEqual({ isDisabled: false });

        plain.disabled = false;
        await expect
          .poll(() => publish.hasAttribute('aria-disabled'))
          .toBe(false);
        expect(publish.hasAttribute('data-disabled')).toBe(false);
        expect(publish.getAttribute('tabindex')).toBe('0');
      },
      PHASE,
    );

    scenario(
      "a Toolbar's buttons each follow it, while the toolbar has no disabled state",
      async ({ mount }) => {
        const mounted = await mount({
          template: set([
            nested(
              'toolbar',
              null,
              h(
                'div',
                {
                  part: 'root',
                  id: 'formatting',
                  'aria-label': 'Text formatting',
                },
                ...['Bold', 'Italic'].map((label) =>
                  nested(
                    'toggle-button',
                    null,
                    h(
                      'button',
                      { part: 'root', id: label.toLowerCase() },
                      label,
                    ),
                  ),
                ),
              ),
            ),
          ]),
        });
        await mounted.setProps({ isDisabled: true });
        for (const id of ['bold', 'italic']) {
          const toggle = byId(mounted, id);
          await expect
            .poll(() => toggle.hasAttribute('data-disabled'))
            .toBe(true);
          expectNativelyDisabled(toggle, id);
        }
        const toolbar = byId(mounted, 'formatting');
        expect(toolbar.hasAttribute('data-disabled')).toBe(false);
        expect(toolbar.hasAttribute('aria-disabled')).toBe(false);

        await mounted.setProps({ isDisabled: false });
        for (const id of ['bold', 'italic']) {
          await expect
            .poll(() => byId(mounted, id).hasAttribute('data-disabled'))
            .toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'a Tooltip still opens on a Button the set disables',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [
            h(
              'style',
              null,
              `.fs-trigger { position: fixed; left: 150px; top: 100px; width: 80px; height: 30px; margin: 0; padding: 0 }
               .fs-tip { width: 120px; height: 20px; margin: 8px; padding: 0; border: 0 }
               .fs-rest { position: fixed; left: 0; top: 400px; width: 100px; height: 20px; margin: 0 }`,
            ),
            h('p', { id: 'rest', class: 'fs-rest' }, 'Page'),
            set([
              nested(
                'tooltip',
                { delay: 100, closeDelay: 0 },
                button('save', 'Save', {}),
                h(
                  'div',
                  { part: 'root', id: 'save-tip', class: 'fs-tip' },
                  'Saves the file',
                ),
              ),
            ]),
          ],
          props: { isDisabled: true },
        });
        const save = byId(mounted, 'save');
        const tip = byId(mounted, 'save-tip');
        save.classList.add('fs-trigger');
        await expect.poll(() => save.hasAttribute('data-disabled')).toBe(true);
        expect(save.matches(':disabled')).toBe(true);

        await pointer.move(byId(mounted, 'rest'));
        await pointer.move(save);
        await expect.poll(() => isOpen(tip)).toBe(true);
        await pointer.move(byId(mounted, 'rest'));
        await expect.poll(() => isOpen(tip)).toBe(false);
      },
      PHASE,
    );
  });

  group('collections in a disabled set', () => {
    scenario(
      "a Listbox's options follow it, and a press selects nothing",
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: set([fruit()]),
          props: { isDisabled: true },
        });
        const list = byId(mounted, 'fruit');
        await expect
          .poll(() => list.getAttribute('aria-disabled'))
          .toBe('true');
        expect(list.getAttribute('tabindex')).not.toBe('0');
        expect(list.hasAttribute('data-disabled')).toBe(true);
        for (const option of itemsIn(mounted, 'fruit')) {
          const key = option.dataset.key;
          expect(option.getAttribute('aria-disabled'), key).toBe('true');
          expect(option.hasAttribute('data-disabled'), key).toBe(true);
          expect(option.hasAttribute('tabindex'), key).toBe(false);
        }
        const banana = itemIn(mounted, 'fruit', 'banana');
        await pointer.click(banana);
        await nextTask();
        expect(banana.getAttribute('aria-selected')).not.toBe('true');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => list.hasAttribute('aria-disabled')).toBe(false);
        for (const option of itemsIn(mounted, 'fruit')) {
          expect(option.hasAttribute('aria-disabled')).toBe(false);
          expect(option.hasAttribute('data-disabled')).toBe(false);
        }
        await pointer.click(banana);
        await expect
          .poll(() => banana.getAttribute('aria-selected'))
          .toBe('true');
      },
      PHASE,
    );

    scenario(
      "Tabs' tabs follow it, and a press selects no other tab",
      async ({ mount, pointer }) => {
        const keys = ['npm', 'pnpm'];
        const mounted = await mount({
          template: set([
            nested(
              'tabs',
              { items: keys.map((key) => ({ key })) },
              h(
                'div',
                { part: 'root' },
                h(
                  'div',
                  {
                    part: 'list',
                    id: 'managers',
                    'aria-label': 'Installation',
                  },
                  ...keys.map((key) =>
                    h('div', { part: 'tab', 'data-key': key }, key),
                  ),
                ),
                ...keys.map((key) =>
                  h(
                    'div',
                    { part: 'panel', 'data-panel': key },
                    `Run ${key} install.`,
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const npm = itemIn(mounted, 'managers', 'npm');
        const pnpm = itemIn(mounted, 'managers', 'pnpm');
        await expect.poll(() => npm.getAttribute('aria-disabled')).toBe('true');
        for (const tab of [npm, pnpm]) {
          const key = tab.dataset.key;
          expect(tab.getAttribute('aria-disabled'), key).toBe('true');
          expect(tab.hasAttribute('data-disabled'), key).toBe(true);
          expect(tab.getAttribute('tabindex'), key).toBe('-1');
        }
        await pointer.click(pnpm);
        await nextTask();
        expect(npm.getAttribute('aria-selected')).toBe('true');
        expect(pnpm.getAttribute('aria-selected')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => npm.getAttribute('tabindex')).toBe('0');
        expect(npm.hasAttribute('aria-disabled')).toBe(false);
        expect(pnpm.hasAttribute('data-disabled')).toBe(false);
        await pointer.click(pnpm);
        await expect
          .poll(() => pnpm.getAttribute('aria-selected'))
          .toBe('true');
      },
      PHASE,
    );

    scenario(
      "a Tree's rows follow it and leave the tab order",
      async ({ mount, pointer }) => {
        const files = [
          { key: 'readme', textValue: 'Readme' },
          { key: 'license', textValue: 'License' },
        ];
        const mounted = await mount({
          template: set([
            h('span', { id: 'tree-name' }, 'Files'),
            nested(
              'tree',
              { items: files, labelledBy: 'tree-name' },
              h(
                'div',
                { part: 'root', id: 'files' },
                ...files.map((file) =>
                  h(
                    'div',
                    { part: 'item', 'data-key': file.key },
                    file.textValue,
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const tree = byId(mounted, 'files');
        await expect
          .poll(() => tree.getAttribute('aria-disabled'))
          .toBe('true');
        expect(tree.hasAttribute('data-disabled')).toBe(true);
        for (const row of itemsIn(mounted, 'files')) {
          const key = row.dataset.key;
          expect(row.getAttribute('aria-disabled'), key).toBe('true');
          expect(row.hasAttribute('data-disabled'), key).toBe(true);
          expect(row.hasAttribute('tabindex'), key).toBe(false);
        }
        const license = itemIn(mounted, 'files', 'license');
        await pointer.click(license);
        await nextTask();
        expect(activeElement(mounted)).not.toBe(license);

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => tree.hasAttribute('aria-disabled')).toBe(false);
        const rows = itemsIn(mounted, 'files');
        expect(rows.map((row) => row.getAttribute('tabindex'))).toContain('0');
        for (const row of rows) {
          expect(row.hasAttribute('aria-disabled')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      "a TagGroup's tags follow it and leave the tab order",
      async ({ mount }) => {
        const mounted = await mount({
          template: set([
            nested(
              'tag-group',
              { items: FRUIT },
              h(
                'div',
                { part: 'root' },
                h('span', { part: 'label' }, 'Fruit'),
                h(
                  'div',
                  { part: 'list', id: 'tags' },
                  ...FRUIT.map((item) =>
                    h(
                      'div',
                      { part: 'tag', 'data-key': item.key },
                      h(
                        'div',
                        { part: 'tagCell', 'data-cell': item.key },
                        item.textValue,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const list = byId(mounted, 'tags');
        await expect
          .poll(() => list.getAttribute('aria-disabled'))
          .toBe('true');
        expect(list.hasAttribute('data-disabled')).toBe(true);
        for (const tag of itemsIn(mounted, 'tags')) {
          const key = tag.dataset.key;
          expect(tag.getAttribute('aria-disabled'), key).toBe('true');
          expect(tag.hasAttribute('tabindex'), key).toBe(false);
        }

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => list.hasAttribute('aria-disabled')).toBe(false);
        const tags = itemsIn(mounted, 'tags');
        expect(tags.map((tag) => tag.getAttribute('tabindex'))).toContain('0');
        for (const tag of tags) {
          expect(tag.hasAttribute('aria-disabled')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      "a MenuList's items follow it, and a press checks nothing",
      async ({ mount, pointer }) => {
        const view = [
          { key: 'hidden', textValue: 'Show hidden files' },
          { key: 'extensions', textValue: 'Show extensions' },
        ];
        const mounted = await mount({
          template: set([
            h('span', { id: 'view-name' }, 'View'),
            nested(
              'menu-list',
              {
                items: view,
                selectionMode: 'multiple',
                labelledBy: 'view-name',
              },
              h(
                'div',
                { part: 'root', id: 'view' },
                ...view.map((item) =>
                  h(
                    'div',
                    { part: 'item', 'data-key': item.key },
                    item.textValue,
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const list = byId(mounted, 'view');
        await expect
          .poll(() => list.getAttribute('aria-disabled'))
          .toBe('true');
        expect(list.hasAttribute('data-disabled')).toBe(true);
        for (const item of itemsIn(mounted, 'view')) {
          const key = item.dataset.key;
          expect(item.getAttribute('aria-disabled'), key).toBe('true');
          expect(item.hasAttribute('data-disabled'), key).toBe(true);
        }
        const hidden = itemIn(mounted, 'view', 'hidden');
        await pointer.click(hidden);
        await pause(100);
        expect(hidden.getAttribute('aria-checked')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => list.hasAttribute('aria-disabled')).toBe(false);
        expect(hidden.hasAttribute('aria-disabled')).toBe(false);
        await pointer.click(hidden);
        await expect
          .poll(() => hidden.getAttribute('aria-checked'))
          .toBe('true');
      },
      PHASE,
    );
  });

  group('other controls in a disabled set', () => {
    scenario(
      "a Splitter's handles follow it, leave the tab order and take no keys",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: [
            h(
              'style',
              null,
              `.fs-split { position: relative; box-sizing: border-box; width: 402px; height: 60px; margin: 0; padding: 0; border: 0 }
               .fs-panel { overflow: hidden; margin: 0; padding: 0; border: 0 }
               .fs-handle { flex: none; box-sizing: border-box; width: 2px; margin: 0; padding: 0; border: 0; background: #888 }`,
            ),
            set([
              nested(
                'splitter',
                { panels: [{ key: 'files' }, { key: 'editor' }] },
                h(
                  'div',
                  { part: 'root', id: 'split', class: 'fs-split' },
                  h(
                    'div',
                    { part: 'panel', 'data-key': 'files', class: 'fs-panel' },
                    'Files',
                  ),
                  h('div', {
                    part: 'handle',
                    'data-key': 'files',
                    id: 'handle',
                    class: 'fs-handle',
                    'aria-label': 'Files',
                  }),
                  h(
                    'div',
                    { part: 'panel', 'data-key': 'editor', class: 'fs-panel' },
                    'Editor',
                  ),
                ),
              ),
            ]),
          ],
          props: { isDisabled: true },
        });
        const handle = byId(mounted, 'handle');
        await expect
          .poll(() => handle.getAttribute('aria-disabled'))
          .toBe('true');
        expect(handle.hasAttribute('tabindex')).toBe(false);
        expect(handle.hasAttribute('data-disabled')).toBe(true);
        expect(byId(mounted, 'split').hasAttribute('data-disabled')).toBe(true);

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => handle.getAttribute('tabindex')).toBe('0');
        expect(handle.hasAttribute('aria-disabled')).toBe(false);
        handle.focus();
        const before = handle.getAttribute('aria-valuenow');
        await keyboard.press('ArrowRight');
        await expect
          .poll(() => handle.getAttribute('aria-valuenow'))
          .not.toBe(before);

        const moved = handle.getAttribute('aria-valuenow');
        await mounted.setProps({ isDisabled: true });
        await expect
          .poll(() => handle.getAttribute('aria-disabled'))
          .toBe('true');
        handle.focus();
        await keyboard.press('ArrowRight');
        await nextTask();
        expect(handle.getAttribute('aria-valuenow')).toBe(moved);
      },
      PHASE,
    );

    scenario(
      'a Disclosure follows it: its parts say so, its closed panel is plain hidden, and its trigger is the browser’s',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: set([
            nested(
              'disclosure',
              null,
              h(
                'div',
                { part: 'root', id: 'shipping' },
                h(
                  'h3',
                  null,
                  h(
                    'button',
                    { part: 'trigger', id: 'shipping-trigger' },
                    'Shipping details',
                  ),
                ),
                h(
                  'div',
                  { part: 'panel', id: 'shipping-panel' },
                  h('p', null, 'Ships in two days.'),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const root = byId(mounted, 'shipping');
        const trigger = byId(mounted, 'shipping-trigger');
        const panel = byId(mounted, 'shipping-panel');
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(true);
        expect(trigger.hasAttribute('data-disabled')).toBe(true);
        expect(panel.hasAttribute('data-disabled')).toBe(true);
        expectNativelyDisabled(trigger, 'the trigger');
        expect(panel.getAttribute('hidden')).toBe('');

        await mounted.setProps({ isDisabled: false });
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(false);
        expect(panel.getAttribute('hidden')).toBe(closedHidden());
        await pointer.click(trigger);
        await expect
          .poll(() => trigger.getAttribute('aria-expanded'))
          .toBe('true');
      },
      PHASE,
    );

    scenario(
      'a DisclosureGroup and the disclosures in it follow it',
      async ({ mount, pointer }) => {
        const disclosure = (id: string, title: string) =>
          nested(
            'disclosure',
            { value: id },
            h(
              'div',
              { part: 'root', id },
              h(
                'h3',
                null,
                h('button', { part: 'trigger', id: `${id}-trigger` }, title),
              ),
              h('div', { part: 'panel' }, h('p', null, `${title} answer.`)),
            ),
          );
        const mounted = await mount({
          template: set([
            nested(
              'disclosure-group',
              null,
              h(
                'div',
                { part: 'root', id: 'faq' },
                disclosure('shipping', 'Shipping'),
                disclosure('returns', 'Returns'),
              ),
            ),
          ]),
        });
        await mounted.setProps({ isDisabled: true });
        const group = byId(mounted, 'faq');
        await expect.poll(() => group.hasAttribute('data-disabled')).toBe(true);
        for (const id of ['shipping', 'returns']) {
          await expect
            .poll(() => byId(mounted, id).hasAttribute('data-disabled'))
            .toBe(true);
          expectNativelyDisabled(byId(mounted, `${id}-trigger`), id);
        }

        await mounted.setProps({ isDisabled: false });
        await expect
          .poll(() => group.hasAttribute('data-disabled'))
          .toBe(false);
        for (const id of ['shipping', 'returns']) {
          await expect
            .poll(() => byId(mounted, id).hasAttribute('data-disabled'))
            .toBe(false);
        }
        const trigger = byId(mounted, 'shipping-trigger');
        await pointer.click(trigger);
        await expect
          .poll(() => trigger.getAttribute('aria-expanded'))
          .toBe('true');
      },
      PHASE,
    );

    scenario(
      'a Menu in it opens from no press, and every part says it is disabled',
      async ({ mount, pointer, keyboard }) => {
        const actions = [
          { key: 'rename', textValue: 'Rename' },
          { key: 'duplicate', textValue: 'Duplicate' },
        ];
        const mounted = await mount({
          template: set([
            nested(
              'menu',
              { items: actions },
              h('button', { part: 'trigger', id: 'actions' }, 'Actions'),
              h(
                'div',
                { part: 'root', id: 'actions-menu' },
                h(
                  'div',
                  { part: 'list', id: 'actions-list' },
                  ...actions.map((item) =>
                    h(
                      'div',
                      { part: 'item', 'data-key': item.key },
                      item.textValue,
                    ),
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        const trigger = byId(mounted, 'actions');
        const popup = byId(mounted, 'actions-menu');
        await expect
          .poll(() => trigger.hasAttribute('data-disabled'))
          .toBe(true);
        expectNativelyDisabled(trigger, 'the trigger');
        expect(popup.hasAttribute('data-disabled')).toBe(true);
        expect(
          byId(mounted, 'actions-list').hasAttribute('data-disabled'),
        ).toBe(true);
        for (const item of itemsIn(mounted, 'actions-list')) {
          expect(item.getAttribute('aria-disabled'), item.dataset.key).toBe(
            'true',
          );
        }
        await pointer.click(trigger);
        await pause(100);
        expect(isOpen(popup)).toBe(false);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        await expect
          .poll(() => trigger.hasAttribute('data-disabled'))
          .toBe(false);
        expect(popup.hasAttribute('data-disabled')).toBe(false);
        await pointer.click(trigger);
        await expect.poll(() => isOpen(popup)).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(() => isOpen(popup)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a context menu on a target in it opens from no press',
      async ({ mount, pointer, keyboard }) => {
        const actions = [
          { key: 'rename', textValue: 'Rename' },
          { key: 'duplicate', textValue: 'Duplicate' },
        ];
        const mounted = await mount({
          template: set([
            nested(
              'menu',
              { items: actions },
              h(
                'div',
                {
                  part: 'target',
                  id: 'files',
                  role: 'group',
                  'aria-label': 'Files',
                  tabindex: '0',
                },
                'Report.pdf',
              ),
              h(
                'div',
                { part: 'root', id: 'files-menu' },
                h(
                  'div',
                  { part: 'list' },
                  ...actions.map((item) =>
                    h(
                      'div',
                      { part: 'item', 'data-key': item.key },
                      item.textValue,
                    ),
                  ),
                ),
              ),
            ),
          ]),
          props: { isDisabled: true },
        });
        // The browser's own menu stays shut while the scenario runs.
        const view = mounted.container.ownerDocument.defaultView!;
        const listening = new AbortController();
        view.addEventListener(
          'contextmenu',
          (event) => event.preventDefault(),
          {
            signal: listening.signal,
          },
        );
        try {
          const target = byId(mounted, 'files');
          const popup = byId(mounted, 'files-menu');
          await expect
            .poll(() => popup.hasAttribute('data-disabled'))
            .toBe(true);
          await pointer.click(target, { button: 'right' });
          await pause(100);
          expect(isOpen(popup)).toBe(false);

          await mounted.setProps({ isDisabled: false });
          await expect
            .poll(() => popup.hasAttribute('data-disabled'))
            .toBe(false);
          await pointer.click(target, { button: 'right' });
          await expect.poll(() => isOpen(popup)).toBe(true);
          await keyboard.press('Escape');
          await expect.poll(() => isOpen(popup)).toBe(false);
        } finally {
          listening.abort();
        }
      },
      PHASE,
    );
  });

  group('agent bridge and spoken output', () => {
    scenario(
      'an agent finds the controls in it disabled, and refuses steps on them',
      async ({ mount }) => {
        const mounted = await mount({
          template: set([divButton('publish', 'Publish'), fruit()]),
          props: { isDisabled: true },
        });
        const publish = byId(mounted, 'publish');
        await expect
          .poll(() => publish.getAttribute('aria-disabled'))
          .toBe('true');
        for (const label of ['Publish', 'Fruit']) {
          const entries = listed(label);
          expect(entries, label).toHaveLength(1);
          expect(entries[0]!.disabled, label).toBe(true);
          expect(entries[0]!.actions ?? [], label).toEqual([]);
        }
        const refused = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'setValue', args: ['Banana'] }],
        });
        expect(refused.ok).toBe(false);
        const banana = itemIn(mounted, 'fruit', 'banana');
        expect(banana.getAttribute('aria-selected')).not.toBe('true');

        await mounted.setProps({ isDisabled: false });
        await expect
          .poll(() => publish.hasAttribute('aria-disabled'))
          .toBe(false);
        await expect.poll(() => listed('Fruit')[0]?.disabled).toBeUndefined();
        expect(listed('Publish')[0]!.disabled).toBeUndefined();
        const taken = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'setValue', args: ['Banana'] }],
        });
        expect(taken.error).toBeUndefined();
        expect(taken.ok).toBe(true);
        await expect
          .poll(() => banana.getAttribute('aria-selected'))
          .toBe('true');
      },
      PHASE,
    );

    scenario(
      'announces a Button on another element in it as disabled',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: set([divButton('publish', 'Publish')]),
          props: { isDisabled: true },
        });
        await expect
          .poll(() => byId(mounted, 'publish').getAttribute('aria-disabled'))
          .toBe('true');
        expect(await spoken()).toContain('button, Publish, disabled');
      },
      PHASE,
    );
  });
});
