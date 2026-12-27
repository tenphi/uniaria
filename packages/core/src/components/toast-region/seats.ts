/**
 * Which of a queue's regions shows its toasts (ToastRegion spec, Over a
 * modal dialog). A modal `<dialog>` makes everything outside it inert, so a
 * page has one region of its own and one inside each modal dialog, all on
 * the same queue: the one inside the topmost open dialog shows the toasts,
 * else the one outside every dialog. A region whose element isn't in the page
 * shows nobody anything, so it has none until it arrives (#762): their time
 * would run out, and they would be announced, unseen.
 *
 * Dialogs and the regions' places are watched only while there is a toast to
 * show.
 */

import { isDevelopmentMode, warn } from '../../dom';
import {
  dialogsAround,
  topModalDialog,
  watchModalDialogs,
} from '../../dom/modal-dialogs';
import { isAway } from '../../dom/moved';
import { rootsAround } from '../../dom/shadow';
import type { ToastLane, ToastPlace, ToastSeat } from './queue';

/** Per queue, what stops watching the dialogs and the regions' places. */
const watches = new WeakMap<ToastLane, () => void>();

/** Inside `modal`, and in no closed dialog within it, which hides it. */
const isDialogOf = (seat: ToastSeat, modal: Element | null) =>
  modal !== null &&
  dialogsAround(seat.element).find(
    (dialog) => dialog === modal || !dialog.hasAttribute('open'),
  ) === modal;

/** Where the toasts go now; `null` when no region can show them. */
function placeFor(seats: readonly ToastSeat[]): ToastPlace | null {
  let outside: ToastPlace | null = null;
  // The last mounted first.
  for (const seat of [...seats].reverse()) {
    if (!seat.element.isConnected) continue;
    const modal = topModalDialog(seat.element.ownerDocument);
    if (isDialogOf(seat, modal)) return { seat, modal, isInert: false };
    if (dialogsAround(seat.element).length > 0) continue;
    outside ??= { seat, modal, isInert: modal !== null };
  }
  return outside;
}

/**
 * Calls `listener` once one of `elements` has joined or left the page, or is in
 * another shadow root, until the returned function stops it. One put into a
 * shadow root that is in the page already isn't heard of until something
 * changes outside that.
 */
function watchPlaces(
  elements: readonly Element[],
  listener: () => void,
): () => void {
  const view = elements[0]?.ownerDocument.defaultView;
  if (!view) return () => undefined;
  const placeOf = (element: Element) =>
    element.isConnected ? element.getRootNode() : null;
  const places = elements.map(placeOf);
  // It runs after the task: one that is only moved never left.
  const observer = new view.MutationObserver(() => {
    if (elements.some((element, at) => placeOf(element) !== places[at])) {
      listener();
    }
  });
  const roots = elements.flatMap((element) => [
    element.ownerDocument,
    ...rootsAround(element),
  ]);
  for (const root of new Set<Node>(roots)) {
    observer.observe(root, { childList: true, subtree: true });
  }
  return () => observer.disconnect();
}

/**
 * Gives the toasts to the region that shows them now, once anything it
 * depends on changed: the queue, the regions or the open dialogs. With no
 * toast left, no region has them and nothing is watched.
 */
export function settleSeats(lane: ToastLane, isAskedAgain = false): void {
  const { active, seats } = lane;
  const isIdle = lane.records.size === 0 && !active?.seat.isBusy();
  // It is moved, or its dialog is: it keeps them for that task, and is asked
  // again after it, since it may have left for good.
  const isMoving =
    !isAskedAgain &&
    active !== null &&
    seats.includes(active.seat) &&
    (!active.seat.element.isConnected ||
      (active.modal !== null && isAway(active.modal)));
  if (isMoving) queueMicrotask(() => settleSeats(lane, true));
  const next = isIdle ? null : isMoving ? active : placeFor(seats);
  if (isIdle) {
    stopWatching(lane);
  } else if (!watches.has(lane)) {
    const elements = seats.map((seat) => seat.element);
    const unwatchDialogs = watchModalDialogs(elements, () => settleSeats(lane));
    const unwatchPlaces = watchPlaces(elements, () => resettle(lane));
    watches.set(lane, () => {
      unwatchDialogs();
      unwatchPlaces();
    });
  }
  if (
    active?.seat === next?.seat &&
    active?.modal === next?.modal &&
    active?.isInert === next?.isInert
  ) {
    return;
  }
  lane.active = next;
  if (active && active.seat !== next?.seat) active.seat.leave();
  next?.seat.enter(next);
}

function stopWatching(lane: ToastLane): void {
  watches.get(lane)?.();
  watches.delete(lane);
}

/** The trees to watch may have changed with the regions. */
function resettle(lane: ToastLane): void {
  stopWatching(lane);
  settleSeats(lane);
}

/** Adds a region to a queue's; returns the function that takes it out. */
export function takeSeat(lane: ToastLane, seat: ToastSeat): () => void {
  if (isDevelopmentMode) {
    const isOnPage = (each: ToastSeat) =>
      each.element.isConnected && dialogsAround(each.element).length === 0;
    if (isOnPage(seat) && lane.seats.some(isOnPage)) {
      warn(
        'toast-region: two regions outside every dialog show one queue, so ' +
          'only the last one does. Render one in the page, and one inside ' +
          'each modal dialog.',
      );
    }
  }
  lane.seats.push(seat);
  resettle(lane);
  return () => {
    lane.seats.splice(lane.seats.indexOf(seat), 1);
    resettle(lane);
  };
}
