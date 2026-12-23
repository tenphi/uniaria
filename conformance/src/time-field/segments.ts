/**
 * What the suites with a time in segments share (TimeField's, and
 * DateField's with a time): the markup of a field and readers of its places.
 */

import { h, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';

type AnyMounted = Pick<Mounted<object, object>, 'container'>;
type Field = Pick<
  Mounted<object, object>,
  'container' | 'part' | 'parts' | 'events'
>;

export interface FieldOptions {
  readonly label: string;
  /** How many places it renders. */
  readonly segments: number;
  readonly hasMessages?: boolean;
}

export const field = ({
  label,
  segments,
  hasMessages = false,
}: FieldOptions): TemplateElement =>
  h(
    'div',
    { part: 'root' },
    h('span', { part: 'label' }, label),
    h(
      'div',
      { part: 'wrapper', style: 'width: 600px; padding: 10px' },
      ...Array.from({ length: segments }, (_, index) => [
        h('input', {
          part: 'segment',
          'data-key': String(index),
          style: 'width: 40px',
        }),
        h('span', { part: 'separator', 'data-key': String(index) }),
      ]).flat(),
    ),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    ...(hasMessages ? [h('p', { part: 'error' }, 'Pick another time')] : []),
  );

/** Text fields around it, for Tab. */
export const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  node,
  h('input', { id: 'after', 'aria-label': 'After' }),
];

/** A form around it, with a submit and a reset button. */
export const inForm = (node: TemplateNode): TemplateNode =>
  h(
    'form',
    {},
    node,
    h('button', { type: 'submit', id: 'send' }, 'Send'),
    h('button', { type: 'reset', id: 'reset' }, 'Reset'),
  );

export const byId = (mounted: AnyMounted, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

/** The segment of a kind, wherever the language puts it. */
export function segment(
  mounted: AnyMounted,
  component: string,
  type: string,
): HTMLInputElement {
  const element = mounted.container.querySelector<HTMLInputElement>(
    `${partSelector(component, 'segment')}[data-type="${type}"]`,
  );
  if (!element) throw new Error(`No ${type} segment.`);
  return element;
}

const inUse = (mounted: Field, part: string) =>
  mounted.parts(part).filter((each) => !each.hidden);

/** The text of each place in use. */
export const texts = (mounted: Field) =>
  inUse(mounted, 'segment').map((each) => (each as HTMLInputElement).value);

/** What each place in use holds. */
export const types = (mounted: Field) =>
  inUse(mounted, 'segment').map((each) => each.dataset.type);

/** The whole value as the page shows it: "02:30 PM". */
export const shown = (mounted: Field) => {
  const separators = inUse(mounted, 'separator');
  return texts(mounted)
    .map((text, index) => text + separators[index]!.textContent)
    .join('');
};

/** Which part the focused segment holds, if one is focused. */
export const focusedType = (mounted: Field) => {
  const active = mounted.container.ownerDocument.activeElement as HTMLElement;
  return mounted.parts('segment').includes(active)
    ? active.dataset.type
    : undefined;
};

export const changes = (mounted: Field) =>
  mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);

/** Types text, a key per character. */
export async function typeText(
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  for (const char of text) await keyboard.press(char);
}

/** Empties every segment with Delete. */
export async function empty(
  mounted: Field,
  keyboard: KeyboardInput,
): Promise<void> {
  for (const each of inUse(mounted, 'segment')) {
    each.focus();
    await keyboard.press('Delete');
  }
}

/**
 * A synthetic clipboard event: not every engine lets a test use the real
 * clipboard. Firefox empties the data such an event is constructed with, so
 * it goes on the event itself.
 */
export function clipboard(
  type: 'paste' | 'copy' | 'cut',
  input: HTMLInputElement,
  text = '',
): string {
  const clipboardData = new DataTransfer();
  if (text) clipboardData.setData('text/plain', text);
  const event = new ClipboardEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  input.dispatchEvent(event);
  return clipboardData.getData('text/plain');
}

export const lefts = (elements: readonly HTMLElement[]) =>
  elements.map((each) => Math.round(each.getBoundingClientRect().left));

export const ascending = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b);

/** Long enough for an announcement to reach its live region and be heard. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 500));

/** Where a screen reader says the wrong digit, so UniAria says the text. */
export const isApple = () => /^(Mac|iPhone|iPad)/i.test(navigator.platform);
