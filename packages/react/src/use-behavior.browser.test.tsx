import { defineBehavior, itemId, prop } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { createRovingFocus, mergePartProps } from '@uniaria/core/dom';
import { field } from '@uniaria/core/field';
import type { ButtonProps } from '@uniaria/core/button';
import { menu } from '@uniaria/core/menu';
import { popover } from '@uniaria/core/popover';
import { toggleButton } from '@uniaria/core/toggle-button';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

let root: Root | undefined;
let container: HTMLElement | undefined;

function render(node: ReactNode): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  rerender(node);
  return container;
}

function rerender(node: ReactNode): void {
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
}

/** Renders without StrictMode, to count renders exactly. */
function renderPlain(node: ReactNode): HTMLElement {
  if (!root) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  }
  flushSync(() => root!.render(node));
  return container!;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  document.body.replaceChildren();
});

function Save(props: ButtonProps & { readonly onRender?: () => void }) {
  const { onRender, ...rest } = props;
  onRender?.();
  const ui = useBehavior(button, rest);
  return <button {...ui.parts.root}>Save</button>;
}

function Docs() {
  const ui = useBehavior(button, { href: '/docs' });
  return <a {...ui.parts.root}>Docs</a>;
}

describe('useBehavior', () => {
  it('renders part props for the first paint', () => {
    const element = render(<Save isDisabled />).querySelector('button')!;
    expect(element.getAttribute('data-uni')).toBe('button');
    expect(element.hasAttribute('class')).toBe(false);
    expect(element.hasAttribute('data-element')).toBe(false);
    expect(element.getAttribute('type')).toBe('button');
    expect(element.disabled).toBe(true);
    expect(element.hasAttribute('data-disabled')).toBe(true);
  });

  it('marks the root with data-uni, beside any className the consumer passes', () => {
    const warn = vi.spyOn(console, 'warn');
    function Primary() {
      const ui = useBehavior(button, {});
      return (
        <button {...ui.parts.root} className="mine">
          Save
        </button>
      );
    }
    const element = render(<Primary />).querySelector('button')!;
    expect(element.getAttribute('data-uni')).toBe('button');
    expect(element.className).toBe('mine');
    // The binder never writes `class`, so state changes leave it as React
    // rendered it.
    element.focus();
    expect(element.hasAttribute('data-focused')).toBe(true);
    expect(element.className).toBe('mine');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('marks other parts with data-element, and no class', () => {
    let label: Record<string, unknown> = {};
    function Name() {
      const ui = useBehavior(field, {});
      label = ui.parts.label;
      return (
        <div {...ui.parts.root}>
          <label {...ui.parts.label}>Name</label>
          <input {...ui.parts.control} />
        </div>
      );
    }
    const element = render(<Name />);
    expect(label['data-uni']).toBeUndefined();
    const control = element.querySelector('input')!;
    expect(control.getAttribute('data-element')).toBe('Control');
    expect(control.hasAttribute('class')).toBe(false);
    expect(element.querySelector('label')!.getAttribute('data-element')).toBe(
      'Label',
    );
    expect(element.querySelector('[data-uni="field"]')).toBe(
      element.firstChild,
    );
  });

  it('marks a part outside the root with data-uni-part', () => {
    const warn = vi.spyOn(console, 'warn');
    const overlay = defineBehavior({
      name: 'test-overlay',
      parts: ['trigger', 'root'],
      outsideParts: ['trigger'],
      props: {},
      setup: () => ({}),
      expose: () => ({}),
      connect: () => ({
        trigger: { attrs: { 'aria-haspopup': 'true' } },
        root: { attrs: {} },
      }),
    });
    function Overlay() {
      const ui = useBehavior(overlay, {});
      return (
        <>
          <button {...ui.parts.trigger}>Open</button>
          <div {...ui.parts.root} />
        </>
      );
    }
    const trigger = render(<Overlay />).querySelector('button')!;
    expect(trigger.getAttribute('data-uni-part')).toBe('test-overlay-trigger');
    expect(trigger.hasAttribute('data-element')).toBe(false);
    expect(trigger.getAttribute('aria-haspopup')).toBe('true');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps handler identity across renders', () => {
    const seen: BehaviorHandle<typeof button>['parts']['root'][] = [];
    function Probe({ label }: { readonly label: string }) {
      const ui = useBehavior(button, {});
      // Committed renders only: StrictMode throws away its first mount render.
      useLayoutEffect(() => {
        seen.push(ui.parts.root);
      });
      return <button {...ui.parts.root}>{label}</button>;
    }
    const element = render(<Probe label="a" />);
    rerender(<Probe label="b" />);
    expect(element.textContent).toBe('b');
    const first = seen[0]!;
    const last = seen.at(-1)!;
    expect(last.onKeyDown).toBe(first.onKeyDown);
    expect(last.onClick).toBe(first.onClick);
    expect(last.ref).toBe(first.ref);
  });

  it('keeps attributes the binder wrote when the parent re-renders', async () => {
    let setCount: (count: number) => void = () => undefined;
    function Parent() {
      const [count, set] = useState(0);
      setCount = set;
      return (
        <>
          <Save />
          <span>{count}</span>
        </>
      );
    }
    const element = render(<Parent />).querySelector('button')!;
    element.focus();
    expect(element.hasAttribute('data-focused')).toBe(true);

    flushSync(() => setCount(1));
    expect(element.hasAttribute('data-focused')).toBe(true);
  });

  it('attaches one set of listeners under StrictMode', async () => {
    const onPress = vi.fn();
    const element = render(<Save onPress={onPress} />).querySelector('button')!;
    element.focus();
    await keyboard.press('Enter');
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('calls the latest callbacks without re-rendering for state', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const onRender = vi.fn();
    const element = render(
      <Save onPress={first} onRender={onRender} />,
    ).querySelector('button')!;
    rerender(<Save onPress={second} onRender={onRender} />);
    const renders = onRender.mock.calls.length;

    element.focus();
    await keyboard.press('Enter');

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(onRender).toHaveBeenCalledTimes(renders);
  });

  it('types inline callbacks from the definition', async () => {
    const seen: boolean[] = [];
    function Mute() {
      // Only the definition infers the props type, so the parameter is typed.
      const ui = useBehavior(toggleButton, {
        onSelectedChange: (isSelected) => {
          expectTypeOf(isSelected).toEqualTypeOf<boolean>();
          seen.push(isSelected);
        },
      });
      return <button {...ui.parts.root}>Mute</button>;
    }
    render(<Mute />)
      .querySelector('button')!
      .focus();
    await keyboard.press('Enter');

    expect(seen).toEqual([true]);
  });

  it("returns the public actions, never setup()'s internal API", () => {
    const panel = defineBehavior({
      name: 'test-panel',
      parts: ['root'],
      props: { label: prop('') },
      actions: ['show'],
      setup: () => {
        let count = 0;
        return { show: () => ++count, internal: () => count };
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    let handle: BehaviorHandle<typeof panel> | undefined;
    function Panel() {
      handle = useBehavior(panel, {});
      return <div {...handle.parts.root} />;
    }
    render(<Panel />);
    expect(Object.keys(handle!.actions)).toEqual(['show']);
    expect(handle!.actions.show()).toBe(1);
    expect('api' in handle!).toBe(false);
    expectTypeOf(handle!.actions).toEqualTypeOf<{ show: () => number }>();
  });
});

describe('development warnings', () => {
  it('warns when the consumer writes an attribute UniAria owns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    function Override() {
      const ui = useBehavior(button, {});
      return (
        <button {...ui.parts.root} type="submit" data-pressed="">
          Save
        </button>
      );
    }
    render(<Override />);
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(messages.some((message) => message.includes('"type"'))).toBe(true);
    expect(messages.some((message) => message.includes('"data-pressed"'))).toBe(
      true,
    );
  });

  it('tells of the JSX’s own attribute as a page hydrates, and not of the server’s', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {
      // React's own word about the state that differs.
    });
    let isServer = true;
    function Toggle({ mine }: { mine?: string }) {
      // Another state on the client, as one that the app has saved.
      const ui = useBehavior(toggleButton, { defaultSelected: !isServer });
      return (
        <button
          {...ui.parts.root}
          {...(mine === undefined ? {} : { 'data-selected': mine })}
        />
      );
    }
    const told: string[][] = [];
    for (const mine of [undefined, 'mine']) {
      const page = document.body.appendChild(document.createElement('main'));
      isServer = true;
      page.innerHTML = renderToString(<Toggle mine={mine} />);
      isServer = false;
      const root = hydrateRoot(page, <Toggle mine={mine} />, {
        onRecoverableError: () => undefined,
      });
      const pressed = () =>
        page.querySelector('button')!.getAttribute('aria-pressed');
      await expect.poll(pressed).toBe('true');
      told.push(warn.mock.calls.splice(0).map(([text]) => String(text)));
      root.unmount();
      page.remove();
    }
    warn.mockRestore();
    error.mockRestore();
    expect(told).toEqual([
      [],
      [expect.stringContaining('but the element has "mine"')],
    ]);
  });

  it('says nothing of an attribute the definition keeps, at mount or later', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    function Actions({ isShown }: { isShown: boolean }) {
      const ui = useBehavior(menu, {});
      return (
        isShown && (
          <button {...ui.parts.trigger} aria-haspopup="dialog">
            Actions
          </button>
        )
      );
    }
    for (const isShownFirst of [true, false]) {
      const container = render(<Actions isShown={isShownFirst} />);
      if (!isShownFirst) rerender(<Actions isShown />);
      const trigger = container.querySelector('button')!;
      expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    }
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(
      messages.filter((message) => message.includes('written by UniAria')),
    ).toEqual([]);
  });

  it('warns about a part that attaches later too', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    function Late({ isShown }: { isShown: boolean }) {
      const ui = useBehavior(button, {});
      return isShown ? (
        <button {...ui.parts.root} type="submit">
          Save
        </button>
      ) : null;
    }
    render(<Late isShown={false} />);
    rerender(<Late isShown />);
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(
      messages.filter((message) => message.includes('"type"')),
    ).toHaveLength(1);
  });

  it('warns when the JSX replaces the data-uni of the root', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    function Replaced() {
      const ui = useBehavior(button, {});
      return (
        <button {...ui.parts.root} data-uni="mine">
          Save
        </button>
      );
    }
    const element = render(<Replaced />).querySelector('button')!;
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(element.getAttribute('data-uni')).toBe('button');
    expect(
      messages.filter((message) =>
        message.includes('"data-uni" on the root part'),
      ),
    ).toHaveLength(1);
  });

  it('warns when the root tag and elementType differ', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    function Wrong() {
      const ui = useBehavior(button, {});
      return <span {...ui.parts.root}>Save</span>;
    }
    render(<Wrong />);
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(
      messages.some((message) => message.includes('elementType="span"')),
    ).toBe(true);
  });

  it('stays quiet for correct markup', () => {
    const warn = vi.spyOn(console, 'warn');
    render(<Save />);
    render(<Docs />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  // Field links its label only once it has started; StrictMode then
  // attaches the same elements again.
  it('stays quiet when StrictMode attaches an element UniAria wrote to', () => {
    const warn = vi.spyOn(console, 'warn');
    function Name() {
      const ui = useBehavior(field, {});
      return (
        <>
          <label {...ui.parts.label}>Name</label>
          <input {...ui.parts.control} />
        </>
      );
    }
    const rendered = render(<Name />);
    expect(
      rendered.querySelector('input')!.hasAttribute('aria-labelledby'),
    ).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('part ids', () => {
  function Name({
    labelId,
    inputId,
  }: {
    readonly labelId?: string;
    readonly inputId?: string;
  }) {
    const ui = useBehavior(field, {});
    return (
      <>
        <label
          {...ui.parts.label}
          id={labelId ?? (ui.parts.label.id as string)}
        >
          Name
        </label>
        <input
          {...ui.parts.control}
          id={inputId ?? (ui.parts.control.id as string)}
        />
        <p {...ui.parts.description}>As on your passport</p>
      </>
    );
  }

  const partsOf = (element: HTMLElement) => ({
    label: element.querySelector('label')!,
    input: element.querySelector('input')!,
    description: element.querySelector('p')!,
  });

  /** Lets the binder hear of an id React changed. */
  const observed = () => new Promise((resolve) => setTimeout(resolve));

  it('keeps an id the JSX gives a part after the spread, and points references at it', () => {
    const warn = vi.spyOn(console, 'warn');
    const { label, input } = partsOf(
      render(<Name labelId="name-label" inputId="name" />),
    );
    expect(label.id).toBe('name-label');
    expect(input.id).toBe('name');
    expect(label.getAttribute('for')).toBe('name');
    expect(input.getAttribute('aria-labelledby')).toBe('name-label');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('follows an id a later render changes', async () => {
    const element = render(<Name labelId="name-label" />);
    const { label, input, description } = partsOf(element);
    rerender(<Name labelId="full-name" inputId="name" />);
    await observed();
    expect(label.id).toBe('full-name');
    expect(input.getAttribute('aria-labelledby')).toBe('full-name');
    expect(label.getAttribute('for')).toBe('name');
    expect(input.getAttribute('aria-describedby')).toBe(description.id);
  });

  it('hydrates server HTML with consumer ids, then references them', () => {
    const html = renderToString(<Name labelId="name-label" inputId="name" />);
    container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    const { label, input } = partsOf(container);
    // The server can't see the elements: `for` names the input's own id.
    expect(input.id).toBe('name');
    expect(label.getAttribute('for')).not.toBe('name');

    const onRecoverableError = vi.fn();
    const errors = vi.spyOn(console, 'error');
    flushSync(() => {
      root = hydrateRoot(
        container!,
        <Name labelId="name-label" inputId="name" />,
        { onRecoverableError },
      );
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(label.getAttribute('for')).toBe('name');
    expect(input.getAttribute('aria-labelledby')).toBe('name-label');
  });

  it('leaves nothing it wrote on an element the part moves away from', async () => {
    const pressable = defineBehavior({
      name: 'pressable',
      parts: ['trigger'],
      props: {},
      setup(ctx) {
        const isOn = ctx.state(false);
        return { isOn: () => isOn.get(), toggle: () => isOn.set(!isOn.get()) };
      },
      expose: () => ({}),
      connect: ({ api }) => ({
        trigger: { attrs: { 'aria-pressed': String(api.isOn()) } },
      }),
    });
    let instance: BehaviorHandle<typeof pressable>['instance'] | undefined;
    function Two({ isFirst }: { readonly isFirst: boolean }) {
      const ui = useBehavior(pressable, {});
      instance = ui.instance;
      return (
        <>
          <button {...(isFirst ? ui.parts.trigger : {})}>A</button>
          <button {...(isFirst ? {} : ui.parts.trigger)}>B</button>
        </>
      );
    }
    const element = render(<Two isFirst />);
    const [first, second] = element.querySelectorAll('button');
    instance!.api.toggle();
    expect(first!.getAttribute('aria-pressed')).toBe('true');

    rerender(<Two isFirst={false} />);
    expect(first!.hasAttribute('aria-pressed')).toBe(false);
    expect(first!.hasAttribute('data-element')).toBe(false);
    expect(second!.getAttribute('aria-pressed')).toBe('true');
    expect(second!.getAttribute('data-element')).toBe('Trigger');
  });
});

describe('a definition without expose()', () => {
  // Roving focus by part over items, and no public state.
  const menubar = defineBehavior({
    name: 'test-menubar',
    parts: ['root'],
    itemParts: ['item'],
    props: { items: prop<readonly { key: string }[]>([]) },
    setup: (ctx) => ({
      roving: createRovingFocus(ctx, { part: 'item', items: ctx.props.items }),
    }),
    connect: ({ api }) => ({
      root: mergePartProps(api.roving.rootProps(), {
        attrs: { role: 'menubar' },
      }),
    }),
    connectItem: ({ api }, _part, key) =>
      mergePartProps(api.roving.itemProps(key), {
        attrs: { role: 'menuitem' },
      }),
  });
  const items = [{ key: 'file' }, { key: 'edit' }, { key: 'view' }];

  it('renders, moves focus by its item part and reads an empty state', async () => {
    let renders = 0;
    let state: unknown;
    function Menubar() {
      renders++;
      const ui = useBehavior(menubar, { items });
      state = useBehaviorState(ui, (each) => each);
      return (
        <div {...ui.parts.root} aria-label="App">
          {items.map(({ key }) => (
            <button key={key} {...ui.getItemProps('item', key)}>
              {key}
            </button>
          ))}
        </div>
      );
    }
    const element = renderPlain(<Menubar />);
    const [file, edit] = element.querySelectorAll('button');
    expect(element.firstElementChild!.getAttribute('role')).toBe('menubar');
    expect(file!.getAttribute('role')).toBe('menuitem');
    expect(file!.tabIndex).toBe(0);
    expect(edit!.tabIndex).toBe(-1);
    expect(state).toEqual({});
    renders = 0;

    file!.focus();
    await keyboard.press('ArrowRight');
    expect(document.activeElement).toBe(edit);
    expect(edit!.tabIndex).toBe(0);
    expect(file!.tabIndex).toBe(-1);
    expect(renders).toBe(0);
  });
});

describe('useBehaviorState', () => {
  it('re-renders only when the selected value changes', async () => {
    const renders: boolean[] = [];
    function Selecting() {
      const ui = useBehavior(button, {});
      const isPressed = useBehaviorState(ui, (state) => state.isPressed);
      renders.push(isPressed);
      return <button {...ui.parts.root}>{isPressed ? 'Down' : 'Up'}</button>;
    }
    const element = render(<Selecting />).querySelector('button')!;
    renders.length = 0;

    element.focus();
    element.blur();
    expect(renders).toEqual([]);

    element.focus();
    await keyboard.down('Enter');
    expect(element.textContent).toBe('Down');
    await keyboard.up('Enter');
    expect(element.textContent).toBe('Up');
    // StrictMode renders twice per update.
    expect(renders).toEqual([true, true, false, false]);
  });

  it('renders once for a prop change the selected state shows', () => {
    const states: boolean[] = [];
    function Selecting({ isDisabled }: { readonly isDisabled: boolean }) {
      const ui = useBehavior(button, { isDisabled });
      states.push(useBehaviorState(ui, (state) => state.isDisabled));
      return <button {...ui.parts.root}>Save</button>;
    }
    renderPlain(<Selecting isDisabled={false} />);
    renderPlain(<Selecting isDisabled={true} />);
    renderPlain(<Selecting isDisabled={false} />);
    expect(states).toEqual([false, true, false]);
  });

  it('re-renders for a change the prop sync makes', async () => {
    const states: { isDisabled: boolean; isHovered: boolean }[] = [];
    function Selecting({ isDisabled }: { readonly isDisabled: boolean }) {
      const ui = useBehavior(button, { isDisabled });
      const state = useBehaviorState(ui, (current) => current);
      states.push({ isDisabled: state.isDisabled, isHovered: state.isHovered });
      return <button {...ui.parts.root}>Save</button>;
    }
    await pointer.move(
      renderPlain(<Selecting isDisabled={false} />).querySelector('button')!,
    );
    await expect.poll(() => states.at(-1)?.isHovered).toBe(true);
    states.length = 0;

    // Disabling ends hover during the sync: one render for the prop, one for
    // the hover it ended.
    renderPlain(<Selecting isDisabled={true} />);
    expect(states).toEqual([
      { isDisabled: true, isHovered: true },
      { isDisabled: true, isHovered: false },
    ]);
  });

  it('accepts an equality function', async () => {
    const renders = vi.fn();
    function Selecting() {
      const ui = useBehavior(button, {});
      const state = useBehaviorState(
        ui.instance,
        (current) => ({ pressed: current.isPressed }),
        (a, b) => a.pressed === b.pressed,
      );
      renders(state.pressed);
      return <button {...ui.parts.root}>Save</button>;
    }
    const element = render(<Selecting />).querySelector('button')!;
    renders.mockClear();

    element.focus();
    element.blur();
    expect(renders).not.toHaveBeenCalled();
  });
});

describe('server rendering', () => {
  it('hydrates server HTML without mismatches', async () => {
    const html = renderToString(<Save shouldExcludeFromTabOrder />);
    container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    const element = container.querySelector('button')!;
    expect(element.getAttribute('tabindex')).toBe('-1');

    const errors = vi.spyOn(console, 'error');
    const onRecoverableError = vi.fn();
    const onPress = vi.fn();
    flushSync(() => {
      root = hydrateRoot(
        container!,
        <Save shouldExcludeFromTabOrder onPress={onPress} />,
        {
          onRecoverableError,
        },
      );
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(container.querySelector('button')).toBe(element);
    errors.mockRestore();

    element.focus();
    await keyboard.press('Enter');
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

const live = defineBehavior({
  name: 'live',
  parts: ['input'],
  props: { text: prop('') },
  setup: () => ({}),
  expose: () => ({}),
  connect: ({ props }) => ({
    input: { attrs: {}, properties: { value: props.text() } },
  }),
});

function Live({ text }: { readonly text: string }) {
  const ui = useBehavior(live, { text });
  return <input {...ui.parts.input} />;
}

describe('live DOM properties', () => {
  it('renders a value once as defaultValue, and the binder sets later ones', () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const container = render(<Live text="first" />);
    const input = container.querySelector('input')!;
    expect(input.value).toBe('first');
    expect(input.getAttribute('value')).toBe('first');

    rerender(<Live text="second" />);
    expect(input.value).toBe('second');
    // React never controls the input: the default stays the first value.
    expect(input.getAttribute('value')).toBe('first');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("starts a part a later render adds with the first render's value", () => {
    function Late(props: { readonly text: string; readonly isShown: boolean }) {
      const ui = useBehavior(live, { text: props.text });
      return props.isShown ? <input {...ui.parts.input} /> : null;
    }
    const container = render(<Late text="first" isShown={false} />);
    rerender(<Late text="second" isShown />);
    const input = container.querySelector('input')!;
    expect(input.value).toBe('second');
    // What a form reset goes back to.
    expect(input.getAttribute('value')).toBe('first');
  });

  it('puts the starting value in server HTML', () => {
    expect(renderToString(<Live text="jane" />)).toContain('value="jane"');
  });
});

const partial = (onRead: (part: string) => void) =>
  defineBehavior({
    name: 'partial',
    parts: ['root', 'extra'],
    props: { label: prop('') },
    setup: () => ({}),
    expose: () => ({}),
    connect: ({ props }) => ({
      root: { attrs: { 'aria-label': props.label() } },
      extra: {
        get attrs() {
          onRead('extra');
          return {};
        },
      },
    }),
  });

describe('a part nobody renders', () => {
  it('builds no props, on any render', () => {
    const onRead = vi.fn();
    const definition = partial(onRead);
    function Root({ label }: { readonly label: string }) {
      const ui = useBehavior(definition, { label });
      return <div {...ui.parts.root} />;
    }
    const container = render(<Root label="One" />);
    rerender(<Root label="Two" />);
    expect(container.firstElementChild!.ariaLabel).toBe('Two');
    expect(onRead).not.toHaveBeenCalled();
  });
});

describe('change events', () => {
  /** Field alone around a native control, which it follows by `change`. */
  function Native(props: {
    readonly type: string;
    readonly onValueChange: (value: unknown) => void;
  }) {
    const ui = useBehavior(field, { onValueChange: props.onValueChange });
    return (
      <div {...ui.parts.root}>
        <input type={props.type} {...ui.parts.control} />
        <label {...ui.parts.label}>Agree</label>
      </div>
    );
  }

  // React's onChange fires on a checkbox's click, before a cancelled click
  // is undone.
  it("hears the DOM's change, not React's onChange, for a cancelled click", async () => {
    const changes: unknown[] = [];
    const container = render(
      <Native type="checkbox" onValueChange={(value) => changes.push(value)} />,
    );
    const input = container.querySelector('input')!;
    const cancel = (event: Event) => event.preventDefault();
    input.addEventListener('click', cancel);
    await pointer.click(input);
    expect(input.checked).toBe(false);
    expect(changes).toEqual([]);

    input.removeEventListener('click', cancel);
    await pointer.click(input);
    expect(input.checked).toBe(true);
    expect(changes).toEqual([true]);
  });

  // React's onChange skips a change its value tracker saw coming, as when a
  // script sets the value.
  it('hears a change React would skip', () => {
    const changes: unknown[] = [];
    const container = render(
      <Native type="text" onValueChange={(value) => changes.push(value)} />,
    );
    const input = container.querySelector('input')!;
    input.value = 'jane';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(changes).toEqual(['jane']);
  });
});

/** Rows keyed by item, one active, as a listbox's options are. */
const rows = defineBehavior({
  name: 'rows',
  parts: ['list'],
  itemParts: ['row', 'rowLabel'],
  props: { tone: prop('plain') },
  setup(ctx) {
    const active = ctx.state<string | null>(null);
    return {
      active: () => active.get(),
      label: (key: string) => ctx.itemElement('rowLabel', key),
      activate(key: string) {
        const previous = active.get();
        active.set(key);
        ctx.invalidateItems(previous === null ? [key] : [previous, key]);
      },
    };
  },
  expose: ({ api }) => ({ active: api.active() }),
  connect: () => ({ list: { attrs: { role: 'listbox' } } }),
  connectItem({ props, api }, part, key) {
    if (part === 'rowLabel') return { attrs: { id: itemId('r', part, key) } };
    return {
      attrs: {
        role: 'option',
        'aria-selected': String(api.active() === key),
        'data-tone': props.tone(),
        'aria-labelledby': api.label(key)
          ? itemId('r', 'rowLabel', key)
          : undefined,
      },
      on: { click: () => api.activate(key) },
    };
  },
});

function Rows({
  keys = ['a', 'b', 'c'],
  tone,
  onRender,
  onHandle,
}: {
  readonly keys?: readonly string[];
  readonly tone?: string;
  readonly onRender?: () => void;
  readonly onHandle?: (handle: BehaviorHandle<typeof rows>) => void;
}) {
  onRender?.();
  const ui = useBehavior(rows, tone === undefined ? {} : { tone });
  onHandle?.(ui);
  return (
    <div {...ui.parts.list}>
      {keys.map((key) => (
        <div key={key} {...ui.getItemProps('row', key)}>
          <span {...ui.getItemProps('rowLabel', key)}>{key}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Rows that take focus unless disabled, and mark the focused one. They hear
 * a blur on the element, as `createFocusWithin` does: React dispatches none
 * of its own events during a commit.
 */
const focusableRows = defineBehavior({
  name: 'focusable-rows',
  parts: ['list'],
  itemParts: ['row'],
  props: { isDisabled: prop(false) },
  setup(ctx) {
    const focused = ctx.state<string | null>(null);
    const focus = (key: string | null) => {
      focused.set(key);
      ctx.invalidateItems();
    };
    ctx.itemEffect('row', (_key, element) => {
      const row = element as HTMLElement;
      const onFocusOut = () => ctx.batch(() => focus(null));
      row.addEventListener('focusout', onFocusOut);
      return () => row.removeEventListener('focusout', onFocusOut);
    });
    return { focused: () => focused.get(), focus };
  },
  connect: () => ({ list: { attrs: { role: 'group' } } }),
  connectItem: ({ props, api }, _part, key) => ({
    attrs: {
      tabindex: props.isDisabled() ? undefined : '0',
      'data-focused': api.focused() === key ? '' : undefined,
    },
    on: { focusin: () => api.focus(key) },
  }),
});

describe('item parts', () => {
  const row = (element: HTMLElement, key: string) =>
    element.querySelector<HTMLElement>(
      `[data-element="Row"]:nth-child(${['a', 'b', 'c'].indexOf(key) + 1})`,
    )!;

  it('renders item props, and links item parts once they attach', () => {
    const warn = vi.spyOn(console, 'warn');
    const element = render(<Rows />);
    expect(row(element, 'a').getAttribute('role')).toBe('option');
    expect(row(element, 'a').querySelector('span')!.dataset.element).toBe(
      'RowLabel',
    );
    expect(row(element, 'a').getAttribute('aria-selected')).toBe('false');
    expect(row(element, 'b').getAttribute('aria-labelledby')).toBe(
      'r-rowLabel-b',
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('renders item props on the server', () => {
    const html = renderToString(<Rows keys={['a']} />);
    expect(html).toContain('role="option"');
    expect(html).toContain('aria-selected="false"');
    expect(html).toContain('id="r-rowLabel-a"');
    expect(html).not.toContain('aria-labelledby');
  });

  it('finds the key from the element, with one handler per part and event', async () => {
    const handles: BehaviorHandle<typeof rows>[] = [];
    const element = render(<Rows onHandle={(ui) => handles.push(ui)} />);
    const handle = handles.at(-1)!;
    expect(handle.getItemProps('row', 'a').onClick).toBe(
      handle.getItemProps('row', 'b').onClick,
    );
    row(element, 'b').click();
    expect(handle.instance.getState().active).toBe('b');
    expect(row(element, 'b').getAttribute('aria-selected')).toBe('true');
  });

  it('changes items through the binder without rendering again', () => {
    const onRender = vi.fn();
    const element = renderPlain(<Rows onRender={onRender} />);
    expect(onRender).toHaveBeenCalledTimes(1);
    row(element, 'a').click();
    row(element, 'c').click();
    expect(row(element, 'a').getAttribute('aria-selected')).toBe('false');
    expect(row(element, 'c').getAttribute('aria-selected')).toBe('true');
    expect(onRender).toHaveBeenCalledTimes(1);

    renderPlain(<Rows onRender={onRender} tone="loud" />);
    expect(row(element, 'a').getAttribute('data-tone')).toBe('loud');
    expect(row(element, 'c').getAttribute('aria-selected')).toBe('true');
  });

  it('hands the binder the rows a commit of their own attaches, in one flush', async () => {
    let setKeys: (keys: readonly string[]) => void = () => undefined;
    let handle: BehaviorHandle<typeof rows> | undefined;
    function RowList({ ui }: { readonly ui: BehaviorHandle<typeof rows> }) {
      const [keys, set] = useState<readonly string[]>(['a']);
      setKeys = set;
      return keys.map((key) => (
        <div key={key} {...ui.getItemProps('row', key)}>
          {key}
        </div>
      ));
    }
    function Owner() {
      const ui = useBehavior(rows, {});
      handle = ui;
      return (
        <div {...ui.parts.list}>
          <RowList ui={ui} />
        </div>
      );
    }
    render(<Owner />);
    const { instance } = handle!;
    const listener = vi.fn();
    instance.subscribe(listener);
    flushSync(() => setKeys(['b', 'c', 'd', 'e']));
    expect(listener).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(instance.itemElement('row', 'a')).toBeNull();
    expect(instance.itemElement('row', 'e')).not.toBeNull();
  });

  it('writes an item again when a flush in the middle of a commit changed it', async () => {
    let handle: BehaviorHandle<typeof focusableRows> | undefined;
    function List({ isDisabled }: { readonly isDisabled: boolean }) {
      const ui = useBehavior(focusableRows, { isDisabled });
      handle = ui;
      return (
        <div {...ui.parts.list}>
          <div {...ui.getItemProps('row', 'a')}>a</div>
        </div>
      );
    }
    const element = render(<List isDisabled={false} />);
    const item = element.querySelector<HTMLElement>('[data-element="Row"]')!;
    item.focus();
    expect(item.hasAttribute('data-focused')).toBe(true);
    // The render marks the row focused; removing its tabindex blurs it
    // during the commit (Chromium), and the binder writes the blur before
    // React writes the render's mark.
    rerender(<List isDisabled />);
    await new Promise(requestAnimationFrame);
    expect(item.hasAttribute('tabindex')).toBe(false);
    expect(item.hasAttribute('data-focused')).toBe(
      handle!.instance.api.focused() === 'a',
    );
  });

  it('detaches an item that unmounts', () => {
    const handles: BehaviorHandle<typeof rows>[] = [];
    render(<Rows onHandle={(ui) => handles.push(ui)} />);
    const { instance } = handles.at(-1)!;
    expect(instance.itemElement('row', 'c')).not.toBeNull();
    rerender(<Rows keys={['a', 'b']} onHandle={(ui) => handles.push(ui)} />);
    expect(instance.itemElement('row', 'c')).toBeNull();
    expect(instance.itemElement('rowLabel', 'c')).toBeNull();
    expect(instance.itemElement('row', 'b')).not.toBeNull();
  });
});

describe('element effects', () => {
  it('show a popover once it is data-entering, opened or open from the start', () => {
    const entering: boolean[] = [];
    const showPopover = HTMLElement.prototype.showPopover;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'showPopover')
      .mockImplementation(function (this: HTMLElement) {
        entering.push(this.hasAttribute('data-entering'));
        showPopover.call(this);
      });
    function Size(props: {
      readonly id: string;
      readonly defaultOpen?: boolean;
    }) {
      const { id, ...rest } = props;
      const ui = useBehavior(popover, rest);
      return (
        <div id={id}>
          <button {...ui.parts.trigger}>Size</button>
          <div {...ui.parts.root}>Content</div>
        </div>
      );
    }
    try {
      // Without StrictMode, which would show the open one twice.
      const element = renderPlain(
        <>
          <Size id="closed" />
          <Size id="open" defaultOpen />
        </>,
      );
      expect(entering).toEqual([true]);
      flushSync(() =>
        element.querySelector<HTMLElement>('#closed button')!.click(),
      );
      expect(entering).toEqual([true, true]);
    } finally {
      spy.mockRestore();
    }
  });
});
