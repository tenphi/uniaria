/**
 * FileField conformance, step 1 of the spec
 * (`packages/core/src/components/file-field/spec.md`), decided by the
 * coordinating session, delegated by @tenphi on 2026-12-24: choosing files
 * through the browser's own input, laid over a label that looks like the
 * button. Its anatomy, the press, the value and choosing again, the checks and
 * refused files, removing, the actions, what is announced, the agent bridge
 * and spoken output, then the field in UniAria's Form. Phase 61.
 *
 * No real dialog opens: a scenario hears the `click` that would open one,
 * then prevents it, and writes the chosen files into the input with the
 * events a browser sends. Files that are in the input before the component
 * starts, and an element that reads `accept` and `multiple` from its markup,
 * are left to browser tests. Dropping and pasting are step 2.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateElement } from '@uniaria/testing';
import { expect } from 'vitest';

import type { FormProps, FormState, FormValues } from '../form/types';
import type {
  FileFieldItem,
  FileFieldProps,
  FileFieldState,
  FileRejection,
} from './types';

const COMPONENT = 'file-field';

type MountedFiles = Mounted<FileFieldProps, FileFieldState>;

const PHASE = { phase: 61 } as const;
const SCREEN_READER = { phase: 61, needs: ['screenReader'] } as const;
const EVENTS = ['valueChange', 'filesChange', 'filesReject'];

/** The named parts, all of which carry the field's state. */
const PARTS = [
  'root',
  'label',
  'trigger',
  'input',
  'value',
  'list',
  'clear',
  'description',
  'error',
] as const;

const TIME = Date.UTC(2026, 11, 24);

/** A file of `size` bytes, last changed at a fixed time. */
const file = (name: string, type = '', size = 3, lastModified = TIME): File =>
  new File(['x'.repeat(size)], name, { type, lastModified });

const pdf = (name = 'report.pdf', size = 3) =>
  file(name, 'application/pdf', size);
const png = (name = 'photo.png', size = 3) => file(name, 'image/png', size);

interface FieldOptions {
  /** The keys of the items to render, each with its `remove` button. */
  readonly keys?: readonly string[];
  readonly input?: Readonly<Record<string, string>>;
}

function field({ keys = [], input = {} }: FieldOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Attachments'),
    h(
      'label',
      { part: 'trigger', style: 'display: inline-block; padding: 10px' },
      'Choose files',
      h('span', { id: 'icon', 'aria-hidden': 'true' }, ' ↑'),
      h('input', { part: 'input', type: 'file', ...input }),
    ),
    h('span', { part: 'value' }),
    h(
      'ul',
      { part: 'list' },
      ...keys.map((key) =>
        h(
          'li',
          { part: 'item', 'data-key': key },
          h('button', { part: 'remove', 'data-key': key }, '×'),
        ),
      ),
    ),
    h('button', { part: 'clear' }, 'Clear'),
    h('p', { part: 'description' }, 'Up to 5 MB each'),
    h('p', { part: 'error' }, h('span', { part: 'errorText' })),
  );
}

const inputOf = (mounted: MountedFiles) =>
  mounted.part('input') as HTMLInputElement;

const names = (files: Iterable<File> | null) =>
  Array.from(files ?? [], ({ name }) => name);

const namesOf = (mounted: MountedFiles) => names(mounted.state().value);

const fileList = (files: readonly File[]): FileList => {
  const data = new DataTransfer();
  for (const each of files) data.items.add(each);
  return data.files;
};

/** What the browser does once a person chose `files` in the dialog. */
function choose(input: HTMLInputElement, ...files: readonly File[]): void {
  input.files = fileList(files);
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

const pick = (mounted: MountedFiles, ...files: readonly File[]) =>
  choose(inputOf(mounted), ...files);

const details = <T>(mounted: MountedFiles, name: string) =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail as T);

const reasons = (mounted: MountedFiles) =>
  mounted.state().rejections.map(({ reason }) => reason);

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/**
 * Counts the dialogs that would open, and opens none: `click`s on the input
 * that reach the window without being prevented. `seen` reads the input as
 * the browser does then.
 */
async function countingDialogs(
  input: HTMLInputElement,
  run: (dialogs: () => number) => Promise<void>,
  seen: (input: HTMLInputElement) => void = () => undefined,
): Promise<void> {
  let count = 0;
  const onClick = (event: MouseEvent) => {
    if (event.target !== input || event.defaultPrevented) return;
    count += 1;
    seen(input);
    event.preventDefault();
  };
  window.addEventListener('click', onClick);
  try {
    await run(() => count);
  } finally {
    window.removeEventListener('click', onClick);
  }
}

const withAttribute = (mounted: MountedFiles, attribute: string) =>
  PARTS.filter((part) => mounted.part(part).hasAttribute(attribute));

