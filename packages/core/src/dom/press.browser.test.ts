import { afterEach, describe, expect, it, vi } from 'vitest';

import { createListCollection } from '../collections';
import { createInstance, defineBehavior, event, prop } from '../runtime';
import { createHostBinder } from './host-binder';
import { commands, userEvent } from 'vitest/browser';

import { createItemPress, createPress } from './press';
import type { PressEvent, PressOptions } from './press';
import { createRovingFocus } from './roving-focus';
import { mergePartProps } from './types';

// Press behavior runs through the Button conformance suite in both adapters;
// these cover what a single component can't show.

const pressable = defineBehavior({
  name: 'pressable',
  parts: ['root'],
  props: { isDisabled: prop(false) },
  setup(ctx) {
    return createPress(ctx, { part: 'root', isDisabled: ctx.props.isDisabled });
  },
  expose: ({ api }) => ({ isPressed: api.isPressed() }),
  connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
});

/** Emits `press`, for counting presses. */
const emitting = defineBehavior({
  name: 'emitting',
  parts: ['root'],
  props: {},
  events: { press: event<PressEvent>() },
  setup(ctx) {
    return createPress(ctx, {
      part: 'root',
      isDisabled: () => false,
      onPress: (detail) => ctx.emit('press', detail),
    });
  },
  expose: () => ({}),
  connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
});

type Handlers = Record<string, (event: Event) => void>;

function root(style = ''): HTMLElement {
  const element = document.createElement('div');
  element.setAttribute('style', style);
  document.body.append(element);
  return element;
}

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerDown(selector: string, button: 'left' | 'right'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left' | 'right'): Promise<void>;
};
/** Keys and touch, from the same commands. */
const commandInput = commands as unknown as {
  uniKeyDown(key: string): Promise<void>;
  uniKeyUp(key: string): Promise<void>;
  uniTouchSupported(): Promise<boolean>;
  uniTouch(
    phase: 'touchStart' | 'touchMove' | 'touchEnd',
    selector?: string,
    where?: 'center' | 'outside',
  ): Promise<void>;
};
/**
 * WebKit sends a key to the frame it last knew had focus and learns of a new
 * one at the page's next rendering update, so a key waits for one, as
 * `keyboard` from `@uniaria/testing/browser` does (#105).
 */
const renderingUpdate = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
const input: typeof commandInput = {
  async uniKeyDown(key) {
    await renderingUpdate();
    await commandInput.uniKeyDown(key);
  },
  async uniKeyUp(key) {
    await renderingUpdate();
    await commandInput.uniKeyUp(key);
  },
  uniTouchSupported: () => commandInput.uniTouchSupported(),
  uniTouch: (phase, selector, where) =>
    commandInput.uniTouch(phase, selector, where),
};
let isHeld = false;
const pointer = {
  async down(element: Element) {
    await mouse.uniPointerDown(`#${element.id}`, 'left');
    isHeld = true;
  },
  move: (element: Element) => mouse.uniPointerMove(`#${element.id}`, 'center'),
  async up() {
    await mouse.uniPointerUp('left');
    isHeld = false;
  },
  async click(element: Element) {
    await pointer.down(element);
    await pointer.up();
  },
};

afterEach(async () => {
  if (isHeld) await pointer.up();
  document.body.replaceChildren();
});

describe('createPress touch-action', () => {
  it('sets touch-action on the part while started', () => {
    const element = root();
    const instance = createInstance(pressable);
    instance.attach('root', element);
    instance.start();
    expect(element.style.touchAction).toBe('pan-x pan-y pinch-zoom');
    instance.stop();
    expect(element.getAttribute('style')).toBe('');
  });

  it('sets it on a part that arrives after start', () => {
    const element = root();
    const instance = createInstance(pressable);
    instance.start();
    instance.attach('root', element);
    expect(element.style.touchAction).toBe('pan-x pan-y pinch-zoom');
  });

  it('leaves an inline value the consumer set', () => {
    const element = root('touch-action: none');
    const instance = createInstance(pressable);
    instance.attach('root', element);
    instance.start();
    expect(element.style.touchAction).toBe('none');
    instance.stop();
    expect(element.style.touchAction).toBe('none');
  });
});

describe('createPress nesting', () => {
  /**
   * Starts a pressable on `element`. With `host`, listeners are delegated in
   * the capture phase as in the element adapter; without, they sit on the
   * element in the bubble phase, as React's do.
   */
  function mountPressable(element: HTMLElement, host?: HTMLElement) {
    const presses: string[] = [];
    const instance = createInstance(emitting, {
      props: {
        onPress: (detail: PressEvent) => presses.push(detail.pointerType),
      },
    });
    if (host) {
      const binder = createHostBinder(instance, host);
      binder.attach('root', element);
      instance.start();
      binder.start();
    } else {
      instance.attach('root', element);
      instance.start();
      const on = () => instance.connect().root.on as Handlers;
      for (const type of Object.keys(on())) {
        element.addEventListener(type, (event) => on()[type]!(event));
      }
    }
    return presses;
  }

  function render() {
    const outerHost = document.createElement('div');
    outerHost.innerHTML = `
      <div id="outer" tabindex="0">Card
        <div id="inner-host"><button id="inner">Inner</button></div>
      </div>`;
    document.body.append(outerHost);
    return {
      outerHost,
      innerHost: outerHost.querySelector<HTMLElement>('#inner-host')!,
      outer: outerHost.querySelector<HTMLElement>('#outer')!,
      inner: outerHost.querySelector<HTMLElement>('#inner')!,
    };
  }

  it('lets only the innermost pressable handle, outer seeing events first', async () => {
    const { outerHost, innerHost, outer, inner } = render();
    const outerPresses = mountPressable(outer, outerHost);
    const innerPresses = mountPressable(inner, innerHost);

    await userEvent.click(inner);
    inner.click();
    inner.focus();
    await userEvent.keyboard('{Enter}');
    expect(innerPresses).toEqual(['mouse', 'virtual', 'keyboard']);
    expect(outerPresses).toEqual([]);

    await userEvent.click(outer, { position: { x: 4, y: 4 } });
    expect(outerPresses).toEqual(['mouse']);
  });

  it('lets only the innermost pressable handle, inner seeing events first', async () => {
    const { outer, inner } = render();
    const outerPresses = mountPressable(outer);
    const innerPresses = mountPressable(inner);

    await userEvent.click(inner);
    inner.click();
    expect(innerPresses).toEqual(['mouse', 'virtual']);
    expect(outerPresses).toEqual([]);
  });
});

/** Logs every press callback. */
const logging = defineBehavior({
  name: 'logging',
  parts: ['root'],
  props: {},
  setup(ctx) {
    const log: string[] = [];
    const press = createPress(ctx, {
      part: 'root',
      isDisabled: () => false,
      onPressStart: (event) => log.push(`start ${event.pointerType}`),
      onPressEnd: () => log.push('end'),
      onPress: (event) => log.push(`press ${event.pointerType}`),
    });
    return { ...press, log };
  },
  expose: ({ api }) => ({ isPressed: api.isPressed() }),
  connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
});

/**
 * Starts `logging` on `element`: listeners on the element, as React's are,
 * or delegated from the root `host` is in, as the element adapter's.
 */
