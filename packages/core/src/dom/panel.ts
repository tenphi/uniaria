/**
 * A panel that opens and closes in place (issue #118): a disclosure's or an
 * accordion's panel, a tree's group, an inactive tab's panel. It adds two
 * things to `createPresence`, after UI SDK's `bindPanel`:
 *
 * - **Find in page.** With `isFindable()`, a closed panel is
 *   `hidden="until-found"`, so find in page reaches its text and, on a
 *   match, fires `beforematch`: `onReveal(event)` opens it. The panel is
 *   bound (its `beforematch` listener and `hidden` observer) only while
 *   `isFindable()` is on, as Tabs binds its panels. The feature
 *   isn't Baseline (no Safari), so it is detected; without it the panel is
 *   plain `hidden`. The browser removes `hidden` on a match even when the
 *   opening is refused (a controlled value), so the attribute is put back.
 *   A panel a match opens doesn't animate, since the browser scrolls to the
 *   match at once. A match in a nested panel bubbles past this one, so only
 *   the panel's own event opens it.
 * - **Leaving `hidden` to the browser.** A match fires `beforematch` at each
 *   closed panel around it, innermost first, and goes on to the next only
 *   if the one before still has `hidden="until-found"` after its event
 *   (the HTML spec's ancestor revealing algorithm). So a panel opened by
 *   the browser's own event keeps the attribute until the browser removes
 *   it; a script's event (untrusted) has no browser to remove it, so the
 *   panel removes it at once.
 * - **Size variables.** `--panel-height` and `--panel-width` hold the
 *   panel's measured size while it opens or closes, `auto` once open and
 *   `0px` while closed, so CSS can animate the height (`interpolate-size`
 *   isn't Baseline). Opening measures the content after the panel shows;
 *   closing starts from the size it has now, so an interrupted opening
 *   closes from where it is. The `auto` waits for the panel's animations.
 *   A change made while the instance was stopped (a custom element opened
 *   before it connects) is caught up on start, as presence does; before
 *   the first start the size follows `isOpen()`, so a panel an owner opens
 *   on the first render (a grouped disclosure) renders open. A change that
 *   is the panel's initial state all the same (`shouldSkipEnter()`, and
 *   `shouldSkipExit()` for closing) takes its size at once.
 * - **`aria-hidden`** from the moment it closes, through its exit, as React
 *   Aria's `useDisclosure` does, so content that is still collapsing isn't
 *   read.
 *
 * The definition spreads `panelProps()` into the panel part's props.
 *
 * `createFindable` is the find in page binding on its own, for panels that
 * come and go with items (owner, 2026-12-08, #362; the Tabs spec, Find in
 * page): `bind()` per panel element, `hidden()` for its `hidden`, with the
 * same detection, ancestor revealing and restore as `createPanel`, which
 * uses it for its one panel.
 */

import { createPresence, finiteAnimations } from './presence';
import type { Presence } from './presence';
import { supportsHiddenUntilFound } from './support';
import type { DomPartProps, InteractionContext } from './types';
import { partEffect, partElement } from './types';

export interface PanelOptions {
  /** The panel part. */
  readonly part: string;
  isOpen(): boolean;
  /** A closed panel stays findable by find in page, where the browser can. */
  isFindable?(): boolean;
  /**
   * Find in page matched text in the closed panel: open it, reporting
   * `changeOf('browser', event)`.
   */
  onReveal?(event: Event): void;
  /** Read as it closes: `true` hides it at once, with no exit phase. */
  shouldSkipExit?(): boolean;
  /**
   * Read as it opens: `true` opens it at its full size at once, without
   * measuring it, as a panel that starts open.
   */
  shouldSkipEnter?(): boolean;
}

export interface FindableBinding {
  /** The `hidden` the panel should have now: `undefined` while shown. */
  hidden(): string | undefined;
  /**
   * Find in page matched text in the panel: show it, reporting
   * `changeOf('browser', event)`. Runs in a batch.
   */
  onReveal(event: Event): void;
}

export interface Findable {
  /** Whether the browser has `hidden="until-found"`, once a panel binds. */
  canFind(): boolean;
  /** The panel the browser is revealing, until it removes `hidden`. */
  revealingPanel(): Element | null;
  /** Whether a match is being revealed: during `onReveal`'s batch. */
  isRevealing(): boolean;
  /**
   * A panel's `hidden`: `undefined` while shown, unless the browser has
   * yet to remove it; else `until-found` while `isFindable` and the
   * browser has it, else `''`.
   */
  hidden(
    panel: Element | null,
    isShown: boolean,
    isFindable: boolean,
  ): string | undefined;
  /** Binds a panel element: its `beforematch`, and `hidden` put back. */
  bind(panel: HTMLElement, binding: FindableBinding): () => void;
}

/**
 * Find in page for panels (see the module notes): one per definition, bound
 * to each panel element as it attaches.
 */