export const fileFieldConformance = defineConformance<
  FileFieldProps,
  FileFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the native input is the control, named by the label and the trigger',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            accept: 'image/*,.pdf',
            allowsMultiple: true,
            name: 'files',
          },
        });
        const input = inputOf(mounted);
        expect(input.type).toBe('file');
        expect(input.multiple).toBe(true);
        expect(input.accept).toBe('image/*,.pdf');
        expect(input.name).toBe('files');
        // Against the browser's own tooltip.
        expect(input.getAttribute('title')).toBe('');
        expect(input.getAttribute('aria-labelledby')).toBe(
          `${mounted.part('label').id} ${mounted.part('trigger').id}`,
        );
        expect(input.getAttribute('aria-describedby')).toBe(
          mounted.part('description').id,
        );
        const list = mounted.part('list');
        expect(list.getAttribute('role')).toBe('list');
        expect(list.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(mounted.part('value').getAttribute('aria-hidden')).toBe('true');
      },
      PHASE,
    );

    scenario(
      'takes one file by default, and any',
      async ({ mount }) => {
        const mounted = await mount({ template: field() });
        expect(inputOf(mounted).multiple).toBe(false);
        expect(inputOf(mounted).hasAttribute('accept')).toBe(false);
        await mounted.setProps({ allowsMultiple: true, accept: '.csv' });
        expect(inputOf(mounted).multiple).toBe(true);
        expect(inputOf(mounted).accept).toBe('.csv');
      },
      PHASE,
    );

    scenario(
      'a title and a capture of your own stay on the input',
      async ({ mount }) => {
        const mounted = await mount({
          template: field({
            input: { title: 'From your computer', capture: 'environment' },
          }),
        });
        expect(inputOf(mounted).title).toBe('From your computer');
        expect(inputOf(mounted).getAttribute('capture')).toBe('environment');
      },
      PHASE,
    );

    scenario(
      'the input lies over the trigger, unseen',
      async ({ mount }) => {
        const mounted = await mount({ template: field() });
        const input = inputOf(mounted);
        const trigger = mounted.part('trigger');
        const over = input.getBoundingClientRect();
        const box = trigger.getBoundingClientRect();
        for (const side of ['left', 'top', 'width', 'height'] as const) {
          expect(Math.abs(over[side] - box[side])).toBeLessThan(1);
        }
        expect(getComputedStyle(input).opacity).toBe('0');
        expect(getComputedStyle(trigger).position).toBe('relative');
        const target = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        expect(target).toBe(input);
      },
      PHASE,
    );

    scenario(
      'every part says that it is empty, full, required, disabled and read-only',
      async ({ mount }) => {
        const report = pdf();
        const mounted = await mount({
          template: field({ keys: ['a'] }),
          props: { allowsMultiple: true, maxFiles: 1 },
        });
        expect(withAttribute(mounted, 'data-empty')).toEqual(PARTS);
        expect(withAttribute(mounted, 'data-full')).toEqual([]);
        await mounted.setProps({ value: [report], isRequired: true });
        expect(withAttribute(mounted, 'data-empty')).toEqual([]);
        expect(withAttribute(mounted, 'data-full')).toEqual(PARTS);
        expect(withAttribute(mounted, 'data-required')).toEqual(PARTS);
        expect(mounted.state().isFull).toBe(true);
        expect(mounted.part('item').hasAttribute('data-full')).toBe(false);
        await mounted.setProps({ isDisabled: true, isReadOnly: true });
        expect(withAttribute(mounted, 'data-disabled')).toEqual(PARTS);
        expect(withAttribute(mounted, 'data-readonly')).toEqual(PARTS);
        for (const part of ['item', 'remove']) {
          expect(mounted.part(part).hasAttribute('data-disabled')).toBe(true);
          expect(mounted.part(part).hasAttribute('data-readonly')).toBe(true);
        }
      },
      PHASE,
    );

    scenario(
      'a single field is never full',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { value: [pdf()] },
        });
        expect(mounted.state().isFull).toBe(false);
        expect(withAttribute(mounted, 'data-full')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'focus shows on the root and the trigger, and a button keeps its own',
      async ({ mount, create, keyboard }) => {
        const report = pdf();
        const key = create<string>('getFileKey', report);
        const mounted = await mount({
          template: field({ keys: [key] }),
          props: { defaultValue: [report] },
        });
        const focused = () =>
          [...PARTS, 'remove' as const].filter((part) =>
            mounted.part(part).hasAttribute('data-focus-visible'),
          );
        await keyboard.tab();
        expect(document.activeElement).toBe(inputOf(mounted));
        expect(focused()).toEqual(['root', 'trigger']);
        expect(mounted.state()).toMatchObject({
          isFocused: true,
          isFocusVisible: true,
        });
        await keyboard.tab();
        expect(document.activeElement).toBe(mounted.part('remove'));
        expect(focused()).toEqual(['remove']);
        expect(mounted.state().isFocused).toBe(false);
        await keyboard.tab();
        expect(document.activeElement).toBe(mounted.part('clear'));
        expect(focused()).toEqual(['clear']);
      },
      PHASE,
    );
  });

  group('the press', () => {
    scenario(
      'a press on the trigger or the label opens the dialog and focuses the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: field() });
        const input = inputOf(mounted);
        await countingDialogs(input, async (dialogs) => {
          await pointer.click(mounted.part('trigger'));
          expect(dialogs()).toBe(1);
          expect(document.activeElement).toBe(input);
          expect(
            mounted.part('trigger').hasAttribute('data-focus-visible'),
          ).toBe(false);
          input.blur();
          await pointer.click(mounted.part('label'));
          expect(dialogs()).toBe(2);
          expect(document.activeElement).toBe(input);
        });
      },
      PHASE,
    );

    scenario(
      'a press that moves over the text opens it too, and selects nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: field() });
        await countingDialogs(inputOf(mounted), async (dialogs) => {
          await pointer.down(mounted.part('trigger'));
          await pointer.move(
            mounted.container.querySelector<HTMLElement>('#icon')!,
          );
          await pointer.up();
          expect(dialogs()).toBe(1);
          expect(String(getSelection())).toBe('');
        });
      },
      PHASE,
    );

    scenario(
      'Space opens it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: field() });
        await countingDialogs(inputOf(mounted), async (dialogs) => {
          await keyboard.tab();
          await keyboard.press('Space');
          expect(dialogs()).toBe(1);
        });
      },
      PHASE,
    );

    scenario(
      'read-only, nothing opens it, and the files stay submitted',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: h('form', { id: 'form' }, field()),
          props: {
            defaultValue: [pdf()],
            isReadOnly: true,
            name: 'files',
          },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect(input.getAttribute('aria-disabled')).toBe('true');
        await countingDialogs(input, async (dialogs) => {
          await pointer.click(mounted.part('trigger'));
          await pointer.click(mounted.part('label'));
          expect(document.activeElement).toBe(input);
          await keyboard.press('Space');
          await mounted.call('open');
          expect(dialogs()).toBe(0);
        });
        // A dialog that was open as it turned read-only.
        pick(mounted, png());
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(names(input.files)).toEqual(['report.pdf']);
        expect(mounted.eventNames()).toEqual([]);
        const form = mounted.container.querySelector('form')!;
        expect(names(new FormData(form).getAll('files') as File[])).toEqual([
          'report.pdf',
        ]);
      },
      PHASE,
    );

    scenario(
      'disabled, the input is, and every way to change the files is refused',
      async ({ mount, create }) => {
        const report = pdf();
        const key = create<string>('getFileKey', report);
        const mounted = await mount({
          template: field({ keys: [key] }),
          props: { defaultValue: [report], isDisabled: true },
          events: EVENTS,
        });
        expect(inputOf(mounted).disabled).toBe(true);
        expect((mounted.part('remove') as HTMLButtonElement).disabled).toBe(
          true,
        );
        expect(mounted.part('clear').hidden).toBe(true);
        await countingDialogs(inputOf(mounted), async (dialogs) => {
          await mounted.call('open');
          expect(dialogs()).toBe(0);
        });
        await mounted.call('addFiles', [png()]);
        await mounted.call('removeFile', key);
        await mounted.call('clear');
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );
  });

  group('the value', () => {
    scenario(
      'a chosen file is the value, shown, in the input, and renders nothing',
      async ({ mount, create }) => {
        const changes: string[] = [];
        const mounted = await mount({
          template: field(),
          props: {
            onValueChange: (_files, { reason }) => void changes.push(reason),
          },
          events: EVENTS,
        });
        expect(mounted.part('value').textContent).toBe('No file chosen');
        const renders = mounted.renderCount();
        const report = pdf();
        pick(mounted, report);
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(mounted.part('value').textContent).toBe('report.pdf');
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        expect(mounted.eventNames().sort()).toEqual([
          'filesChange',
          'valueChange',
        ]);
        const [held] = mounted.state().value;
        const [items] = details<readonly FileFieldItem[]>(
          mounted,
          'filesChange',
        );
        expect(items).toEqual([
          { key: create<string>('getFileKey', held), file: held },
        ]);
        expect(changes).toEqual(['input']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a second choice replaces a single file, and adds to several',
      async ({ mount }) => {
        const mounted = await mount({ template: field() });
        pick(mounted, pdf());
        pick(mounted, png());
        expect(namesOf(mounted)).toEqual(['photo.png']);
        await mounted.setProps({ allowsMultiple: true });
        pick(mounted, pdf());
        pick(mounted, pdf('b.pdf'), pdf('a.pdf'));
        const all = ['photo.png', 'report.pdf', 'b.pdf', 'a.pdf'];
        expect(namesOf(mounted)).toEqual(all);
        // The input holds them all, not the last choice.
        expect(names(inputOf(mounted).files)).toEqual(all);
        expect(mounted.part('value').textContent).toBe('4 files');
      },
      PHASE,
    );

    scenario(
      'the change listeners of the page find every file in the input',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true },
        });
        const seen: string[][] = [];
        const onChange = (event: Event) =>
          seen.push(names((event.target as HTMLInputElement).files));
        document.addEventListener('change', onChange);
        pick(mounted, pdf());
        pick(mounted, png());
        document.removeEventListener('change', onChange);
        expect(seen).toEqual([['report.pdf'], ['report.pdf', 'photo.png']]);
      },
      PHASE,
    );

    scenario(
      'a form already sends the files while the change is reported',
      async ({ mount }) => {
        const sent: string[][] = [];
        const mounted = await mount({
          template: h('form', null, field()),
          props: {
            name: 'files',
            allowsMultiple: true,
            onValueChange: () => {
              const form = document.querySelector('form')!;
              sent.push(names(new FormData(form).getAll('files') as File[]));
            },
          },
        });
        pick(mounted, pdf());
        await mounted.call('addFiles', [png()]);
        expect(sent).toEqual([['report.pdf'], ['report.pdf', 'photo.png']]);
      },
      PHASE,
    );

    scenario(
      'the same file again is skipped without an error, also when full',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, maxFiles: 2 },
          events: EVENTS,
        });
        pick(mounted, pdf(), png());
        const before = mounted.state().value;
        mounted.clearEvents();
        // Another object for the same file, as a browser makes.
        pick(mounted, pdf());
        expect(mounted.state().value).toEqual(before);
        expect(names(inputOf(mounted).files)).toEqual([
          'report.pdf',
          'photo.png',
        ]);
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().rejections).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a file that differs in its name, size, type or time is another one',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true },
        });
        pick(mounted, file('a', 'text/plain', 3));
        pick(mounted, file('b', 'text/plain', 3));
        pick(mounted, file('a', 'text/plain', 4));
        pick(mounted, file('a', 'text/csv', 3));
        pick(mounted, file('a', 'text/plain', 3, TIME + 1000));
        expect(mounted.state().value).toHaveLength(5);
      },
      PHASE,
    );

    scenario(
      'an empty change and a cancelled dialog remove nothing',
      async ({ mount }) => {
        const mounted = await mount({ template: field(), events: EVENTS });
        pick(mounted, pdf());
        mounted.clearEvents();
        pick(mounted);
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        inputOf(mounted).dispatchEvent(new Event('cancel', { bubbles: true }));
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a file that changed on disk replaces the old one of a single field',
      async ({ mount }) => {
        const mounted = await mount({ template: field(), events: EVENTS });
        pick(mounted, pdf('report.pdf', 3));
        mounted.clearEvents();
        // The same path: Chromium reports `cancel`, with the new file there.
        const input = inputOf(mounted);
        input.files = fileList([pdf('report.pdf', 9)]);
        input.dispatchEvent(new Event('cancel', { bubbles: true }));
        expect(mounted.state().value.map(({ size }) => size)).toEqual([9]);
        expect(mounted.eventNames()).toContain('valueChange');
      },
      PHASE,
    );

    scenario(
      'a controlled field asks, and goes back when its owner does nothing',
      async ({ mount }) => {
        const report = pdf();
        const mounted = await mount({
          template: field(),
          props: { value: [report], allowsMultiple: true },
          events: EVENTS,
        });
        pick(mounted, png());
        await settle();
        expect(
          details<readonly File[]>(mounted, 'valueChange').map(names),
        ).toEqual([['report.pdf', 'photo.png']]);
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        expect(mounted.part('value').textContent).toBe('report.pdf');
        await mounted.setProps({ value: [] });
        expect(names(inputOf(mounted).files)).toEqual([]);
        expect(mounted.part('value').textContent).toBe('No file chosen');
      },
      PHASE,
    );

    scenario(
      'a cancelled change keeps the files, in the input too',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            defaultValue: [pdf()],
            onValueChange: (_files, change) => change.cancel(),
          },
          events: ['filesChange'],
        });
        pick(mounted, png());
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'an empty value from its owner makes an upload button',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: field(),
          props: { value: [] },
          events: EVENTS,
        });
        const heard = await listen();
        pick(mounted, pdf());
        await settle();
        expect(inputOf(mounted).files).toHaveLength(0);
        // The same file can be uploaded again.
        pick(mounted, pdf());
        await settle();
        expect(
          details<readonly File[]>(mounted, 'valueChange').map(names),
        ).toEqual([['report.pdf'], ['report.pdf']]);
        expect(mounted.eventNames()).not.toContain('filesChange');
        expect(await heard()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'files from its owner are not checked, and a single field takes one',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            value: [pdf(), png()],
            accept: 'image/*',
            maxSize: 1,
          },
          events: EVENTS,
        });
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        expect(mounted.part('value').textContent).toBe('report.pdf');
        expect(mounted.state().rejections).toEqual([]);
        await mounted.setProps({ value: [png()] });
        expect(mounted.eventNames()).toEqual(['filesChange']);
      },
      PHASE,
    );

    scenario(
      'a native form sends the files, and its reset goes back to the default',
      async ({ mount }) => {
        const mounted = await mount({
          template: h('form', null, field()),
          props: {
            name: 'files',
            allowsMultiple: true,
            defaultValue: [pdf()],
          },
          events: EVENTS,
        });
        const form = mounted.container.querySelector('form')!;
        const sent = () => names(new FormData(form).getAll('files') as File[]);
        expect(sent()).toEqual(['report.pdf']);
        pick(mounted, png());
        expect(sent()).toEqual(['report.pdf', 'photo.png']);
        mounted.clearEvents();
        form.reset();
        await expect.poll(() => namesOf(mounted)).toEqual(['report.pdf']);
        await expect.poll(sent).toEqual(['report.pdf']);
        expect(mounted.eventNames()).toContain('filesChange');
        // The browser empties the input on a reset that changes nothing too.
        form.reset();
        await settle();
        expect(sent()).toEqual(['report.pdf']);
      },
      PHASE,
    );

    scenario(
      'the text is yours to write',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            getValueText: (files) => `${files.length} Dateien`,
          },
        });
        expect(mounted.part('value').textContent).toBe('0 Dateien');
        pick(mounted, pdf());
        expect(mounted.part('value').textContent).toBe('1 Dateien');
      },
      PHASE,
    );
  });

  group('checks', () => {
    scenario(
      'accept takes extensions, types and kinds of types, in any case',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, accept: ' .Pdf, image/* ,text/csv' },
        });
        const taken = async (each: File) => {
          await mounted.call('clear');
          pick(mounted, each);
          return mounted.state().value.length === 1;
        };
        expect(await taken(file('A.PDF'))).toBe(true);
        expect(await taken(file('a', 'image/heic'))).toBe(true);
        expect(await taken(file('a', 'text/csv;charset=utf-8'))).toBe(true);
        expect(await taken(file('a.pdf.exe'))).toBe(false);
        expect(await taken(file('a', 'text/plain'))).toBe(false);
        // The browser knows no type for it.
        expect(await taken(file('photo.heic'))).toBe(false);
        await mounted.setProps({ accept: '.csv, */*' });
        expect(await taken(file('photo.heic'))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'each refused file has its reason and message, and the others are added',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            maxSize: 1500,
            maxFiles: 2,
            locale: 'en-US',
            validateFile: ({ name }) =>
              name === 'no.pdf'
                ? false
                : name === 'own.pdf'
                  ? 'We have that one'
                  : undefined,
          },
          events: EVENTS,
        });
        pick(
          mounted,
          pdf('a.pdf'),
          file('b.exe'),
          pdf('big.pdf', 2000),
          pdf('no.pdf'),
          pdf('own.pdf'),
          pdf('c.pdf'),
          pdf('d.pdf'),
        );
        expect(namesOf(mounted)).toEqual(['a.pdf', 'c.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['a.pdf', 'c.pdf']);
        const { rejections } = mounted.state();
        expect(
          rejections.map(({ file: { name }, reason, message }) => [
            name,
            reason,
            message,
          ]),
        ).toEqual([
          ['b.exe', 'type', '"b.exe" is not an accepted type'],
          ['big.pdf', 'size', '"big.pdf" is larger than 1.5 kB'],
          ['no.pdf', 'invalid', '"no.pdf" can\'t be added'],
          ['own.pdf', 'invalid', 'We have that one'],
          ['d.pdf', 'limit', 'You can add up to 2 files'],
        ]);
        expect(rejections[0]).toMatchObject({ maxSize: 1500, maxFiles: 2 });
        expect(new Set(rejections.map(({ key }) => key)).size).toBe(5);
        expect(
          details<readonly FileRejection[]>(mounted, 'filesReject'),
        ).toEqual([rejections]);
        const order = mounted.eventNames();
        expect(order.indexOf('valueChange')).toBeLessThan(
          order.indexOf('filesReject'),
        );
      },
      PHASE,
    );

    scenario(
      'the first check that fails is the reason',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            maxSize: 5,
            maxFiles: 0,
            validateFile: () => false,
          },
        });
        pick(mounted, file('a.exe', '', 9), pdf('b.pdf', 9), pdf('c.pdf'));
        expect(reasons(mounted)).toEqual(['type', 'size', 'invalid']);
        await mounted.setProps({ validateFile: () => true });
        pick(mounted, pdf('c.pdf'));
        expect(
          mounted.state().rejections.map(({ message }) => message),
        ).toEqual(['No more files can be added']);
      },
      PHASE,
    );

    scenario(
      'your check gets the files that stay and those accepted before',
      async ({ mount }) => {
        const seen: string[][] = [];
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            validateFile: (each, { files }) => {
              seen.push(names(files));
              return each.name !== 'no.pdf';
            },
          },
        });
        pick(mounted, pdf('a.pdf'));
        pick(mounted, pdf('no.pdf'), pdf('b.pdf'), pdf('c.pdf'));
        expect(seen).toEqual([[], ['a.pdf'], ['a.pdf'], ['a.pdf', 'b.pdf']]);
        await mounted.setProps({ allowsMultiple: false });
        seen.length = 0;
        pick(mounted, pdf('d.pdf'));
        expect(seen).toEqual([[]]);
      },
      PHASE,
    );

    scenario(
      'several files on a single field are all refused, before other checks',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { defaultValue: [pdf()], accept: '.pdf' },
        });
        pick(mounted, pdf('a.pdf'), file('b.exe'));
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(reasons(mounted)).toEqual(['limit', 'limit']);
        expect(mounted.state().rejections[0]).toMatchObject({
          maxFiles: 1,
          message: 'You can add only one file',
        });
      },
      PHASE,
    );
  });

  group('refused files', () => {
    scenario(
      'show as the error of the field, which is invalid',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { accept: '.pdf' },
        });
        expect(mounted.part('error').hidden).toBe(true);
        pick(mounted, png());
        const input = inputOf(mounted);
        expect(mounted.part('error').hidden).toBe(false);
        expect(mounted.part('errorText').textContent).toBe(
          '"photo.png" is not an accepted type',
        );
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-describedby')).toContain(
          mounted.part('error').id,
        );
        expect(withAttribute(mounted, 'data-invalid')).toEqual(PARTS);
        expect(mounted.state()).toMatchObject({
          isInvalid: true,
          isErrorShown: true,
        });
      },
      PHASE,
    );

    scenario(
      'one function writes the text for one and for several',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            validateFile: ({ name }) => (name === 'own.pdf' ? 'Mine' : true),
            rejectionMessage: (rejections) =>
              rejections
                .map(({ file: { name }, message }) => message ?? `no ${name}`)
                .join(' + '),
          },
        });
        pick(mounted, png(), pdf('own.pdf'));
        expect(mounted.part('errorText').textContent).toBe(
          'no photo.png + Mine',
        );
        expect(
          mounted.state().rejections.map(({ message }) => message),
        ).toEqual(['no photo.png', 'Mine']);
      },
      PHASE,
    );

    scenario(
      'several say how many, and the first message',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, accept: '.pdf' },
        });
        pick(mounted, png('a.png'), png('b.png'));
        expect(mounted.part('errorText').textContent).toBe(
          '2 files weren\'t added: "a.png" is not an accepted type',
        );
      },
      PHASE,
    );

    scenario(
      'an empty message shows nothing, and the field is not invalid',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: field(),
          props: { accept: '.pdf', rejectionMessage: () => '' },
        });
        const heard = await listen();
        pick(mounted, png());
        await settle();
        expect(mounted.state().rejections).toHaveLength(1);
        expect(mounted.state().isInvalid).toBe(false);
        expect(mounted.part('error').hidden).toBe(true);
        expect(await heard()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'the next choice, a clear, a removal and turning read-only take them away',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, accept: '.pdf' },
        });
        const refuse = () => {
          pick(mounted, png('a.png'), png('b.png'));
          expect(mounted.state().rejections).toHaveLength(2);
        };
        refuse();
        pick(mounted, pdf());
        expect(mounted.state().rejections).toEqual([]);
        refuse();
        await mounted.call('clear');
        expect(mounted.state().rejections).toEqual([]);
        // Also with no file to remove.
        refuse();
        await mounted.call('clear');
        expect(mounted.state().rejections).toEqual([]);
        refuse();
        const [first, second] = mounted.state().rejections;
        await mounted.call('removeFile', first!.key);
        expect(mounted.state().rejections.map(({ key }) => key)).toEqual([
          second!.key,
        ]);
        expect(mounted.part('errorText').textContent).toBe(
          '"b.png" is not an accepted type',
        );
        await mounted.setProps({ isReadOnly: true });
        expect(mounted.state().rejections).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'fewer files from its owner take them away, more leave them',
      async ({ mount }) => {
        const [a, b] = [pdf('a.pdf'), pdf('b.pdf')];
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, accept: '.pdf', value: [a] },
        });
        pick(mounted, png());
        await mounted.setProps({ value: [a, b] });
        expect(mounted.state().rejections).toHaveLength(1);
        await mounted.setProps({ value: [b] });
        expect(mounted.state().rejections).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a form's reset takes them away, also from the default files",
      async ({ mount }) => {
        const mounted = await mount({
          template: h('form', null, field()),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            defaultValue: [pdf()],
          },
        });
        const form = mounted.container.querySelector('form')!;
        // Refused alone, the files stay the default; with another, they don't.
        for (const chosen of [[png()], [png(), pdf('b.pdf')]]) {
          pick(mounted, ...chosen);
          expect(mounted.state().rejections).toHaveLength(1);
          expect(mounted.part('error').hidden).toBe(false);
          form.reset();
          await expect.poll(() => mounted.state().rejections).toEqual([]);
          await expect.poll(() => mounted.part('error').hidden).toBe(true);
          expect(namesOf(mounted)).toEqual(['report.pdf']);
        }
      },
      PHASE,
    );
  });

  group('removing', () => {
    const three = (create: <T>(name: string, ...args: unknown[]) => T) => {
      const files = [pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')];
      return {
        files,
        keys: files.map((each) => create<string>('getFileKey', each)),
      };
    };

    scenario(
      'a file has one key as long as it lives, and two never share one',
      async ({ create }) => {
        const [first, second] = [pdf(), pdf()];
        const key = (each: File) => create<string>('getFileKey', each);
        expect(key(first)).toBe(key(first));
        expect(key(first)).not.toBe(key(second));
      },
      PHASE,
    );

    scenario(
      'each button is named with its file, and removes it',
      async ({ mount, create, pointer }) => {
        const { files, keys } = three(create);
        const changes: string[] = [];
        const mounted = await mount({
          template: field({ keys }),
          props: {
            allowsMultiple: true,
            defaultValue: files,
            onValueChange: (_files, { reason }) => void changes.push(reason),
          },
        });
        const buttons = mounted.parts('remove') as HTMLButtonElement[];
        expect(
          buttons.map((button) => button.getAttribute('aria-label')),
        ).toEqual(['Remove a.pdf', 'Remove b.pdf', 'Remove c.pdf']);
        expect(buttons.every((button) => button.type === 'button')).toBe(true);
        await pointer.click(buttons[1]!);
        expect(namesOf(mounted)).toEqual(['a.pdf', 'c.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['a.pdf', 'c.pdf']);
        expect(changes).toEqual(['clear']);
      },
      PHASE,
    );

    scenario(
      'focus goes to the next button, else the one before, else the input',
      async ({ mount, create, keyboard }) => {
        const { files, keys } = three(create);
        const mounted = await mount({
          template: field({ keys }),
          props: { allowsMultiple: true, defaultValue: files },
        });
        const button = (index: number) => mounted.parts('remove')[index]!;
        button(1).focus();
        await keyboard.press('Space');
        await expect.poll(() => document.activeElement).toBe(button(2));
        await keyboard.press('Space');
        await expect.poll(() => document.activeElement).toBe(button(0));
        await keyboard.press('Space');
        await expect.poll(() => document.activeElement).toBe(inputOf(mounted));
        expect(namesOf(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'focus stays when its owner keeps the file',
      async ({ mount, create, keyboard, listen }) => {
        const { files, keys } = three(create);
        const mounted = await mount({
          template: field({ keys }),
          props: { allowsMultiple: true, value: files },
        });
        const heard = await listen();
        const [first] = mounted.parts('remove');
        first!.focus();
        await keyboard.press('Space');
        await settle();
        expect(document.activeElement).toBe(first);
        expect(namesOf(mounted)).toHaveLength(3);
        expect(await heard()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'the clear button removes them all, and focus goes to the input',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: field(),
          props: { allowsMultiple: true, defaultValue: [pdf(), png()] },
        });
        const clear = mounted.part('clear') as HTMLButtonElement;
        expect(clear.hidden).toBe(false);
        expect(clear.type).toBe('button');
        expect(clear.getAttribute('aria-label')).toBe('Clear');
        clear.focus();
        await keyboard.press('Enter');
        expect(namesOf(mounted)).toEqual([]);
        expect(clear.hidden).toBe(true);
        await expect.poll(() => document.activeElement).toBe(inputOf(mounted));
        await mounted.setProps({ value: [pdf()], isReadOnly: true });
        expect(clear.hidden).toBe(true);
      },
      PHASE,
    );
  });

  group('actions', () => {
    scenario(
      'open() opens the dialog and leaves focus where it was',
      async ({ mount }) => {
        const mounted = await mount({
          template: h(
            'div',
            null,
            h('button', { id: 'own' }, 'Attach'),
            field(),
          ),
        });
        const own = mounted.container.querySelector<HTMLElement>('#own')!;
        own.focus();
        await countingDialogs(inputOf(mounted), async (dialogs) => {
          await mounted.call('open');
          expect(dialogs()).toBe(1);
          expect(document.activeElement).toBe(own);
        });
      },
      PHASE,
    );

    scenario(
      'open() asks for the camera and other types, for that one dialog',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { accept: '.pdf,image/png' },
        });
        const input = inputOf(mounted);
        const seen: (string | null)[][] = [];
        await countingDialogs(
          input,
          async () => {
            await mounted.call('open', {
              capture: 'environment',
              accept: 'image/*',
            });
            await mounted.call('open');
          },
          () =>
            seen.push([
              input.getAttribute('capture'),
              input.getAttribute('accept'),
            ]),
        );
        expect(seen).toEqual([
          ['environment', 'image/*'],
          [null, '.pdf,image/png'],
        ]);
        // The field's own accept still checks the result.
        pick(mounted, file('a.gif', 'image/gif'));
        expect(reasons(mounted)).toEqual(['type']);
      },
      PHASE,
    );

    scenario(
      'files from a script are checked, and added like chosen ones',
      async ({ mount }) => {
        const changes: string[] = [];
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            onValueChange: (_files, { reason }) => void changes.push(reason),
          },
        });
        await mounted.call('addFiles', [pdf(), png()]);
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(names(inputOf(mounted).files)).toEqual(['report.pdf']);
        expect(reasons(mounted)).toEqual(['type']);
        expect(changes).toEqual(['action']);
      },
      PHASE,
    );
  });

  group('screen readers', () => {
    scenario(
      'hears what was added, up to three by name, and what was removed',
      async ({ mount, create, keyboard, listen }) => {
        const report = pdf();
        const key = create<string>('getFileKey', report);
        const mounted = await mount({
          template: field({ keys: [key] }),
          props: { allowsMultiple: true },
        });
        const heard = await listen();
        await mounted.call('addFiles', [report, png()]);
        await expect
          .poll(heard)
          .toEqual(['polite: Added report.pdf, photo.png']);
        pick(mounted, pdf('1'), pdf('2'), pdf('3'), pdf('4'));
        await expect
          .poll(async () => (await heard()).at(-1))
          .toBe('polite: Added 4 files');
        mounted.part('remove').focus();
        await keyboard.press('Space');
        await expect
          .poll(async () => (await heard()).at(-1))
          .toBe('polite: Removed report.pdf');
      },
      PHASE,
    );

    scenario(
      'hears nothing of a replaced file, an action, a value or a reset',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: h('form', null, field()),
          props: { defaultValue: [pdf()] },
        });
        const heard = await listen();
        await mounted.call('clear');
        mounted.container.querySelector('form')!.reset();
        await settle();
        expect(await heard()).toEqual([]);
        pick(mounted, png());
        await expect.poll(heard).toEqual(['polite: Added photo.png']);
        await mounted.setProps({ value: [pdf('other.pdf')] });
        await settle();
        expect(await heard()).toEqual(['polite: Added photo.png']);
      },
      PHASE,
    );

    scenario(
      'hears the message of a refused file, each time',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: field(),
          props: { accept: '.pdf' },
        });
        const heard = await listen();
        pick(mounted, png());
        const phrase = expect.stringContaining(
          '"photo.png" is not an accepted type',
        ) as unknown;
        await expect.poll(heard).toEqual([phrase]);
        pick(mounted, png());
        await expect.poll(heard).toEqual([phrase, phrase]);
      },
      PHASE,
    );

    scenario(
      'your own texts are said, and an empty one is not',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            addAnnouncement: (added) => `Neu: ${added.join(', ')}`,
          },
        });
        const heard = await listen();
        pick(mounted, pdf());
        await expect.poll(heard).toEqual(['polite: Neu: report.pdf']);
        await mounted.setProps({ addAnnouncement: () => '' });
        pick(mounted, png());
        await settle();
        expect(await heard()).toEqual(['polite: Neu: report.pdf']);
      },
      PHASE,
    );

    scenario(
      'reads that it is required from the description',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: { isRequired: true },
        });
        const described = () =>
          (inputOf(mounted).getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent);
        expect(described()).toEqual(['Up to 5 MB each', 'Required']);
        expect(inputOf(mounted).required).toBe(false);
        await mounted.setProps({ requiredDescription: 'Pflichtfeld' });
        expect(described()).toEqual(['Up to 5 MB each', 'Pflichtfeld']);
        await mounted.setProps({ requiredDescription: '' });
        expect(described()).toEqual(['Up to 5 MB each']);
      },
      PHASE,
    );

    scenario(
      'a native required of your own is not said twice',
      async ({ mount }) => {
        const mounted = await mount({
          template: field({ input: { required: '' } }),
          props: { isRequired: true },
        });
        expect(inputOf(mounted).getAttribute('aria-describedby')).toBe(
          mounted.part('description').id,
        );
      },
      PHASE,
    );

    scenario(
      'reads the name, the description and the list',
      async ({ mount, create, spoken }) => {
        const report = pdf();
        const mounted = await mount({
          template: field({ keys: [create<string>('getFileKey', report)] }),
          props: { defaultValue: [report] },
        });
        const phrases = await spoken();
        expect(
          phrases.some((phrase) =>
            /Attachments Choose files.*Up to 5 MB each/.test(phrase),
          ),
        ).toBe(true);
        expect(phrases).toContain('list, Attachments');
        expect(phrases).toContain('button, Remove report.pdf');
        // The value part says what the input says itself.
        expect(phrases).not.toContain('report.pdf');
        expect(mounted.part('value').textContent).toBe('report.pdf');
      },
      PHASE,
    );

    scenario(
      'a real screen reader says the file, then what was added',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: h(
            'div',
            null,
            h('input', { id: 'before', 'aria-label': 'Name' }),
            field(),
          ),
          props: { isRequired: true },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect(await screenReader.spoken()).toMatch(
          /Attachments Choose files.*No file chosen.*Up to 5 MB each.*Required/,
        );
        // Space opens the dialog, in which a person chooses the file. The key
        // is part of it: VoiceOver is heard only right after one.
        const choosing = (event: MouseEvent) => {
          event.preventDefault();
          pick(mounted, pdf());
        };
        window.addEventListener('click', choosing);
        try {
          await screenReader.press('Space');
          let said = '';
          await expect
            .poll(async () => (said += await screenReader.spoken()), {
              timeout: 10_000,
            })
            .toMatch(/Added report( dot |\.)pdf/);
        } finally {
          window.removeEventListener('click', choosing);
        }
      },
      SCREEN_READER,
    );
  });

  group('agents', () => {
    const read = () =>
      createAgent()
        .snapshot()
        .filter((each) => each.component === 'file-input' && !each.offPage);

    scenario(
      'see the names, and remove a file or all, but open and add nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: field(),
          props: {
            allowsMultiple: true,
            accept: '.pdf',
            defaultValue: [pdf('a.pdf'), pdf('b.pdf')],
          },
        });
        const [entry] = read();
        expect(entry).toMatchObject({ value: ['a.pdf', 'b.pdf'] });
        expect(entry!.label).toContain('Attachments');
        expect(entry!.actions).toEqual(
          expect.arrayContaining(['remove', 'clear']),
        );
        expect(entry!.actions).not.toContain('open');
        expect(entry!.actions).not.toContain('addFiles');
        const removed = await createAgent().act({
          steps: [{ ref: entry!.ref, action: 'remove', args: ['a.pdf'] }],
        } as never);
        expect(removed.ok).toBe(true);
        expect(namesOf(mounted)).toEqual(['b.pdf']);
        const cleared = await createAgent().act({
          steps: [{ ref: entry!.ref, action: 'clear' }],
        });
        expect(cleared.ok).toBe(true);
        expect(namesOf(mounted)).toEqual([]);
      },
      PHASE,
    );
  });
});