function mountLogging(element: HTMLElement, host?: HTMLElement) {
  const instance = createInstance(logging);
  if (host) {
    const binder = createHostBinder(instance, host);
    binder.attach('root', element);
    instance.start();
    binder.start();
  } else {
    instance.attach('root', element);
    instance.start();
    const on = instance.connect().root.on as Handlers;
    for (const type of Object.keys(on)) {
      element.addEventListener(type, (event) => on[type]!(event));
    }
  }
  return { instance, log: instance.api.log };
}

describe('createPress with a native control inside', () => {
  function render() {
    const host = document.createElement('div');
    host.innerHTML = `
      <div id="card" role="button" tabindex="0">Card
        <a id="link" href="#pressed-link">Details</a>
        <input id="check" type="checkbox">
        <input id="field" type="text">
      </div>`;
    document.body.append(host);
    const part = (id: string) =>
      host.querySelector<HTMLInputElement>(`#${id}`)!;
    return {
      host,
      card: part('card'),
      link: part('link'),
      check: part('check'),
      field: part('field'),
    };
  }

  /**
   * Records whether each key and click was prevented once every listener
   * of the part ran, and keeps the link from navigating.
   */
  function watchDefaults() {
    const seen: string[] = [];
    const record = (event: Event) => {
      const { id } = event.target as Element;
      const name = event instanceof KeyboardEvent ? event.key : event.type;
      seen.push(`${event.type} ${name} ${id} ${event.defaultPrevented}`);
      if (event.type === 'click' && id === 'link') event.preventDefault();
    };
    for (const type of ['keydown', 'keyup', 'click']) {
      window.addEventListener(type, record);
    }
    return {
      seen,
      stop() {
        for (const type of ['keydown', 'keyup', 'click']) {
          window.removeEventListener(type, record);
        }
      },
    };
  }

  for (const adapter of ['React', 'the element adapter'] as const) {
    it(`leaves Enter on a link and Space on a checkbox to them, in ${adapter}`, async () => {
      const { host, card, link, check } = render();
      const { log } = mountLogging(
        card,
        adapter === 'React' ? undefined : host,
      );
      const defaults = watchDefaults();
      try {
        link.focus();
        await input.uniKeyDown('Enter');
        await input.uniKeyUp('Enter');
        check.focus();
        await input.uniKeyDown(' ');
        await input.uniKeyUp(' ');
        expect(check.checked).toBe(true);
        expect(log).toEqual([]);
        expect(defaults.seen.filter((line) => /link|check/.test(line))).toEqual(
          [
            'keydown Enter link false',
            // Enter's default follows the link, with a click of its own.
            'click click link false',
            'keyup Enter link false',
            'keydown   check false',
            'keyup   check false',
            'click click check false',
          ],
        );

        // The part itself still presses.
        card.focus();
        await input.uniKeyDown('Enter');
        await input.uniKeyUp('Enter');
        expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
      } finally {
        defaults.stop();
      }
    });
  }

  it('leaves the keys to a control inside a disabled part too', async () => {
    const { card, link } = render();
    const instance = createInstance(pressable, { props: { isDisabled: true } });
    instance.attach('root', card);
    instance.start();
    const on = instance.connect().root.on as Handlers;
    for (const type of Object.keys(on)) {
      card.addEventListener(type, (event) => on[type]!(event));
    }
    const defaults = watchDefaults();
    try {
      link.focus();
      await input.uniKeyDown('Enter');
      await input.uniKeyUp('Enter');
      expect(defaults.seen).toEqual([
        'keydown Enter link false',
        'click click link false',
        'keyup Enter link false',
      ]);
    } finally {
      defaults.stop();
      instance.stop();
    }
  });

  it('lets a text field inside type a space', async () => {
    const { card, field } = render();
    const { log } = mountLogging(card);
    field.focus();
    await userEvent.keyboard('a b');
    expect(field.value).toBe('a b');
    expect(log).toEqual([]);
  });

  it('still presses for a pointer press on the control', async () => {
    const { card, check } = render();
    const { log } = mountLogging(card);
    await pointer.click(check);
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
  });
});

describe('createPress in a shadow root', () => {
  it('presses from a pointer and from a key, which the document hears from the host', async () => {
    const shadow = root().attachShadow({ mode: 'open' });
    shadow.innerHTML = '<button id="shadowed" type="button">Go</button>';
    const element = shadow.querySelector('button')!;
    const { log } = mountLogging(element);

    await pointer.click(element);
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);

    log.length = 0;
    element.focus();
    await input.uniKeyDown('Enter');
    await input.uniKeyUp('Enter');
    expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
  });
});

describe('createPress on a link with a role that presses', () => {
  let count = 0;
  /** `<a href role="button">`, to a fragment of its own. */
  function render(role = 'button') {
    const host = root();
    const hash = `#opened-${++count}`;
    host.innerHTML = `<a id="link" href="${hash}" role="${role}">Open</a>`;
    const link = host.querySelector<HTMLAnchorElement>('#link')!;
    const clicks: MouseEvent[] = [];
    link.addEventListener('click', (event) => clicks.push(event));
    return { host, link, hash, clicks };
  }

  /** Whether each keydown's default was prevented, once every listener ran. */
  function keydownsPrevented() {
    const seen: boolean[] = [];
    const record = (event: KeyboardEvent) => seen.push(event.defaultPrevented);
    window.addEventListener('keydown', record);
    cleanups.push(() => window.removeEventListener('keydown', record));
    return () => seen;
  }
  const cleanups: (() => void)[] = [];

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
    history.replaceState(null, '', location.pathname + location.search);
  });

  for (const adapter of ['React', 'the element adapter'] as const) {
    it(`leaves Enter to the browser, which follows it, in ${adapter}`, async () => {
      const { host, link, hash, clicks } = render();
      const { log } = mountLogging(
        link,
        adapter === 'React' ? undefined : host,
      );
      const prevented = keydownsPrevented();
      link.focus();
      await input.uniKeyDown('Enter');
      await input.uniKeyUp('Enter');
      expect(prevented()).toEqual([false]);
      expect(location.hash).toBe(hash);
      expect(clicks).toHaveLength(1);
      expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
    });

    it(`opens it on Space, through its own click, in ${adapter}`, async () => {
      const { host, link, hash, clicks } = render();
      const { log } = mountLogging(
        link,
        adapter === 'React' ? undefined : host,
      );
      const prevented = keydownsPrevented();
      link.focus();
      await input.uniKeyDown(' ');
      const hashWhileHeld = location.hash;
      await input.uniKeyUp(' ');
      // Space doesn't scroll the page, and opens nothing until released.
      expect(prevented()).toEqual([true]);
      expect(hashWhileHeld).toBe('');
      expect(location.hash).toBe(hash);
      expect(clicks).toHaveLength(1);
      expect(clicks[0]!.detail).toBe(1);
      expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
    });
  }

  it('opens a menu item link on Space too', async () => {
    const { link, hash } = render('menuitem');
    const { log } = mountLogging(link);
    link.focus();
    await input.uniKeyDown(' ');
    await input.uniKeyUp(' ');
    expect(location.hash).toBe(hash);
    expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
  });

  it('opens it with the modifiers held, and not when a listener prevents its click', async () => {
    const { link, clicks } = render();
    mountLogging(link);
    // A modifier would open a new tab; the listener keeps it here.
    link.addEventListener('click', (event) => event.preventDefault());
    link.focus();
    await input.uniKeyDown('Shift');
    await input.uniKeyDown(' ');
    await input.uniKeyUp(' ');
    await input.uniKeyUp('Shift');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.shiftKey).toBe(true);
    expect(location.hash).toBe('');
  });

  it('opens nothing on Space for a plain link, which Space doesn’t press', async () => {
    const host = root();
    host.innerHTML = '<a id="plain" href="#plain-link">Open</a>';
    const link = host.querySelector<HTMLElement>('#plain')!;
    const { log } = mountLogging(link);
    link.focus();
    await input.uniKeyDown(' ');
    await input.uniKeyUp(' ');
    expect(location.hash).toBe('');
    expect(log).toEqual([]);
  });
});

