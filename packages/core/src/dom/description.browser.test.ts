import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { createDescription, createTextDescriptions } from './description';
import { modalityTrackerFor } from './modality';
import { createPress } from './press';

/** A button that opens a menu on a long press, as React Aria's trigger. */
const trigger = defineBehavior({
  name: 'trigger',
  parts: ['root'],
  props: {
    isDisabled: prop(false),
    description: prop<string | undefined>('Long press to open the menu'),
    holdsFromKeyboard: prop(false),
  },
  setup(ctx) {
    return createPress(ctx, {
      part: 'root',
      isDisabled: ctx.props.isDisabled,
      onLongPress: () => undefined,
      longPressDescription: ctx.props.description,
      ...(ctx.props.holdsFromKeyboard()
        ? { longPressPointerTypes: ['touch', 'keyboard'] as const }
        : {}),
    });
  },
  expose: () => ({}),
  connect: ({ api }) => ({
    root: {
      attrs: { 'aria-describedby': api.descriptionId() },
      on: api.handlers,
    },
  }),
});

/** A part described only while it isn't on a keyboard, or always. */
const described = defineBehavior({
  name: 'described',
  parts: ['root'],
  props: { isHiddenFromKeyboard: prop(false), isKeyboardOnly: prop(false) },
  setup(ctx) {
    return createDescription(ctx, {
      part: 'root',
      text: () => 'Drag to reorder',
      isHiddenFromKeyboard: ctx.props.isHiddenFromKeyboard,
      isKeyboardOnly: ctx.props.isKeyboardOnly,
    });
  },
  expose: () => ({}),
  connect: ({ api }) => ({ root: { attrs: { 'aria-describedby': api.id() } } }),
});

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function mount<D extends typeof trigger | typeof described>(
  definition: D,
  props: Record<string, unknown> = {},
  parent: ParentNode = document.body,
) {
  const button = document.createElement('button');
  button.textContent = 'Options';
  parent.append(button);
  const instance = createInstance(definition, { props: props as never });
  const binder = createBinder(instance);
  binder.attach('root', button);
  instance.start();
  binder.start();
  let isStopped = false;
  const stop = () => {
    if (isStopped) return;
    isStopped = true;
    binder.stop();
    instance.stop();
  };
  stops.push(stop);
  const setProps = (next: Record<string, unknown>) => {
    instance.setProps(next as never);
    instance.sync();
  };
  return { button, instance, stop, setProps };
}

/** The element `aria-describedby` names, in the button's root. */
function descriptionOf(button: HTMLElement) {
  const id = button.getAttribute('aria-describedby');
  if (!id) return null;
  return (button.getRootNode() as Document | ShadowRoot).getElementById(id);
}

const settled = () =>
  expect.poll(() => document.querySelectorAll('[hidden][id]').length);

