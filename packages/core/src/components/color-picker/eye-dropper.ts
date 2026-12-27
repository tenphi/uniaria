/**
 * A color from anywhere on the screen (ColorPicker spec, The eye dropper), with
 * the browser's `EyeDropper`. Only Chromium on a computer has one, and only in
 * a secure page, so the server's HTML has none.
 *
 * While it is open the page hears neither the press that picks nor Escape: a
 * popover around the button stays open, and focus stays where it was (seen in
 * Chromium with input from the operating system, 2026-12-26).
 */

import { isDevelopmentMode, partEffect, warn } from '../../dom';
import type { InteractionContext } from '../../dom';
import type { ChangeOptions } from '../../runtime';

/** Not in TypeScript's DOM library, since no other browser has it. */
interface EyeDropperWindow {
  readonly EyeDropper?: new () => {
    open(options: {
      readonly signal: AbortSignal;
    }): Promise<{ readonly sRGBHex: string }>;
  };
}

export interface EyeDropperOptions {
  isDisabled(): boolean;
  onPick(text: string, change: ChangeOptions): void;
}

export interface EyeDropper {
  /** Whether this browser has one. False on the server. */
  isSupported(): boolean;
  /**
   * Lets a person pick, and returns whether they did. The browser allows it
   * only right after a press or a key.
   */
  pick(change: ChangeOptions): Promise<boolean>;
}

export function createEyeDropper(
  ctx: InteractionContext,
  { isDisabled, onPick }: EyeDropperOptions,
): EyeDropper {
  const isSupported = ctx.state(false);
  let view: (Window & EyeDropperWindow) | null = null;
  partEffect(ctx, 'root', (root) => {
    view = root.ownerDocument.defaultView;
    isSupported.set(view?.EyeDropper !== undefined);
  });
  /** The one that is open. */
  let picking: AbortController | null = null;
  const stop = () => {
    picking?.abort();
    picking = null;
  };
  ctx.effect(() => stop);
  ctx.watch(isDisabled, (isOff) => {
    if (isOff) stop();
  });
  return {
    isSupported: () => isSupported.get(),
    async pick(change) {
      const Dropper = view?.EyeDropper;
      if (!Dropper || isDisabled() || picking) return false;
      const own = (picking = new AbortController());
      try {
        const { sRGBHex } = await new Dropper().open({ signal: own.signal });
        if (picking !== own) return false;
        ctx.batch(() => onPick(sRGBHex, change));
        return true;
      } catch (error) {
        // Escape, or the picker went away.
        if ((error as Error).name !== 'AbortError' && isDevelopmentMode) {
          warn(
            `color-picker: the browser opened no eye dropper: ${String(error)}`,
          );
        }
        return false;
      } finally {
        if (picking === own) picking = null;
      }
    },
  };
}