describe('createPress focus on touch', () => {
  /** A focused text field, and a pressable part beside it. */
  function render() {
    const host = root();
    host.innerHTML = `
      <input id="field" type="text" aria-label="Name">
      <div id="part" role="button" tabindex="0">Go</div>`;
    const field = host.querySelector<HTMLElement>('#field')!;
    const part = host.querySelector<HTMLElement>('#part')!;
    field.focus();
    return { field, part, ...mountLogging(part) };
  }

  it('focuses the part as a touch is released over it, not as it goes down', async () => {
    if (!(await input.uniTouchSupported())) return;
    const { field, part, log } = render();
    await input.uniTouch('touchStart', '#part', 'center');
    expect(log).toEqual(['start touch']);
    expect(document.activeElement).toBe(field);
    await input.uniTouch('touchEnd');
    expect(document.activeElement).toBe(part);
    await expect.poll(() => log).toEqual(['start touch', 'end', 'press touch']);
  });

  it('leaves focus alone for a touch that turns into a scroll', async () => {
    if (!(await input.uniTouchSupported())) return;
    const { field, log } = render();
    await input.uniTouch('touchStart', '#part', 'center');
    await input.uniTouch('touchMove', '#part', 'outside');
    await input.uniTouch('touchEnd');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.activeElement).toBe(field);
    expect(log).not.toContain('press touch');
  });

  it('still focuses as a mouse goes down', async () => {
    const { part, log } = render();
    await pointer.down(part);
    expect(document.activeElement).toBe(part);
    await pointer.up();
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
  });
});

describe('createPress and a click that never reaches the part', () => {
  it('ends without press, and clicks no second time, when a child stops the click', async () => {
    const wrapper = root();
    wrapper.innerHTML =
      '<button type="button"><span id="stopper">Go</span></button>';
    const element = wrapper.querySelector('button')!;
    const stopper = wrapper.querySelector('span')!;
    stopper.addEventListener('click', (event) => event.stopPropagation());
    const clicks: EventTarget[] = [];
    wrapper.addEventListener('click', (event) => clicks.push(event.target!), {
      capture: true,
    });
    const { instance, log } = mountLogging(element);

    await pointer.click(stopper);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(log).toEqual(['start mouse', 'end']);
    expect(clicks).toEqual([stopper]);
    expect(instance.getState().isPressed).toBe(false);
  });

  it('is not left pressed when an ancestor stops the click before the element adapter hears it', async () => {
    // The element adapter delegates from the document, past the ancestor.
    const wrapper = root();
    wrapper.addEventListener('click', (event) => event.stopPropagation());
    const host = document.createElement('div');
    host.innerHTML = '<button id="delegated" type="button">Go</button>';
    wrapper.append(host);
    const element = host.querySelector('button')!;
    const { instance, log } = mountLogging(element, host);

    await pointer.click(element);
    await expect.poll(() => instance.getState().isPressed).toBe(false);
    expect(log).toEqual(['start mouse', 'end']);

    element.focus();
    await input.uniKeyDown('Enter');
    await input.uniKeyUp('Enter');
    expect(log).toEqual([
      'start mouse',
      'end',
      'start keyboard',
      'end',
      'press keyboard',
    ]);
  });
});

