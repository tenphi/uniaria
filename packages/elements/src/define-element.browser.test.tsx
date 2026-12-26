import { bindable, defineBehavior, prop } from '@uniaria/core';
import type { AnyDefinition, LinkKey } from '@uniaria/core';
import type { combobox } from '@uniaria/core/combobox';
import type { dialog } from '@uniaria/core/dialog';
import type { listbox } from '@uniaria/core/listbox';
import type { DefaultItem } from '@uniaria/core/collections';
import {
  announce,
  createRovingFocus,
  destroyAnnouncer,
  mergePartProps,
} from '@uniaria/core/dom';
import { field } from '@uniaria/core/field';
import type { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import type { select } from '@uniaria/core/select';
import type { tabs } from '@uniaria/core/tabs';
import type { tooltip } from '@uniaria/core/tooltip';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import './button';
import './field';
import './text-field';
import './checkbox';
import './checkbox-group';
import './switch';
import './radio';
import './radio-group';
import './dialog';
import './popover';
import './tooltip';
import './number-field';
import './listbox';
import './select';
import './combobox';
import './tabs';
import { defineElement } from './define-element';
import type { UniElement } from './define-element';

/** The element the UniAria host `host` has for `part`. */
function hostedBy(host: Element, part: string): unknown {
  return (host as UniElement<AnyDefinition>).instance.element(part);
}

/** A disclosure with a bindable and props of every attribute type. */
const disclosure = defineBehavior({
  name: 'test-disclosure',
  parts: ['trigger', 'panel'],
  props: {
    isOpen: bindable(false),
    isDisabled: prop(false),
    isDismissable: prop(true),
    delay: prop(0),
    label: prop<string | undefined>(undefined),
    options: prop<{ isModal: boolean } | undefined>(undefined, {
      type: 'json',
    }),
  },
  actions: ['toggle'],
  setup(ctx) {
    return {
      toggle: () => {
        if (!ctx.props.isDisabled()) {
          ctx.props.isOpen.set(!ctx.props.isOpen.get());
        }
      },
    };
  },
  expose: ({ props }) => ({
    isOpen: props.isOpen.get(),
    isDisabled: props.isDisabled(),
    isDismissable: props.isDismissable(),
    delay: props.delay(),
    label: props.label(),
    options: props.options(),
  }),
  connect: ({ props, api }) => ({
    trigger: {
      attrs: { 'aria-expanded': String(props.isOpen.get()) },
      on: { click: api.toggle },
    },
    panel: { attrs: { hidden: props.isOpen.get() ? undefined : '' } },
  }),
});

type Disclosure = UniElement<typeof disclosure>;

defineElement(disclosure);

const MARKUP = `
  <button data-element="Trigger">Details</button>
  <div data-element="Panel">Content</div>`;

function mount(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

/**
 * The selector for a part other than the root, by its `data-element`:
 * `groupLabel` → `[data-element="GroupLabel"]`.
 */
function byElement(part: string): string {
  return `[data-element="${part.charAt(0).toUpperCase()}${part.slice(1)}"]`;
}

/** The `detail` of each `type` event the host dispatches. */
function details(host: HTMLElement, type: string): unknown[] {
  const list: unknown[] = [];
  host.addEventListener(type, (event) => {
    if (event.target === host) list.push((event as CustomEvent).detail);
  });
  return list;
}

/**
 * Resets `form` and waits a task: the native reset runs after the `reset`
 * event, and the components write their parts again after it.
 */
async function resetForm(form: HTMLFormElement): Promise<void> {
  form.reset();
  await new Promise((resolve) => setTimeout(resolve));
}

function disclosureIn(container: HTMLElement) {
  const host = container.querySelector<Disclosure>('uni-test-disclosure')!;
  const trigger = host.querySelector<HTMLElement>('[data-element="Trigger"]')!;
  const panel = host.querySelector<HTMLElement>('[data-element="Panel"]')!;
  return { host, trigger, panel };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('defineElement', () => {
  it('returns the registered class instead of defining twice', () => {
    const first = customElements.get('uni-test-disclosure');
    expect(defineElement(disclosure)).toBe(first);
  });

  it('takes a prefix or a full name', () => {
    const Prefixed = defineElement(disclosure, { prefix: 'ui' });
    const Named = defineElement(disclosure, { name: 'my-disclosure' });
    expect(customElements.get('ui-test-disclosure')).toBe(Prefixed);
    expect(customElements.get('my-disclosure')).toBe(Named);
  });

  it('writes part attributes on upgrade and keeps the consumer markup', () => {
    const container = mount(
      `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
    );
    const { host, trigger, panel } = disclosureIn(container);
    expect(host.shadowRoot).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hasAttribute('hidden')).toBe(true);
    expect(trigger.textContent).toBe('Details');
  });

  it('converts attributes to props', () => {
    const container = mount(
      `<uni-test-disclosure disabled delay="300" label="More" options='{"isModal":true}'>${MARKUP}</uni-test-disclosure>`,
    );
    const { host } = disclosureIn(container);
    expect(host.instance.getState()).toMatchObject({
      isDisabled: true,
      delay: 300,
      label: 'More',
      options: { isModal: true },
    });
    expect(host.isDisabled).toBe(true);

    host.removeAttribute('disabled');
    expect(host.instance.getState().isDisabled).toBe(false);
    expect(host.isDisabled).toBe(false);
  });

  // Dialog spec, Resolved questions 4: presence alone can't turn off a prop
  // that is on by default.
  it('reads "false" as false only for a boolean that defaults to true', () => {
    const container = mount(
      `<uni-test-disclosure disabled="false">${MARKUP}</uni-test-disclosure>`,
    );
    const { host } = disclosureIn(container);
    const state = () => host.instance.getState();
    expect(state()).toMatchObject({ isDisabled: true, isDismissable: true });

    host.setAttribute('dismissable', 'false');
    expect(state().isDismissable).toBe(false);
    host.setAttribute('dismissable', '');
    expect(state().isDismissable).toBe(true);
    host.setAttribute('dismissable', 'false');
    host.removeAttribute('dismissable');
    expect(state().isDismissable).toBe(true);
  });

  describe('bindables', () => {
    it('seeds an uncontrolled value from default-<key> and reports changes', () => {
      const container = mount(
        `<uni-test-disclosure default-open>${MARKUP}</uni-test-disclosure>`,
      );
      const { host, trigger, panel } = disclosureIn(container);
      const onChange = vi.fn();
      container.addEventListener('openchange', (event) =>
        onChange((event as CustomEvent).detail),
      );
      expect(panel.hasAttribute('hidden')).toBe(false);

      trigger.click();

      expect(onChange).toHaveBeenCalledWith(false);
      expect(panel.hasAttribute('hidden')).toBe(true);
      expect(host.instance.getState().isOpen).toBe(false);
    });

    it('only requests changes when the property controls it', () => {
      const container = mount(
        `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
      );
      const { host, trigger } = disclosureIn(container);
      host.isOpen = false;
      const onChange = vi.fn();
      host.addEventListener('openchange', (event) =>
        onChange((event as CustomEvent).detail),
      );

      trigger.click();
      expect(onChange).toHaveBeenCalledWith(true);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');

      host.isOpen = true;
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
    });

    it('reads the current value from the property, controlled or not', () => {
      const container = mount(
        `<uni-test-disclosure default-open>${MARKUP}</uni-test-disclosure>`,
      );
      const { host, trigger } = disclosureIn(container);
      expect(host.isOpen).toBe(true);

      trigger.click();
      expect(host.isOpen).toBe(false);
      // The default reads what was set.
      expect(host.defaultOpen).toBe(true);

      // Writing back what it reads controls the value, as any write does.
      const current = host.isOpen;
      host.isOpen = current;
      trigger.click();
      expect(host.isOpen).toBe(false);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');

      // `undefined` hands it back to the element, which keeps its own.
      host.isOpen = undefined;
      expect(host.isOpen).toBe(false);
      trigger.click();
      expect(host.isOpen).toBe(true);
    });

    it('keeps the value it shows when the property goes back to undefined', () => {
      const container = mount(
        `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
      );
      const { host, trigger } = disclosureIn(container);
      const onChange = vi.fn();
      host.addEventListener('openchange', onChange);
      // Opened, then closed by its controller before it lets go.
      trigger.click();
      expect(host.isOpen).toBe(true);
      host.isOpen = false;
      host.isOpen = undefined;
      expect(host.isOpen).toBe(false);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(onChange).toHaveBeenCalledTimes(1);
      // Uncontrolled again, from there.
      trigger.click();
      expect(host.isOpen).toBe(true);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
    });

    it('reads a bindable as the component’s state has it, not as adopted', () => {
      const container = mount(`
        <uni-number-field lang="de-DE">
          <input data-element="Input" value="1.234,5" />
        </uni-number-field>
        <uni-radio-group>
          <div data-uni="radio-group">
            <uni-radio value="pro">
              <input data-element="Input" type="radio" checked />
            </uni-radio>
          </div>
        </uni-radio-group>
        <uni-checkbox-group>
          <div data-uni="checkbox-group">
            <uni-checkbox value="sms">
              <input data-element="Input" type="checkbox" checked />
            </uni-checkbox>
          </div>
        </uni-checkbox-group>
        <uni-combobox>
          <input data-element="Input" />
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
            </div>
          </div>
        </uni-combobox>`);
      const number = container.querySelector('uni-number-field')!;
      // The adopted text is the default; the value is the number it reads.
      expect(number.defaultValue).toBe('1.234,5');
      expect(number.value).toBe(1234.5);
      expect(container.querySelector('uni-radio-group')!.value).toBe('pro');
      expect(container.querySelector('uni-checkbox-group')!.value).toEqual([
        'sms',
      ]);
      const combobox = container.querySelector('uni-combobox')!;
      combobox.value = ['apple'];
      expect(combobox.inputValue).toBe('Apple');
    });

    it('keeps a bindable property set before upgrade controlling the value', () => {
      const late = defineBehavior({
        name: 'test-late-bindable',
        parts: ['root'],
        props: { isOn: bindable(false) },
        setup: () => ({}),
        expose: ({ props }) => ({
          isOn: props.isOn.get(),
          isControlled: props.isOn.isControlled(),
        }),
        connect: ({ props }) => ({
          root: { attrs: { 'data-on': String(props.isOn.get()) } },
        }),
      });
      const container = mount(
        '<uni-test-late-bindable><span data-uni="test-late-bindable"></span></uni-test-late-bindable>',
      );
      const host = container.querySelector(
        'uni-test-late-bindable',
      ) as unknown as UniElement<typeof late>;
      host.isOn = true;

      defineElement(late);

      expect(host.instance.getState()).toEqual({
        isOn: true,
        isControlled: true,
      });
      expect(host.isOn).toBe(true);
      expect(host.querySelector('span')!.getAttribute('data-on')).toBe('true');
    });
  });

  it('dispatches events that bubble and are not composed', () => {
    const container = mount(
      `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
    );
    const { trigger } = disclosureIn(container);
    const events: CustomEvent[] = [];
    container.addEventListener('openchange', (event) =>
      events.push(event as CustomEvent),
    );
    trigger.click();
    expect(events).toHaveLength(1);
    expect(events[0]!.bubbles).toBe(true);
    expect(events[0]!.composed).toBe(false);
  });

  it('re-applies properties set before the element was defined', () => {
    const late = defineBehavior({
      name: 'test-late',
      parts: ['root'],
      props: { delay: prop(0) },
      setup: () => ({}),
      expose: ({ props }) => ({ delay: props.delay() }),
      connect: ({ props }) => ({
        root: { attrs: { 'data-delay': String(props.delay()) } },
      }),
    });
    const container = mount(
      '<uni-test-late><span data-uni="test-late"></span></uni-test-late>',
    );
    const host = container.querySelector('uni-test-late')!;
    (host as unknown as { delay: number }).delay = 200;

    defineElement(late);

    expect(host.querySelector('span')!.getAttribute('data-delay')).toBe('200');
  });

  it('leaves the parts of a nested instance to that instance', () => {
    const container = mount(`
      <uni-test-disclosure id="outer">
        <button data-element="Trigger">Outer</button>
        <div data-element="Panel">
          <uni-test-disclosure id="inner">${MARKUP}</uni-test-disclosure>
        </div>
      </uni-test-disclosure>`);
    const outer = container.querySelector<Disclosure>('#outer')!;
    const inner = container.querySelector<Disclosure>('#inner')!;
    const innerTrigger = inner.querySelector<HTMLElement>(
      '[data-element="Trigger"]',
    )!;

    innerTrigger.click();

    expect(inner.instance.getState().isOpen).toBe(true);
    expect(outer.instance.getState().isOpen).toBe(false);
    expect(outer.instance.element('trigger')).not.toBe(innerTrigger);
  });

  it('leaves the parts inside a nested UniAria element of another kind to it', () => {
    const wrapper = defineBehavior({
      name: 'test-wrapper',
      parts: ['trigger'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ trigger: { attrs: {} } }),
    });
    defineElement(wrapper);
    const container = mount(`
      <uni-test-disclosure>
        <uni-test-wrapper>
          <button data-element="Trigger">Inner</button>
        </uni-test-wrapper>
        <uni-test-wrapper data-element="Panel"></uni-test-wrapper>
      </uni-test-disclosure>`);
    const host = container.querySelector<Disclosure>('uni-test-disclosure')!;
    const [inner, panel] = host.querySelectorAll('uni-test-wrapper');

    expect(host.instance.element('trigger')).toBeNull();
    expect(hostedBy(inner!, 'trigger')).toBe(inner!.querySelector('button'));
    // A nested UniAria element can still be one of the outer host's parts.
    expect(host.instance.element('panel')).toBe(panel);
  });

  it('gives up the parts inside a nested UniAria element defined after it', async () => {
    const container = mount(`
      <uni-test-disclosure>
        <uni-test-late-wrapper>
          <button data-element="Trigger">Inner</button>
        </uni-test-late-wrapper>
        <test-never-defined>
          <button data-element="Trigger">Outer</button>
        </test-never-defined>
      </uni-test-disclosure>`);
    const host = container.querySelector<Disclosure>('uni-test-disclosure')!;
    const [inner, outer] = host.querySelectorAll('button');
    // Until its tag is defined, nothing marks the wrapper as a host.
    expect(host.instance.element('trigger')).toBe(inner);

    defineElement(
      defineBehavior({
        name: 'test-late-wrapper',
        parts: ['trigger'],
        props: {},
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ trigger: { attrs: {} } }),
      }),
    );
    await new Promise((resolve) => setTimeout(resolve));

    // A custom element that is never defined is no boundary.
    expect(host.instance.element('trigger')).toBe(outer);
    expect(hostedBy(inner!.parentElement!, 'trigger')).toBe(inner);
    inner!.click();
    expect(host.instance.getState().isOpen).toBe(false);
    outer!.click();
    expect(host.instance.getState().isOpen).toBe(true);
  });

  it('leaves nothing of its own on a part a nested element defined later takes', async () => {
    const container = mount(`
      <uni-test-disclosure>
        <uni-test-late-panel>
          <div data-element="Panel" class="box">Inner</div>
        </uni-test-late-panel>
      </uni-test-disclosure>`);
    const host = container.querySelector<Disclosure>('uni-test-disclosure')!;
    const inner = host.querySelector<HTMLElement>('[data-element="Panel"]')!;
    expect(inner.hasAttribute('hidden')).toBe(true);

    defineElement(
      defineBehavior({
        name: 'test-late-panel',
        parts: ['panel'],
        props: {},
        setup: () => ({}),
        expose: () => ({}),
        connect: () => ({ panel: { attrs: { role: 'region' } } }),
      }),
    );
    await new Promise((resolve) => setTimeout(resolve));

    expect(host.instance.element('panel')).toBeNull();
    expect(inner.hasAttribute('hidden')).toBe(false);
    expect(hostedBy(inner.parentElement!, 'panel')).toBe(inner);
    expect(inner.getAttribute('role')).toBe('region');
    expect(inner.getAttribute('data-element')).toBe('Panel');
    expect(inner.className).toBe('box');
  });

  it('leaves nothing of its own on a part the consumer renames', async () => {
    const container = mount(
      `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
    );
    const { host, trigger } = disclosureIn(container);
    trigger.setAttribute('data-element', 'Other');
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.element('trigger')).toBeNull();
    expect(trigger.hasAttribute('aria-expanded')).toBe(false);
    expect(trigger.getAttribute('data-element')).toBe('Other');
  });

  it('finds parts added after it connected', async () => {
    const container = mount(
      '<uni-test-disclosure><button data-element="Trigger">Details</button></uni-test-disclosure>',
    );
    const { host } = disclosureIn(container);
    const panel = document.createElement('div');
    panel.setAttribute('data-element', 'Panel');
    host.append(panel);

    await new Promise((resolve) => setTimeout(resolve));

    expect(host.instance.element('panel')).toBe(panel);
    expect(panel.hasAttribute('hidden')).toBe(true);
  });

  it('stops on disconnect and resumes when connected again', () => {
    const container = mount(
      `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
    );
    const { host, trigger } = disclosureIn(container);
    host.remove();
    trigger.click();
    expect(host.instance.getState().isOpen).toBe(false);

    container.append(host);
    trigger.click();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('adopts a live property into a bindable default before upgrade', () => {
    const live = defineBehavior({
      name: 'test-live',
      parts: ['input'],
      props: {
        value: bindable('', { adopt: { part: 'input', property: 'value' } }),
      },
      setup: () => ({}),
      expose: ({ props }) => ({
        value: props.value.get(),
        isControlled: props.value.isControlled(),
      }),
      connect: ({ props }) => ({
        input: { attrs: {}, properties: { value: props.value.get() } },
      }),
    });
    const container = mount(
      '<uni-test-live><input data-element="Input" value="jane" /></uni-test-live>',
    );
    const input = container.querySelector('input')!;
    // Typed before the element is defined.
    input.value = 'jane doe';

    defineElement(live);

    const host =
      container.querySelector<UniElement<typeof live>>('uni-test-live')!;
    expect(host.instance.getState()).toEqual({
      value: 'jane doe',
      isControlled: false,
    });
    expect(host.defaultValue).toBe('jane doe');
    expect(input.value).toBe('jane doe');
  });

  it('calls an action as a method of the element', () => {
    const container = mount(
      `<uni-test-disclosure>${MARKUP}</uni-test-disclosure>`,
    );
    const host = container.querySelector<Disclosure>('uni-test-disclosure')!;
    const trigger = host.querySelector('[data-element="Trigger"]')!;
    host.toggle();
    expect(host.instance.getState().isOpen).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('refuses actions that would shadow element members', () => {
    const shadowing = defineBehavior({
      name: 'test-shadowing-action',
      parts: ['root'],
      props: {},
      actions: ['click'],
      setup: () => ({ click: () => undefined }),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expect(() => defineElement(shadowing)).toThrow(
      'action "click" would shadow an element member',
    );
  });

  it('lets a focus action take the place of the host’s own focus()', () => {
    const calls: unknown[][] = [];
    const focusing = defineBehavior({
      name: 'test-focus-action',
      parts: ['root'],
      props: {},
      actions: ['focus'],
      setup: () => ({ focus: (...args: unknown[]) => calls.push(args) }),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    defineElement(focusing);
    const container = mount(
      '<uni-test-focus-action><div data-uni="test-focus-action"></div></uni-test-focus-action>',
    );
    container.querySelector<HTMLElement>('uni-test-focus-action')!.focus();
    expect(calls).toEqual([[]]);
  });

  it('refuses props that would shadow element properties', () => {
    const shadowing = defineBehavior({
      name: 'test-shadowing',
      parts: ['root'],
      props: { hidden: prop(false) },
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expect(() => defineElement(shadowing)).toThrow(/shadow/);
  });
});

/** A root and a trigger, each writing an attribute that shows it attached. */
const marked = defineBehavior({
  name: 'test-marked',
  parts: ['root', 'trigger'],
  props: {},
  setup: () => ({}),
  expose: () => ({}),
  connect: () => ({
    root: { attrs: { role: 'group' } },
    trigger: { attrs: { 'aria-haspopup': 'true' } },
  }),
});

type Marked = UniElement<typeof marked>;

defineElement(marked);

/** An overlay whose trigger sits outside its root. */
const overlay = defineBehavior({
  name: 'test-overlay',
  parts: ['trigger', 'root', 'title'],
  outsideParts: ['trigger'],
  props: {},
  setup: () => ({}),
  expose: () => ({}),
  connect: () => ({
    trigger: { attrs: { 'aria-haspopup': 'true' } },
    root: { attrs: { role: 'group' } },
    title: { attrs: { role: 'heading' } },
  }),
});

type Overlay = UniElement<typeof overlay>;

defineElement(overlay);

describe('part markers', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve));

  const markedIn = (container: HTMLElement) => {
    const host = container.querySelector<Marked>('uni-test-marked')!;
    const root = host.querySelector<HTMLElement>('#root')!;
    const button = host.querySelector<HTMLElement>('button')!;
    const span = host.querySelector<HTMLElement>('span')!;
    return { host, root, button, span };
  };

  const MARKED = `
    <uni-test-marked>
      <div id="root" data-uni="test-marked" class="card">
        <button data-element="Trigger">Go</button>
        <span>Other</span>
      </div>
    </uni-test-marked>`;

  it('finds the root by data-uni and another part by its data-element', () => {
    const container = mount(`
      <uni-test-marked>
        <div id="decoy" data-uni="other" data-element="Root">
          <div id="root" data-uni="test-marked" class="card">
            <button data-element="Trigger">Go</button>
            <span data-element="trigger">Lowercase</span>
          </div>
        </div>
      </uni-test-marked>`);
    const { host, root, button, span } = markedIn(container);
    expect(host.instance.element('root')).toBe(root);
    expect(host.instance.element('trigger')).toBe(button);
    expect(root.getAttribute('role')).toBe('group');
    // The root keeps its markup class and gets no other marker.
    expect(root.getAttribute('class')).toBe('card');
    expect(root.hasAttribute('data-element')).toBe(false);
    expect(button.getAttribute('aria-haspopup')).toBe('true');
    // Neither another component's data-uni, data-element="Root" nor a part
    // name in the wrong case marks a part.
    const decoy = host.querySelector('#decoy')!;
    expect(decoy.hasAttribute('role')).toBe(false);
    expect(span.hasAttribute('aria-haspopup')).toBe(false);
  });

  it('scans again when a part’s data-element changes or the root loses its data-uni', async () => {
    const { host, root, button, span } = markedIn(mount(MARKED));
    expect(host.instance.element('trigger')).toBe(button);

    button.setAttribute('data-element', 'Other');
    await tick();
    expect(host.instance.element('trigger')).toBeNull();

    span.setAttribute('data-element', 'Trigger');
    await tick();
    expect(host.instance.element('trigger')).toBe(span);
    expect(span.getAttribute('aria-haspopup')).toBe('true');

    root.removeAttribute('data-uni');
    await tick();
    expect(host.instance.element('root')).toBeNull();

    root.setAttribute('data-uni', 'test-marked');
    await tick();
    expect(host.instance.element('root')).toBe(root);
  });

  it('finds a part outside the root by data-uni-part, not by data-element', async () => {
    const container = mount(`
      <uni-test-overlay>
        <button data-uni-part="test-overlay-trigger" class="primary">
          Open
        </button>
        <span data-element="Trigger">Not it</span>
        <div data-uni="test-overlay"><h2 data-element="Title">Hi</h2></div>
      </uni-test-overlay>`);
    const host = container.querySelector<Overlay>('uni-test-overlay')!;
    const button = host.querySelector('button')!;
    expect(host.instance.element('trigger')).toBe(button);
    expect(button.getAttribute('aria-haspopup')).toBe('true');
    expect(button.hasAttribute('data-element')).toBe(false);
    expect(host.querySelector('span')!.hasAttribute('aria-haspopup')).toBe(
      false,
    );
    expect(host.instance.element('title')).toBe(host.querySelector('h2'));

    button.removeAttribute('data-uni-part');
    await tick();
    expect(host.instance.element('trigger')).toBeNull();
    button.setAttribute('data-uni-part', 'test-overlay-trigger');
    await tick();
    expect(host.instance.element('trigger')).toBe(button);
  });

  it('leaves its parts attached, with no scan, when classes change', async () => {
    const { host, root, button } = markedIn(mount(MARKED));
    const scans = vi.spyOn(host, 'querySelectorAll');

    root.classList.add('is-active');
    root.classList.remove('card');
    root.className = `${root.className} other`;
    button.classList.add('pressed');
    await tick();

    expect(scans).not.toHaveBeenCalled();
    expect(host.instance.element('root')).toBe(root);
    expect(host.instance.element('trigger')).toBe(button);
    expect(root.getAttribute('class')).toBe('is-active other');
    expect(root.getAttribute('role')).toBe('group');

    // A change that can move a part scans.
    button.setAttribute('data-element', 'Other');
    await tick();
    expect(scans).toHaveBeenCalled();
    expect(host.instance.element('trigger')).toBeNull();
    scans.mockRestore();
  });
});

/** Item parts keyed by data-key, with items read from the markup. */
const rows = defineBehavior({
  name: 'test-rows',
  parts: ['list'],
  itemParts: ['row', 'section'],
  props: {
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: { items: { item: 'row', section: 'section' } },
    }),
  },
  setup(ctx) {
    const active = ctx.state<string | null>(null);
    return {
      active: () => active.get(),
      activate(key: string) {
        const previous = active.get();
        active.set(key);
        ctx.invalidateItems(previous === null ? [key] : [previous, key]);
      },
    };
  },
  expose: ({ props, api }) => ({ items: props.items(), active: api.active() }),
  connect: () => ({ list: { attrs: { role: 'listbox' } } }),
  connectItem: ({ api }, part, key) =>
    part === 'section'
      ? { attrs: { role: 'group' } }
      : {
          attrs: {
            role: 'option',
            'aria-selected': String(api.active() === key),
          },
          on: { click: () => api.activate(key) },
        },
});

type Rows = UniElement<typeof rows>;

defineElement(rows);

/** Chips whose text is their label's, else theirs without the remove button. */
const chips = defineBehavior({
  name: 'test-chips',
  parts: ['list'],
  itemParts: ['chip', 'chipLabel', 'chipRemove'],
  props: {
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: {
        items: {
          item: 'chip',
          textPart: 'chipLabel',
          textExcludes: ['chipRemove'],
        },
      },
    }),
  },
  setup: () => ({}),
  expose: ({ props }) => ({ items: props.items() }),
  connect: () => ({ list: { attrs: {} } }),
  connectItem: () => ({ attrs: {} }),
});

defineElement(chips);

describe('item parts', () => {
  const ROWS = `
    <uni-test-rows>
      <div data-element="List">
        <div data-element="Row" data-key="apple">Apple</div>
        <div data-element="Section" data-key="citrus">
          <span>Citrus</span>
          <div data-element="Row" data-key="lemon" data-text-value="Lemon">
            Lemon <small>sour</small>
          </div>
        </div>
        <div data-element="Row" data-key="kiwi">  Kiwi
          fruit </div>
      </div>
    </uni-test-rows>`;

  const rowsIn = (container: HTMLElement) => {
    const host = container.querySelector<Rows>('uni-test-rows')!;
    const row = (key: string) =>
      host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    return { host, row };
  };

  it('writes every item part by its data-key and dispatches its events', () => {
    const { host, row } = rowsIn(mount(ROWS));
    expect(row('apple').getAttribute('role')).toBe('option');
    expect(row('apple').getAttribute('data-element')).toBe('Row');
    expect(row('citrus').getAttribute('role')).toBe('group');
    expect(row('lemon').getAttribute('aria-selected')).toBe('false');

    row('lemon').querySelector('small')!.click();
    expect(host.instance.getState().active).toBe('lemon');
    expect(row('lemon').getAttribute('aria-selected')).toBe('true');
    row('kiwi').click();
    expect(row('lemon').getAttribute('aria-selected')).toBe('false');
  });

  it('reads items from the markup in document order, sections holding theirs', () => {
    const { host } = rowsIn(mount(ROWS));
    expect(host.instance.getState().items).toEqual([
      { key: 'apple', textValue: 'Apple' },
      { key: 'citrus', items: [{ key: 'lemon', textValue: 'Lemon' }] },
      { key: 'kiwi', textValue: 'Kiwi fruit' },
    ]);
  });

  it('reads them again when the markup changes, and attaches new items', async () => {
    const { host, row } = rowsIn(mount(ROWS));
    const items = host.instance.getState().items;
    row('apple').setAttribute('data-key', 'pear');
    const fig = document.createElement('div');
    fig.setAttribute('data-element', 'Row');
    fig.setAttribute('data-key', 'fig');
    fig.textContent = 'Fig';
    host.querySelector('[data-element="List"]')!.append(fig);
    row('kiwi').remove();

    await new Promise((resolve) => setTimeout(resolve));

    expect(host.instance.getState().items).toEqual([
      { key: 'pear', textValue: 'Apple' },
      { key: 'citrus', items: [{ key: 'lemon', textValue: 'Lemon' }] },
      { key: 'fig', textValue: 'Fig' },
    ]);
    expect(host.instance.getState().items).not.toBe(items);
    expect(fig.getAttribute('role')).toBe('option');
    expect(host.instance.itemElement('row', 'kiwi')).toBeNull();
    expect(host.instance.itemElement('row', 'pear')).toBe(row('pear'));
    fig.click();
    expect(host.instance.getState().active).toBe('fig');
  });

  it('reads an item’s text from its text part, else without the parts it excludes', () => {
    const container = mount(`
      <uni-test-chips>
        <div data-element="List">
          <div data-element="Chip" data-key="apple">
            <span data-element="ChipLabel" data-key="apple">Apple</span>
            <small>ripe</small>
            <button data-element="ChipRemove" data-key="apple">Remove</button>
          </div>
          <div data-element="Chip" data-key="kiwi">
            Kiwi <button data-element="ChipRemove" data-key="kiwi">×</button>
          </div>
          <div data-element="Chip" data-key="fig" data-text-value="Figs">
            <span data-element="ChipLabel" data-key="fig">Fig</span>
          </div>
        </div>
      </uni-test-chips>`);
    const host =
      container.querySelector<UniElement<typeof chips>>('uni-test-chips')!;
    expect(host.instance.getState().items).toEqual([
      { key: 'apple', textValue: 'Apple' },
      { key: 'kiwi', textValue: 'Kiwi' },
      { key: 'fig', textValue: 'Figs' },
    ]);
  });

  it('reads an item’s text again when its text or data-text-value changes', async () => {
    const { host, row } = rowsIn(mount(ROWS));
    (row('apple').firstChild as Text).data = 'Green apple';
    row('lemon').setAttribute('data-text-value', 'Lime');
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().items).toEqual([
      { key: 'apple', textValue: 'Green apple' },
      { key: 'citrus', items: [{ key: 'lemon', textValue: 'Lime' }] },
      { key: 'kiwi', textValue: 'Kiwi fruit' },
    ]);

    row('lemon').removeAttribute('data-text-value');
    row('lemon').querySelector('small')!.firstChild!.nodeValue = 'tart';
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().items).toEqual([
      { key: 'apple', textValue: 'Green apple' },
      { key: 'citrus', items: [{ key: 'lemon', textValue: 'Lemon tart' }] },
      { key: 'kiwi', textValue: 'Kiwi fruit' },
    ]);
  });

  it('scans no more for a text change outside its items', async () => {
    const { host } = rowsIn(
      mount(`
        <uni-test-rows>
          <p>Fruit</p>
          <div data-element="List">
            <div data-element="Row" data-key="apple">Apple</div>
          </div>
        </uni-test-rows>`),
    );
    const scans = vi.spyOn(host, 'querySelectorAll');
    (host.querySelector('p')!.firstChild as Text).data = 'Fruits';
    await new Promise((resolve) => setTimeout(resolve));
    expect(scans).not.toHaveBeenCalled();
    // Replaced text is a change of children, not of characters (#471).
    host.querySelector('p')!.textContent = 'All fruit';
    await new Promise((resolve) => setTimeout(resolve));
    expect(scans).not.toHaveBeenCalled();
    scans.mockRestore();
  });

  it('reads an item’s text again when its text is replaced', async () => {
    const { host, row } = rowsIn(mount(ROWS));
    row('apple').textContent = 'Green apple';
    row('kiwi').firstChild!.remove();
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().items).toEqual([
      { key: 'apple', textValue: 'Green apple' },
      { key: 'citrus', items: [{ key: 'lemon', textValue: 'Lemon' }] },
      { key: 'kiwi', textValue: '' },
    ]);
  });

  it('keeps items the consumer sets, and the same items while the markup reads the same', async () => {
    const { host, row } = rowsIn(mount(ROWS));
    const items = host.instance.getState().items;
    row('apple').append(document.createElement('i'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().items).toBe(items);

    const own = [{ key: 'only', textValue: 'Only' }];
    host.items = own;
    row('apple').setAttribute('data-key', 'pear');
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().items).toBe(own);
  });

  it('leaves an item part without a data-key, or a repeated one, alone and warns', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host } = rowsIn(
      mount(`
        <uni-test-rows>
          <div data-element="Row">No key</div>
          <div data-element="Row" data-key="a">A</div>
          <div data-element="Row" data-key="a">Again</div>
        </uni-test-rows>`),
    );
    const [noKey, , again] = host.querySelectorAll('[data-element="Row"]');
    expect(noKey!.hasAttribute('role')).toBe(false);
    expect(again!.hasAttribute('role')).toBe(false);
    expect(host.instance.getState().items).toEqual([
      { key: 'a', textValue: 'A' },
    ]);
    expect(spy.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('the Row part has no data-key'),
      expect.stringContaining('with data-key "a" repeats an earlier one'),
    ]);
    spy.mockRestore();
  });
});

