/**
 * Whether a point is on text a mouse would select, for what a mouse drags from
 * anywhere but its text: a toast swiped away, a drawer.
 */

/** Whether the point is on text the browser would select. */
export function isOnText(element: Element, x: number, y: number): boolean {
  const style = getComputedStyle(element);
  if ((style.userSelect || style.webkitUserSelect) === 'none') return false;
  const range = element.ownerDocument.createRange();
  for (const node of element.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (
        x >= rect.left &&
        x <= rect.right &&
        y >= rect.top &&
        y <= rect.bottom
      ) {
        return true;
      }
    }
  }
  return false;
}