// As when a press loads UniAria, which starts before the release.
describe('createPress that starts during a press', () => {
  function render() {
    const host = root();
    host.innerHTML = `
      <button id="late" type="button">Go</button>
      <a id="late-link" href="#nowhere" role="button">Read</a>
      <div id="late-card" role="button" tabindex="0">
        <button id="late-inner" type="button">Inner</button>
      </div>`;
    const element = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
    return { part: element('late'), element };
  }

  /** Long enough for a click the release causes to arrive. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  afterEach(() => {
    history.replaceState(null, '', location.pathname + location.search);
  });

  it('presses once on the release of a mouse, focusing the part, and as usual after', async () => {
    const { part } = render();
    await pointer.down(part);
    const { log, instance } = mountLogging(part);
    await pointer.up();
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
    await settle();
    expect(log).toHaveLength(3);
    expect(document.activeElement).toBe(part);
    expect(instance.api.isPressed()).toBe(false);

    log.length = 0;
    await pointer.click(part);
    await settle();
    expect(log).toEqual(['start mouse', 'end', 'press mouse']);
  });

  it('presses once on the release of a touch', async () => {
    if (!(await input.uniTouchSupported())) return;
    const { part } = render();
    await input.uniTouch('touchStart', '#late', 'center');
    const { log } = mountLogging(part);
    await input.uniTouch('touchEnd');
    await expect.poll(() => log).toEqual(['start touch', 'end', 'press touch']);
    await settle();
    expect(log).toHaveLength(3);
    expect(document.activeElement).toBe(part);
  });

  it('presses once from the release of Space', async () => {
    const { part } = render();
    part.focus();
    await input.uniKeyDown('Space');
    const { log } = mountLogging(part);
    await input.uniKeyUp('Space');
    await expect
      .poll(() => log.filter((x) => x.startsWith('press')))
      .toHaveLength(1);
  });

  it('does not press for a release elsewhere, or a click a script makes up', async () => {
    const { part, element } = render();
    await pointer.down(part);
    const { log } = mountLogging(part);
    await pointer.move(element('late-link'));
    await pointer.up();
    part.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
    expect(log).toEqual([]);
  });

  // Firefox gives the click Enter causes a `detail` of 1, as a pointer's.
  it('takes no key’s click for a pointer’s', async () => {
    const { element } = render();
    const link = mountLogging(element('late-link'));
    element('late-link').focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(link.log).toEqual(['start keyboard', 'end', 'press keyboard']);

    const card = mountLogging(element('late-card'));
    element('late-inner').focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(card.log).toEqual([]);
  });

  it('presses an item too', async () => {
    const host = root();
    host.innerHTML =
      '<div id="late-row"><span id="late-label">Row</span></div>';
    const element = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
    const mount = () => {
      const instance = createInstance(nestedItems);
      const binder = createHostBinder(instance, host);
      binder.attachItem('row', 'a', element('late-row'));
      instance.start();
      binder.start();
      return instance.api.log;
    };
    await pointer.down(element('late-label'));
    const log = mount();
    await pointer.up();
    await expect
      .poll(() => log)
      .toEqual(['start row a mouse', 'press row a mouse']);
    expect(document.activeElement).toBe(element('late-row'));
  });

  it('presses no item for Enter on a link inside it', async () => {
    const host = root();
    host.innerHTML =
      '<div id="late-row"><a id="late-action" href="#nowhere">Open</a></div>';
    const instance = createInstance(nestedItems);
    const binder = createHostBinder(instance, host);
    binder.attachItem(
      'row',
      'a',
      host.querySelector<HTMLElement>('#late-row')!,
    );
    instance.start();
    binder.start();
    // A click a key makes is a screen reader's to an item in Chromium and
    // WebKit; Firefox's says it is a key's.
    host.querySelector<HTMLElement>('#late-action')!.focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(instance.api.log).not.toContain('press row a mouse');
  });
});

describe('createPress on a part its own press disables', () => {
  /** Disabled by its press, as a Button whose press goes pending is. */
  const selfDisabling = defineBehavior({
    name: 'self-disabling',
    parts: ['root'],
    props: {},
    events: { press: event<PressEvent>() },
    setup(ctx) {
      const isDisabled = ctx.state(false);
      return createPress(ctx, {
        part: 'root',
        isDisabled: isDisabled.get,
        onPress: (detail) => {
          isDisabled.set(true);
          ctx.emit('press', detail);
        },
      });
    },
    expose: () => ({}),
    connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
  });

  function mount(element: HTMLElement, host?: HTMLElement) {
    const onPress = vi.fn();
    const instance = createInstance(selfDisabling, { props: { onPress } });
    if (host) {
      const binder = createHostBinder(instance, host);
      binder.attach('root', element);
      instance.start();
      binder.start();
    } else {
      instance.attach('root', element);
      instance.start();
      const on = instance.connect().root.on as Handlers;
      for (const type of Object.keys(on)) {
        element.addEventListener(type, (event) => on[type]!(event));
      }
    }
    return onPress;
  }

  afterEach(() => {
    history.replaceState(null, '', location.pathname + location.search);
  });

  for (const adapter of ['React', 'the element adapter'] as const) {
    it(`keeps the click of the Space press that disabled it, so a submit button submits once, in ${adapter}`, async () => {
      const host = root();
      host.innerHTML =
        '<form><button id="submitting" type="submit">Save</button></form>';
      const form = host.querySelector('form')!;
      const button = host.querySelector<HTMLElement>('#submitting')!;
      let submits = 0;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        submits++;
      });
      const onPress = mount(button, adapter === 'React' ? undefined : host);

      button.focus();
      await input.uniKeyDown(' ');
      await input.uniKeyUp(' ');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(submits).toBe(1);

      // Disabled now: neither key submits again.
      await input.uniKeyDown(' ');
      await input.uniKeyUp(' ');
      await input.uniKeyDown('Enter');
      await input.uniKeyUp('Enter');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(submits).toBe(1);
    });

    it(`opens a link on the Space press that disabled it, in ${adapter}`, async () => {
      const host = root();
      host.innerHTML =
        '<a id="disabling-link" href="#disabled-by-press" role="button">Open</a>';
      const link = host.querySelector<HTMLElement>('#disabling-link')!;
      const onPress = mount(link, adapter === 'React' ? undefined : host);

      link.focus();
      await input.uniKeyDown(' ');
      await input.uniKeyUp(' ');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(location.hash).toBe('#disabled-by-press');
    });
  }
});

describe('createPress with a chord', () => {
  it('presses when the left button comes up while the right one is held', async () => {
    const wrapper = root();
    wrapper.innerHTML = '<button id="chorded" type="button">Go</button>';
    const element = wrapper.querySelector('button')!;
    element.addEventListener('contextmenu', (event) => event.preventDefault());
    const { instance, log } = mountLogging(element);

    await mouse.uniPointerDown('#chorded', 'left');
    try {
      await mouse.uniPointerDown('#chorded', 'right');
      await mouse.uniPointerUp('left');
    } finally {
      await mouse.uniPointerUp('right');
    }
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
    expect(instance.getState().isPressed).toBe(false);
  });
});

describe('createPress on macOS', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup() {
    const element = root();
    element.tabIndex = 0;
    const presses: string[] = [];
    const instance = createInstance(emitting, {
      props: { onPress: (detail: PressEvent) => presses.push(detail.key!) },
    });
    instance.attach('root', element);
    instance.start();
    const on = instance.connect().root.on as Handlers;
    element.addEventListener('keydown', (event) => on.keydown!(event));
    element.focus();
    return { element, presses };
  }

  const key = (target: EventTarget, type: string, init: KeyboardEventInit) =>
    target.dispatchEvent(
      new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }),
    );

  it('finishes a press when Meta is released, since the keyup never comes', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { element, presses } = setup();
    key(element, 'keydown', { key: 'Meta', metaKey: true });
    key(element, 'keydown', { key: 'Enter', metaKey: true });
    key(element, 'keyup', { key: 'Meta' });
    expect(presses).toEqual(['Enter']);
  });

  it('leaves Control+Enter to open the context menu on a Mac', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { element } = setup();
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const elsewhere = new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    key(element, 'keyup', { key: 'Enter' });
    element.dispatchEvent(elsewhere);
    expect(elsewhere.defaultPrevented).toBe(true);
  });

  it('waits for the real keyup elsewhere', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const { element, presses } = setup();
    key(element, 'keydown', { key: 'Enter', metaKey: true });
    key(element, 'keyup', { key: 'Meta' });
    expect(presses).toEqual([]);
    key(element, 'keyup', { key: 'Enter' });
    expect(presses).toEqual(['Enter']);
  });
});

