/**
 * Reduced motion. A smooth scroll UniAria starts lands at once when the
 * page's window matches `(prefers-reduced-motion: reduce)`, whether UniAria
 * chose smooth itself (scroll lock's iOS scroll into view) or the consumer
 * passed it (`createStickToBottom`'s `scrollToBottom()`). The media query is
 * read from the element's own window at each call, never at module scope,
 * so it follows the setting as it changes and holds inside an iframe.
 */

/** Whether the reader asked the window `element` is in for less motion. */
export function prefersReducedMotion(element: Element): boolean {
  return (
    element.ownerDocument.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches ?? false
  );
}

/**
 * `behavior` for a scroll of `element`, with `smooth` turned into `auto`
 * under reduced motion, so the scroll lands at once.
 */
export function scrollBehavior(
  element: Element,
  behavior: ScrollBehavior | undefined,
): ScrollBehavior | undefined {
  return behavior === 'smooth' && prefersReducedMotion(element)
    ? 'auto'
    : behavior;
}
