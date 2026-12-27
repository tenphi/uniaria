/**
 * Which phases an adapter runs, read from the text of its
 * `src/conformance-run.ts`. A scenario of a later phase is skipped, not
 * failed, so an entry lost in a merge turns scenarios off with every check
 * green: #681 did that to TextField's. `check-conformance-separation.mjs`
 * compares them with those before the change.
 */

/** The files that hold them, one per adapter. */
export const PHASE_FILES = ['react', 'vue', 'elements'].map(
  (adapter) => `packages/${adapter}/src/conformance-run.ts`,
);

/**
 * @param {string} source The text of a `conformance-run.ts`.
 * @returns {{ reached: number, ahead: Map<string, number> }}
 */
export function readPhases(source) {
  const reached = /^(?:export )?const REACHED = (\d+);$/m.exec(source);
  const ahead = /^const AHEAD\b[^{]*\{$([^}]*)^\};$/m.exec(source);
  const entries = ahead?.[1].split('\n').filter((line) => line.trim()) ?? [];
  const phases = entries.map((line) => /^ {2}'?([\w-]+)'?: (\d+),$/.exec(line));
  if (!reached || !ahead || phases.includes(null)) {
    throw new Error(
      'conformance-run.ts no longer has REACHED and AHEAD as scripts/conformance-phases.mjs reads them. Change both together.',
    );
  }
  return {
    reached: Number(reached[1]),
    ahead: new Map(phases.map((entry) => [entry[1], Number(entry[2])])),
  };
}

/**
 * The components whose phase went down.
 *
 * @param {string} before The text of a `conformance-run.ts` before the change.
 * @param {string} after Its text now.
 * @returns {{ component: string, from: number, to: number }[]}
 */
export function loweredPhases(before, after) {
  const [old, now] = [readPhases(before), readPhases(after)];
  return [...old.ahead, ['every other component', old.reached]]
    .map(([component, from]) => ({
      component,
      from,
      to: now.ahead.get(component) ?? now.reached,
    }))
    .filter(({ from, to }) => to < from);
}