describe('createPress and :focus-visible', () => {
  function render() {
    const host = root();
    host.innerHTML = `
      <div id="before" tabindex="0">Before</div>
      <div id="part" role="button" tabindex="0">Go</div>`;
    const before = host.querySelector<HTMLElement>('#before')!;
    const part = host.querySelector<HTMLElement>('#part')!;
    // Nothing has focus, as on a page just opened: browsers show the focus
    // a script moves then.
    expect(document.activeElement).toBe(document.body);
    return { before, part, ...mountLogging(part) };
  }

  it('leaves it off when a mouse press focuses the part', async () => {
    const { part, log } = render();
    await pointer.down(part);
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(false);
    await pointer.up();
    await expect.poll(() => log).toContain('press mouse');
    expect(part.matches(':focus-visible')).toBe(false);
  });

  it('leaves it off when a touch focuses the part', async () => {
    if (!(await input.uniTouchSupported())) return;
    const { part, log } = render();
    await input.uniTouch('touchStart', '#part', 'center');
    await input.uniTouch('touchEnd');
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(false);
    await expect.poll(() => log).toContain('press touch');
  });

  it('leaves it off when focus comes from an element that shows it', async () => {
    const { before, part } = render();
    await userEvent.tab();
    expect(document.activeElement).toBe(before);
    expect(before.matches(':focus-visible')).toBe(true);
    await pointer.click(part);
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(false);
  });

  it('leaves it to the browser when focus comes from an element that does not', async () => {
    const { before, part } = render();
    await pointer.click(before);
    expect(document.activeElement).toBe(before);
    const focus = vi.spyOn(part, 'focus');
    await pointer.click(part);
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(false);
    // Turned off by hand, Chromium would keep it off for the keys after.
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it('leaves it off when focus comes from a shadow root that shows it', async () => {
    const { before, part } = render();
    before.removeAttribute('tabindex');
    before.attachShadow({ mode: 'open' }).innerHTML =
      '<div tabindex="0">Inside</div>';
    await userEvent.tab();
    expect(before.shadowRoot!.activeElement).not.toBeNull();
    await pointer.click(part);
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(false);
  });

  it('keeps it for focus from the keyboard, after a press too', async () => {
    const { part } = render();
    await pointer.click(part);
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    expect(document.activeElement).toBe(part);
    expect(part.matches(':focus-visible')).toBe(true);
  });
});

describe('createPress long press events', () => {
  const DELAY = 300;

  function mount(
    options: Partial<PressOptions> = {},
    html = '<div id="target" tabindex="0">Hold</div>',
  ) {
    const log: string[] = [];
    const definition = defineBehavior({
      name: 'long-press-events',
      parts: ['root'],
      props: {},
      setup(ctx) {
        return createPress(ctx, {
          part: 'root',
          isDisabled: () => false,
          longPressDelay: DELAY,
          onPressStart: (event) => log.push(`start ${event.pointerType}`),
          onPressEnd: () => log.push('end'),
          onPress: (event) => log.push(`press ${event.pointerType}`),
          onLongPress: (event) => log.push(event.type),
          onLongPressStart: (event) =>
            log.push(`${event.type} ${event.pointerType}`),
          onLongPressEnd: (event) => log.push(event.type),
          ...options,
        });
      },
      expose: ({ api }) => ({ isPressed: api.isPressed() }),
      connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
    });
    const host = root();
    host.innerHTML = html;
    const element = host.firstElementChild as HTMLElement;
    const instance = createInstance(definition, {});
    instance.attach('root', element);
    instance.start();
    const on = instance.connect().root.on as Handlers;
    for (const type of Object.keys(on)) {
      element.addEventListener(type, (event) => on[type]!(event));
    }
    return { element, instance, log };
  }

  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  /** Counts the target's clicks, and keeps a link from navigating. */
  function countClicks(element: HTMLElement) {
    const clicks: Event[] = [];
    element.addEventListener('click', (event) => {
      clicks.push(event);
      event.preventDefault();
    });
    return clicks;
  }

  const keys = { pointerTypes: ['mouse', 'keyboard'] } as const;

  it('brackets the wait for a long press that fires', async () => {
    const { element, log } = mount();
    await pointer.down(element);
    await expect.poll(() => log).toContain('longpress');
    await pointer.up();
    await wait(50);
    expect(log).toEqual([
      'start mouse',
      'longpressstart mouse',
      'longpressend',
      'end',
      'longpress',
    ]);
  });

  it('brackets the wait for a press released sooner', async () => {
    const { element, log } = mount();
    await pointer.click(element);
    await expect.poll(() => log.at(-1)).toBe('press mouse');
    expect(log).toEqual([
      'start mouse',
      'longpressstart mouse',
      'longpressend',
      'end',
      'press mouse',
    ]);
  });

  it('long presses only with the pointers asked for', async () => {
    const { element, log } = mount({ longPressPointerTypes: ['touch'] });
    await pointer.down(element);
    await wait(DELAY + 100);
    await pointer.up();
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
  });

  it('focuses the target when it fires, even when a press leaves focus', async () => {
    const { element, log } = mount({ shouldPreventFocusOnPress: () => true });
    await pointer.down(element);
    expect(document.activeElement).not.toBe(element);
    await expect.poll(() => log).toContain('longpress');
    expect(document.activeElement).toBe(element);
    expect(element.matches(':focus-visible')).toBe(false);
    await pointer.up();
  });

  it('long presses from a held key when keys are asked for', async () => {
    const { element, log } = mount({
      longPressPointerTypes: keys.pointerTypes,
    });
    element.focus();
    await input.uniKeyDown('Enter');
    await expect.poll(() => log).toContain('longpress');
    await input.uniKeyUp('Enter');
    await wait(50);
    expect(log).toEqual([
      'start keyboard',
      'longpressstart keyboard',
      'longpressend',
      'end',
      'longpress',
    ]);
  });

  it('takes focus from a part inside with :focus-visible for a held key', async () => {
    const { element, log } = mount(
      { longPressPointerTypes: keys.pointerTypes },
      '<div tabindex="0">Hold <span tabindex="0">here</span></div>',
    );
    // By Tab, as a keyboard user gets there: after a mouse press, Firefox
    // shows focus a script moves only once a key has moved focus.
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(element.querySelector('span'));
    await input.uniKeyDown('Enter');
    await expect.poll(() => log).toContain('longpress');
    await input.uniKeyUp('Enter');
    expect(document.activeElement).toBe(element);
    expect(element.matches(':focus-visible')).toBe(true);
  });

  it("swallows the held key's repeats and keyup, then presses again", async () => {
    const { element, log } = mount(
      { longPressPointerTypes: keys.pointerTypes },
      '<button id="target" type="button">Hold</button>',
    );
    const clicks = countClicks(element);
    element.focus();
    // Enter clicks a button on each repeat, Space on its keyup.
    for (const key of ['Enter', 'Space']) {
      log.length = 0;
      await input.uniKeyDown(key);
      await expect.poll(() => log).toContain('longpress');
      await input.uniKeyDown(key);
      await input.uniKeyDown(key);
      await input.uniKeyUp(key);
      await wait(50);
      expect(log).toEqual([
        'start keyboard',
        'longpressstart keyboard',
        'longpressend',
        'end',
        'longpress',
      ]);
      expect(clicks).toEqual([]);
    }
    log.length = 0;
    // One command, so no round trip through this page sits between the key's
    // down and up: on a loaded runner one can last as long as a hold (#443).
    await userEvent.keyboard('[Space]');
    await expect.poll(() => log.at(-1)).toBe('press keyboard');
  });

  it("gives a key's hold up when focus leaves", async () => {
    const { element, log } = mount({
      longPressPointerTypes: keys.pointerTypes,
    });
    const other = document.createElement('button');
    element.after(other);
    element.focus();
    await input.uniKeyDown('Enter');
    other.focus();
    await wait(DELAY + 100);
    await input.uniKeyUp('Enter');
    expect(log).toEqual([
      'start keyboard',
      'longpressstart keyboard',
      'longpressend',
      'end',
    ]);
  });

  it('never holds from a key on a link or a submit button', async () => {
    for (const html of [
      '<a id="target" href="#held">Hold</a>',
      '<button id="target">Hold</button>',
    ]) {
      document.body.replaceChildren();
      const { element, log } = mount(
        { longPressPointerTypes: keys.pointerTypes },
        html,
      );
      countClicks(element);
      element.focus();
      await input.uniKeyDown('Enter');
      await wait(DELAY + 100);
      await input.uniKeyUp('Enter');
      await expect.poll(() => log.at(-1)).toBe('press keyboard');
      expect(log).not.toContain('longpressstart keyboard');
    }
  });

  it('reports the hold, then the long press until the release', async () => {
    const { element, instance, log } = mount({
      longPressPointerTypes: keys.pointerTypes,
    });
    const api = instance.api as unknown as {
      isHolding(): boolean;
      isHeld(): boolean;
    };
    const state = () => [api.isHolding(), api.isHeld()];
    expect(state()).toEqual([false, false]);
    await pointer.down(element);
    expect(state()).toEqual([true, false]);
    await expect.poll(state).toEqual([false, true]);
    await pointer.up();
    expect(state()).toEqual([false, false]);

    element.focus();
    await input.uniKeyDown('Enter');
    expect(state()).toEqual([true, false]);
    await expect.poll(state).toEqual([false, true]);
    await input.uniKeyUp('Enter');
    expect(state()).toEqual([false, false]);

    // Released sooner: holding until the release, then neither. Down and
    // up in one command, as the other presses released sooner are: two
    // round trips can take longer than the delay on a busy runner, and
    // the press then ends as a long press. The state at the release is
    // read before the press handles it, from the window's capture phase.
    log.length = 0;
    const atRelease: boolean[][] = [];
    const readAtRelease = () => atRelease.push(state());
    window.addEventListener('keyup', readAtRelease, true);
    try {
      await userEvent.keyboard('{Enter}');
    } finally {
      window.removeEventListener('keyup', readAtRelease, true);
    }
    expect(atRelease).toEqual([[true, false]]);
    expect(state()).toEqual([false, false]);
    expect(log.at(-1)).toBe('press keyboard');
  });

  it('reports nothing when the instance stops mid-wait', async () => {
    const { element, instance, log } = mount();
    await pointer.down(element);
    instance.stop();
    await wait(DELAY + 100);
    await pointer.up();
    expect(log).toEqual(['start mouse', 'longpressstart mouse']);
  });
});

describe('createPress long press', () => {
  const DELAY = 300;

  /** Logs every press callback, with a long press after `delay`. */
  const longPressingAfter = (delay: number) =>
    defineBehavior({
      name: 'long-pressing',
      parts: ['root'],
      props: {},
      setup(ctx) {
        const log: string[] = [];
        const press = createPress(ctx, {
          part: 'root',
          isDisabled: () => false,
          longPressDelay: delay,
          onPressStart: (event) => log.push(`start ${event.pointerType}`),
          onPressEnd: () => log.push('end'),
          onPress: (event) => log.push(`press ${event.pointerType}`),
          onLongPress: (event) => log.push(`long ${event.type}`),
        });
        return { ...press, log };
      },
      expose: ({ api }) => ({ isPressed: api.isPressed() }),
      connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
    });
  const longPressing = longPressingAfter(DELAY);

  /** Listeners on the element, as React's are. */
  function mount(
    html = '<div id="target" tabindex="0">Hold</div>',
    definition = longPressing,
  ) {
    const host = root();
    host.innerHTML = html;
    const element = host.firstElementChild as HTMLElement;
    const instance = createInstance(definition, {});
    instance.attach('root', element);
    instance.start();
    const on = instance.connect().root.on as Handlers;
    for (const type of Object.keys(on)) {
      element.addEventListener(type, (event) => on[type]!(event));
    }
    return { element, instance, log: instance.api.log };
  }

  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

  it('ends a mouse press held past the delay without pressing', async () => {
    const { element, instance, log } = mount();
    await pointer.down(element);
    await expect.poll(() => log).toContain('long longpress');
    expect(instance.getState().isPressed).toBe(false);
    await pointer.up();
    await wait(50);
    expect(log).toEqual(['start mouse', 'end', 'long longpress']);
  });

  it('presses as usual when released sooner', async () => {
    const { element, log } = mount();
    await pointer.click(element);
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
    await wait(DELAY + 100);
    expect(log).toEqual(['start mouse', 'end', 'press mouse']);
  });

  it('prevents the click its release causes, and keeps the next one', async () => {
    const { element, log } = mount(
      '<a id="target" href="#long-pressed">Hold</a>',
    );
    const clicks: boolean[] = [];
    const onClick = (event: MouseEvent) => {
      clicks.push(event.defaultPrevented);
      // Never navigate the test page.
      event.preventDefault();
    };
    document.addEventListener('click', onClick);
    try {
      await pointer.down(element);
      await expect.poll(() => log).toContain('long longpress');
      await pointer.up();
      expect(clicks).toEqual([true]);
      await pointer.click(element);
      await expect.poll(() => log.at(-1)).toBe('press mouse');
      expect(clicks).toEqual([true, false]);
    } finally {
      document.removeEventListener('click', onClick);
    }
  });

  it('starts the wait again when the pointer comes back', async () => {
    // A long delay, so a slow browser command never outlasts it before the
    // pointer leaves.
    const delay = 1000;
    const { element, log } = mount(undefined, longPressingAfter(delay));
    await pointer.down(element);
    await mouse.uniPointerMove('#target', 'outside');
    expect(log).toEqual(['start mouse', 'end']);
    // Outside past the delay: no long press, and the wait is off.
    await wait(delay + 100);
    expect(log).toEqual(['start mouse', 'end']);
    await pointer.move(element);
    expect(log).toEqual(['start mouse', 'end', 'start mouse']);
    await expect
      .poll(() => log, { timeout: delay * 3 })
      .toContain('long longpress');
  });

  it('gives up the long press when the pointer drags away', async () => {
    const { element, log } = mount(
      '<div id="target" style="width: 200px; height: 80px">Hold</div>',
    );
    let pointerId = 0;
    element.addEventListener('pointerdown', (event) => {
      pointerId = event.pointerId;
    });
    await pointer.down(element);
    const box = element.getBoundingClientRect();
    // What a finger dragging under `touch-action: none` sends: moves, and
    // no pointercancel.
    document.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId,
        clientX: box.left + box.width / 2 + 30,
        clientY: box.top + box.height / 2,
      }),
    );
    await wait(DELAY + 100);
    expect(log).toEqual(['start mouse']);
    await pointer.up();
    await expect.poll(() => log).toEqual(['start mouse', 'end', 'press mouse']);
  });

  it('opens no context menu while a pen is held', () => {
    const { element } = mount();
    element.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerType: 'pen',
        pointerId: 7,
        button: 0,
        bubbles: true,
      }),
    );
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    element.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: 7, bubbles: true }),
    );
  });

  it('turns off the iOS callout, unless the part sets its own', () => {
    const { element } = mount();
    const callout = () =>
      element.style.getPropertyValue('-webkit-touch-callout');
    // Only WebKit knows the property; elsewhere it is ignored.
    if (!CSS.supports('-webkit-touch-callout', 'none')) {
      expect(callout()).toBe('');
      return;
    }
    expect(callout()).toBe('none');
    document.body.replaceChildren();
    const own = mount(
      '<div id="target" style="-webkit-touch-callout: default">Hold</div>',
    );
    expect(own.element.style.getPropertyValue('-webkit-touch-callout')).toBe(
      'default',
    );
  });

  it('never long presses from a key unless asked', async () => {
    const { element, log } = mount();
    element.focus();
    await input.uniKeyDown('Enter');
    await wait(DELAY + 100);
    await input.uniKeyUp('Enter');
    expect(log).toEqual(['start keyboard', 'end', 'press keyboard']);
  });

  it('opens no context menu while a touch is held, until just after', async () => {
    if (!(await input.uniTouchSupported())) return;
    const { log } = mount();
    const element = document.querySelector<HTMLElement>('#target')!;
    const menu = () => {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await input.uniTouch('touchStart', '#target', 'center');
    expect(menu()).toBe(true);
    await expect.poll(() => log).toContain('long longpress');
    expect(menu()).toBe(true);
    await input.uniTouch('touchEnd');
    await wait(200);
    expect(menu()).toBe(false);
    expect(log).toEqual(['start touch', 'end', 'long longpress']);
  });
});

