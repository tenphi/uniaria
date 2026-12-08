/**
 * A preview whose options are values for the page's controls (owner,
 * 2026-12-08, #362): presets of a settings form, an assistant's
 * alternatives, a layout applied to a panel. Built on `stageChanges`: the
 * option shown goes on through the agent bridge, so `allow` decides and a
 * controlled component can refuse, and it comes off with `revert()`, which
 * keeps a field someone changed meanwhile. Choosing an option `accept()`s
 * its values.
 *
 * - **One option at a time.** Showing another option takes the last one's
 *   values off before the next one's go on, so an option never leaves a
 *   value it doesn't set.
 * - **The last ask wins.** Staging waits on the bridge, so asks made
 *   meanwhile queue, and only the latest is carried out: a pointer that
 *   crosses five options while the first stages shows the fifth, not each
 *   in turn.
 * - **Choosing** keeps the chosen option's values, staging them first when
 *   they aren't on the page. A later `show(null)`, such as the one
 *   `createPreview` makes as a choice ends the preview, then takes nothing
 *   off.
 *
 * UI SDK has no such helper: its `createPreview` keeps the preview in the
 * component's state, and `stageChanges` alone tries one set of values.
 */

import type { Agent } from '../agent';
import { stageChanges } from './stage';
import type { AppliedChange, Staged, StagedChange } from './stage';

export interface StagedPreviewOptions {
  /** The values an option puts on the page's controls. */
  changesOf(key: string): readonly StagedChange[];
}

export interface StagedPreview {
  /** The option whose values are on the page now, or `null`. */
  shownKey(): string | null;
  /** The changes the option shown now put on, each with the value it replaced. */
  applied(): readonly AppliedChange[];
  /**
   * Puts an option's values on the page, taking the last option's off
   * first; `null` only takes them off. Resolves once the page shows the
   * option asked for last, with the values that didn't go back on the way:
   * a private field's, one refused, and one someone changed meanwhile.
   */
  show(key: string | null): Promise<AppliedChange[]>;
  /**
   * Keeps an option's values, staging them first when another option or
   * none shows. Resolves as `show()` does.
   */
  choose(key: string): Promise<AppliedChange[]>;
  /** Takes the values shown off: `show(null)`. */
  clear(): Promise<AppliedChange[]>;
}

interface Shown {
  readonly key: string;
  readonly staged: Staged;
}

/**
 * Shows a preview's options on the page's controls through the agent
 * bridge, and takes them back.
 *
 * ```ts
 * const staged = createStagedPreview(agent, {
 *   changesOf: (key) => presets[key],
 * });
 * await staged.show('compact'); // hovering the Compact preset
 * await staged.show(null); // the pointer left: the form as it was
 * ```
 */
export function createStagedPreview(
  agent: Agent,
  options: StagedPreviewOptions,
): StagedPreview {
  /** The option asked for last. */
  let wanted: string | null = null;
  /** The option to keep, once its values are on. */
  let kept: string | null = null;
  let shown: Shown | null = null;
  let running: Promise<AppliedChange[]> | null = null;

  const isSettled = () => kept === null && (shown?.key ?? null) === wanted;

  const takeOff = () => {
    const off = shown;
    shown = null;
    return off ? off.staged.revert() : Promise.resolve([]);
  };

  const putOn = async (key: string) => {
    const staged = await stageChanges(agent, options.changesOf(key));
    shown = { key, staged };
  };

  // Each pass moves the page toward what was asked last. The check that
  // ends it and `running` going back to `null` happen in one step, so an
  // ask made after it starts a run of its own.
  const run = async () => {
    const failed: AppliedChange[] = [];
    // `running` holds this run before its first pass can end it.
    await Promise.resolve();
    try {
      for (;;) {
        if (kept !== null) {
          const key = kept;
          if (shown?.key !== key) {
            failed.push(...(await takeOff()));
            await putOn(key);
          }
          if (shown?.key === key) {
            shown.staged.accept();
            shown = null;
          }
          if (kept === key) kept = null;
          if (wanted === key) wanted = null;
        } else if (shown) {
          failed.push(...(await takeOff()));
        } else if (wanted !== null) {
          await putOn(wanted);
        }
        if (isSettled()) {
          running = null;
          return failed;
        }
      }
    } catch (error) {
      // A failed run carries out nothing later: the next ask starts from
      // what shows now, so a choice that failed isn't kept by a hover.
      kept = null;
      wanted = shown?.key ?? null;
      running = null;
      throw error;
    }
  };

  const settle = () => {
    if (running) return running;
    if (isSettled()) return Promise.resolve([]);
    running = run();
    return running;
  };

  const show = (key: string | null) => {
    wanted = key;
    return settle();
  };

  return {
    shownKey: () => shown?.key ?? null,
    applied: () => shown?.staged.applied ?? [],
    show,
    choose(key) {
      kept = key;
      wanted = key;
      return settle();
    },
    clear: () => show(null),
  };
}