export function createFindable(ctx: InteractionContext): Findable {
  // Known once a panel's element attaches, in its own window.
  const canFind = ctx.state(false);
  // The browser fired `beforematch` here and removes `hidden` once its
  // listeners return: until then the attribute stays.
  const revealing = ctx.state<Element | null>(null);
  let isRevealing = false;

  return {
    canFind: () => canFind.get(),
    revealingPanel: () => revealing.get(),
    isRevealing: () => isRevealing,
    hidden: (panel, isShown, isFindable) =>
      isShown && (panel === null || revealing.get() !== panel)
        ? undefined
        : isFindable && canFind.get()
          ? 'until-found'
          : '',
    bind(panel, binding) {
      const view = panel.ownerDocument.defaultView;
      canFind.set(view !== null && supportsHiddenUntilFound(view));
      let fallback: number | undefined;
      const stopAwaiting = () => {
        if (fallback !== undefined) view?.clearTimeout(fallback);
        fallback = undefined;
        if (revealing.get() === panel) ctx.batch(() => revealing.set(null));
      };
      const onBeforeMatch = (event: Event) => {
        if (event.target !== panel) return;
        isRevealing = true;
        try {
          ctx.batch(() => {
            if (event.isTrusted) revealing.set(panel);
            binding.onReveal(event);
          });
        } finally {
          isRevealing = false;
        }
        // The browser removes `hidden` before this task ends, unless the
        // panel left the page during its event: then stop waiting anyway.
        if (event.isTrusted && view) {
          if (fallback !== undefined) view.clearTimeout(fallback);
          fallback = view.setTimeout(stopAwaiting);
        }
      };
      // Find in page removes `hidden` even when the showing is refused, and
      // a framework may render it as a boolean: put back what it should be.
      const keepHidden = () => {
        stopAwaiting();
        const value = binding.hidden();
        if (value === undefined || panel.getAttribute('hidden') === value) {
          return;
        }
        panel.setAttribute('hidden', value);
      };
      const observer = view ? new view.MutationObserver(keepHidden) : null;
      observer?.observe(panel, {
        attributes: true,
        attributeFilter: ['hidden'],
      });
      panel.addEventListener('beforematch', onBeforeMatch);
      return () => {
        observer?.disconnect();
        panel.removeEventListener('beforematch', onBeforeMatch);
        stopAwaiting();
      };
    },
  };
}

export interface Panel extends Presence {
  /** The panel part's `hidden`, `aria-hidden` and size variables. */
  panelProps(): DomPartProps;
}

interface Size {
  readonly height: string;
  readonly width: string;
}

const AUTO: Size = { height: 'auto', width: 'auto' };
const ZERO: Size = { height: '0px', width: '0px' };

export function createPanel(
  ctx: InteractionContext,
  options: PanelOptions,
): Panel {
  const presence = createPresence(ctx, options);
  const findable = createFindable(ctx);
  const size = ctx.state<Size>(options.isOpen() ? AUTO : ZERO);
  // Bumped by every change, so a stale measurement or wait does nothing.
  let generation = 0;
  // Until the first start, the size follows `isOpen()` as presence does: an
  // owner linked after setup can open it on the first render.
  let hasStarted = false;
  const sizeNow = (): Size =>
    hasStarted ? size.get() : options.isOpen() ? AUTO : ZERO;

  const element = () => partElement(ctx, options.part);
  const hidden = () =>
    findable.hidden(
      element(),
      presence.isShown(),
      options.isFindable?.() ?? false,
    );

  /** Runs `then` once the panel's animations finish, a frame from now. */
  const afterAnimations = (panel: HTMLElement, then: () => void) => {
    const current = generation;
    const view = panel.ownerDocument.defaultView;
    if (!view) return then();
    view.requestAnimationFrame(() => {
      if (current !== generation) return;
      const animations = finiteAnimations(panel);
      void Promise.all(
        animations.map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      ).then(() => {
        if (current === generation) then();
      });
    });
  };

  ctx.watch(options.isOpen, (isOpen) => {
    generation++;
    const current = generation;
    const panel = element();
    if (isOpen) {
      if (!panel || findable.isRevealing() || options.shouldSkipEnter?.()) {
        return size.set(AUTO);
      }
      // After the binder shows the panel at its closed size: reading the
      // content's size lays that out, so a transition starts from it.
      ctx.afterFlush(() => {
        if (current !== generation) return;
        size.set({
          height: `${panel.scrollHeight}px`,
          width: `${panel.scrollWidth}px`,
        });
        afterAnimations(panel, () => size.set(AUTO));
      });
      return;
    }
    if (!panel || options.shouldSkipExit?.()) return size.set(ZERO);
    // From the size it has now, committed before it goes to zero, so the
    // change animates from there.
    const style = panel.ownerDocument.defaultView?.getComputedStyle(panel);
    size.set({
      height: style?.height ?? '0px',
      width: style?.width ?? '0px',
    });
    ctx.afterFlush(() => {
      if (current !== generation) return;
      void panel.offsetHeight;
      size.set(ZERO);
    });
  });
  // On start, catch up with a change made while stopped, which the watch
  // doesn't hear (a custom element's state set before it connects); on
  // stop, drop a measurement or wait under way.
  ctx.effect(() => {
    hasStarted = true;
    size.set(options.isOpen() ? AUTO : ZERO);
    return () => {
      generation++;
    };
  });

  // Bound only while findable, as Tabs binds its panels: a panel otherwise
  // gets no observer and no `beforematch` listener, so a script's event
  // can't open one that find in page doesn't reach.
  partEffect(
    ctx,
    options.part,
    (panel) =>
      findable.bind(panel, {
        hidden,
        onReveal: (event) => options.onReveal?.(event),
      }),
    () => options.isFindable?.() ?? false,
  );

  return {
    ...presence,
    panelProps: () => {
      const { height, width } = sizeNow();
      return {
        attrs: {
          hidden: hidden(),
          'aria-hidden': options.isOpen() ? undefined : 'true',
        },
        style: { '--panel-height': height, '--panel-width': width },
      };
    },
  };
}