/** Items pressed through one shared press, as a listbox's options are. */
const pressableItems = defineBehavior({
  name: 'pressable-items',
  parts: ['root'],
  itemParts: ['item'],
  props: { disabledKey: prop<string | undefined>(undefined) },
  setup(ctx) {
    const log: string[] = [];
    const press = createItemPress(ctx, {
      part: 'item',
      isDisabled: (key) => key === ctx.props.disabledKey(),
      onPressStart: (key, event) =>
        log.push(`start ${key} ${event.pointerType}`),
      onPressEnd: (key) => log.push(`end ${key}`),
      onPress: (key, event) =>
        log.push(
          `press ${key} ${event.pointerType}${event.shiftKey ? ' shift' : ''}`,
        ),
    });
    return { ...press, log };
  },
  expose: ({ api }) => ({ pressedKey: api.pressedKey() }),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: ({ api }, _part, key) => ({
    attrs: {
      tabindex: '-1',
      'data-pressed': api.pressedKey() === key ? '' : undefined,
    },
    on: api.handlers,
  }),
});

function items(disabledKey?: string, parent: ParentNode = document.body) {
  const host = document.createElement('div');
  host.innerHTML = ['a', 'b']
    .map(
      (key) =>
        `<div id="item-${key}" data-element="Item" data-key="${key}">Item ${key}</div>`,
    )
    .join('');
  parent.append(host);
  const instance = createInstance(pressableItems, {
    props: disabledKey ? { disabledKey } : {},
  });
  const binder = createHostBinder(instance, host);
  const item = (key: string) =>
    host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  binder.attachItem('item', 'a', item('a'));
  binder.attachItem('item', 'b', item('b'));
  instance.start();
  binder.start();
  return { instance, item };
}

