import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import { createBinder } from './binder';
import { changeOf } from './change';
import { createPanel } from './panel';
import { supportsHiddenUntilFound } from './support';

/** A disclosure's panel, opened by `toggle()` or a find in page match. */
const disclosurePanel = defineBehavior({
  name: 'disclosure-panel',
  parts: ['panel'],
  props: {
    isExpanded: bindable(false),
    isFindable: prop(true),
    shouldRefuseReveal: prop(false),
  },
  setup(ctx) {
    const { isExpanded } = ctx.props;
    const panel = createPanel(ctx, {
      part: 'panel',
      isOpen: isExpanded.get,
      isFindable: ctx.props.isFindable,
      onReveal: (event) => {
        if (!ctx.props.shouldRefuseReveal()) {
          isExpanded.set(true, changeOf('browser', event));
        }
      },
    });
    const toggle = () => isExpanded.set(!isExpanded.get());
    return { panel, toggle };
  },
  expose: ({ props, api }) => ({
    isExpanded: props.isExpanded.get(),
    isExiting: api.panel.isExiting(),
  }),
  connect: ({ api }) => ({ panel: api.panel.panelProps() }),
});

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  Reflect.deleteProperty(window, FALLBACKS);
  document.body.replaceChildren();
  document.head.querySelector('#panel-style')?.remove();
});

function render(props: Record<string, unknown> = {}, transition = '') {
  if (transition) {
    const style = document.createElement('style');
    style.id = 'panel-style';
    style.textContent = `#panel { height: var(--panel-height); overflow: hidden; transition: ${transition}; }`;
    document.head.append(style);
  }
  const instance = createInstance(disclosurePanel, { props: props as never });
  const binder = createBinder(instance);
  const panel = document.createElement('div');
  panel.id = 'panel';
  panel.innerHTML = '<p style="margin: 0; height: 60px">Ships in two days.</p>';
  document.body.append(panel);
  binder.attach('panel', panel);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const toggle = () => instance.batch(() => instance.api.toggle());
  const height = () => panel.style.getPropertyValue('--panel-height');
  return { instance, panel, toggle, height };
}

describe('createPanel find in page', () => {
  const isSupported = supportsHiddenUntilFound(window);

  it('keeps a closed panel findable where the browser can', () => {
    const { panel } = render();
    expect(panel.getAttribute('hidden')).toBe(isSupported ? 'until-found' : '');
  });

  it('hides it plainly when not findable, or without the feature', () => {
    expect(render({ isFindable: false }).panel.getAttribute('hidden')).toBe('');
    document.body.replaceChildren();
    Reflect.set(window, FALLBACKS, { hiddenUntilFound: false });
    expect(render().panel.getAttribute('hidden')).toBe('');
  });

  it('opens on a match, at once', () => {
    const changes: string[] = [];
    const { instance, panel, height } = render(
      {
        onExpandedChange: (_value: boolean, details: { reason: string }) =>
          changes.push(details.reason),
      },
      'height 200ms',
    );
    panel.dispatchEvent(new Event('beforematch', { bubbles: true }));
    expect(instance.getState().isExpanded).toBe(true);
    expect(panel.hasAttribute('hidden')).toBe(false);
    expect(changes).toEqual(['browser']);
    // The browser scrolls to the match at once, so nothing animates.
    expect(height()).toBe('auto');
  });

  it('ignores a match in a panel nested inside it', () => {
    const changes: string[] = [];
    const { panel } = render({
      defaultExpanded: true,
      onExpandedChange: (_value: boolean, details: { reason: string }) =>
        changes.push(details.reason),
    });
    const nested = document.createElement('div');
    panel.append(nested);
    nested.dispatchEvent(new Event('beforematch', { bubbles: true }));
    expect(changes).toEqual([]);
  });

  it('puts hidden back when the opening is refused', async () => {
    const { panel } = render({ shouldRefuseReveal: true });
    panel.dispatchEvent(new Event('beforematch', { bubbles: true }));
    // What the browser does after `beforematch`.
    panel.removeAttribute('hidden');
    await vi.waitFor(() =>
      expect(panel.getAttribute('hidden')).toBe(
        isSupported ? 'until-found' : '',
      ),
    );
  });
});

describe('createPanel size variables', () => {
  it('starts at 0px closed, and auto open', () => {
    expect(render().height()).toBe('0px');
    document.body.replaceChildren();
    expect(render({ defaultExpanded: true }).height()).toBe('auto');
  });

  it('opens from 0px to the content’s height, then auto', async () => {
    const { panel, toggle, height } = render({}, 'height 100ms');
    toggle();
    expect(panel.hasAttribute('hidden')).toBe(false);
    expect(height()).toBe('60px');
    await vi.waitFor(() => expect(height()).toBe('auto'));
  });

  it('closes from its height to 0px, hiding once the transition ends', async () => {
    const { instance, panel, toggle, height } = render(
      { defaultExpanded: true },
      'height 100ms',
    );
    expect(panel.hasAttribute('aria-hidden')).toBe(false);
    toggle();
    expect(height()).toBe('0px');
    expect(instance.getState().isExiting).toBe(true);
    expect(panel.hasAttribute('hidden')).toBe(false);
    // Hidden from assistive technology while it collapses.
    expect(panel.getAttribute('aria-hidden')).toBe('true');
    await vi.waitFor(() => expect(panel.hasAttribute('hidden')).toBe(true));
    expect(instance.getState().isExiting).toBe(false);
  });

  it('closes an opening panel from where it is', async () => {
    const { panel, toggle, height } = render({}, 'height 1s linear');
    toggle();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const opened = panel.getBoundingClientRect().height;
    expect(opened).toBeGreaterThan(0);
    expect(opened).toBeLessThan(60);
    toggle();
    expect(height()).toBe('0px');
    // The close starts where the opening was, not at the full height.
    const closing = panel.getBoundingClientRect().height;
    expect(closing).toBeGreaterThan(0);
    expect(closing).toBeLessThan(60);
    await vi.waitFor(() => expect(panel.hasAttribute('hidden')).toBe(true), {
      timeout: 3000,
    });
  });

  it('settles at once without a transition', async () => {
    const { panel, toggle, height } = render();
    toggle();
    await vi.waitFor(() => expect(height()).toBe('auto'));
    toggle();
    expect(height()).toBe('0px');
    await vi.waitFor(() => expect(panel.hasAttribute('hidden')).toBe(true));
  });
});