/** Roving focus by part over items read from the markup, and no expose(). */
const menubar = defineBehavior({
  name: 'test-menubar',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    items: prop<readonly DefaultItem[]>([], {
      attribute: false,
      adopt: { items: { item: 'item' } },
    }),
  },
  setup: (ctx) => ({
    roving: createRovingFocus(ctx, { part: 'item', items: ctx.props.items }),
  }),
  connect: ({ api }) => ({
    root: mergePartProps(api.roving.rootProps(), {
      attrs: { role: 'menubar' },
    }),
  }),
  connectItem: ({ api }, _part, key) =>
    mergePartProps(api.roving.itemProps(key), { attrs: { role: 'menuitem' } }),
});

defineElement(menubar);

describe('a definition without expose()', () => {
  it('runs roving focus over the items its markup holds, with no state', async () => {
    const container = mount(`
      <uni-test-menubar>
        <div data-uni="test-menubar" aria-label="App">
          <button data-element="Item" data-key="file">File</button>
          <button data-element="Item" data-key="edit">Edit</button>
        </div>
      </uni-test-menubar>`);
    const host =
      container.querySelector<UniElement<typeof menubar>>('uni-test-menubar')!;
    const [file, edit] = container.querySelectorAll('button');
    await vi.waitFor(() => expect(file!.tabIndex).toBe(0));
    expect(host.instance.getState()).toEqual({});
    expect(file!.getAttribute('role')).toBe('menuitem');
    expect(edit!.tabIndex).toBe(-1);
    file!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(edit);
  });
});