describe('createPress: longPressDescription', () => {
  it('names a hidden description while long press is enabled', async () => {
    const { button } = mount(trigger);
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
    const description = descriptionOf(button)!;
    expect(description.textContent).toBe('Long press to open the menu');
    expect(description.hidden).toBe(true);
    // Outside the consumer's tree, at the end of the body.
    expect(description.parentElement).toBe(document.body);
    expect(button.contains(description)).toBe(false);
  });

  it('names none while disabled, and removes the unused element', async () => {
    const { button, setProps } = mount(trigger);
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
    setProps({ isDisabled: true });
    await expect
      .poll(() => button.hasAttribute('aria-describedby'))
      .toBe(false);
    await settled().toBe(0);
  });

  it('follows a new text', async () => {
    const { button, setProps } = mount(trigger);
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
    setProps({ description: 'Long press for more' });
    await expect
      .poll(() => descriptionOf(button)?.textContent)
      .toBe('Long press for more');
    await settled().toBe(1);
  });

  it('shares one element per text, removed with the last part', async () => {
    const first = mount(trigger);
    const second = mount(trigger);
    await expect.poll(() => descriptionOf(second.button)).not.toBeNull();
    expect(first.button.getAttribute('aria-describedby')).toBe(
      second.button.getAttribute('aria-describedby'),
    );
    await settled().toBe(1);
    first.stop();
    await settled().toBe(1);
    expect(descriptionOf(second.button)).not.toBeNull();
    second.stop();
    await settled().toBe(0);
  });

  it('leaves it off while the user is on a keyboard', async () => {
    const { button } = mount(trigger);
    const tracker = modalityTrackerFor(button)!;
    tracker.set('pointer');
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
    button.focus();
    // A modifier alone isn't keyboard use, as in React Aria.
    await userEvent.keyboard('{ArrowDown}');
    await expect
      .poll(() => button.hasAttribute('aria-describedby'))
      .toBe(false);
    tracker.set('virtual');
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
  });

  it('follows a text that arrives while the user is on a keyboard', async () => {
    const { button, setProps } = mount(trigger, { description: '' });
    // The test before this one focuses its button, and in WebKit the scroll
    // that causes comes a frame later, with a move from a resting pointer:
    // the key has to come after it (#431).
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    await userEvent.keyboard('{ArrowDown}');
    expect(modalityTrackerFor(button)!.get()).toBe('keyboard');
    setProps({ description: 'Hold to open the menu' });
    await settled().toBe(1);
    expect(descriptionOf(button)).toBeNull();
    modalityTrackerFor(button)!.set('pointer');
    await expect
      .poll(() => descriptionOf(button)?.textContent)
      .toBe('Hold to open the menu');
  });

  it('keeps it for the keyboard when keys hold too, but not on a submit button', async () => {
    const { button } = mount(trigger, { holdsFromKeyboard: true });
    button.type = 'button';
    // A submit button acts on Enter's keydown, so its keys never hold.
    const submit = mount(trigger, { holdsFromKeyboard: true }).button;
    const tracker = modalityTrackerFor(button)!;
    try {
      button.focus();
      // Focusing can scroll the runner's page a few pixels, in WebKit only a
      // frame later, which sends a pointer resting on this one a move: the
      // key has to come after it (#431).
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      await userEvent.keyboard('{ArrowDown}');
      expect(tracker.get()).toBe('keyboard');
      await expect.poll(() => descriptionOf(button)).not.toBeNull();
      expect(submit.hasAttribute('aria-describedby')).toBe(false);
    } finally {
      tracker.set('pointer');
    }
  });

  it('puts the element in the shadow root the part is in', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const { button } = mount(trigger, {}, shadow);
    await expect.poll(() => descriptionOf(button)).not.toBeNull();
    expect(descriptionOf(button)!.parentNode).toBe(shadow);
  });
});

describe('createDescription', () => {
  it('stays on for the keyboard unless asked otherwise', async () => {
    const { button, setProps } = mount(described);
    modalityTrackerFor(button)!.set('keyboard');
    await expect
      .poll(() => descriptionOf(button)?.textContent)
      .toBe('Drag to reorder');
    setProps({ isHiddenFromKeyboard: true });
    await expect
      .poll(() => button.hasAttribute('aria-describedby'))
      .toBe(false);
  });

  it('names a keyboard-only description after a key or a screen reader, not a pointer', async () => {
    const { button } = mount(described, { isKeyboardOnly: true });
    const tracker = modalityTrackerFor(button)!;
    tracker.set('pointer');
    await expect
      .poll(() => button.hasAttribute('aria-describedby'))
      .toBe(false);
    // Removed only from the reference: the element stays for the next key.
    expect(document.querySelectorAll('[hidden][id]')).toHaveLength(1);
    await userEvent.keyboard('{ArrowDown}');
    await expect
      .poll(() => descriptionOf(button)?.textContent)
      .toBe('Drag to reorder');
    tracker.set('pointer');
    await expect
      .poll(() => button.hasAttribute('aria-describedby'))
      .toBe(false);
    tracker.set('virtual');
    await expect
      .poll(() => descriptionOf(button)?.textContent)
      .toBe('Drag to reorder');
  });
});

/** A list whose items name the description of their text. */
const shortcuts = defineBehavior({
  name: 'shortcuts',
  parts: ['root'],
  props: { texts: prop<readonly string[]>([]) },
  setup(ctx) {
    return createTextDescriptions(ctx, {
      part: 'root',
      texts: ctx.props.texts,
    });
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
});

describe('createTextDescriptions', () => {
  it('holds one description per text, shared, and drops the ones no longer listed', async () => {
    const { instance, setProps } = mount(shortcuts as never, {
      texts: ['Command C', 'Command V'],
    });
    const api = instance.api as unknown as {
      id(text: string): string | undefined;
    };
    await expect.poll(() => api.id('Command V')).toBeDefined();
    const copy = document.getElementById(api.id('Command C')!)!;
    expect(copy.textContent).toBe('Command C');
    expect(copy.hidden).toBe(true);
    await settled().toBe(2);
    setProps({ texts: ['Command V'] });
    await expect.poll(() => api.id('Command C')).toBeUndefined();
    expect(copy.isConnected).toBe(false);
    await settled().toBe(1);
  });

  it('removes them when the part stops', async () => {
    const { stop } = mount(shortcuts as never, { texts: ['Command C'] });
    await settled().toBe(1);
    stop();
    await settled().toBe(0);
  });
});
