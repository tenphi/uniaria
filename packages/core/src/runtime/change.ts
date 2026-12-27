/**
 * A change's details (change details spec, `../components/change-details.md`):
 * every bindable's change callback gets them as its second argument, with
 * why the value changed, who asked, the DOM event behind it, and a way to
 * veto it.
 *
 * The runtime is DOM-free: `dom/` works out a source from an event
 * (`changeOf()`), and the runtime only defaults to `programmatic` and lets
 * `withChangeSource()` override every source while it runs, as the agent
 * bridge does for its steps.
 */

/** What asked for a change. Each component's page lists its own. */
export type ChangeReason =
  | 'press'
  | 'input'
  | 'option'
  | 'navigation'
  | 'step'
  | 'scrub'
  | 'commit'
  | 'clear'
  | 'trigger'
  | 'hover'
  | 'focus'
  | 'escape'
  | 'outside'
  | 'blur'
  | 'scroll'
  | 'close'
  | 'parent'
  | 'browser'
  | 'typing'
  | 'reset'
  | 'drag'
  | 'drop'
  | 'paste'
  | 'collapse'
  | 'resize'
  | 'submit'
  | 'timeout'
  | 'action';

/** Who asked for a change. */
export type ChangeSource =
  'keyboard' | 'mouse' | 'touch' | 'pen' | 'virtual' | 'programmatic' | 'agent';

/**
 * The second argument of every change callback. `EventType` is what `event`
 * holds: `unknown` to the DOM-free runtime, `Event` in the React and Vue
 * adapters' props, which run where the DOM is.
 */
export interface ChangeDetails<EventType = unknown> {
  /** What asked for the change. */
  readonly reason: ChangeReason;
  /** The DOM event behind it, when there is one. */
  readonly event?: EventType;
  /** Who asked. */
  readonly source: ChangeSource;
  /**
   * Vetoes the change: an uncontrolled value goes back before anything
   * renders. A controlled one, or one bound to a form, changes only when its
   * owner changes it, so this only records the veto.
   */
  cancel(): void;
  /** Whether `cancel()` was called. */
  readonly isCanceled: boolean;
}

/**
 * What a definition passes to `Bindable.set()`: the reason and the event,
 * with the source `changeOf()` worked out, or the details of a composed
 * definition's change, passed on.
 */
export interface ChangeOptions {
  readonly reason?: ChangeReason;
  readonly event?: unknown;
  readonly source?: ChangeSource;
  /** Present on details passed on: cancelling the new ones cancels these. */
  cancel?(): void;
  /**
   * For a definition that shows a value its owner hasn't taken yet (TextInput's
   * draft): reports before this one still wait for their answer, so the value
   * the owner holds is old. A value controlled by its props is then reported
   * also when it equals that one (#604). Details passed on keep it.
   */
  readonly hasPending?: boolean;
}

/**
 * How long a controlled value that was asked for counts while its answer is
 * missing, in ms (#699). Only a second, since an owner that refuses in silence
 * looks like one that is late.
 */
export const UNANSWERED = 1000;

/** The details made with `hasPending`, which consumers don't see. */
const pendingDetails = new WeakSet<object>();

/** Whether reports before this change wait for their owner's answer. */
export const hasPendingReports = (options?: ChangeOptions): boolean =>
  options !== undefined &&
  (options.hasPending === true || pendingDetails.has(options));

/** What became of the changes asked for while `isHeard()` runs. */
let hearing: { isDropped: boolean; isReported: boolean } | null = null;

/** Notes a change that a bindable drops, since its owner holds that value. */
export function noteDropped(): void {
  if (hearing) hearing.isDropped = true;
}

/** Notes a change that an instance reports to its owner. */
export function noteReported(): void {
  if (hearing) hearing.isReported = true;
}

/**
 * Whether an owner can answer what `run` asks for. Not when the change ends at
 * a bindable that holds the same already, however many definitions it passed:
 * a hue on a slider is the same text for a color that is black.
 */
export function isHeard(run: () => void): boolean {
  const outer = hearing;
  const own = { isDropped: false, isReported: false };
  hearing = own;
  try {
    run();
  } finally {
    hearing = outer;
    if (outer) {
      outer.isDropped ||= own.isDropped;
      outer.isReported ||= own.isReported;
    }
  }
  return own.isReported || !own.isDropped;
}

let override: ChangeSource | null = null;

/**
 * Runs `run` with every change it sets off reporting `source`, nested
 * changes included. The agent bridge runs its steps with `agent`.
 */
export function withChangeSource<T>(source: ChangeSource, run: () => T): T {
  const previous = override;
  override = source;
  try {
    return run();
  } finally {
    override = previous;
  }
}

/**
 * Who asked, from what the definition passed: the source
 * `withChangeSource()` sets while it runs, else the one `changeOf()` worked
 * out, else `programmatic`.
 */
export function changeSource(options?: ChangeOptions): ChangeSource {
  return override ?? options?.source ?? 'programmatic';
}

/** The details for one change, from what the definition passed. */
export function createChangeDetails(
  options: ChangeOptions | undefined,
  fallbackReason: ChangeReason = 'action',
): ChangeDetails {
  let isCanceled = false;
  const passedOn = options?.cancel ? options : null;
  const details: ChangeDetails = {
    reason: options?.reason ?? fallbackReason,
    ...(options?.event === undefined ? {} : { event: options.event }),
    source: changeSource(options),
    cancel() {
      if (isCanceled) return;
      isCanceled = true;
      passedOn?.cancel?.();
    },
    get isCanceled() {
      return isCanceled;
    },
  };
  if (hasPendingReports(options)) pendingDetails.add(details);
  return details;
}
