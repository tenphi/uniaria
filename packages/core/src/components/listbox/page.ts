/**
 * Page Up and Page Down in a list that is not virtualized (Listbox spec,
 * Keyboard), measured on the rows' elements. Listbox and CommandList share
 * it; a virtualized list pages by its layout (`./virtual-list.ts`).
 */

/** The nearest box that scrolls `element` along the list's axis. */
function scrollerOf(
  element: HTMLElement,
  isVertical: boolean,
): HTMLElement | null {
  const view = element.ownerDocument.defaultView;
  for (
    let node = element.parentElement;
    node && view;
    node = node.parentElement
  ) {
    const style = view.getComputedStyle(node);
    const overflow = isVertical ? style.overflowY : style.overflowX;
    const scrolls = isVertical
      ? node.scrollHeight > node.clientHeight
      : node.scrollWidth > node.clientWidth;
    if (scrolls && /auto|scroll|overlay/.test(overflow)) return node;
  }
  const page = element.ownerDocument.scrollingElement as HTMLElement | null;
  if (!page) return null;
  const scrolls = isVertical
    ? page.scrollHeight > page.clientHeight
    : page.scrollWidth > page.clientWidth;
  return scrolls ? page : null;
}

/**
 * The farthest item within one visible height of the list's scroll container
 * from `key`, as React Aria measures; without a container, `edge()`. `next`
 * is the item one step on, or `null` past the end.
 */
export function pageByElements(
  key: string,
  step: 1 | -1,
  isVertical: boolean,
  elementOf: (key: string) => HTMLElement | null,
  next: (key: string) => string | null,
  edge: () => string | null,
): string | null {
  const element = elementOf(key);
  const scroller = element ? scrollerOf(element, isVertical) : null;
  if (!element || !scroller) return edge();
  const page = isVertical ? scroller.clientHeight : scroller.clientWidth;
  const from = element.getBoundingClientRect();
  let target: string | null = null;
  for (let at = next(key); at !== null; at = next(at)) {
    const rect = elementOf(at)?.getBoundingClientRect();
    if (!rect) continue;
    const distance =
      step > 0
        ? isVertical
          ? rect.bottom - from.bottom
          : rect.right - from.right
        : isVertical
          ? from.top - rect.top
          : from.left - rect.left;
    if (target !== null && distance > page) break;
    target = at;
  }
  return target ?? key;
}
