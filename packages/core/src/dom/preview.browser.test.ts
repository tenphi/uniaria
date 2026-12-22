import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { createInstance, defineBehavior } from '../runtime';
import type { ChangeDetails } from '../runtime';
import { destroyAnnouncer } from './announcer';
import { createHostBinder } from './host-binder';
import { changeOf } from './change';
import { isConsumedClick } from './consumed-click';
import { createPreview } from './preview';
import type { Preview, PreviewOptions } from './preview';
import { createRovingFocus } from './roving-focus';
import { mergePartProps } from './types';

/** Real input, from the commands `@uniaria/testing` registers. */
const input = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
  uniKeyDown(key: string): Promise<void>;
  uniKeyUp(key: string): Promise<void>;
};

const stops: (() => void)[] = [];

// The mouse stays where the last test left it: park it far from the
// options, so they don't start hovered.
beforeEach(async () => {
  const parking = document.createElement('div');
  parking.id = 'parking';
  parking.setAttribute(
    'style',
    'position: fixed; right: 0; bottom: 0; width: 10px; height: 10px',
  );
  document.body.append(parking);
  await input.uniPointerMove('#parking', 'center');
  parking.remove();
});

afterEach(async () => {
  // Lets go of a button a failed test left down.
  await input.uniPointerUp('left');
  for (const stop of stops.splice(0)) stop();
  destroyAnnouncer();
  document.body.replaceChildren();
});

async function press(key: string) {
  await input.uniKeyDown(key);
  await input.uniKeyUp(key);
}

const option = (key: string) => `[data-key="${key}"]`;

const FONTS = [
  { key: 'sans', textValue: 'Sans' },
  { key: 'serif', textValue: 'Serif' },
  { key: 'mono', textValue: 'Mono' },
  { key: 'hand', textValue: 'Handwriting', isDisabled: true },
];

interface Change {
  readonly key: string | null;
  readonly reason: string;
  readonly source: string;
}

interface MountOptions extends Partial<PreviewOptions> {
  /** Previews `onPreviewChange` refuses. */
  readonly refused?: readonly string[];
  /** A button inside the group part, after the options. */
  readonly hasGroupButton?: boolean;
}

/**
 * A font picker: four 40px options in a column, Handwriting disabled,
 * with roving focus on the arrows, as a consumer would build it. The
 * value, Sans at first, is the definition's own state; `previews` and `choices` record
 * each change with its details.
 */
