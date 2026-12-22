/**
 * Which of a queue's regions shows its toasts (ToastRegion spec, Over a
 * modal dialog). A modal `<dialog>` makes everything outside it inert, so a
 * page has one region of its own and one inside each modal dialog, all on
 * the same queue: the one inside the topmost open dialog shows the toasts,
 * else the one outside every dialog.
 *
 * Dialogs are watched only while there is a toast to show.
 */

import { isDevelopmentMode, warn } from '../../dom';
import {
  dialogsAround,
  topModalDialog,
  watchModalDialogs,
} from '../../dom/modal-dialogs';
import type { ToastLane, ToastPlace, ToastSeat } from './queue';

/** Per queue, what stops watching the dialogs. */
const watches = new WeakMap<ToastLane, () => void>();

const isDialogOf = (seat: ToastSeat, modal: Element | null) =>
  modal !== null && dialogsAround(seat.element).includes(modal);

/** Where the toasts go now; `null` when no region can show them. */
function placeFor(seats: readonly ToastSeat[]): ToastPlace | null {
  let outside: ToastPlace | null = null;
  // The last mounted first.
  for (const seat of [...seats].reverse()) {
    const modal = topModalDialog(seat.element.ownerDocument);
    if (isDialogOf(seat, modal)) return { seat, modal, isInert: false };
    if (dialogsAround(seat.element).length > 0) continue;
    outside ??= { seat, modal, isInert: modal !== null };
  }
  return outside;
}

/**
 * Gives the toasts to the region that shows them now, once anything it
 * depends on changed: the queue, the regions or the open dialogs. With no
 * toast left, no region has them and nothing is watched.
 */
export function settleSeats(lane: ToastLane): void {
  const { active, seats } = lane;
  const isIdle = lane.records.size === 0 && !active?.seat.isBusy();
  const next = isIdle ? null : placeFor(seats);
  if (next && !watches.has(lane)) {
    watches.set(
      lane,
      watchModalDialogs(
        seats.map((seat) => seat.element),
        () => settleSeats(lane),
      ),
    );
  } else if (!next) {
    stopWatching(lane);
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

/** Adds a region to a queue's; returns the function that takes it out. */
export function takeSeat(lane: ToastLane, seat: ToastSeat): () => void {
  const change = () => {
    // The trees to watch may have changed with the regions.
    stopWatching(lane);
    settleSeats(lane);
  };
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
  change();
  return () => {
    lane.seats.splice(lane.seats.indexOf(seat), 1);
    change();
  };
}
