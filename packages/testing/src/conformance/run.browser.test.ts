/**
 * Self-test of the conformance runner and its real input, against a fixture
 * adapter that renders templates as plain DOM. If these fail, every adapter's
 * conformance run is suspect, so they run in all three browsers like any
 * other browser test.
 */

import { announce, destroyAnnouncer } from '@uniaria/core/dom';
import { beforeAll, expect } from 'vitest';
import { commands } from 'vitest/browser';

import type { ConformanceAdapter } from './contract';
import { runConformance } from './run';
import { defineConformance } from './scenario';
import { h, partName, renderTemplate } from './template';

const fixtureAdapter: ConformanceAdapter = {
  name: 'fixture',
  async mount({ component, props, template, events, record, container }) {
    let current = { ...props };
    container.appendChild(
      renderTemplate(template, document, component, {
        outsideParts: (owner) => (owner === 'fixture' ? ['trigger'] : []),
      }),
    );
    const root = container.querySelector<HTMLElement>(
      `[data-uni="${component}"]`,
    )!;
    const apply = () =>
      root.toggleAttribute('disabled', current.isDisabled === true);
    const onClick = (event: MouseEvent) => {
      if (events.includes('press')) record('press', { detail: event.detail });
    };
    root.addEventListener('click', onClick);
    apply();
    return {
      async setProps(next) {
        current = { ...current, ...next };
        apply();
      },
      state: () => ({ isDisabled: current.isDisabled === true }),
      async call(action) {
        throw new Error(`The button has no action "${action}".`);
      },
      renderCount: () => 0,
      async unmount() {
        root.removeEventListener('click', onClick);
        container.replaceChildren();
      },
    };
  },
};

interface FixtureProps {
  isDisabled: boolean;
}

interface FixtureState {
  isDisabled: boolean;
}

function track(element: Element, types: string[]) {
  const log: string[] = [];
  for (const type of types) {
    element.addEventListener(type, (event) => {
      const repeat = event instanceof KeyboardEvent && event.repeat;
      log.push(repeat ? `${type}:repeat` : type);
    });
  }
  return log;
}

const SPOT =
  'position: fixed; left: 200px; top: 200px; width: 9px; height: 9px';

// The pointer as an earlier test file leaves it.
beforeAll(async () => {
  const spot = document.createElement('div');
  spot.id = 'spot';
  spot.style.cssText = SPOT;
  document.body.append(spot);
  await commands.uniPointerMove('#spot', 'center');
  spot.remove();
});

