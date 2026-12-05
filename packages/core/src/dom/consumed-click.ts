/**
 * A click another interaction already acted on (issue #150): the release of
 * a touch long press that opened a context menu on iOS. `createPress` and
 * `createItemPress` skip such a click, and prevent its default, so the
 * element under the finger doesn't activate too and a link doesn't follow.
 *
 * The mark is a property on the event under `Symbol.for()`, so duplicate
 * installs agree, set by a one-time capture listener on the document, which
 * runs before any listener a part or a root delegates.
 */

const CONSUMED = Symbol.for('@uniaria/consumed-click');

/** How long the next click is waited for. */
const CLICK_WAIT = 1000;

/**
 * Marks the next click in `doc` as consumed, if it comes within a second.
 * Returns a function that stops waiting.
 */
export function consumeNextClick(doc: Document): () => void {
  const stop = () => {
    clearTimeout(timer);
    doc.removeEventListener('click', mark, true);
  };
  const mark = (event: Event) => {
    (event as unknown as Record<symbol, boolean>)[CONSUMED] = true;
    stop();
  };
  const timer = setTimeout(stop, CLICK_WAIT);
  doc.addEventListener('click', mark, true);
  return stop;
}

/** Whether another interaction already acted on this click. */
export function isConsumedClick(event: Event): boolean {
  return (event as unknown as Record<symbol, unknown>)[CONSUMED] === true;
}