function mount({
  refused = [],
  hasGroupButton = false,
  ...options
}: MountOptions = {}) {
  const previews: Change[] = [];
  const choices: Change[] = [];
  const record = (list: Change[], key: string | null, change: ChangeDetails) =>
    list.push({ key, reason: change.reason, source: change.source });
  const fonts = defineBehavior({
    name: 'fonts',
    parts: ['root'],
    itemParts: ['option'],
    props: {},
    setup(ctx) {
      const chosen = ctx.state<string | null>('sans');
      // Declared before the preview, which the arrows' `onMove` calls.
      const api: { preview?: Preview } = {};
      const roving = createRovingFocus(ctx, {
        items: () => FONTS,
        part: 'option',
        axis: () => 'vertical',
        initialKey: () => chosen.get(),
        onMove: (key, event) =>
          api.preview?.show(key, changeOf('navigation', event)),
      });
      const preview = createPreview(ctx, {
        item: 'option',
        value: () => chosen.get(),
        onChoose(key, change) {
          record(choices, key, change);
          chosen.set(key);
        },
        onPreviewChange(key, change) {
          if (key !== null && refused.includes(key)) change.cancel();
          record(previews, key, change);
        },
        isDisabled: (key) =>
          FONTS.find((font) => font.key === key)!.isDisabled === true,
        label: (key) => FONTS.find((font) => font.key === key)!.textValue,
        ...options,
      });
      api.preview = preview;
      return { roving, preview, chosen };
    },
    expose: ({ api }) => ({ value: api.chosen.get() }),
    connect: ({ api }) => ({
      root: mergePartProps(api.roving.rootProps(), {
        attrs: { role: 'listbox' },
      }),
    }),
    connectItem: ({ api }, _part, key) =>
      mergePartProps(api.roving.itemProps(key), api.preview.itemProps(key), {
        attrs: {
          role: 'option',
          'aria-selected': String(api.chosen.get() === key),
        },
      }),
  });
  const host = document.createElement('uni-fonts');
  const root = document.createElement('div');
  root.setAttribute('aria-label', 'Font');
  root.setAttribute('style', 'width: 200px');
  const elements = new Map<string, HTMLElement>();
  for (const font of FONTS) {
    const element = document.createElement('div');
    element.dataset.key = font.key;
    element.textContent = font.textValue;
    element.setAttribute('style', 'height: 40px');
    root.append(element);
    elements.set(font.key, element);
  }
  const groupButton = document.createElement('button');
  groupButton.textContent = 'Keep';
  if (hasGroupButton) root.append(groupButton);
  const outside = document.createElement('button');
  outside.textContent = 'Outside';
  host.append(root);
  document.body.append(host, outside);
  const instance = createInstance(fonts, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [key, element] of elements) {
    binder.attachItem('option', key, element);
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const api = instance.api as unknown as {
    preview: Preview;
    chosen: { get(): string | null };
  };
  const previewing = () =>
    [...elements]
      .filter(([, element]) => element.hasAttribute('data-previewing'))
      .map(([key]) => key);
  return {
    api,
    preview: api.preview,
    value: () => api.chosen.get(),
    previews,
    choices,
    elements,
    outside,
    groupButton,
    previewing,
    instance,
  };
}

/** The messages in the polite live region. */
const politeMessages = () =>
  [
    ...(document.querySelector('[data-uni-live-announcer] [aria-live="polite"]')
      ?.children ?? []),
  ].map((node) => node.textContent ?? '');

function pointer(
  type: string,
  target: Element,
  init: PointerEventInit = {},
): PointerEvent {
  const box = target.getBoundingClientRect();
  const event = new PointerEvent(type, {
    pointerId: 9,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: box.left + box.width / 2,
    clientY: box.top + box.height / 2,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('createPreview with a mouse', () => {
  it('previews the option under the pointer, and nothing in between options', async () => {
    const { preview, previews, previewing } = mount();
    await input.uniPointerMove(option('serif'), 'center');
    expect(preview.previewKey()).toBe('serif');
    expect(previewing()).toEqual(['serif']);
    await input.uniPointerMove(option('mono'), 'center');
    expect(preview.previewKey()).toBe('mono');
    expect(previewing()).toEqual(['mono']);
    expect(previews).toEqual([
      { key: 'serif', reason: 'hover', source: 'mouse' },
      { key: 'mono', reason: 'hover', source: 'mouse' },
    ]);
  });

  it('puts the page back when the pointer leaves the options', async () => {
    const { preview, previews } = mount();
    await input.uniPointerMove(option('serif'), 'center');
    await input.uniPointerMove(option('hand'), 'outside');
    expect(preview.previewKey()).toBeNull();
    expect(previews.at(-1)).toEqual({
      key: null,
      reason: 'hover',
      source: 'mouse',
    });
  });

  it('previews neither the chosen option nor a disabled one', async () => {
    const { preview, previews } = mount();
    await input.uniPointerMove(option('sans'), 'center');
    expect(preview.previewKey()).toBeNull();
    expect(previews).toEqual([]);
    // On the way, the pointer crosses Mono, which previews until it leaves.
    await input.uniPointerMove(option('hand'), 'center');
    expect(preview.previewKey()).toBeNull();
    const keys = previews.map(({ key }) => key);
    expect(keys).not.toContain('sans');
    expect(keys).not.toContain('hand');
  });

  it('leaves hovering out with shouldPreviewOnHover', async () => {
    const { preview } = mount({ shouldPreviewOnHover: () => false });
    await input.uniPointerMove(option('serif'), 'center');
    expect(preview.previewKey()).toBeNull();
  });

  it('chooses the option a click lets go on, once, and ends the preview', async () => {
    const { preview, value, choices, previews, elements } = mount();
    const clicks: boolean[] = [];
    elements
      .get('serif')!
      .addEventListener('click', (event) =>
        clicks.push(isConsumedClick(event)),
      );
    await input.uniPointerDown(option('serif'), 'left');
    expect(preview.isSliding()).toBe(true);
    await input.uniPointerUp('left');
    expect(value()).toBe('serif');
    expect(preview.previewKey()).toBeNull();
    expect(preview.isSliding()).toBe(false);
    expect(choices).toEqual([
      { key: 'serif', reason: 'option', source: 'mouse' },
    ]);
    expect(previews.at(-1)).toMatchObject({ key: null, reason: 'option' });
    // The release chose: its click is consumed, so nothing chooses again.
    expect(clicks).toEqual([true]);
    expect(document.activeElement).toBe(elements.get('serif'));
    expect(elements.get('serif')!.matches(':focus-visible')).toBe(false);
  });

  it('previews each option a press slides over and chooses the one it lets go on', async () => {
    const { preview, value, previews, choices } = mount({
      shouldPreviewOnHover: () => false,
    });
    await input.uniPointerDown(option('serif'), 'left');
    expect(preview.previewKey()).toBe('serif');
    await input.uniPointerMove(option('mono'), 'center');
    expect(preview.previewKey()).toBe('mono');
    // Over the disabled option, nothing previews.
    await input.uniPointerMove(option('hand'), 'center');
    expect(preview.previewKey()).toBeNull();
    await input.uniPointerMove(option('mono'), 'center');
    await input.uniPointerUp('left');
    expect(value()).toBe('mono');
    expect(previews.map(({ key, reason }) => [key, reason])).toEqual([
      ['serif', 'drag'],
      ['mono', 'drag'],
      [null, 'drag'],
      ['mono', 'drag'],
      [null, 'option'],
    ]);
    expect(choices).toEqual([
      { key: 'mono', reason: 'option', source: 'mouse' },
    ]);
  });

  it('puts the page back for a slide let go off the options', async () => {
    const { preview, value, previews, choices } = mount();
    await input.uniPointerDown(option('serif'), 'left');
    await input.uniPointerMove(option('hand'), 'outside');
    expect(preview.previewKey()).toBeNull();
    await input.uniPointerUp('left');
    expect(value()).toBe('sans');
    expect(choices).toEqual([]);
    expect(previews.at(-1)).toMatchObject({ key: null, reason: 'drag' });
  });

  it('chooses nothing for a slide let go on the disabled option', async () => {
    const { preview, value } = mount({ shouldPreviewOnHover: () => false });
    await input.uniPointerDown(option('serif'), 'left');
    await input.uniPointerMove(option('hand'), 'center');
    await input.uniPointerUp('left');
    expect(value()).toBe('sans');
    expect(preview.previewKey()).toBeNull();
  });

  it('ends a slide on Escape, and its release chooses nothing', async () => {
    const { preview, value, previews, elements } = mount({
      shouldPreviewOnHover: () => false,
    });
    let isEscapeHandled = false;
    document.addEventListener(
      'keydown',
      (event) => (isEscapeHandled = event.defaultPrevented),
    );
    const clicks: boolean[] = [];
    document.addEventListener('click', (event) =>
      clicks.push(event.defaultPrevented),
    );
    await input.uniPointerDown(option('serif'), 'left');
    await input.uniPointerMove(option('mono'), 'center');
    await press('Escape');
    expect(isEscapeHandled).toBe(true);
    expect(preview.previewKey()).toBeNull();
    expect(previews.at(-1)).toMatchObject({ key: null, reason: 'escape' });
    expect(preview.isSliding()).toBe(false);
    await input.uniPointerMove(option('sans'), 'center');
    expect(preview.previewKey()).toBeNull();
    await input.uniPointerUp('left');
    expect(value()).toBe('sans');
    expect(clicks.every(Boolean)).toBe(true);
    expect(elements.get('mono')!.hasAttribute('data-previewing')).toBe(false);
  });

  it('lets onPreviewChange refuse a preview', async () => {
    const { preview, previews } = mount({ refused: ['mono'] });
    await input.uniPointerMove(option('serif'), 'center');
    await input.uniPointerMove(option('mono'), 'center');
    expect(preview.previewKey()).toBe('serif');
    expect(previews.at(-1)).toMatchObject({ key: 'mono', reason: 'hover' });
  });
});

describe('createPreview from the keyboard', () => {
  it('previews where the arrows move focus, announces it, and Enter keeps it', async () => {
    const { preview, value, previews, choices, elements } = mount();
    elements.get('sans')!.focus();
    await press('ArrowDown');
    expect(document.activeElement).toBe(elements.get('serif'));
    expect(preview.previewKey()).toBe('serif');
    expect(previews).toEqual([
      { key: 'serif', reason: 'navigation', source: 'keyboard' },
    ]);
    await expect
      .poll(politeMessages)
      .toEqual(['Previewing Serif. Enter to keep it.']);
    await press('Enter');
    expect(value()).toBe('serif');
    expect(preview.previewKey()).toBeNull();
    expect(choices).toEqual([
      { key: 'serif', reason: 'option', source: 'keyboard' },
    ]);
  });

  it('words the announcement with message', async () => {
    const { elements } = mount({
      message: (label) => `Trying ${label}.`,
    });
    elements.get('sans')!.focus();
    await press('ArrowDown');
    await expect.poll(politeMessages).toEqual(['Trying Serif.']);
  });

  it('puts the page back on Escape, and leaves Escape alone with nothing previewed', async () => {
    const { preview, value, previews, elements } = mount();
    const prevented: boolean[] = [];
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') prevented.push(event.defaultPrevented);
    });
    elements.get('sans')!.focus();
    await press('ArrowDown');
    await press('Escape');
    expect(preview.previewKey()).toBeNull();
    expect(value()).toBe('sans');
    expect(previews.at(-1)).toEqual({
      key: null,
      reason: 'escape',
      source: 'keyboard',
    });
    await press('Escape');
    expect(prevented).toEqual([true, false]);
  });

  it('chooses the focused option on Space when nothing is previewed', async () => {
    const { value, elements } = mount();
    elements.get('mono')!.focus();
    await press(' ');
    expect(value()).toBe('mono');
  });

  it('chooses nothing on Enter on the disabled option', async () => {
    const { value, elements } = mount();
    elements.get('hand')!.focus();
    await press('Enter');
    expect(value()).toBe('sans');
  });

  it('puts the page back when focus leaves the options, and not when it moves between them', async () => {
    const { preview, previews, elements } = mount();
    elements.get('sans')!.focus();
    await press('ArrowDown');
    await press('ArrowDown');
    expect(preview.previewKey()).toBe('mono');
    await press('Tab');
    expect(preview.previewKey()).toBeNull();
    expect(previews.map(({ key, reason }) => [key, reason])).toEqual([
      ['serif', 'navigation'],
      ['mono', 'navigation'],
      [null, 'blur'],
    ]);
  });

  it('keeps the preview while focus stays inside the group part', async () => {
    const { preview, groupButton, elements } = mount({
      group: 'root',
      hasGroupButton: true,
    });
    elements.get('sans')!.focus();
    await press('ArrowDown');
    groupButton.focus();
    expect(preview.previewKey()).toBe('serif');
  });
});

describe('createPreview with touch', () => {
  it('gives the options touch-action: none unless they have their own', () => {
    const { elements } = mount();
    expect(elements.get('sans')!.style.touchAction).toBe('none');
  });

  it('slides a finger across the options and chooses where it lifts', () => {
    const { preview, value, previews, elements } = mount();
    const at = (key: string) => elements.get(key)!;
    pointer('pointerdown', at('serif'));
    expect(preview.previewKey()).toBe('serif');
    pointer('pointermove', at('mono'));
    expect(preview.previewKey()).toBe('mono');
    pointer('pointerup', at('mono'));
    expect(value()).toBe('mono');
    expect(previews[0]).toEqual({
      key: 'serif',
      reason: 'drag',
      source: 'touch',
    });
  });

  it('puts the page back when the browser takes the pointer', () => {
    const { preview, value, previews, elements } = mount();
    pointer('pointerdown', elements.get('serif')!);
    pointer('pointercancel', elements.get('serif')!);
    expect(preview.previewKey()).toBeNull();
    expect(preview.isSliding()).toBe(false);
    expect(value()).toBe('sans');
    expect(previews.at(-1)).toMatchObject({ key: null, reason: 'drag' });
  });

  it('leaves a finger to scroll and a tap to click without touch in slidePointerTypes', () => {
    const { preview, value, elements } = mount({
      slidePointerTypes: ['mouse', 'pen'],
    });
    const serif = elements.get('serif')!;
    expect(serif.style.touchAction).toBe('');
    const down = pointer('pointerdown', serif);
    expect(down.defaultPrevented).toBe(false);
    expect(preview.previewKey()).toBeNull();
    serif.click();
    expect(value()).toBe('serif');
  });
});

describe('createPreview from code', () => {
  it('shows, clears and chooses with the action reason', () => {
    const { preview, value, previews, choices } = mount();
    expect(preview.show('mono')).toBe(true);
    expect(preview.show('mono')).toBe(false);
    expect(preview.show('hand')).toBe(true);
    expect(preview.previewKey()).toBeNull();
    expect(preview.clear()).toBe(false);
    preview.show('serif');
    expect(preview.choose()).toBe(true);
    expect(value()).toBe('serif');
    expect(preview.choose()).toBe(false);
    expect(previews.map(({ key, reason }) => [key, reason])).toEqual([
      ['mono', 'action'],
      [null, 'action'],
      ['serif', 'action'],
      [null, 'action'],
    ]);
    expect(choices).toEqual([
      { key: 'serif', reason: 'action', source: 'programmatic' },
    ]);
  });

  it('keeps a preview of its own controlled through preview()', () => {
    let held: string | null = 'mono';
    const { preview, previewing } = mount({
      preview: () => held,
      onPreviewChange: (key) => {
        held = key;
      },
    });
    expect(preview.previewKey()).toBe('mono');
    expect(previewing()).toEqual(['mono']);
    preview.show('serif');
    expect(preview.previewKey()).toBe('serif');
  });

  it('ends a slide and puts the page back when the instance stops', async () => {
    const { preview, instance } = mount();
    await input.uniPointerDown(option('serif'), 'left');
    expect(preview.previewKey()).toBe('serif');
    instance.stop();
    expect(preview.previewKey()).toBeNull();
    expect(preview.isSliding()).toBe(false);
  });
});