/** Rows written flat, nesting by their data-level, as a tree's. */
const levelRows = defineBehavior({
  name: 'test-level-rows',
  parts: ['root'],
  itemParts: ['row'],
  props: {
    items: prop<readonly unknown[]>([], {
      attribute: false,
      adopt: { items: { item: 'row', level: 'data-level' } },
    }),
  },
  setup: () => ({}),
  expose: ({ props }) => ({ items: props.items() }),
  connect: () => ({ root: { attrs: { role: 'tree' } } }),
  connectItem: () => ({ attrs: { role: 'treeitem' } }),
});

type LevelRows = UniElement<typeof levelRows>;

defineElement(levelRows);

describe('item parts nested by level', () => {
  const TREE = `
    <uni-test-level-rows>
      <div data-uni="test-level-rows">
        <div data-element="Row" data-key="docs" data-level="1">Docs</div>
        <div data-element="Row" data-key="guide" data-level="2">Guide</div>
        <div data-element="Row" data-key="intro" data-level="3">Intro</div>
        <div data-element="Row" data-key="api" data-level="2">API</div>
        <div data-element="Row" data-key="src">Src</div>
        <div data-element="Row" data-key="lib" data-level="4">Lib</div>
        <div data-element="Row" data-key="util" data-level="2">Util</div>
        <div data-element="Row" data-key="readme" data-level="one">Readme</div>
      </div>
    </uni-test-level-rows>`;

  const hostIn = (container: HTMLElement) =>
    container.querySelector<LevelRows>('uni-test-level-rows')!;

  it('puts an item deeper than the one before it in that one’s items', () => {
    const host = hostIn(mount(TREE));
    expect(host.instance.getState().items).toEqual([
      {
        key: 'docs',
        textValue: 'Docs',
        items: [
          {
            key: 'guide',
            textValue: 'Guide',
            items: [{ key: 'intro', textValue: 'Intro' }],
          },
          { key: 'api', textValue: 'API' },
        ],
      },
      {
        key: 'src',
        textValue: 'Src',
        // A level that skips one is still the child of the item before.
        items: [
          { key: 'lib', textValue: 'Lib' },
          { key: 'util', textValue: 'Util' },
        ],
      },
      // A level that isn't a number is 1.
      { key: 'readme', textValue: 'Readme' },
    ]);
    expect(host.querySelector('[data-key="intro"]')!.getAttribute('role')).toBe(
      'treeitem',
    );
  });

  it('reads them again when a level changes', async () => {
    const host = hostIn(mount(TREE));
    host.querySelector('[data-key="api"]')!.setAttribute('data-level', '1');
    host.querySelector('[data-key="readme"]')!.setAttribute('data-level', '2');
    await new Promise((resolve) => setTimeout(resolve));
    const items = host.instance.getState().items as {
      key: string;
      items?: { key: string }[];
    }[];
    expect(items.map(({ key }) => key)).toEqual(['docs', 'api', 'src']);
    expect(items[2]!.items!.map(({ key }) => key)).toEqual([
      'lib',
      'util',
      'readme',
    ]);
  });
});

describe('links', () => {
  const hintLink: LinkKey<'hint'> = { name: 'hint' };
  const hint = defineBehavior({
    name: 'test-hint',
    parts: ['root'],
    props: {},
    provides: [hintLink],
    setup: () => ({}),
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
  });
  const linker = defineBehavior({
    name: 'test-linker',
    parts: ['root'],
    props: {},
    links: [hintLink],
    setup: () => ({}),
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
  });
  defineElement(hint);
  defineElement(linker);
  type Host = UniElement<typeof linker>;

  it('links to the host it sits in directly, not through another host', () => {
    const container = mount(`
      <uni-test-hint>
        <uni-test-linker id="direct"><span data-uni="test-linker"></span></uni-test-linker>
        <uni-test-disclosure>
          <uni-test-linker id="nested"><span data-uni="test-linker"></span></uni-test-linker>
        </uni-test-disclosure>
      </uni-test-hint>`);
    const tip =
      container.querySelector<UniElement<typeof hint>>('uni-test-hint')!;
    const direct = container.querySelector<Host>('#direct')!;
    const nested = container.querySelector<Host>('#nested')!;
    expect(direct.instance.linked(hintLink)).toBe(tip.instance);
    expect(nested.instance.linked(hintLink)).toBeUndefined();
  });

  it('has no property for a link, which it takes by attribute or from the host around it', () => {
    expectTypeOf<Host>().not.toHaveProperty('hint');
    expect('hint' in document.createElement('uni-test-linker')).toBe(false);
  });

  it('links by id through the attribute of the key’s name, and unlinks when moved', () => {
    const container = mount(`
      <uni-test-linker hint="tip"><span data-uni="test-linker"></span></uni-test-linker>`);
    const host = container.querySelector<Host>('uni-test-linker')!;
    expect(host.instance.linked(hintLink)).toBeUndefined();

    const tip = document.createElement('uni-test-hint') as UniElement<
      typeof hint
    >;
    tip.id = 'tip';
    container.append(tip);
    expect(host.instance.linked(hintLink)).toBe(tip.instance);

    host.removeAttribute('hint');
    expect(host.instance.linked(hintLink)).toBeUndefined();
    host.setAttribute('hint', 'tip');
    expect(host.instance.linked(hintLink)).toBe(tip.instance);
    host.remove();
    expect(host.instance.linked(hintLink)).toBeUndefined();
  });

  it('links a key found only by its attribute by id, never from the host around it', () => {
    const asideLink: LinkKey<'asideHint'> = {
      name: 'asideHint',
      attribute: 'aside-hint',
      isAttributeOnly: true,
    };
    const both = defineBehavior({
      name: 'test-both-hints',
      parts: ['root'],
      props: {},
      provides: [hintLink, asideLink],
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    const pair = defineBehavior({
      name: 'test-hint-pair',
      parts: ['root'],
      props: {},
      links: [hintLink, asideLink],
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    defineElement(both);
    defineElement(pair);
    const container = mount(`
      <uni-test-both-hints id="around">
        <uni-test-hint-pair><span data-uni="test-hint-pair"></span></uni-test-hint-pair>
      </uni-test-both-hints>
      <uni-test-both-hints id="aside"></uni-test-both-hints>`);
    const around = container.querySelector<UniElement<typeof both>>('#around')!;
    const aside = container.querySelector<UniElement<typeof both>>('#aside')!;
    const host =
      container.querySelector<UniElement<typeof pair>>('uni-test-hint-pair')!;
    expect(host.instance.linked(hintLink)).toBe(around.instance);
    expect(host.instance.linked(asideLink)).toBeUndefined();

    host.setAttribute('aside-hint', 'aside');
    expect(host.instance.linked(asideLink)).toBe(aside.instance);
    host.removeAttribute('aside-hint');
    expect(host.instance.linked(asideLink)).toBeUndefined();
    expect(host.instance.linked(hintLink)).toBe(around.instance);
  });
});

describe('<uni-button>', () => {
  it('adopts the root tag and its href', () => {
    const container = mount(`
      <uni-button id="div"><div data-uni="button">Save</div></uni-button>
      <uni-button id="link"><a data-uni="button" href="/docs">Docs</a></uni-button>`);
    const div = container.querySelector('#div [data-uni="button"]')!;
    const link = container.querySelector<HTMLElement>(
      '#link [data-uni="button"]',
    )!;
    const host = container.querySelector<UniElement<never>>('#link')!;
    expect(div.getAttribute('role')).toBe('button');
    expect(link.getAttribute('href')).toBe('/docs');
    expect(link.hasAttribute('role')).toBe(false);

    (host as unknown as { isDisabled: boolean }).isDisabled = true;
    expect(link.hasAttribute('href')).toBe(false);
    expect(link.getAttribute('role')).toBe('link');

    (host as unknown as { isDisabled: boolean }).isDisabled = false;
    expect(link.getAttribute('href')).toBe('/docs');
  });

  it('shares its DOM with React without either one undoing the other', () => {
    const container = mount('');
    const root = createRoot(container);
    const render = (label: string, isDisabled: boolean) =>
      flushSync(() =>
        root.render(
          createElement(
            'uni-button',
            { isDisabled },
            createElement(
              'button',
              { 'data-uni': 'button', className: label },
              label,
            ),
          ),
        ),
      );

    render('Save', true);
    const host = container.querySelector('uni-button')!;
    const button = container.querySelector('button')!;
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(host.instance.element('root')).toBe(button);

    render('Saving', false);
    expect(button.textContent).toBe('Saving');
    expect(button.className).toBe('Saving');
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('type')).toBe('button');
    expect(host.instance.element('root')).toBe(button);
    root.unmount();
  });
});

describe('part ids', () => {
  it("keeps the ids of a dialog's root, title and description", () => {
    const container = mount(`
      <uni-dialog>
        <button data-uni-part="dialog-trigger">Open</button>
        <dialog data-uni="dialog" id="terms">
          <h2 data-element="Title" id="terms-title">Terms</h2>
          <p data-element="Description" id="terms-text">Read them.</p>
        </dialog>
      </uni-dialog>`);
    const root = container.querySelector('dialog')!;
    expect(root.id).toBe('terms');
    expect(container.querySelector('h2')!.id).toBe('terms-title');
    expect(container.querySelector('p')!.id).toBe('terms-text');
    expect(root.getAttribute('aria-labelledby')).toBe('terms-title');
    expect(root.getAttribute('aria-describedby')).toBe('terms-text');
  });

  it('follows an id the consumer gives, changes or removes later', async () => {
    const container = mount(`
      <uni-field>
        <label data-element="Label">Email</label>
        <input data-element="Control" />
      </uni-field>`);
    const host =
      container.querySelector<UniElement<typeof field>>('uni-field')!;
    const label = container.querySelector('label')!;
    const control = container.querySelector('input')!;
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    expect(label.id).toBe(`${host.instance.id}-label`);

    label.id = 'email-label';
    control.id = 'email';
    await settle();
    expect(control.getAttribute('aria-labelledby')).toBe('email-label');
    expect(label.getAttribute('for')).toBe('email');

    control.removeAttribute('id');
    await settle();
    expect(control.id).toBe(`${host.instance.id}-control`);
    expect(label.getAttribute('for')).toBe(control.id);
  });
});

describe('<uni-field>', () => {
  it("keeps the control's id and adopts the label's tag", () => {
    const container = mount(`
      <uni-field>
        <span data-element="Label">Plan</span>
        <div data-element="Control" id="plan" role="radiogroup"></div>
      </uni-field>`);
    const host =
      container.querySelector<UniElement<typeof field>>('uni-field')!;
    const label = host.querySelector('[data-element="Label"]')!;
    const control = host.querySelector('[data-element="Control"]')!;
    // The control keeps its id; no prop copies it.
    expect(host.controlId).toBeUndefined();
    expect(host.instance.ids.control).toBe('plan');
    expect(host.labelElementType).toBe('span');
    expect(control.id).toBe('plan');
    expect(label.hasAttribute('for')).toBe(false);
    expect(control.getAttribute('aria-labelledby')).toBe(label.id);
  });

  it('leaves a UniAria input inside it alone and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const textInput = defineBehavior({
      name: 'test-text-input',
      parts: ['root', 'label', 'input', 'description', 'error'],
      props: {},
      setup: (ctx) => ({
        field: ctx.use(field, () => ({}), { parts: { control: 'input' } }),
      }),
      expose: () => ({}),
      connect: ({ api }) => {
        const { control, ...parts } = api.field.connect();
        return { ...parts, input: control };
      },
    });
    defineElement(textInput);
    const container = mount(`
      <uni-field>
        <label data-element="Label">Email</label>
        <uni-test-text-input>
          <label data-element="Label">Work email</label>
          <input data-element="Input" />
        </uni-test-text-input>
      </uni-field>`);
    const [outer, inner] = container.querySelectorAll('label');
    const input = container.querySelector('input')!;

    expect(input.getAttribute('aria-labelledby')).toBe(inner!.id);
    expect(outer!.getAttribute('for')).not.toBe(input.id);
    await new Promise((resolve) => setTimeout(resolve));
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('without a control part'),
    );
    warn.mockRestore();
  });
});