describe('createItemPress', () => {
  it('presses the item a pointer goes down on, focusing it, and activates on release over it', async () => {
    const { instance, item } = items();
    await pointer.down(item('b'));
    expect(item('b').hasAttribute('data-pressed')).toBe(true);
    expect(document.activeElement).toBe(item('b'));
    expect(item('b').matches(':focus-visible')).toBe(false);
    await pointer.up();
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start b mouse',
        'end b',
        'press b mouse',
      ]),
    );
    expect(item('b').hasAttribute('data-pressed')).toBe(false);
  });

  it('ends without activating when released over another item', async () => {
    const { instance, item } = items();
    await pointer.down(item('a'));
    await pointer.move(item('b'));
    expect(item('a').hasAttribute('data-pressed')).toBe(false);
    expect(item('b').hasAttribute('data-pressed')).toBe(false);
    await pointer.move(item('a'));
    expect(item('a').hasAttribute('data-pressed')).toBe(true);
    await pointer.move(item('b'));
    await pointer.up();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(instance.api.log).toEqual([
      'start a mouse',
      'end a',
      'start a mouse',
      'end a',
    ]);
  });

  it('cancels the press when its item becomes disabled, and presses the others after', async () => {
    const { instance, item } = items();
    await pointer.down(item('b'));
    instance.setProps({ disabledKey: 'b' });
    instance.sync();
    expect(item('b').hasAttribute('data-pressed')).toBe(false);
    await pointer.up();
    await pointer.click(item('a'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start b mouse',
        'end b',
        'start a mouse',
        'end a',
        'press a mouse',
      ]),
    );
  });

  it('focuses an item as a touch is released over it, and not for a scroll', async () => {
    if (!(await input.uniTouchSupported())) return;
    const field = root();
    field.innerHTML = '<input id="field" type="text" aria-label="Name">';
    const text = field.querySelector('input')!;
    const { instance, item } = items();
    text.focus();
    await input.uniTouch('touchStart', '#item-b', 'center');
    expect(document.activeElement).toBe(text);
    await input.uniTouch('touchEnd');
    expect(document.activeElement).toBe(item('b'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start b touch',
        'end b',
        'press b touch',
      ]),
    );

    text.focus();
    instance.api.log.length = 0;
    await input.uniTouch('touchStart', '#item-a', 'center');
    await input.uniTouch('touchMove', '#item-a', 'outside');
    await input.uniTouch('touchEnd');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.activeElement).toBe(text);
    expect(instance.api.log).not.toContain('press a touch');
  });

  it('presses an item inside a shadow root', async () => {
    const shadow = document.createElement('div');
    document.body.append(shadow);
    const { instance, item } = items(
      undefined,
      shadow.attachShadow({ mode: 'open' }),
    );
    await pointer.click(item('b'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start b mouse',
        'end b',
        'press b mouse',
      ]),
    );
  });

  it('activates on a virtual click, and never for a disabled item', async () => {
    const { instance, item } = items('a');
    item('b').click();
    expect(instance.api.log).toEqual([
      'start b virtual',
      'end b',
      'press b virtual',
    ]);
    instance.api.log.length = 0;

    await pointer.click(item('a'));
    item('a').click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(instance.api.log).toEqual([]);
  });
});

/**
 * Rows pressed as items, each holding an action pressed as an item of its
 * own, as a tag holds its remove button. The action keeps focus where it
 * is.
 */
