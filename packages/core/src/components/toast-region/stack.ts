/**
 * A toast region's stack (spec, Styling tokens): each toast's place, its own
 * height and the height of those in front of it, for CSS that piles toasts
 * up and spreads them out. Only with `isStacked`: measuring costs a layout.
 *
 * - **Its own height** is what it takes with its content laid out freely. In
 *   a pile the consumer's CSS gives every toast the front one's height, so
 *   measuring sets `height: auto` for a moment. That would cut a height
 *   transition short, so it waits for one that runs.
 * - **Measured again** when a toast's content changes: the size of a child
 *   or its text, the toast's width or its padding. A height the CSS sets
 *   changes none of these.
 * - **A closing toast** keeps the place it had, while the others close up.
 */

/** A toast's place in the stack; heights in px, unset until measured. */
export interface StackPlace {
  readonly index: number;
  readonly offset: number;
  readonly height?: number;
}

export interface StackOptions {
  /** The toasts in the stack, newest first: shown, and not closing. */
  keys(): readonly string[];
  /** A place or a height changed. */
  onChange(): void;
}

export interface Stack {
  /** Measures a toast from now on, until the returned function runs. */
  observe(key: string, element: HTMLElement): () => void;
  /** The toasts changed: works their places out again. */
  update(): void;
  of(key: string): StackPlace | undefined;
  /** The height of the front toast and of all of them, once measured. */
  size(): { readonly front: number; readonly all: number } | undefined;
}

/** Its border-box height with `height: auto`; `null` when it has no box. */
function naturalHeight(element: HTMLElement): number | null {
  const { style } = element;
  const value = style.getPropertyValue('height');
  const priority = style.getPropertyPriority('height');
  style.setProperty('height', 'auto', 'important');
  const computed = getComputedStyle(element);
  const px = (name: string) => parseFloat(computed.getPropertyValue(name)) || 0;
  let height: number | null = parseFloat(computed.height);
  if (Number.isNaN(height)) height = null;
  else if (computed.boxSizing !== 'border-box') {
    for (const side of ['top', 'bottom']) {
      height += px(`padding-${side}`) + px(`border-${side}-width`);
    }
  }
  if (value) style.setProperty('height', value, priority);
  else style.removeProperty('height');
  // Laid out with its height back, so a transition starts from that one.
  void computed.height;
  return height;
}

const heightTransitions = (element: Element) =>
  element
    .getAnimations()
    .filter(
      (animation) =>
        (animation as Partial<CSSTransition>).transitionProperty === 'height',
    );

export function createStack({ keys, onChange }: StackOptions): Stack {
  const heights = new Map<string, number>();
  let places = new Map<string, StackPlace>();
  let size: { readonly front: number; readonly all: number } | undefined;

  const update = () => {
    const next = new Map<string, StackPlace>();
    let offset = 0;
    keys().forEach((key, index) => {
      const height = heights.get(key);
      next.set(key, {
        index,
        offset,
        ...(height === undefined ? {} : { height }),
      });
      offset += height ?? 0;
    });
    const [front] = next.values();
    // Those that are closing stay where they were.
    for (const [key, place] of places) {
      if (!next.has(key) && heights.has(key)) next.set(key, place);
    }
    places = next;
    // The next front toast is measured in a moment: the pile keeps its size.
    if (!front) size = undefined;
    else if (front.height !== undefined) {
      size = { front: front.height, all: offset };
    }
  };

  return {
    observe(key, element) {
      const view = element.ownerDocument.defaultView;
      if (!view?.ResizeObserver) return () => undefined;
      let isObserved = true;
      let isWaiting = false;
      let box = '';
      const measure = () => {
        if (!isObserved || isWaiting || !keys().includes(key)) return;
        const running = heightTransitions(element);
        if (running.length > 0) {
          isWaiting = true;
          void Promise.allSettled(
            running.map((animation) => animation.finished),
          ).then(() => {
            isWaiting = false;
            measure();
          });
          return;
        }
        const height = naturalHeight(element);
        if (height === null || heights.get(key) === height) return;
        heights.set(key, height);
        update();
        onChange();
      };
      const resizes = new view.ResizeObserver((entries) => {
        let hasChanged = false;
        for (const { target, borderBoxSize, contentRect } of entries) {
          if (target !== element) {
            hasChanged = true;
            continue;
          }
          // Its height may be the CSS's: its width and its padding aren't.
          const [border] = borderBoxSize;
          const current = `${border?.inlineSize} ${(border?.blockSize ?? 0) - contentRect.height}`;
          if (current !== box) hasChanged = true;
          box = current;
        }
        if (hasChanged) measure();
      });
      const observeContent = () => {
        for (const child of element.children) {
          resizes.observe(child, { box: 'border-box' });
        }
      };
      const mutations = new view.MutationObserver(() => {
        observeContent();
        measure();
      });
      resizes.observe(element);
      observeContent();
      mutations.observe(element, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      measure();
      return () => {
        isObserved = false;
        resizes.disconnect();
        mutations.disconnect();
        heights.delete(key);
      };
    },
    update,
    of: (key) => places.get(key),
    size: () => size,
  };
}