describe('<uni-text-field>', () => {
  it('takes the markup value as its default and the readonly attribute', () => {
    const container = mount(`
      <uni-text-field readonly>
        <label data-element="Label">Name</label>
        <input data-element="Input" value="Jane" />
      </uni-text-field>`);
    const host = container.querySelector('uni-text-field')!;
    const input = host.querySelector('input')!;
    expect(host.instance.getState()).toMatchObject({
      value: 'Jane',
      isReadOnly: true,
    });
    expect(host.defaultValue).toBe('Jane');
    expect(host.value).toBe('Jane');
    expect(input.value).toBe('Jane');
    expect(input.readOnly).toBe(true);
  });

  it('keeps what the user types when a listener of theirs changes an attribute', async () => {
    const container = mount(`
      <uni-text-field>
        <label data-element="Label">Name</label>
        <input data-element="Input" />
      </uni-text-field>`);
    const host = container.querySelector('uni-text-field')!;
    const input = host.querySelector('input')!;
    // Validating as the user types flushes the instance before its own
    // listener has read the new text.
    host.addEventListener('input', () => {
      host.toggleAttribute('invalid', input.value.length < 3);
    });
    await userEvent.type(input, 'Jane');
    expect(input.value).toBe('Jane');
    expect(host.instance.getState().value).toBe('Jane');
    expect(host.value).toBe('Jane');
  });

  it('goes back on a form reset to a default set after it connected', async () => {
    const container = mount(`
      <form>
        <uni-text-field>
          <label data-element="Label">Name</label>
          <input data-element="Input" />
        </uni-text-field>
      </form>`);
    const host = container.querySelector('uni-text-field')!;
    const input = host.querySelector('input')!;
    const form = container.querySelector('form')!;
    const changes = details(host, 'valuechange');
    host.defaultValue = 'Jane';
    expect(input.value).toBe('Jane');

    await resetForm(form);
    expect(input.value).toBe('Jane');
    expect(host.instance.getState().value).toBe('Jane');
    expect(changes).toEqual([]);

    await userEvent.type(input, 's');
    host.defaultValue = 'Joe';
    expect(input.value).toBe('Janes');
    await resetForm(form);
    expect(input.value).toBe('Joe');
    expect(changes).toEqual(['Janes', 'Joe']);

    // The default applies again until the next edit.
    host.defaultValue = 'Ann';
    expect(input.value).toBe('Ann');
  });
});

describe('<uni-number-field>', () => {
  const field = (attributes = '', value = '1.234,5') => `
    <uni-number-field lang="de-DE" ${attributes}>
      <label data-element="Label">Menge</label>
      <input data-element="Input" value="${value}" />
      <button data-element="Decrement">−</button>
      <button data-element="Increment">+</button>
      <input data-element="HiddenInput" name="menge" />
    </uni-number-field>`;

  it('takes the markup text, parsed for its language, as its default', () => {
    const container = mount(field());
    const host = container.querySelector('uni-number-field')!;
    const [input, hidden] = Array.from(host.querySelectorAll('input'));
    expect(host.instance.getState().value).toBe(1234.5);
    expect(input!.value).toBe('1.234,5');
    expect(hidden!.type).toBe('hidden');
    expect(hidden!.value).toBe('1234.5');
    // German: no English role description.
    expect(input!.hasAttribute('aria-roledescription')).toBe(false);
  });

  it('takes number attributes, and default-value over the markup text', () => {
    const container = mount(
      field('default-value="7" min-value="0" max-value="7" step="0.5"'),
    );
    const host = container.querySelector('uni-number-field')!;
    const input = host.querySelector('input')!;
    expect(host.instance.getState()).toMatchObject({
      value: 7,
      canIncrement: false,
      canDecrement: true,
    });
    expect(input.value).toBe('7');
    expect(host.minValue).toBe(0);
    expect(host.step).toBe(0.5);
  });

  it('takes formatOptions as a property', () => {
    const container = mount(field('', '12,5'));
    const host = container.querySelector('uni-number-field')!;
    host.formatOptions = { style: 'currency', currency: 'EUR' };
    expect(host.querySelector('input')!.value).toBe('12,50\u00a0€');
  });

  it('reports a commit as valuechange', () => {
    const container = mount(field('', ''));
    const host = container.querySelector('uni-number-field')!;
    const input = host.querySelector('input')!;
    const values: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      values.push((event as CustomEvent).detail),
    );
    input.focus();
    input.value = '2,5';
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    input.blur();
    expect(values).toEqual([2.5]);
    expect(input.value).toBe('2,5');
  });

  it('goes back on a form reset to a default set after it connected, in the form data inside valuechange', async () => {
    const container = mount(`<form>${field('lang="en-US"', '')}</form>`);
    const host = container.querySelector('uni-number-field')!;
    const input = host.querySelector('input')!;
    const form = container.querySelector('form')!;
    const submitted: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      submitted.push([
        (event as CustomEvent).detail,
        new FormData(form).get('menge'),
      ]),
    );
    host.defaultValue = 5;
    expect(input.value).toBe('5');

    await resetForm(form);
    expect(input.value).toBe('5');
    expect(host.instance.getState().value).toBe(5);
    expect(submitted).toEqual([]);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await resetForm(form);
    expect(submitted).toEqual([
      [6, '6'],
      [5, '5'],
    ]);
    expect(input.value).toBe('5');
  });

  it('reports the markup text it goes back to on a form reset as a number', async () => {
    const container = mount(`<form>${field()}</form>`);
    const host = container.querySelector('uni-number-field')!;
    const input = host.querySelector('input')!;
    const form = container.querySelector('form')!;
    const values = details(host, 'valuechange');

    await resetForm(form);
    expect(values).toEqual([]);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await resetForm(form);
    expect(values).toEqual([1235, 1234.5]);
    expect(input.value).toBe('1.234,5');
  });
});

describe('<uni-checkbox>', () => {
  it('takes the markup checked state as its default and reads the label tag', () => {
    const container = mount(`
      <uni-checkbox readonly>
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" checked />
          <span data-element="Label">Accept terms</span>
        </label>
      </uni-checkbox>`);
    const host = container.querySelector('uni-checkbox')!;
    const input = host.querySelector('input')!;
    const label = host.querySelector('span')!;
    expect(host.instance.getState()).toMatchObject({
      isSelected: true,
      isReadOnly: true,
    });
    expect(host.defaultSelected).toBe(true);
    expect(input.checked).toBe(true);
    expect(input.getAttribute('aria-readonly')).toBe('true');
    // A span label inside the label root: linked, with no `for`.
    expect(input.getAttribute('aria-labelledby')).toBe(label.id);
    expect(label.hasAttribute('for')).toBe(false);
  });

  // Only `undefined` leaves it uncontrolled: `null` is a controlled value.
  it('reads a controlled null as not selected', () => {
    const container = mount(`
      <uni-checkbox>
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" checked />
          <span data-element="Label">Accept terms</span>
        </label>
      </uni-checkbox>`);
    const host = container.querySelector('uni-checkbox')!;
    const input = host.querySelector('input')!;
    const changes = details(host, 'selectedchange');
    host.isSelected = null as unknown as boolean;
    expect(host.instance.getState().isSelected).toBe(false);
    expect(input.checked).toBe(false);
    expect(input.closest('label')!.hasAttribute('data-selected')).toBe(false);

    input.click();
    expect(changes).toEqual([true]);
  });

  it('keeps a click made before upgrade', () => {
    const container = mount(`
      <div>
        <input data-element="Input" type="checkbox" />
        <label data-element="Label">News</label>
      </div>`);
    const markup = container.firstElementChild!;
    (markup.querySelector('input') as HTMLInputElement).click();
    const host = document.createElement('uni-checkbox');
    host.append(markup);
    container.append(host);
    expect(host.instance.getState().isSelected).toBe(true);
    expect(host.querySelector('input')!.checked).toBe(true);
  });

  it('takes indeterminate as an attribute', () => {
    const container = mount(`
      <uni-checkbox indeterminate>
        <input data-element="Input" type="checkbox" />
      </uni-checkbox>`);
    const host = container.querySelector('uni-checkbox')!;
    expect(host.isIndeterminate).toBe(true);
    expect(host.querySelector('input')!.indeterminate).toBe(true);
  });

  it('keeps a toggle when a click listener of theirs changes an attribute', async () => {
    const container = mount(`
      <uni-checkbox>
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" />
          <span data-element="Label">News</span>
        </label>
      </uni-checkbox>`);
    const host = container.querySelector('uni-checkbox')!;
    const input = host.querySelector('input')!;
    host.addEventListener('click', () => host.toggleAttribute('invalid'));
    await userEvent.click(input);
    expect(input.checked).toBe(true);
    expect(host.instance.getState().isSelected).toBe(true);
  });

  it.each(['uni-checkbox', 'uni-switch'] as const)(
    '%s goes back on a form reset to a default set after it connected',
    async (tag) => {
      const container = mount(`
        <form>
          <${tag}>
            <label class="${tag}">
              <input data-element="Input" type="checkbox" />
              <span data-element="Label">News</span>
            </label>
          </${tag}>
        </form>`);
      const host = container.querySelector(tag)!;
      const input = host.querySelector('input')!;
      const form = container.querySelector('form')!;
      const changes = details(host, 'selectedchange');
      host.defaultSelected = true;
      expect(input.checked).toBe(true);

      await resetForm(form);
      expect(input.checked).toBe(true);
      expect(host.instance.getState().isSelected).toBe(true);
      expect(changes).toEqual([]);

      input.click();
      await resetForm(form);
      expect(input.checked).toBe(true);
      expect(changes).toEqual([false, true]);
    },
  );
});

