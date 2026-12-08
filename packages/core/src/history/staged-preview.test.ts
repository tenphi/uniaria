import { describe, expect, it } from 'vitest';

import type { Agent, AgentStep, ObservedChange } from '../agent';
import { createStagedPreview } from './staged-preview';

const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * A page of text fields that takes `setValue`, as the bridge would: each
 * step waits a tick, as `allow` and a render do, and reports its change to
 * `subscribe()` listeners.
 */
function fakePage(initial: Record<string, string>) {
  const values: Record<string, unknown> = { ...initial };
  const listeners = new Set<(change: ObservedChange) => void>();
  const log: string[] = [];
  const report = (ref: string, previous: unknown, source: string) => {
    for (const listener of listeners) {
      listener({
        ref,
        component: 'text-field',
        id: ref,
        key: 'value',
        value: values[ref],
        previous,
        reason: 'input',
        source,
      });
    }
  };
  const agent = {
    snapshot: () =>
      Object.keys(values).map((ref) => ({
        ref,
        component: 'text-field',
        label: ref,
        value: values[ref],
        actions: ['setValue'],
      })),
    query: async () => [],
    act: async ({ steps }: { steps: AgentStep[] }) => {
      await tick();
      for (const { ref, args = [] } of steps) {
        const previous = values[ref];
        values[ref] = args[0];
        log.push(`${ref}=${String(args[0])}`);
        report(ref, previous, 'agent');
      }
      return { ok: true, steps: [], appeared: [], values: {} };
    },
    subscribe: (listener: (change: ObservedChange) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as Agent;
  /** A person types into a field. */
  const type = (ref: string, value: string) => {
    const previous = values[ref];
    values[ref] = value;
    report(ref, previous, 'keyboard');
  };
  return { agent, values, log, type };
}

const PRESETS: Record<string, { ref: string; value: string }[]> = {
  compact: [
    { ref: 'Density', value: 'compact' },
    { ref: 'Font size', value: '12' },
  ],
  roomy: [{ ref: 'Density', value: 'roomy' }],
  large: [{ ref: 'Font size', value: '18' }],
};

function mount() {
  const page = fakePage({ Density: 'normal', 'Font size': '14' });
  const preview = createStagedPreview(page.agent, {
    changesOf: (key) => PRESETS[key] ?? [],
  });
  return { ...page, preview };
}

describe('createStagedPreview', () => {
  it("puts an option's values on and takes them off again", async () => {
    const { preview, values } = mount();
    expect(await preview.show('compact')).toEqual([]);
    expect(values).toEqual({ Density: 'compact', 'Font size': '12' });
    expect(preview.shownKey()).toBe('compact');
    expect(preview.applied()).toEqual([
      { ref: 'Density', key: 'value', before: 'normal', value: 'compact' },
      { ref: 'Font size', key: 'value', before: '14', value: '12' },
    ]);
    expect(await preview.clear()).toEqual([]);
    expect(values).toEqual({ Density: 'normal', 'Font size': '14' });
    expect(preview.shownKey()).toBeNull();
    expect(preview.applied()).toEqual([]);
  });

  it("takes the last option's values off before the next one's go on", async () => {
    const { preview, values, log } = mount();
    await preview.show('compact');
    await preview.show('roomy');
    // Roomy sets no font size, so Compact's goes back.
    expect(values).toEqual({ Density: 'roomy', 'Font size': '14' });
    expect(log).toEqual([
      'Density=compact',
      'Font size=12',
      'Font size=14',
      'Density=normal',
      'Density=roomy',
    ]);
  });

  it('carries out only the last of the asks made while one stages', async () => {
    const { preview, values, log } = mount();
    const first = preview.show('compact');
    await tick();
    // Compact is staging: these wait, and only Large is carried out.
    const second = preview.show('roomy');
    const third = preview.show('large');
    expect(second).toBe(third);
    await third;
    expect(log).not.toContain('Density=roomy');
    expect(values).toEqual({ Density: 'normal', 'Font size': '18' });
    expect(preview.shownKey()).toBe('large');
    await first;
  });

  it('does nothing for asks that cancel out before staging starts', async () => {
    const { preview, log } = mount();
    void preview.show('compact');
    await preview.show(null);
    expect(log).toEqual([]);
    expect(await preview.show(null)).toEqual([]);
  });

  it("keeps the chosen option's values, and a later clear takes nothing off", async () => {
    const { preview, values, log } = mount();
    await preview.show('compact');
    void preview.choose('compact');
    await preview.clear();
    expect(values).toEqual({ Density: 'compact', 'Font size': '12' });
    // Chosen while shown, so nothing was staged again.
    expect(log).toEqual(['Density=compact', 'Font size=12']);
    expect(preview.shownKey()).toBeNull();
  });

  it('stages a chosen option that another option was showing for', async () => {
    const { preview, values } = mount();
    await preview.show('compact');
    await preview.choose('large');
    expect(values).toEqual({ Density: 'normal', 'Font size': '18' });
    // Showing another option now takes off only its own values.
    await preview.show('roomy');
    expect(values).toEqual({ Density: 'roomy', 'Font size': '18' });
    await preview.clear();
    expect(values).toEqual({ Density: 'normal', 'Font size': '18' });
  });

  it('keeps what a person typed while an option showed, and reports it', async () => {
    const { preview, values, type } = mount();
    await preview.show('compact');
    type('Font size', '13');
    const kept = await preview.clear();
    expect(values).toEqual({ Density: 'normal', 'Font size': '13' });
    expect(kept).toEqual([
      { ref: 'Font size', key: 'value', before: '14', value: '12' },
    ]);
  });

  it('forgets a choice whose staging failed', async () => {
    const page = fakePage({ Density: 'normal', 'Font size': '14' });
    let shouldFail = true;
    const preview = createStagedPreview(page.agent, {
      changesOf: (key) => {
        if (key === 'compact' && shouldFail) {
          shouldFail = false;
          throw new Error('no presets');
        }
        return PRESETS[key] ?? [];
      },
    });
    await expect(preview.choose('compact')).rejects.toThrow('no presets');
    // Hovering another option and leaving keeps nothing.
    await preview.show('roomy');
    await preview.clear();
    expect(page.values).toEqual({ Density: 'normal', 'Font size': '14' });
    expect(preview.shownKey()).toBeNull();
  });

  it('starts a new run for an ask made after a run ended', async () => {
    const { preview, values } = mount();
    await preview.show('compact');
    await preview.show('compact');
    expect(preview.shownKey()).toBe('compact');
    await preview.show('large');
    expect(values).toEqual({ Density: 'normal', 'Font size': '18' });
  });
});