type MountedForm = Mounted<FormProps, FormState>;

/** The field under the name `files` in UniAria's Form, with a Send button. */
const upload = (props: Readonly<Record<string, unknown>> = {}) =>
  h(
    'form',
    { part: 'root' },
    nested(COMPONENT, { name: 'files', ...props }, field()),
    h('button', { type: 'submit', id: 'send' }, 'Send'),
    h('button', { type: 'reset', id: 'reset' }, 'Reset'),
  );

const nestedPart = (mounted: MountedForm, name: string) =>
  mounted.container.querySelector<HTMLElement>(partSelector(COMPONENT, name))!;

const nestedInput = (mounted: MountedForm) =>
  nestedPart(mounted, 'input') as HTMLInputElement;

const submissions = () => {
  const calls: FormValues[] = [];
  return {
    calls,
    handleSubmit: (values: FormValues) => void calls.push(values),
  };
};

/** FileField in UniAria's Form (spec, The value and Refused files). */
export const fileFieldFormConformance = defineConformance<FormProps, FormState>(
  'form',
  ({ scenario, group }) => {
    group('file field', () => {
      scenario(
        'a single field gives the form its file, or null',
        async ({ mount }) => {
          const mounted = await mount({ template: upload() });
          choose(nestedInput(mounted), pdf());
          const held = mounted.state().values.files;
          expect(held).toBeInstanceOf(File);
          expect((held as File).name).toBe('report.pdf');
          await mounted.call('setValue', 'files', null);
          expect(nestedInput(mounted).files).toHaveLength(0);
          expect(nestedPart(mounted, 'value').textContent).toBe(
            'No file chosen',
          );
          await mounted.call('setValue', 'files', png());
          expect(names(nestedInput(mounted).files)).toEqual(['photo.png']);
        },
        PHASE,
      );

      scenario(
        'with several it gives a list, which a removal and a reset empty',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: upload({ allowsMultiple: true }),
          });
          const held = () =>
            names((mounted.state().values.files ?? []) as File[]);
          choose(nestedInput(mounted), pdf());
          choose(nestedInput(mounted), png());
          expect(mounted.state().values.files).toBeInstanceOf(Array);
          expect(held()).toEqual(['report.pdf', 'photo.png']);
          await pointer.click(nestedPart(mounted, 'clear'));
          expect(mounted.state().values.files).toEqual([]);
          choose(nestedInput(mounted), pdf());
          await pointer.click(
            mounted.container.querySelector<HTMLElement>('#reset')!,
          );
          await expect.poll(held).toEqual([]);
          await expect.poll(() => nestedInput(mounted).files).toHaveLength(0);
        },
        PHASE,
      );

      scenario(
        'a required field without a file fails the submit and gets the focus',
        async ({ mount, pointer }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: upload({
              isRequired: true,
              validationMessages: { valueMissing: 'Add a file' },
            }),
            props: { handleSubmit },
          });
          const send = mounted.container.querySelector<HTMLElement>('#send')!;
          await pointer.click(send);
          await expect
            .poll(() => nestedPart(mounted, 'errorText').textContent)
            .toBe('Add a file');
          await expect
            .poll(() => document.activeElement)
            .toBe(nestedInput(mounted));
          expect(calls).toEqual([]);
          choose(nestedInput(mounted), pdf());
          await expect
            .poll(() => nestedPart(mounted, 'error').hidden)
            .toBe(true);
          await pointer.click(send);
          await expect.poll(() => calls.length).toBe(1);
          expect((calls[0]!.files as File).name).toBe('report.pdf');
        },
        PHASE,
      );

      scenario(
        'has a message of the browser for a required field',
        async ({ mount }) => {
          const mounted = await mount({
            template: upload({ isRequired: true }),
          });
          await mounted.call('submit');
          await expect
            .poll(() => nestedPart(mounted, 'errorText').textContent)
            .not.toBe('');
        },
        PHASE,
      );

      scenario(
        'a refused file does not stop the submit',
        async ({ mount, pointer }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: upload({ allowsMultiple: true, accept: '.pdf' }),
            props: { handleSubmit },
          });
          choose(nestedInput(mounted), pdf(), png());
          expect(nestedPart(mounted, 'errorText').textContent).toBe(
            '"photo.png" is not an accepted type',
          );
          await pointer.click(
            mounted.container.querySelector<HTMLElement>('#send')!,
          );
          await expect.poll(() => calls.length).toBe(1);
          expect(names(calls[0]!.files as File[])).toEqual(['report.pdf']);
        },
        PHASE,
      );

      scenario(
        'an error of the submit takes the place of a refusal',
        async ({ mount }) => {
          const mounted = await mount({
            template: upload({
              isRequired: true,
              accept: '.pdf',
              validationMessages: { valueMissing: 'Add a file' },
            }),
          });
          choose(nestedInput(mounted), png());
          await mounted.call('submit');
          await expect
            .poll(() => nestedPart(mounted, 'errorText').textContent)
            .toBe('Add a file');
        },
        PHASE,
      );
    });
  },
  // They wait for FileField's phase, whatever Form's is.
  { phaseOf: COMPONENT },
);