describe('<uni-checkbox-group>', () => {
  const option = (value: string, extra = '', inputExtra = '') => `
    <uni-checkbox value="${value}" ${extra}>
      <label data-uni="checkbox">
        <input data-element="Input" type="checkbox" ${value === 'sms' ? 'checked' : ''} ${inputExtra} />
        <span data-element="Label">${value}</span>
      </label>
    </uni-checkbox>`;

  it('takes the checkboxes checked in the markup as its default', () => {
    const container = mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">
          <span data-element="Label">Notify</span>
          ${option('email')}${option('sms')}
        </div>
      </uni-checkbox-group>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    expect(group.instance.getState().value).toEqual(['sms']);
    expect(email!.value).toBe('email');
    expect(sms!.checked).toBe(true);

    const changes: unknown[] = [];
    group.addEventListener('valuechange', (event) =>
      changes.push((event as CustomEvent).detail),
    );
    email!.click();
    expect(changes).toEqual([['sms', 'email']]);
    expect(group.instance.getState().value).toEqual(['sms', 'email']);
  });

  it('links a checkbox by id, to a group that comes later, and unlinks without the id', () => {
    const container = mount(option('email', 'group="notify"'));
    const box = container.querySelector('uni-checkbox')!;
    expect(box.instance.owner()).toBeUndefined();

    const group = document.createElement('uni-checkbox-group');
    group.id = 'notify';
    group.defaultValue = ['email'];
    group.innerHTML = '<div data-uni="checkbox-group"></div>';
    container.append(group);
    expect(box.instance.owner()).toBe(group.instance);
    expect(box.querySelector('input')!.checked).toBe(true);

    box.removeAttribute('group');
    expect(box.instance.owner()).toBeUndefined();
  });

  it('leaves the group when moved out of it', () => {
    const container = mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">${option('email')}</div>
      </uni-checkbox-group>`);
    const box = container.querySelector('uni-checkbox')!;
    expect(box.instance.owner()).toBeDefined();
    container.append(box);
    expect(box.instance.owner()).toBeUndefined();
  });

  it('goes back on a form reset to a default set after it connected', async () => {
    const container = mount(`
      <form>
        <uni-checkbox-group>
          <div data-uni="checkbox-group">${option('email')}${option('sms')}</div>
        </uni-checkbox-group>
      </form>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');
    group.defaultValue = ['email'];
    expect([email!.checked, sms!.checked]).toEqual([true, false]);

    await resetForm(form);
    expect([email!.checked, sms!.checked]).toEqual([true, false]);
    expect(group.instance.getState().value).toEqual(['email']);
    expect(changes).toEqual([]);

    sms!.click();
    await resetForm(form);
    expect([email!.checked, sms!.checked]).toEqual([true, false]);
    expect(changes).toEqual([['email', 'sms'], ['email']]);
  });

  it('goes back on a form reset to the checkboxes checked in the markup', async () => {
    const container = mount(`
      <form>
        <uni-checkbox-group>
          <div data-uni="checkbox-group">${option('email')}${option('sms')}</div>
        </uni-checkbox-group>
      </form>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');

    await resetForm(form);
    expect(changes).toEqual([]);

    sms!.click();
    await resetForm(form);
    expect([email!.checked, sms!.checked]).toEqual([false, true]);
    expect(group.instance.getState().value).toEqual(['sms']);
    expect(changes).toEqual([[], ['sms']]);
  });

  it('goes back on a reset of the form its checkboxes name in `form`', async () => {
    const container = mount(`
      <form id="notify-form"></form>
      <uni-checkbox-group name="notify">
        <div data-uni="checkbox-group">
          ${option('email', '', 'form="notify-form"')}
          ${option('sms', '', 'form="notify-form"')}
        </div>
      </uni-checkbox-group>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');

    email!.click();
    expect(new FormData(form).getAll('notify')).toEqual(['email', 'sms']);
    await resetForm(form);
    expect(group.instance.getState().value).toEqual(['sms']);
    expect([email!.checked, sms!.checked]).toEqual([false, true]);
    expect(changes).toEqual([['sms', 'email'], ['sms']]);
  });

  it('keeps the checkboxes checked in the markup when a change is cancelled', async () => {
    const container = mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">${option('email')}${option('sms')}</div>
      </uni-checkbox-group>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    group.addEventListener('valuechange', (event) => event.preventDefault());

    await userEvent.click(email!);
    await new Promise((resolve) => setTimeout(resolve));
    expect(group.instance.getState().value).toEqual(['sms']);
    expect([email!.checked, sms!.checked]).toEqual([false, true]);
  });

  it('reads a controlled null value as none selected', async () => {
    const container = mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">${option('email')}${option('sms')}</div>
      </uni-checkbox-group>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const [email, sms] = Array.from(container.querySelectorAll('input'));
    const changes = details(group, 'valuechange');
    group.value = null as unknown as string[];
    expect([email!.checked, sms!.checked]).toEqual([false, false]);
    expect(group.instance.getState().value).toEqual([]);

    await userEvent.click(email!);
    expect(changes).toEqual([['email']]);
    await new Promise((resolve) => setTimeout(resolve));
    expect([email!.checked, sms!.checked]).toEqual([false, false]);
  });
});

describe('<uni-switch>', () => {
  it('takes the markup checked state as its default and sets its role', () => {
    const container = mount(`
      <uni-switch readonly>
        <label data-uni="switch">
          <input data-element="Input" type="checkbox" checked />
          <span data-element="Indicator"><span class="thumb"></span></span>
          <span data-element="Label">Wi-Fi</span>
        </label>
      </uni-switch>`);
    const host = container.querySelector('uni-switch')!;
    const input = host.querySelector('input')!;
    expect(host.instance.getState()).toMatchObject({
      isSelected: true,
      isReadOnly: true,
    });
    expect(host.defaultSelected).toBe(true);
    expect(input.checked).toBe(true);
    expect(input.getAttribute('role')).toBe('switch');
    expect(input.getAttribute('aria-readonly')).toBe('true');
    expect(
      host
        .querySelector('[data-element="Indicator"]')!
        .hasAttribute('data-selected'),
    ).toBe(true);
  });

  it('never joins a checkbox group around it', () => {
    const container = mount(`
      <uni-checkbox-group>
        <div data-uni="checkbox-group">
          <uni-switch>
            <label data-uni="switch">
              <input data-element="Input" type="checkbox" checked />
              <span data-element="Label">Wi-Fi</span>
            </label>
          </uni-switch>
        </div>
      </uni-checkbox-group>`);
    const group = container.querySelector('uni-checkbox-group')!;
    const host = container.querySelector('uni-switch')!;
    expect(host.instance.owner()).toBeUndefined();
    expect(group.instance.getState().value).toEqual([]);
    host.querySelector('input')!.click();
    expect(host.instance.getState().isSelected).toBe(false);
    expect(group.instance.getState().value).toEqual([]);
  });
});

describe('<uni-radio-group>', () => {
  const option = (value: string, extra = '', inputExtra = '') => `
    <uni-radio value="${value}" ${extra}>
      <label data-uni="radio">
        <input data-element="Input" type="radio" ${value === 'pro' ? 'checked' : ''} ${inputExtra} />
        <span data-element="Label">${value}</span>
      </label>
    </uni-radio>`;

  // Elements of their own, so the test decides which upgrades first.
  let prefixes = 0;
  const definePrefix = () => `early${prefixes++}`;

  it('keeps the radio checked in the markup when the radios upgrade before their group', async () => {
    const prefix = definePrefix();
    const container = mount(
      `<uni-radio-group name="plan">
        <div data-uni="radio-group">${option('free')}${option('pro')}</div>
      </uni-radio-group>`.replaceAll('uni-radio', `${prefix}-radio`),
    );
    defineElement(radio, { prefix });
    defineElement(radioGroup, { prefix });
    await new Promise((resolve) => setTimeout(resolve));
    const group = container.querySelector<UniElement<typeof radioGroup>>(
      `${prefix}-radio-group`,
    )!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    expect(group.instance.getState().value).toBe('pro');
    expect([free!.checked, pro!.checked]).toEqual([false, true]);
  });

  it('keeps a click made before upgrade when the radios upgrade before their group', async () => {
    const prefix = definePrefix();
    const container = mount(
      `<uni-radio-group>
        <div data-uni="radio-group">
          ${option('free', '', 'name="plan"')}${option('team', '', 'name="plan"')}
        </div>
      </uni-radio-group>`.replaceAll('uni-radio', `${prefix}-radio`),
    );
    const [free, team] = Array.from(container.querySelectorAll('input'));
    await userEvent.click(team!);
    defineElement(radio, { prefix });
    await new Promise((resolve) => setTimeout(resolve));
    defineElement(radioGroup, { prefix });
    await new Promise((resolve) => setTimeout(resolve));
    const group = container.querySelector<UniElement<typeof radioGroup>>(
      `${prefix}-radio-group`,
    )!;
    expect(group.instance.getState().value).toBe('team');
    expect([free!.checked, team!.checked]).toEqual([false, true]);
  });

  it('keeps the checked state of a radio linked by id that comes before its group', async () => {
    const container = mount(option('pro', 'group="plan"'));
    const host = container.querySelector('uni-radio')!;
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.querySelector('input')!.checked).toBe(true);

    container.insertAdjacentHTML(
      'beforeend',
      `<uni-radio-group id="plan">
        <div data-uni="radio-group">${option('free')}</div>
      </uni-radio-group>`,
    );
    const group = container.querySelector('uni-radio-group')!;
    const [pro, free] = Array.from(container.querySelectorAll('input'));
    expect(host.instance.owner()).toBe(group.instance);
    expect(group.instance.getState().value).toBe('pro');
    expect([pro!.checked, free!.checked]).toEqual([true, false]);
  });

  it.each(['click', 'arrow key'])(
    'keeps the radio checked in the markup when a change by %s is cancelled',
    async (input) => {
      const container = mount(`
        <uni-radio-group>
          <div data-uni="radio-group">${option('pro')}${option('free')}</div>
        </uni-radio-group>`);
      const group = container.querySelector('uni-radio-group')!;
      const [pro, free] = Array.from(container.querySelectorAll('input'));
      group.addEventListener('valuechange', (event) => event.preventDefault());

      if (input === 'click') {
        await userEvent.click(free!);
      } else {
        pro!.focus();
        await userEvent.keyboard('{ArrowDown}');
      }
      await new Promise((resolve) => setTimeout(resolve));
      expect(group.instance.getState().value).toBe('pro');
      expect([pro!.checked, free!.checked]).toEqual([true, false]);
    },
  );

  it('goes back on a reset of the form its radios name in `form`', async () => {
    const container = mount(`
      <form id="plan-form"></form>
      <uni-radio-group name="plan">
        <div data-uni="radio-group">
          ${option('free', '', 'form="plan-form"')}
          ${option('pro', '', 'form="plan-form"')}
        </div>
      </uni-radio-group>`);
    const group = container.querySelector('uni-radio-group')!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');

    free!.click();
    expect(new FormData(form).getAll('plan')).toEqual(['free']);
    await resetForm(form);
    expect(group.instance.getState().value).toBe('pro');
    expect([free!.checked, pro!.checked]).toEqual([false, true]);
    expect(changes).toEqual(['free', 'pro']);
  });

  it('takes the radio checked in the markup as its default and names its radios', () => {
    const container = mount(`
      <uni-radio-group name="plan">
        <div data-uni="radio-group">
          <span data-element="Label">Plan</span>
          ${option('free')}${option('pro')}
        </div>
      </uni-radio-group>`);
    const group = container.querySelector('uni-radio-group')!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    expect(group.instance.getState().value).toBe('pro');
    expect([free!.name, pro!.name]).toEqual(['plan', 'plan']);
    expect([free!.value, pro!.value]).toEqual(['free', 'pro']);
    expect(pro!.checked).toBe(true);
    expect([free!.tabIndex, pro!.tabIndex]).toEqual([-1, 0]);

    const changes: unknown[] = [];
    group.addEventListener('valuechange', (event) =>
      changes.push((event as CustomEvent).detail),
    );
    free!.click();
    expect(changes).toEqual(['free']);
    expect([free!.tabIndex, pro!.tabIndex]).toEqual([0, -1]);
  });

  it('gives each radio its own state and focuschange', () => {
    const container = mount(`
      <uni-radio-group>
        <div data-uni="radio-group">${option('free')}${option('pro')}</div>
      </uni-radio-group>`);
    const [free, pro] = Array.from(container.querySelectorAll('uni-radio'));
    expect(pro!.instance.getState()).toMatchObject({
      isSelected: true,
      isFocused: false,
      isDisabled: false,
      isReadOnly: false,
      isInvalid: false,
    });
    expect(free!.instance.getState().isSelected).toBe(false);
    // Read-only and invalid are the group's.
    const group = container.querySelector('uni-radio-group')!;
    group.setAttribute('readonly', '');
    group.setAttribute('invalid', '');
    expect(free!.instance.getState()).toMatchObject({
      isReadOnly: true,
      isInvalid: true,
    });

    const focus: unknown[] = [];
    free!.addEventListener('focuschange', (event) =>
      focus.push((event as CustomEvent).detail),
    );
    const input = free!.querySelector('input')!;
    input.focus();
    expect(free!.instance.getState().isFocused).toBe(true);
    input.blur();
    expect(focus).toEqual([true, false]);
  });

  it('links a radio by id, to a group that comes later', () => {
    const container = mount(
      option('free', 'group="plan"').replace(
        'type="radio"',
        'type="radio" name="legacy"',
      ),
    );
    const host = container.querySelector('uni-radio')!;
    const input = host.querySelector('input')!;
    expect(host.instance.owner()).toBeUndefined();
    // Until it links, the markup's name stays.
    expect(input.name).toBe('legacy');

    const group = document.createElement('uni-radio-group');
    group.id = 'plan';
    group.defaultValue = 'free';
    group.innerHTML = '<div data-uni="radio-group"></div>';
    container.append(group);
    expect(host.instance.owner()).toBe(group.instance);
    expect(input.checked).toBe(true);
    // No name prop: the group's root id, unique on the page.
    expect(input.name).toBe(
      group.querySelector('[data-uni="radio-group"]')!.id,
    );
  });

  it('keeps a choice when a click listener of theirs changes an attribute', async () => {
    const container = mount(`
      <uni-radio-group>
        <div data-uni="radio-group">${option('free')}${option('pro')}</div>
      </uni-radio-group>`);
    const group = container.querySelector('uni-radio-group')!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    // The flush writes every radio: the one the click unchecked as well.
    group.addEventListener('click', () => group.toggleAttribute('invalid'));
    await userEvent.click(free!);
    expect([free!.checked, pro!.checked]).toEqual([true, false]);
    expect(group.instance.getState().value).toBe('free');
  });

  it('leaves a focusable disabled radio out of its form’s data, as a disabled one is', () => {
    const container = mount(`
      <form>
        <uni-radio-group name="plan">
          <div data-uni="radio-group">
            ${option('free')}${option('pro', 'disabled focusable-when-disabled')}
          </div>
        </uni-radio-group>
        <input type="hidden" name="plan" value="also" />
      </form>`);
    const form = container.querySelector('form')!;
    const pro = container.querySelectorAll('uni-radio')[1]!;
    expect(pro.querySelector('input')!.checked).toBe(true);
    expect(new FormData(form).getAll('plan')).toEqual(['also']);

    pro.removeAttribute('disabled');
    expect(new FormData(form).getAll('plan')).toEqual(['pro', 'also']);
  });

  it('goes back on a form reset to a default set after it connected', async () => {
    const container = mount(`
      <form>
        <uni-radio-group>
          <div data-uni="radio-group">${option('free')}${option('pro')}</div>
        </uni-radio-group>
      </form>`);
    const group = container.querySelector('uni-radio-group')!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');
    group.defaultValue = 'free';
    expect([free!.checked, pro!.checked]).toEqual([true, false]);

    await resetForm(form);
    expect([free!.checked, pro!.checked]).toEqual([true, false]);
    expect(changes).toEqual([]);

    pro!.click();
    await resetForm(form);
    expect([free!.checked, pro!.checked]).toEqual([true, false]);
    expect(group.instance.getState().value).toBe('free');
    expect(changes).toEqual(['pro', 'free']);
  });

  it('goes back on a form reset to the radio checked in the markup', async () => {
    const container = mount(`
      <form>
        <uni-radio-group>
          <div data-uni="radio-group">${option('free')}${option('pro')}</div>
        </uni-radio-group>
      </form>`);
    const group = container.querySelector('uni-radio-group')!;
    const [free, pro] = Array.from(container.querySelectorAll('input'));
    const form = container.querySelector('form')!;
    const changes = details(group, 'valuechange');

    await resetForm(form);
    expect(changes).toEqual([]);

    free!.click();
    await resetForm(form);
    expect([free!.checked, pro!.checked]).toEqual([false, true]);
    expect(group.instance.getState().value).toBe('pro');
    expect(changes).toEqual(['free', 'pro']);
  });

  it('moves by arrow keys through a radio linked by id from outside its root', async () => {
    const container = mount(`
      <uni-radio-group id="plan">
        <div data-uni="radio-group">${option('free')}${option('pro')}</div>
      </uni-radio-group>
      <p>Not in the group's root:</p>
      ${option('team', 'group="plan"')}`);
    const [free, pro, team] = Array.from(container.querySelectorAll('input'));
    const group = container.querySelector('uni-radio-group')!;

    pro!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(team);
    expect(group.instance.getState().value).toBe('team');
    // From the linked radio, wrapping in every browser.
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(free);
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(team);
    // Read-only moves focus without selecting, as inside the root.
    group.setAttribute('readonly', '');
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(pro);
    expect(group.instance.getState().value).toBe('team');
    expect([free!.checked, pro!.checked, team!.checked]).toEqual([
      false,
      false,
      true,
    ]);
  });
});