const nestedItems = defineBehavior({
  name: 'nested-items',
  parts: ['root'],
  itemParts: ['row', 'action'],
  props: {},
  setup(ctx) {
    const log: string[] = [];
    const pressOf = (part: string) =>
      createItemPress(ctx, {
        part,
        shouldPreventFocusOnPress: () => part === 'action',
        onPressStart: (key, event) =>
          log.push(`start ${part} ${key} ${event.pointerType}`),
        onPress: (key, event) =>
          log.push(`press ${part} ${key} ${event.pointerType}`),
      });
    return { row: pressOf('row'), action: pressOf('action'), log };
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: ({ api }, part) => ({
    attrs: { tabindex: part === 'row' ? '-1' : undefined },
    on: (part === 'row' ? api.row : api.action).handlers,
  }),
});

function nested() {
  const host = document.createElement('div');
  host.innerHTML = ['a', 'b']
    .map(
      (key) =>
        `<div id="row-${key}" data-element="Row" data-key="${key}">` +
        `<span id="label-${key}">Row ${key}</span> ` +
        `<button id="action-${key}" data-element="Action" data-key="${key}">Remove</button>` +
        '</div>',
    )
    .join('');
  document.body.append(host);
  const instance = createInstance(nestedItems);
  const binder = createHostBinder(instance, host);
  const element = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
  for (const key of ['a', 'b']) {
    binder.attachItem('row', key, element(`row-${key}`));
    binder.attachItem('action', key, element(`action-${key}`));
  }
  instance.start();
  binder.start();
  return { instance, binder, element };
}

describe('createItemPress nesting', () => {
  it('presses only the item part a pointer press lands in', async () => {
    const { instance, element } = nested();
    await pointer.click(element('action-b'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start action b mouse',
        'press action b mouse',
      ]),
    );
    expect(document.activeElement).toBe(document.body);

    instance.api.log.length = 0;
    await pointer.click(element('label-a'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start row a mouse',
        'press row a mouse',
      ]),
    );
    expect(document.activeElement).toBe(element('row-a'));
  });

  it('presses only the inner item on a virtual click', () => {
    const { instance, element } = nested();
    element('action-a').click();
    expect(instance.api.log).toEqual([
      'start action a virtual',
      'press action a virtual',
    ]);
  });

  it('presses the outer item again once the inner one detaches', async () => {
    const { instance, binder, element } = nested();
    binder.attachItem('action', 'a', null);
    await pointer.click(element('action-a'));
    await vi.waitFor(() =>
      expect(instance.api.log).toEqual([
        'start row a mouse',
        'press row a mouse',
      ]),
    );
  });
});

const ITEM_DELAY = 150;

/**
 * Buttons in a list with one tab stop, a typeahead and a long press: every
 * item interaction in one definition.
 */
const actions = defineBehavior({
  name: 'actions',
  parts: ['root'],
  itemParts: ['item'],
  props: {
    disabledKey: prop<string | undefined>(undefined),
    longPressPointerTypes:
      prop<PressOptions['longPressPointerTypes']>(undefined),
  },
  setup(ctx) {
    const { props } = ctx;
    const log: string[] = [];
    const isDisabled = (key: string) => key === props.disabledKey();
    const items = ['copy', 'cut', 'cut b'].map((key) => ({ key }));
    const collection = createListCollection(items, {
      getKey: ({ key }) => key,
      getTextValue: ({ key }) => key,
      isDisabled: ({ key }) => isDisabled(key),
    });
    const roving = createRovingFocus(ctx, {
      collection: () => collection,
      element: (key) => ctx.itemElement('item', key) as HTMLElement | null,
      allowsTypeahead: () => true,
    });
    const press = createItemPress(ctx, {
      part: 'item',
      isDisabled,
      longPressDelay: ITEM_DELAY,
      longPressPointerTypes: props.longPressPointerTypes(),
      onPressStart: (key) => log.push(`start ${key}`),
      onPressEnd: (key) => log.push(`end ${key}`),
      onPress: (key, { pointerType }) =>
        log.push(`press ${key} ${pointerType}`),
      onLongPressStart: (key) => log.push(`hold ${key}`),
      onLongPressEnd: (key) => log.push(`release ${key}`),
      onLongPress: (key, { pointerType }) =>
        log.push(`long ${key} ${pointerType}`),
    });
    /** How often each item's props were computed. */
    const writes: string[] = [];
    return { roving, press, log, writes };
  },
  expose: ({ api }) => ({ pressed: api.press.pressedKey() }),
  connect: () => ({ root: { attrs: {} } }),
  connectItem({ api }, _part, key) {
    api.writes.push(key);
    return mergePartProps(api.roving.itemProps(key), api.press.itemProps(key));
  },
});

function actionList(
  props: {
    disabledKey?: string;
    longPressPointerTypes?: PressOptions['longPressPointerTypes'];
  } = {},
) {
  const host = document.createElement('div');
  host.innerHTML = ['copy', 'cut', 'cut b']
    .map(
      (key) =>
        `<button type="button" id="${key.replace(' ', '-')}" data-element="Item" data-key="${key}">${key}</button>`,
    )
    .join('');
  document.body.append(host);
  const instance = createInstance(actions, { props });
  const binder = createHostBinder(instance, host);
  const item = (key: string) =>
    host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  for (const key of ['copy', 'cut', 'cut b']) {
    binder.attachItem('item', key, item(key));
  }
  instance.start();
  binder.start();
  const { log, writes } = instance.api;
  writes.length = 0;
  return { instance, item, log, writes };
}

describe('createItemPress from the keyboard', () => {
  it.each([
    ['Enter', 'Enter'],
    ['Space', ' '],
  ])('presses the focused item on %s, and marks only it', async (_, key) => {
    const { item, log, writes } = actionList();
    item('cut').focus();
    writes.length = 0;
    await input.uniKeyDown(key);
    await vi.waitFor(() => expect(log).toEqual(['start cut']));
    expect(item('cut').dataset.pressed).toBe('');
    expect(item('copy').dataset.pressed).toBeUndefined();
    await input.uniKeyUp(key);
    await vi.waitFor(() =>
      expect(log).toEqual(['start cut', 'end cut', 'press cut keyboard']),
    );
    expect(item('cut').dataset.pressed).toBeUndefined();
    expect(new Set(writes)).toEqual(new Set(['cut']));
  });

  it('types a Space into a search instead of pressing', async () => {
    const { item, log } = actionList();
    item('copy').focus();
    await userEvent.keyboard('cut');
    await vi.waitFor(() => expect(document.activeElement).toBe(item('cut')));
    await userEvent.keyboard(' b');
    await vi.waitFor(() => expect(document.activeElement).toBe(item('cut b')));
    expect(log).toEqual([]);
  });

  it('presses nothing from a disabled item', async () => {
    const { item, log } = actionList({ disabledKey: 'cut' });
    item('cut').focus();
    await userEvent.keyboard('{Enter} ');
    expect(log).toEqual([]);
  });
});

describe('createItemPress long press', () => {
  it('long presses an item instead of pressing it, marking the wait', async () => {
    const { item, log } = actionList();
    await pointer.down(item('cut'));
    await vi.waitFor(() => expect(item('cut').dataset.holding).toBe(''));
    expect(item('copy').dataset.holding).toBeUndefined();
    await vi.waitFor(() => expect(item('cut').dataset.held).toBe(''));
    expect(item('cut').dataset.holding).toBeUndefined();
    expect(item('cut').dataset.pressed).toBeUndefined();
    await pointer.up();
    await vi.waitFor(() => expect(item('cut').dataset.held).toBeUndefined());
    expect(log).toEqual([
      'start cut',
      'hold cut',
      'release cut',
      'end cut',
      'long cut mouse',
    ]);

    log.length = 0;
    await pointer.click(item('copy'));
    await vi.waitFor(() => expect(log.at(-1)).toBe('press copy mouse'));
  });

  it('long presses an item from a held key when asked', async () => {
    const { item, log } = actionList({ longPressPointerTypes: ['keyboard'] });
    item('cut').focus();
    await input.uniKeyDown('Enter');
    await vi.waitFor(() => expect(log).toContain('long cut keyboard'));
    expect(item('cut').dataset.held).toBe('');
    await input.uniKeyUp('Enter');
    await vi.waitFor(() => expect(item('cut').dataset.held).toBeUndefined());
    expect(log).not.toContain('press cut keyboard');
  });
});