const fixtureSuite = defineConformance<FixtureProps, FixtureState>(
  'fixture',
  ({ scenario, group }) => {
    scenario(
      'starts with the pointer away from where an earlier file left it',
      async ({ mount }) => {
        const mounted = await mount({
          template: h('button', { part: 'root', style: SPOT }, 'Save'),
        });
        const root = mounted.part();
        const log = track(root, ['pointerenter']);
        // A browser tells what opens under a resting pointer a little later.
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(root.matches(':hover')).toBe(false);
        expect(log).toEqual([]);
      },
    );

    scenario(
      'finds the root by data-uni, outside parts by data-uni-part, and other parts by data-element',
      async ({ mount }) => {
        const mounted = await mount({
          template: [
            h('button', { part: 'trigger' }, 'Open'),
            h(
              'button',
              { part: 'root' },
              h('span', { part: 'label' }, 'Save'),
              h(
                'span',
                { 'data-uni': 'other' },
                h('span', { 'data-element': 'Label' }, 'Nested'),
              ),
            ),
            h('span', { part: 'hint' }, 'Outside'),
          ],
        });
        const root = mounted.part();
        expect(root.tagName).toBe('BUTTON');
        expect(root.getAttribute('data-uni')).toBe('fixture');
        expect(root.hasAttribute('class')).toBe(false);
        expect(root.hasAttribute('data-element')).toBe(false);
        expect(mounted.parts('root')).toHaveLength(1);
        const trigger = mounted.part('trigger');
        expect(trigger.getAttribute('data-uni-part')).toBe('fixture-trigger');
        expect(trigger.hasAttribute('data-element')).toBe(false);
        expect(partName(trigger, 'fixture')).toBe('trigger');
        const label = mounted.part('label');
        expect(label.textContent).toBe('Save');
        expect(label.getAttribute('data-element')).toBe('Label');
        expect(partName(label, 'fixture')).toBe('label');
        // A part no root is around counts, as a root-less component's.
        expect(mounted.part('hint').textContent).toBe('Outside');
        const nested = mounted.container.querySelector(
          '[data-uni="other"] > span',
        )!;
        expect(partName(nested, 'fixture')).toBeUndefined();
        expect(() => mounted.part('missing')).toThrow(/found 0/);
      },
    );

    scenario('applies and updates props', async ({ mount }) => {
      const mounted = await mount({
        template: h('button', { part: 'root' }, 'Save'),
        props: { isDisabled: true },
      });
      expect(mounted.part().hasAttribute('disabled')).toBe(true);
      await mounted.setProps({ isDisabled: false });
      expect(mounted.part().hasAttribute('disabled')).toBe(false);
      expect(mounted.state()).toEqual({ isDisabled: false });
    });

    scenario(
      'create() calls what the run hands over, and fails for the rest',
      async ({ create }) => {
        const sum: number = create('add', 1, 2);
        expect(sum).toBe(3);
        expect(() => create('missing')).toThrow(/"missing" is not handed/);
      },
    );

    group('pointer', () => {
      scenario(
        'clicks with a real mouse and records events',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
            events: ['press'],
          });
          await pointer.click(mounted.part());
          expect(mounted.eventNames()).toEqual(['press']);
          expect(mounted.events[0]!.detail).toEqual({ detail: 1 });
        },
      );

      scenario(
        'holds the button while the pointer leaves and returns',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const root = mounted.part();
          const log = track(root, [
            'pointerdown',
            'pointerleave',
            'pointerenter',
            'pointerup',
          ]);
          await pointer.down(root);
          await pointer.moveOutside(root);
          await pointer.move(root);
          await pointer.up();
          // `down` moves onto the target first, so the log starts with an enter.
          expect(log).toEqual([
            'pointerenter',
            'pointerdown',
            'pointerleave',
            'pointerenter',
            'pointerup',
          ]);
        },
      );

      scenario(
        'leaves a button held at the end of a scenario',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          await pointer.down(mounted.part());
        },
      );

      scenario(
        'starts the next scenario with every button released',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const buttons: number[] = [];
          mounted
            .part()
            .addEventListener('pointerdown', (event) =>
              buttons.push(event.buttons),
            );
          await pointer.click(mounted.part());
          expect(buttons).toEqual([1]);
        },
      );

      scenario(
        'turns the wheel where the pointer is',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const deltas: number[] = [];
          mounted.part().addEventListener('wheel', (event) => {
            event.preventDefault();
            deltas.push(Math.sign(event.deltaY));
          });
          await pointer.move(mounted.part());
          await pointer.wheel({ deltaY: -100 });
          await pointer.wheel({ deltaY: 100 });
          await expect.poll(() => deltas).toEqual([-1, 1]);
        },
      );
    });

    group('keyboard', () => {
      scenario(
        'moves focus with Tab and Shift+Tab',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: [
              // WebKit tabs to buttons only when they have a tabindex.
              h('button', { part: 'root', tabindex: '0' }, 'One'),
              h('button', { id: 'two', tabindex: '0' }, 'Two'),
            ],
          });
          await keyboard.tab();
          expect(document.activeElement).toBe(mounted.part());
          await keyboard.tab();
          expect(document.activeElement?.id).toBe('two');
          await keyboard.tab({ isBackward: true });
          expect(document.activeElement).toBe(mounted.part());
        },
      );

      scenario(
        'sends a repeat while a key is held',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const log = track(mounted.part(), ['keydown', 'keyup']);
          mounted.part().focus();
          await keyboard.down('Shift');
          await keyboard.down('Shift');
          await keyboard.up('Shift');
          expect(log).toEqual(['keydown', 'keydown:repeat', 'keyup']);
        },
      );
    });

    group('touch', () => {
      scenario(
        'taps with a real finger',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const log: string[] = [];
          for (const type of ['pointerdown', 'pointerup', 'click']) {
            mounted.part().addEventListener(type, (event) => {
              log.push(`${type}:${(event as PointerEvent).pointerType}`);
            });
          }
          await touch.tap(mounted.part());
          expect(log).toEqual([
            'pointerdown:touch',
            'pointerup:touch',
            'click:touch',
          ]);
        },
        { needs: ['touch'] },
      );

      scenario(
        'turns a finger moving away into a scroll',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const log = track(mounted.part(), ['pointercancel', 'click']);
          await touch.down(mounted.part());
          await touch.moveOutside(mounted.part());
          await touch.up();
          expect(log).toEqual(['pointercancel']);
        },
        { needs: ['touch'] },
      );

      scenario(
        'leaves a finger down at the end of a scenario',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          await touch.down(mounted.part());
        },
        { needs: ['touch'] },
      );

      scenario(
        'starts the next scenario with no finger down',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: h('button', { part: 'root' }, 'Save'),
          });
          const touches: number[] = [];
          mounted
            .part()
            .addEventListener('touchstart', (event) =>
              touches.push(event.touches.length),
            );
          await touch.tap(mounted.part());
          expect(touches).toEqual([1]);
        },
        { needs: ['touch'] },
      );
    });

    scenario(
      'reads spoken output for the whole document',
      async ({ mount, spoken }) => {
        await mount({
          template: h('button', { part: 'root' }, 'Save'),
          props: { isDisabled: true },
        });
        const phrases = await spoken();
        expect(phrases[0]).toBe('document');
        expect(phrases).toContain('button, Save, disabled');
        expect(phrases.at(-1)).toBe('end of document');
      },
    );

    scenario(
      'hears what live regions announce after listening starts',
      async ({ mount, listen }) => {
        await mount({ template: h('button', { part: 'root' }, 'Save') });
        const region = document.createElement('div');
        region.setAttribute('aria-live', 'assertive');
        region.append('Before listening');
        document.body.append(region);
        try {
          const heard = await listen();
          const message = document.createElement('div');
          message.textContent = 'Saved';
          region.append(message);
          await expect.poll(heard).toEqual(['assertive: Saved']);
        } finally {
          region.remove();
        }
      },
    );

    group('live regions between scenarios', () => {
      scenario('one scenario leaves a message behind', async () => {
        const region = document.createElement('div');
        region.id = 'leftover-region';
        region.setAttribute('aria-live', 'polite');
        document.body.append(region);
        region.append('Left over');
      });

      scenario('the next one starts with the region empty', async () => {
        const region = document.getElementById('leftover-region');
        try {
          expect(region).not.toBeNull();
          expect(region!.childNodes).toHaveLength(0);
        } finally {
          region?.remove();
        }
      });
    });

    // A message the announcer still holds while its new container settles
    // (100 ms) must not land in the next scenario's listen() (#441).
    group('the announcer between scenarios', () => {
      scenario('one scenario ends with a message waiting', async () => {
        // A new container: the message waits for it to settle.
        destroyAnnouncer(document);
        announce('Left over', { politeness: 'polite' });
      });

      scenario(
        'the next one hears only its own messages',
        async ({ listen }) => {
          const heard = await listen();
          // Longer than the announcer's settle delay.
          await new Promise((resolve) => setTimeout(resolve, 300));
          expect(await heard()).toEqual([]);
          announce('Its own', { politeness: 'polite' });
          await expect.poll(heard).toEqual(['polite: Its own']);
        },
      );
    });

    // Alone in a page, a scenario is the first to use its announcer.
    scenario(
      'listen() hears a message at once from an announcer the page never used',
      async ({ listen }) => {
        destroyAnnouncer(document);
        const heard = await listen();
        announce('Saved');
        expect(await heard()).toEqual(['assertive: Saved']);
      },
    );

    scenario(
      'skips scenarios from a later phase',
      async () => {
        throw new Error('A phase 2 scenario ran in a phase 1 run.');
      },
      { phase: 2 },
    );
  },
);

runConformance(fixtureAdapter, [fixtureSuite], {
  phase: 1,
  exports: { add: (a: number, b: number) => a + b },
});