describe('<uni-dialog>', () => {
  const DIALOG = `
    <button data-uni-part="dialog-trigger">Delete file</button>
    <dialog data-uni="dialog" role="alertdialog">
      <h2 data-element="Title">Delete file</h2>
      <p data-element="Description">This can't be undone.</p>
      <button data-element="Close">Cancel</button>
    </dialog>`;

  function dialogIn(container: HTMLElement) {
    const host = container.querySelector('uni-dialog')!;
    const trigger = host.querySelector<HTMLElement>(
      '[data-uni-part="dialog-trigger"]',
    )!;
    const modal = host.querySelector('dialog')!;
    const events: unknown[] = [];
    for (const type of ['dismiss', 'openchange']) {
      host.addEventListener(type, (event) =>
        events.push((event as CustomEvent).detail),
      );
    }
    return { host, trigger, modal, events };
  }

  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );

  it('adopts the role of its dialog and turns off dismissal with "false"', () => {
    const container = mount(
      `<uni-dialog dismissable="false">${DIALOG}</uni-dialog>`,
    );
    const { host, trigger, modal, events } = dialogIn(container);
    expect(host.role).toBe('alertdialog');
    expect(host.hasAttribute('role')).toBe(false);
    expect(modal.getAttribute('role')).toBe('alertdialog');

    trigger.click();
    expect(modal.matches(':modal')).toBe(true);
    escape(modal);
    expect(events).toEqual([true]);
    host.removeAttribute('dismissable');
    escape(modal);
    expect(events).toEqual([
      true,
      { reason: 'escape', returnValue: '' },
      false,
    ]);
  });

  it('opens from open() and closes from close()', async () => {
    const container = mount(`<uni-dialog>${DIALOG}</uni-dialog>`);
    const { host, modal, events } = dialogIn(container);
    host.open();
    expect(modal.matches(':modal')).toBe(true);
    host.close();
    expect(events).toEqual([true, false]);
    await vi.waitFor(() => expect(modal.open).toBe(false));
  });

  it('reports a dialog removed while open, unlocks scroll and restores focus', async () => {
    const container = mount(`<uni-dialog>${DIALOG}</uni-dialog>`);
    const { host, trigger, modal, events } = dialogIn(container);
    trigger.click();
    expect(getComputedStyle(document.documentElement).overflow).toBe('hidden');

    modal.remove();
    await vi.waitFor(() =>
      expect(events).toEqual([
        true,
        { reason: 'browser', returnValue: '' },
        false,
      ]),
    );
    expect(host.instance.getState().isOpen).toBe(false);
    expect(getComputedStyle(document.documentElement).overflow).not.toBe(
      'hidden',
    );
    expect(document.activeElement).toBe(trigger);
  });

  it('leaves focus the page moved elsewhere when its dialog is removed', async () => {
    const container = mount(
      `<uni-dialog>${DIALOG}</uni-dialog><input id="elsewhere" aria-label="Elsewhere" />`,
    );
    const { trigger, modal, events } = dialogIn(container);
    trigger.click();
    modal.remove();
    const elsewhere = container.querySelector<HTMLElement>('#elsewhere')!;
    elsewhere.focus();
    await vi.waitFor(() => expect(events).toHaveLength(3));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('hosts the live announcer while open', async () => {
    const container = mount(`<uni-dialog>${DIALOG}</uni-dialog>`);
    const { trigger, modal, events } = dialogIn(container);
    announce('Before');
    const announcer = () =>
      document.querySelector('[data-uni-live-announcer]')!;
    expect(announcer().parentElement).toBe(document.body);

    trigger.click();
    expect(announcer().parentElement).toBe(modal);
    escape(modal);
    expect(events).toEqual([
      true,
      { reason: 'escape', returnValue: '' },
      false,
    ]);
    // The native dialog closes after the closing phase, which CI's WebKit
    // has taken just over the default second to finish.
    await vi.waitFor(() => expect(modal.open).toBe(false), { timeout: 3000 });
    expect(announcer().parentElement).toBe(document.body);
    destroyAnnouncer();
  });

  it('warns about a dialog without a name, an alertdialog without a description and a root that is not a dialog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const container = mount(`
      <uni-dialog id="unnamed">
        <dialog data-uni="dialog"><button data-element="Close">Close</button></dialog>
      </uni-dialog>
      <uni-dialog id="alert">
        <dialog data-uni="dialog" role="alertdialog">
          <h2 data-element="Title">Delete file</h2>
        </dialog>
      </uni-dialog>
      <uni-dialog id="div"><div data-uni="dialog"></div></uni-dialog>`);
    const messages = () => warn.mock.calls.map(([message]) => String(message));
    expect(messages().some((message) => message.includes('<div>'))).toBe(true);

    for (const id of ['unnamed', 'alert']) {
      const host = container.querySelector<UniElement<typeof dialog>>(
        `#${id}`,
      )!;
      host.isOpen = true;
    }
    // Checked once its parts have settled.
    await vi.waitFor(() =>
      expect(
        messages().filter((message) => message.includes('dialog:')),
      ).toHaveLength(3),
    );
    const all = messages();
    warn.mockRestore();
    expect(all.some((message) => message.includes('no name'))).toBe(true);
    expect(all.some((message) => message.includes('needs a description'))).toBe(
      true,
    );
  });

  // Parts added after it connected arrive in document order: the root,
  // which opens it, before the title.
  it('does not warn about a titled dialog that opens with its parts', async () => {
    const warn = vi.spyOn(console, 'warn');
    const host = document.createElement('uni-dialog');
    host.defaultOpen = true;
    document.body.append(host);
    host.innerHTML = DIALOG;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('<uni-popover>', () => {
  const POPOVER = `
    <button data-uni-part="popover-trigger">Size</button>
    <div data-uni="popover">
      <h2 data-element="Title">Size</h2>
      <input aria-label="Width" />
      <button data-element="Close">Apply</button>
    </div>`;

  type Popover = UniElement<typeof popover>;

  /** The popover's parts and its own events, not a nested one's. */
  function popoverIn(host: Popover) {
    const part = (selector: string) =>
      host.querySelector<HTMLElement>(`:scope > ${selector}`)!;
    const events: unknown[] = [];
    for (const type of ['dismiss', 'openchange']) {
      host.addEventListener(type, (event) => {
        if (event.target === host) events.push((event as CustomEvent).detail);
      });
    }
    return {
      trigger: part('[data-uni-part="popover-trigger"]'),
      root: part('[data-uni="popover"]'),
      events,
    };
  }

  const hostIn = (container: HTMLElement, selector = 'uni-popover') =>
    container.querySelector<Popover>(selector)!;

  it('reads its attributes, "false" turning off what is on by default', async () => {
    const container = mount(`
      <uni-popover non-modal dismissable="false" restore-focus="false"
        position-area="top span-right" position-try-fallbacks="none">
        ${POPOVER}
      </uni-popover>`);
    const host = hostIn(container);
    expect(host).toMatchObject({
      isNonModal: true,
      isDismissable: false,
      shouldRestoreFocus: false,
      positionArea: 'top span-right',
      positionTryFallbacks: 'none',
    });
    // A property only: a function can't be an attribute.
    host.setAttribute('should-close-on-interact-outside', '');
    expect(host.shouldCloseOnInteractOutside).toBe(undefined);

    const { trigger, root } = popoverIn(host);
    trigger.click();
    expect(root.matches(':popover-open')).toBe(true);
    await vi.waitFor(() => expect(root.dataset.placement).toBe('top'));
    // Non-modal: the page stays exposed.
    expect(trigger.hasAttribute('aria-hidden')).toBe(false);
  });

  it('opens from open() and closes from close()', async () => {
    const container = mount(`<uni-popover>${POPOVER}</uni-popover>`);
    const host = hostIn(container);
    const { root, events } = popoverIn(host);
    host.open();
    expect(root.matches(':popover-open')).toBe(true);
    host.close();
    expect(events).toEqual([true, false]);
    await vi.waitFor(() => expect(root.matches(':popover-open')).toBe(false));
  });

  it('is data-entering as it shows, opened or open from the start', () => {
    const entering: boolean[] = [];
    const showPopover = HTMLElement.prototype.showPopover;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'showPopover')
      .mockImplementation(function (this: HTMLElement) {
        entering.push(this.hasAttribute('data-entering'));
        showPopover.call(this);
      });
    try {
      const container = mount(`
        <uni-popover id="closed">${POPOVER}</uni-popover>
        <uni-popover id="open" default-open>${POPOVER}</uni-popover>`);
      expect(entering).toEqual([true]);
      popoverIn(hostIn(container, '#closed')).trigger.click();
      expect(entering).toEqual([true, true]);
    } finally {
      spy.mockRestore();
    }
  });

  it('asks shouldCloseOnInteractOutside about a press outside', async () => {
    const container = mount(`
      <uni-popover>${POPOVER}</uni-popover>
      <button id="keep">Keep</button><button id="other">Other</button>`);
    const host = hostIn(container);
    host.shouldCloseOnInteractOutside = (target) => !target.closest('#keep');
    const { trigger, root, events } = popoverIn(host);
    await userEvent.click(trigger);
    expect(root.matches(':popover-open')).toBe(true);

    await userEvent.click(container.querySelector('#keep')!);
    expect(events).toEqual([true]);
    await userEvent.click(container.querySelector('#other')!);
    expect(events).toEqual([true, { reason: 'outside' }, false]);
  });

  it('reports a popover removed while open and restores focus', async () => {
    const container = mount(`<uni-popover>${POPOVER}</uni-popover>`);
    const { trigger, root, events } = popoverIn(hostIn(container));
    trigger.click();
    expect(root.contains(document.activeElement)).toBe(true);

    root.remove();
    await vi.waitFor(() =>
      expect(events).toEqual([true, { reason: 'browser' }, false]),
    );
    expect(document.activeElement).toBe(trigger);
  });

  it('closes a popover nested in it as it closes, with reason "parent"', async () => {
    const container = mount(`
      <uni-popover id="outer">
        <button data-uni-part="popover-trigger">Outer</button>
        <div data-uni="popover" aria-label="Outer">
          <uni-popover id="inner">
            <button data-uni-part="popover-trigger">Inner</button>
            <div data-uni="popover" aria-label="Inner"><button>Deep</button></div>
          </uni-popover>
        </div>
      </uni-popover>`);
    const outerHost = hostIn(container, '#outer');
    const outer = popoverIn(outerHost);
    const inner = popoverIn(hostIn(container, '#inner'));
    outer.trigger.click();
    inner.trigger.click();
    expect(inner.root.matches(':popover-open')).toBe(true);

    outerHost.close();
    expect(inner.events).toEqual([true, { reason: 'parent' }, false]);
    expect(outer.events).toEqual([true, false]);
    await vi.waitFor(() =>
      expect(inner.root.matches(':popover-open')).toBe(false),
    );
  });

  it('opens above a modal dialog it is inside, and Escape closes only the popover', async () => {
    const warn = vi.spyOn(console, 'warn');
    const container = mount(`
      <uni-dialog>
        <button data-uni-part="dialog-trigger">Settings</button>
        <dialog data-uni="dialog" aria-label="Settings">
          <uni-popover>${POPOVER}</uni-popover>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-dialog>`);
    const modal = container.querySelector('dialog')!;
    container
      .querySelector<HTMLElement>('[data-uni-part="dialog-trigger"]')!
      .click();
    expect(modal.matches(':modal')).toBe(true);

    const { trigger, root, events } = popoverIn(hostIn(container));
    await userEvent.click(trigger);
    expect(root.matches(':popover-open')).toBe(true);
    const box = root.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    expect(root.contains(hit)).toBe(true);
    expect(root.contains(document.activeElement)).toBe(true);

    await userEvent.keyboard('{Escape}');
    expect(events).toEqual([true, { reason: 'escape' }, false]);
    expect(modal.matches(':modal')).toBe(true);
    // Restored once the closing phase ends.
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('warns about a popover without a name and one opened outside an open modal dialog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const container = mount(`
      <uni-popover id="unnamed">
        <div data-uni="popover"><button>Go</button></div>
      </uni-popover>
      <uni-popover id="outside">${POPOVER}</uni-popover>
      <dialog id="modal">Modal</dialog>`);
    const messages = () => warn.mock.calls.map(([message]) => String(message));
    hostIn(container, '#unnamed').isOpen = true;
    await vi.waitFor(() =>
      expect(
        messages().filter((message) => message.includes('popover:')),
      ).toHaveLength(1),
    );
    container.querySelector<HTMLDialogElement>('#modal')!.showModal();
    hostIn(container, '#outside').isOpen = true;
    await vi.waitFor(() =>
      expect(
        messages().filter((message) => message.includes('popover:')),
      ).toHaveLength(2),
    );
    const all = messages();
    warn.mockRestore();
    expect(all.some((message) => message.includes('no name'))).toBe(true);
    expect(all.some((message) => message.includes('modal dialog'))).toBe(true);
  });

  it('does not warn about a titled popover that opens with its parts', async () => {
    const warn = vi.spyOn(console, 'warn');
    const host = document.createElement('uni-popover');
    host.defaultOpen = true;
    document.body.append(host);
    host.innerHTML = POPOVER;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(warn).not.toHaveBeenCalled();
    expect(host.querySelector(':popover-open')).not.toBe(null);
    warn.mockRestore();
  });
});

describe('<uni-tooltip>', () => {
  type Tooltip = UniElement<typeof tooltip>;

  const TOOLTIP = `
    <button data-uni-part="tooltip-trigger">Save</button>
    <div data-uni="tooltip">Saves the file</div>`;

  /** The tooltip's parts and its `openchange` details. */
  function tooltipIn(container: HTMLElement, selector = 'uni-tooltip') {
    const host = container.querySelector<Tooltip>(selector)!;
    const part = (selector: string) =>
      host.querySelector<HTMLElement>(`:scope > ${selector}`);
    const events: unknown[] = [];
    host.addEventListener('openchange', (event) =>
      events.push((event as CustomEvent).detail),
    );
    return {
      host,
      trigger: part('[data-uni-part="tooltip-trigger"]'),
      root: part('[data-uni="tooltip"]')!,
      events,
    };
  }

  const isOpen = (root: Element) => root.matches(':popover-open');

  it('reads its attributes', () => {
    const container = mount(`
      <uni-tooltip relation="label" delay="0" close-delay="100" trigger="focus">
        ${TOOLTIP}
      </uni-tooltip>`);
    const { trigger, root } = tooltipIn(container);
    expect(trigger!.getAttribute('aria-labelledby')).toBe(root.id);
    expect(trigger!.hasAttribute('aria-describedby')).toBe(false);
  });

  it('links a component outside it by id through the tooltip attribute', async () => {
    const container = mount(`
      <uni-button tooltip="save-tip"><button data-uni="button">Save</button></uni-button>
      <uni-tooltip id="save-tip"><div data-uni="tooltip">Saves the file</div></uni-tooltip>`);
    const button = container.querySelector('button')!;
    const { root, events } = tooltipIn(container);
    expect(button.getAttribute('aria-describedby')).toBe(root.id);

    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(button);
    expect(events).toEqual([true]);
    await vi.waitFor(() => expect(isOpen(root)).toBe(true));

    button.blur();
    button.parentElement!.removeAttribute('tooltip');
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('closes when its trigger or the component it describes is removed', async () => {
    // One at a time: each opens after the one before has gone.
    const container = mount(
      `<uni-tooltip id="plain" default-open>${TOOLTIP}</uni-tooltip>`,
    );
    const plain = tooltipIn(container, '#plain');
    await vi.waitFor(() => expect(isOpen(plain.root)).toBe(true));
    plain.trigger!.remove();
    await vi.waitFor(() => expect(isOpen(plain.root)).toBe(false));
    expect(plain.events).toEqual([false]);

    container.insertAdjacentHTML(
      'beforeend',
      `<uni-tooltip id="linked" default-open>
        <uni-button><button data-uni="button">Open</button></uni-button>
        <div data-uni="tooltip">Opens a file</div>
      </uni-tooltip>`,
    );
    const linked = tooltipIn(container, '#linked');
    await vi.waitFor(() => expect(isOpen(linked.root)).toBe(true));
    linked.host.querySelector('uni-button')!.remove();
    await vi.waitFor(() => expect(isOpen(linked.root)).toBe(false));
    expect(linked.events).toEqual([false]);
  });

  it('leaves an Escape that is composing text alone', async () => {
    const container = mount(
      `<uni-tooltip default-open>${TOOLTIP}</uni-tooltip>`,
    );
    const { root, events } = tooltipIn(container);
    await vi.waitFor(() => expect(isOpen(root)).toBe(true));
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
    expect(events).toEqual([]);
  });

  it('does not open for focus coming back with the window', async () => {
    // tabindex: WebKit tabs to a button only with one, as macOS.
    const container = mount(`
      <input aria-label="Before" />
      <uni-tooltip>
        <button data-uni-part="tooltip-trigger" tabindex="0">Save</button>
        <div data-uni="tooltip">Saves the file</div>
      </uni-tooltip>`);
    const { trigger, root, events } = tooltipIn(container);
    container.querySelector('input')!.focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(trigger);
    expect(events).toEqual([true]);

    // The window loses focus and gets it back, as switching apps does: the
    // browser blurs and focuses the trigger again.
    window.dispatchEvent(new FocusEvent('blur'));
    trigger!.dispatchEvent(new FocusEvent('blur'));
    expect(events).toEqual([true, false]);
    window.dispatchEvent(new FocusEvent('focus'));
    trigger!.dispatchEvent(new FocusEvent('focus'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    // It hides in the next frame, which a busy machine can hold back.
    await vi.waitFor(() => expect(isOpen(root)).toBe(false));
    expect(events).toEqual([true, false]);
  });

  it('warns about a focusable element inside, a second component, a trigger part beside a component and opening outside an open modal dialog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const container = mount(`
      <uni-tooltip id="focusable">
        <button data-uni-part="tooltip-trigger">Help</button>
        <div data-uni="tooltip">See <a href="#docs">the docs</a></div>
      </uni-tooltip>
      <uni-tooltip id="both">
        <button data-uni-part="tooltip-trigger">Save</button>
        <uni-button><button data-uni="button">Open</button></uni-button>
        <uni-button><button data-uni="button">Close</button></uni-button>
        <div data-uni="tooltip">Opens a file</div>
      </uni-tooltip>
      <uni-tooltip id="outside">${TOOLTIP}</uni-tooltip>
      <dialog id="modal">Modal</dialog>`);
    const messages = () =>
      warn.mock.calls
        .map(([message]) => String(message))
        .filter((message) => message.includes('tooltip:'));
    tooltipIn(container, '#focusable').host.isOpen = true;
    await vi.waitFor(() => expect(messages()).toHaveLength(1));
    tooltipIn(container, '#both').host.isOpen = true;
    await vi.waitFor(() => expect(messages()).toHaveLength(3));
    container.querySelector<HTMLDialogElement>('#modal')!.showModal();
    tooltipIn(container, '#outside').host.isOpen = true;
    await vi.waitFor(() => expect(messages()).toHaveLength(4));
    const all = messages();
    container.querySelector<HTMLDialogElement>('#modal')!.close();
    warn.mockRestore();
    expect(all.some((message) => message.includes('focusable'))).toBe(true);
    expect(all.some((message) => message.includes('another component'))).toBe(
      true,
    );
    expect(all.some((message) => message.includes('trigger part'))).toBe(true);
    expect(all.some((message) => message.includes('modal dialog'))).toBe(true);
  });

  it("takes a select's option tooltip by id, and the select in it for its trigger only", async () => {
    // The tooltip's width fits it beside the options in the 414-pixel page:
    // wider, it shifts over them, and a hover lands on it. It opens on
    // focus as well when an earlier test leaves the keyboard modality.
    const CUT =
      'display: block; width: 120px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis';
    const container = mount(`
      <uni-tooltip id="trigger-tip">
        <uni-select option-tooltip="option-tip">
          <span data-element="Label">Fruit</span>
          <button data-element="Trigger"><span data-element="Value"></span></button>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple" style="${CUT}">Apple, the long red one from the orchard</div>
              <div data-element="Option" data-key="date" style="${CUT}">Date</div>
            </div>
            <uni-tooltip id="option-tip" delay="0" open-only-when-truncated relation="none" position-area="right">
              <div data-uni="tooltip" style="width: 120px"><span data-element="Text"></span></div>
            </uni-tooltip>
          </div>
          <select data-element="HiddenSelect" name="fruit"></select>
        </uni-select>
        <div data-uni="tooltip">Pick a fruit</div>
      </uni-tooltip>`);
    const outer = tooltipIn(container, '#trigger-tip');
    const inner = tooltipIn(container, '#option-tip');
    const picker =
      container.querySelector<UniElement<typeof select>>('uni-select')!;
    const trigger = picker.querySelector<HTMLElement>(byElement('trigger'))!;
    const option = (key: string) =>
      picker.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    expect(trigger.getAttribute('aria-describedby')).toBe(outer.root.id);
    expect(inner.root.getAttribute('aria-hidden')).toBe('true');

    picker.isOpen = true;
    await vi.waitFor(() =>
      expect(
        picker.querySelector(byElement('popover'))!.matches(':popover-open'),
      ).toBe(true),
    );
    await userEvent.hover(option('apple'));
    await vi.waitFor(() => expect(isOpen(inner.root)).toBe(true));
    expect(inner.root.querySelector(byElement('text'))!.textContent).toBe(
      'Apple, the long red one from the orchard',
    );
    expect(isOpen(outer.root)).toBe(false);
    expect(option('apple').hasAttribute('aria-describedby')).toBe(false);

    await userEvent.hover(option('date'));
    await vi.waitFor(() => expect(isOpen(inner.root)).toBe(false));

    picker.removeAttribute('option-tooltip');
    await userEvent.hover(option('apple'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(isOpen(inner.root)).toBe(false);
    expect(isOpen(outer.root)).toBe(false);
  });

  it('fills its text part, open from the start, from the button it describes', async () => {
    const container = mount(`
      <uni-tooltip default-open open-only-when-truncated relation="none">
        <uni-button>
          <button data-uni="button" style="display: grid; width: 120px">
            <span data-element="Label" style="overflow: hidden; white-space: nowrap; text-overflow: ellipsis">Save the quarterly report</span>
            <span data-element="Description">To the drive</span>
          </button>
        </uni-button>
        <div data-uni="tooltip"><span data-element="Text"></span></div>
      </uni-tooltip>`);
    const tip = tooltipIn(container, 'uni-tooltip');
    await vi.waitFor(() =>
      expect(tip.root.querySelector(byElement('text'))!.textContent).toBe(
        'Save the quarterly report',
      ),
    );
    expect(isOpen(tip.root)).toBe(true);
  });

  it('does not warn about a tooltip that opens with its text', async () => {
    const warn = vi.spyOn(console, 'warn');
    const host = document.createElement('uni-tooltip');
    host.defaultOpen = true;
    document.body.append(host);
    host.innerHTML = TOOLTIP;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(warn).not.toHaveBeenCalled();
    expect(host.querySelector(':popover-open')).not.toBe(null);
    warn.mockRestore();
    host.remove();
  });
});

describe('<uni-listbox>', () => {
  const FRUIT = `
    <uni-listbox selection-mode="multiple" disabled-keys='["cherry"]'>
      <span data-element="Label">Fruit</span>
      <div data-element="List" id="fruit">
        <div data-element="Option" data-key="apple">Apple</div>
        <div data-element="Option" data-key="cherry">Cherry</div>
        <div data-element="Group" data-key="citrus">
          <span data-element="GroupLabel" data-key="citrus">Citrus</span>
          <div data-element="Option" data-key="lemon" data-text-value="Lemon">
            Lemon <small>sour</small>
          </div>
        </div>
      </div>
      <p data-element="Empty">No fruit</p>
    </uni-listbox>`;

  const listboxIn = (container: HTMLElement) => {
    const host =
      container.querySelector<UniElement<typeof listbox>>('uni-listbox')!;
    const part = (name: string) =>
      host.querySelector<HTMLElement>(byElement(name))!;
    const option = (key: string) =>
      host.querySelector<HTMLElement>(
        `[data-element="Option"][data-key="${key}"]`,
      )!;
    return { host, part, option };
  };

  it('reads its options from the markup and keeps the list id', () => {
    const { host, part, option } = listboxIn(mount(FRUIT));
    expect(host.listId).toBeUndefined();
    expect(part('list').id).toBe('fruit');
    expect(part('list').getAttribute('aria-multiselectable')).toBe('true');
    expect(option('apple').getAttribute('role')).toBe('option');
    expect(option('apple').id).toBe('fruit-option-apple');
    expect(option('cherry').getAttribute('aria-disabled')).toBe('true');
    expect(part('group').getAttribute('aria-labelledby')).toBe(
      part('groupLabel').id,
    );
    expect(part('empty').hidden).toBe(true);

    option('lemon').querySelector('small')!.click();
    option('cherry').click();
    option('apple').click();
    expect(host.instance.getState().value).toEqual(['lemon', 'apple']);
  });

  it('warns once about focusable elements in option extras, but not about badges', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const extras = (key: string, content: string) => `
      <div data-element="Option" data-key="${key}">
        <span data-element="OptionLabel" data-key="${key}">${key}</span>
        <span data-element="OptionExtras" data-key="${key}">${content}</span>
      </div>`;
    const messages = () =>
      warn.mock.calls
        .map(([message]) => String(message))
        .filter((message) => message.includes('extras of option'));
    mount(`
      <uni-listbox>
        <span data-element="Label">Fruit</span>
        <div data-element="List">
          ${extras('apple', '<b>New</b>')}
          ${extras('banana', '<button>Delete</button>')}
          ${extras('cherry', '<a href="#cherry">Open</a>')}
        </div>
      </uni-listbox>`);
    await vi.waitFor(() => expect(messages()).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const all = messages();
    warn.mockRestore();
    expect(all).toHaveLength(1);
    expect(all[0]).toContain('"banana"');
  });

  it('finds an option by typing its data-text-value', async () => {
    const { option } = listboxIn(mount(FRUIT));
    option('apple').focus();
    await userEvent.keyboard('l');
    expect(document.activeElement).toBe(option('lemon'));
  });

  it('finds an option by a data-text-value that changed', async () => {
    const { option } = listboxIn(mount(FRUIT));
    option('lemon').setAttribute('data-text-value', 'Kiwi');
    await new Promise((resolve) => setTimeout(resolve));
    option('apple').focus();
    await userEvent.keyboard('k');
    expect(document.activeElement).toBe(option('lemon'));
  });

  it('shows the empty part once the markup has no options', async () => {
    const { host, part } = listboxIn(mount(FRUIT));
    part('list').replaceChildren();
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.instance.getState().isEmpty).toBe(true);
    expect(part('empty').hidden).toBe(false);
    expect(part('list').getAttribute('tabindex')).toBe('0');
    expect(part('list').getAttribute('aria-describedby')).toBe(
      part('empty').id,
    );
  });
});

describe('<uni-select>', () => {
  const FRUIT = `
    <uni-select placeholder="Pick a fruit" required>
      <span data-element="Label">Fruit</span>
      <button data-element="Trigger" id="pick">
        <span data-element="Value"></span>
      </button>
      <div data-element="Popover">
        <div data-element="List" id="fruit">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Group" data-key="citrus">
            <span data-element="GroupLabel" data-key="citrus">Citrus</span>
            <div data-element="Option" data-key="lemon">Lemon</div>
          </div>
        </div>
      </div>
      <select data-element="HiddenSelect" name="fruit"></select>
    </uni-select>`;

  const selectIn = (container: HTMLElement) => {
    const host =
      container.querySelector<UniElement<typeof select>>('uni-select')!;
    const part = (name: string) =>
      host.querySelector<HTMLElement>(byElement(name))!;
    const option = (key: string) =>
      host.querySelector<HTMLElement>(
        `[data-element="Option"][data-key="${key}"]`,
      )!;
    return { host, part, option };
  };

  it('reads its options from the markup and keeps the trigger and list ids', () => {
    const { host, part, option } = selectIn(mount(FRUIT));
    expect(host.instance.ids).toMatchObject({ trigger: 'pick', list: 'fruit' });
    const trigger = part('trigger');
    expect(trigger.getAttribute('role')).toBe('combobox');
    expect(trigger.getAttribute('aria-controls')).toBe('fruit');
    expect(trigger.getAttribute('aria-required')).toBe('true');
    expect(part('value').textContent).toBe('Pick a fruit');
    expect(option('lemon').id).toBe('fruit-option-lemon');
    const hidden = part('hiddenSelect') as HTMLSelectElement;
    expect(Array.from(hidden.options, (each) => each.value)).toEqual([
      '',
      'apple',
      'lemon',
    ]);
    expect(hidden.required).toBe(true);
  });

  it('opens on a click and writes the option chosen', async () => {
    const { host, part, option } = selectIn(mount(FRUIT));
    part('trigger').click();
    await expect
      .poll(() => part('popover').matches(':popover-open'))
      .toBe(true);
    option('lemon').click();
    expect(host.instance.getState().value).toEqual(['lemon']);
    expect(part('value').textContent).toBe('Lemon');
    expect((part('hiddenSelect') as HTMLSelectElement).value).toBe('lemon');
    await expect
      .poll(() => part('popover').matches(':popover-open'))
      .toBe(false);
  });

  it('has the new value in its form data inside valuechange, as a native select', () => {
    const container = mount(`<form>${FRUIT}</form>`);
    const { host, option } = selectIn(container);
    const form = container.querySelector('form')!;
    const submitted: unknown[] = [];
    host.addEventListener('valuechange', () =>
      submitted.push(new FormData(form).getAll('fruit')),
    );
    option('lemon').click();
    expect(submitted).toEqual([['lemon']]);

    // Controlled: a value the consumer doesn't take goes back after.
    host.value = ['lemon'];
    option('apple').click();
    expect(submitted.at(-1)).toEqual(['apple']);
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
  });

  it('goes back on a form reset to a default set after it connected, in the form data inside valuechange', async () => {
    const container = mount(`<form>${FRUIT}</form>`);
    const { host, part, option } = selectIn(container);
    const form = container.querySelector('form')!;
    const submitted: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      submitted.push([
        (event as CustomEvent).detail,
        new FormData(form).getAll('fruit'),
      ]),
    );
    host.defaultValue = ['lemon'];
    expect(part('value').textContent).toBe('Lemon');

    await resetForm(form);
    expect(host.instance.getState().value).toEqual(['lemon']);
    expect(part('value').textContent).toBe('Lemon');
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
    expect(submitted).toEqual([]);

    option('apple').click();
    await resetForm(form);
    expect(host.instance.getState().value).toEqual(['lemon']);
    expect(part('value').textContent).toBe('Lemon');
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
    expect(submitted).toEqual([
      [['apple'], ['apple']],
      [['lemon'], ['lemon']],
    ]);

    // Controlled: a reset asks for the default, and the value stays.
    host.value = ['apple'];
    await resetForm(form);
    expect(submitted.at(-1)).toEqual([['lemon'], ['lemon']]);
    expect(new FormData(form).getAll('fruit')).toEqual(['apple']);
  });
});

describe('<uni-combobox>', () => {
  const FRUIT = `
    <uni-combobox required>
      <label data-element="Label">Fruit</label>
      <input data-element="Input" id="pick" />
      <button data-element="Button">▾</button>
      <div data-element="Popover">
        <div data-element="List" id="fruit">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Group" data-key="citrus">
            <span data-element="GroupLabel" data-key="citrus">Citrus</span>
            <div data-element="Option" data-key="lemon">Lemon</div>
          </div>
        </div>
      </div>
      <input data-element="HiddenInput" name="fruit" />
    </uni-combobox>`;

  const comboboxIn = (container: HTMLElement) => {
    const host =
      container.querySelector<UniElement<typeof combobox>>('uni-combobox')!;
    const part = (name: string) =>
      host.querySelector<HTMLElement>(byElement(name))!;
    const option = (key: string) =>
      host.querySelector<HTMLElement>(
        `[data-element="Option"][data-key="${key}"]`,
      )!;
    return { host, part, option };
  };

  it('reads its options from the markup and keeps the input and list ids', () => {
    const { host, part, option } = comboboxIn(mount(FRUIT));
    expect(host.instance.ids).toMatchObject({ input: 'pick', list: 'fruit' });
    const input = part('input') as HTMLInputElement;
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe('fruit');
    expect(input.required).toBe(true);
    expect(part('label').getAttribute('for')).toBe('pick');
    expect(option('lemon').id).toBe('fruit-option-lemon');
    expect((part('hiddenInput') as HTMLInputElement).type).toBe('hidden');
  });

  it('hides the options and groups the typed text leaves out, and writes the option chosen', async () => {
    const { host, part, option } = comboboxIn(mount(FRUIT));
    const input = part('input') as HTMLInputElement;
    input.focus();
    await userEvent.keyboard('ap');
    await expect
      .poll(() => part('popover').matches(':popover-open'))
      .toBe(true);
    expect(option('apple').hidden).toBe(false);
    expect(option('lemon').hidden).toBe(true);
    expect(part('group').hidden).toBe(true);
    option('apple').click();
    expect(host.instance.getState().value).toEqual(['apple']);
    expect(input.value).toBe('Apple');
    expect((part('hiddenInput') as HTMLInputElement).value).toBe('apple');
    await expect
      .poll(() => part('popover').matches(':popover-open'))
      .toBe(false);
    expect(option('lemon').hidden).toBe(false);
  });

  it('has the new value in its form data inside valuechange, as a native field', () => {
    const container = mount(`<form>${FRUIT}</form>`);
    const { host, option } = comboboxIn(container);
    const form = container.querySelector('form')!;
    const submitted: unknown[] = [];
    host.addEventListener('valuechange', () =>
      submitted.push(new FormData(form).getAll('fruit')),
    );
    option('lemon').click();
    expect(submitted).toEqual([['lemon']]);

    // Controlled: a value the consumer doesn't take goes back after.
    host.value = ['lemon'];
    option('apple').click();
    expect(submitted.at(-1)).toEqual(['apple']);
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
  });

  it('goes back on a form reset to a default set after it connected, in the form data inside valuechange', async () => {
    const container = mount(`<form>${FRUIT}</form>`);
    const { host, part, option } = comboboxIn(container);
    const form = container.querySelector('form')!;
    const submitted: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      submitted.push([
        (event as CustomEvent).detail,
        new FormData(form).getAll('fruit'),
      ]),
    );
    host.defaultValue = ['lemon'];
    expect((part('input') as HTMLInputElement).value).toBe('Lemon');

    await resetForm(form);
    expect(host.instance.getState().value).toEqual(['lemon']);
    expect((part('input') as HTMLInputElement).value).toBe('Lemon');
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
    expect(submitted).toEqual([]);

    option('apple').click();
    await resetForm(form);
    expect(host.instance.getState().value).toEqual(['lemon']);
    expect((part('input') as HTMLInputElement).value).toBe('Lemon');
    expect(new FormData(form).getAll('fruit')).toEqual(['lemon']);
    expect(submitted).toEqual([
      [['apple'], ['apple']],
      [['lemon'], ['lemon']],
    ]);

    // Controlled: a reset asks for the default, and the value stays.
    host.value = ['apple'];
    await resetForm(form);
    expect(submitted.at(-1)).toEqual([['lemon'], ['lemon']]);
    expect(new FormData(form).getAll('fruit')).toEqual(['apple']);
  });
});

describe('<uni-tabs>', () => {
  const INSTALL = `
    <uni-tabs default-value="pnpm" disabled-keys='["yarn"]'>
      <div data-uni="tabs">
        <div data-element="List" id="install" aria-label="Installation">
          <button data-element="Tab" data-key="npm">npm</button>
          <button data-element="Tab" data-key="pnpm">pnpm</button>
          <button data-element="Tab" data-key="yarn">yarn</button>
        </div>
        <div data-element="Panel" data-key="npm">Run npm install.</div>
        <div data-element="Panel" data-key="pnpm">Run pnpm add.</div>
        <div data-element="Panel" data-key="yarn">Run yarn add.</div>
      </div>
    </uni-tabs>`;

  const tabsIn = (container: HTMLElement) => {
    const host = container.querySelector<UniElement<typeof tabs>>('uni-tabs')!;
    const item = (part: string, key: string) =>
      host.querySelector<HTMLElement>(
        `[data-element="${part}"][data-key="${key}"]`,
      )!;
    return {
      host,
      list: host.querySelector<HTMLElement>(byElement('list'))!,
      tab: (key: string) => item('Tab', key),
      panel: (key: string) => item('Panel', key),
    };
  };

  it('reads its tabs from the markup, keeps the list id and selects on a press', () => {
    const { host, list, tab, panel } = tabsIn(mount(INSTALL));
    const changes = details(host, 'valuechange');
    expect(host.instance.getProps().items).toEqual([
      { key: 'npm', textValue: 'npm' },
      { key: 'pnpm', textValue: 'pnpm' },
      { key: 'yarn', textValue: 'yarn' },
    ]);
    expect(list.id).toBe('install');
    expect(list.getAttribute('role')).toBe('tablist');
    expect(tab('pnpm').id).toBe('install-tab-pnpm');
    expect(tab('pnpm').getAttribute('aria-selected')).toBe('true');
    expect(tab('pnpm').getAttribute('type')).toBe('button');
    expect(tab('yarn').getAttribute('aria-disabled')).toBe('true');
    expect(panel('pnpm').hidden).toBe(false);
    expect(panel('npm').hidden).toBe(true);
    expect(panel('npm').getAttribute('aria-labelledby')).toBe(tab('npm').id);

    tab('yarn').click();
    tab('npm').click();
    expect(host.value).toBe('npm');
    expect(changes).toEqual(['npm']);
    expect(panel('npm').hidden).toBe(false);
    expect(panel('pnpm').hidden).toBe(true);
  });

  it('leaves panels alone until a script adds their tabs, then takes them', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, list, tab, panel } = tabsIn(
      mount(`
        <uni-tabs>
          <div data-uni="tabs">
            <div data-element="List" aria-label="Examples"></div>
            <div data-element="Panel" data-key="react">React</div>
            <div data-element="Panel" data-key="vue">Vue</div>
          </div>
        </uni-tabs>`),
    );
    for (const key of ['react', 'vue']) {
      expect(panel(key).hidden).toBe(false);
      expect(panel(key).hasAttribute('role')).toBe(false);
    }
    await vi.waitFor(() =>
      expect(String(warn.mock.calls[0]?.[0])).toContain('"react" has no tab'),
    );
    warn.mockRestore();

    for (const key of ['react', 'vue']) {
      const button = document.createElement('button');
      button.dataset.element = 'Tab';
      button.dataset.key = key;
      button.textContent = key;
      list.append(button);
    }
    await vi.waitFor(() =>
      expect(host.instance.getState().selectedKey).toBe('react'),
    );
    expect(panel('react').hidden).toBe(false);
    expect(panel('vue').hidden).toBe(true);
    expect(panel('vue').getAttribute('aria-labelledby')).toBe(tab('vue').id);
    expect(tab('react').getAttribute('tabindex')).toBe('0');
  });

  it('keeps a nested <uni-tabs> in a panel its own', () => {
    const container = mount(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Outer">
            <button data-element="Tab" data-key="a">A</button>
          </div>
          <div data-element="Panel" data-key="a">
            <uni-tabs default-value="d">
              <div data-uni="tabs">
                <div data-element="List" aria-label="Inner">
                  <button data-element="Tab" data-key="c">C</button>
                  <button data-element="Tab" data-key="d">D</button>
                </div>
                <div data-element="Panel" data-key="c">C</div>
                <div data-element="Panel" data-key="d">D</div>
              </div>
            </uni-tabs>
          </div>
        </div>
      </uni-tabs>`);
    const [outer, inner] =
      container.querySelectorAll<UniElement<typeof tabs>>('uni-tabs');
    expect(outer!.instance.getProps().items).toEqual([
      { key: 'a', textValue: 'A' },
    ]);
    expect(inner!.instance.getState().selectedKey).toBe('d');
    expect(
      inner!
        .querySelector('[data-element="Panel"][data-key="c"]')!
        .hasAttribute('hidden'),
    ).toBe(true);
  });
});
