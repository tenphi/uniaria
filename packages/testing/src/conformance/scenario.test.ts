/** What `defineConformance` makes of a suite. */

import { describe, expect, it } from 'vitest';

import { defineConformance } from './scenario';

describe('defineConformance', () => {
  const run = () => Promise.resolve();

  it('keeps scenarios in their groups, each with its phase and needs', () => {
    const suite = defineConformance('button', ({ scenario, group }) => {
      scenario('first', run);
      group('touch', () => {
        scenario('second', run, { phase: 2, needs: ['touch'] });
      });
      scenario('third', run, { phase: 3 });
    });
    expect(suite).toEqual({
      component: 'button',
      children: [
        { kind: 'scenario', name: 'first', run, phase: 1, needs: [] },
        {
          kind: 'group',
          name: 'touch',
          children: [
            {
              kind: 'scenario',
              name: 'second',
              run,
              phase: 2,
              needs: ['touch'],
            },
          ],
        },
        { kind: 'scenario', name: 'third', run, phase: 3, needs: [] },
      ],
    });
  });

  it('names the component whose phase counts, for a suite about another', () => {
    const suite = defineConformance(
      'form',
      ({ scenario }) => scenario('a file field', run),
      { phaseOf: 'file-field' },
    );
    expect(suite).toMatchObject({ component: 'form', phaseOf: 'file-field' });
  });
});
