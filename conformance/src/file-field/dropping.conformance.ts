/**
 * FileField conformance, step 2 of the spec
 * (`packages/core/src/components/file-field/spec.md`), decided by the
 * coordinating session, delegated by @tenphi on 2026-12-24: dropping and
 * pasting files. Who gets them, what an area shows during a drag, a drop beside
 * it, folders and addresses, and what a paste gives a text entry. And
 * `focusChange`, which step 1's review added. Phase 62.
 *
 * No test can drag a file from outside the browser, so a scenario sends the
 * events one sends, with what it carries. An element removed during a drag
 * and several page-wide fields are left to browser tests.
 */

import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateElement } from '@uniaria/testing';
import { expect } from 'vitest';

import type {
  FileFieldChangeDetails,
  FileFieldProps,
  FileFieldState,
} from './types';

const COMPONENT = 'file-field';
const PHASE = { phase: 62 } as const;

const EVENTS = ['valueChange', 'filesChange', 'filesReject'];

type MountedFiles = Mounted<FileFieldProps, FileFieldState>;

const PARTS = [
  'root',
  'label',
  'trigger',
  'input',
  'value',
  'dropZone',
  'clear',
  'description',
  'error',
] as const;

const file = (name: string, type = ''): File =>
  new File(['abc'], name, { type, lastModified: Date.UTC(2026, 11, 24) });
const pdf = (name = 'report.pdf') => file(name, 'application/pdf');
const png = (name = 'photo.png') => file(name, 'image/png');

interface FieldOptions {
  /** Leaves the drop zone out, so the root takes drops. */
  readonly isPlain?: boolean;
  /** The prefix of its ids, for a second one. */
  readonly id?: string;
}

/** The field, with a text entry and an input of the page's own inside. */
function field({ isPlain, id = '' }: FieldOptions = {}): TemplateElement {
  const trigger = h(
    'label',
    { part: 'trigger', id: `${id}trigger` },
    'Choose files',
    h('input', { part: 'input', type: 'file' }),
  );
  const around = [trigger, h('span', { part: 'value' })];
  return h(
    'div',
    { part: 'root', id: `${id}field` },
    h('label', { part: 'label' }, 'Attachments'),
    ...(isPlain ? around : [h('div', { part: 'dropZone' }, ...around)]),
    h('button', { part: 'clear' }, 'Clear'),
    h('textarea', { id: `${id}message`, 'aria-label': 'Message' }),
    h('input', { id: `${id}own`, type: 'file', 'aria-label': 'Avatar' }),
    h('p', { part: 'description' }, 'Up to 5 MB each'),
    h('p', { part: 'error' }, h('span', { part: 'errorText' })),
  );
}

/** The field between two texts of the page. */
const page = (inside: TemplateElement = field()) =>
  h('div', null, h('p', { id: 'beside' }, 'Beside'), inside);

const find = (mounted: MountedFiles, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

const names = (files: Iterable<File> | null) =>
  Array.from(files ?? [], ({ name }) => name);
const namesOf = (mounted: MountedFiles) => names(mounted.state().value);
const reasonsOf = (mounted: MountedFiles) =>
  mounted.state().rejections.map(({ reason }) => reason);

interface Carried {
  readonly files?: readonly File[];
  readonly folders?: readonly string[];
  readonly text?: Readonly<Record<string, string>>;
  readonly effectAllowed?: string;
}

interface Data {
  dropEffect: string;
  readonly [key: string]: unknown;
}

/** What a drag or a paste carries, as a browser gives it at the end. */
function dataOf({
  files = [],
  folders = [],
  text = {},
  effectAllowed = 'all',
}: Carried): Data {
  const entries = [
    ...files.map((each) => ({ each, isDirectory: false })),
    ...folders.map((name) => ({ each: file(name), isDirectory: true })),
  ];
  return {
    dropEffect: 'none',
    effectAllowed,
    types: [...(entries.length > 0 ? ['Files'] : []), ...Object.keys(text)],
    files: entries.map(({ each }) => each),
    items: entries.map(({ each, isDirectory }) => ({
      kind: 'file',
      type: each.type,
      getAsFile: () => each,
      webkitGetAsEntry: () => ({ isDirectory, isFile: !isDirectory }),
    })),
    getData: (type: string) => text[type] ?? '',
  };
}

function send(type: string, target: EventTarget, data: Data): Event {
  const init = { bubbles: true, cancelable: true, composed: true };
  const isPaste = type === 'paste';
  const event = isPaste
    ? new ClipboardEvent(type, init)
    : new DragEvent(type, init);
  const key = isPaste ? 'clipboardData' : 'dataTransfer';
  Object.defineProperty(event, key, { value: data });
  target.dispatchEvent(event);
  return event;
}

/** A drag from outside, over one element after another. */
function drag(carried: Carried) {
  const data = dataOf(carried);
  let last: Element | undefined;
  return {
    /** Moves over `target`: the event, and the effect it asks for. */
    over(target: Element) {
      if (target !== last) {
        send('dragenter', target, data);
        if (last) send('dragleave', last, data);
        last = target;
      }
      data.dropEffect = 'copy';
      const event = send('dragover', target, data);
      return { isTaken: event.defaultPrevented, effect: data.dropEffect };
    },
    /** Out of the window, or given up with Escape. */
    leave() {
      if (last) send('dragleave', last, data);
      last = undefined;
    },
    drop(target: Element): Event {
      this.over(target);
      last = undefined;
      return send('drop', target, data);
    },
  };
}

const drop = (target: Element, ...files: readonly File[]) =>
  drag({ files }).drop(target);

const paste = (target: Element, carried: Carried) =>
  send('paste', target, dataOf(carried));

const withAttribute = (mounted: MountedFiles, attribute: string) =>
  PARTS.filter((part) => mounted.part(part).hasAttribute(attribute));

/** Hears who asked for each change. */
const asking = () => {
  const changes: Pick<FileFieldChangeDetails, 'reason' | 'source'>[] = [];
  return {
    changes,
    onValueChange: (
      _files: readonly File[],
      { reason, source }: FileFieldChangeDetails,
    ) => void changes.push({ reason, source }),
  };
};

/** Whether files are over the page, over the area, and refused there. */
const shown = (mounted: MountedFiles) => {
  const { isFileDragActive, isDropTarget, isDropRejecting } = mounted.state();
  return [isFileDragActive, isDropTarget, isDropRejecting];
};

export const fileFieldDroppingConformance = defineConformance<
  FileFieldProps,
  FileFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('dropping', () => {
    scenario(
      'files dropped on the area are added like chosen ones',
      async ({ mount, listen }) => {
        const { changes, onValueChange } = asking();
        const mounted = await mount({
          template: page(),
          props: {
            allowsMultiple: true,
            defaultValue: [pdf()],
            onValueChange,
          },
        });
        const heard = await listen();
        const message = find(mounted, 'message');
        message.focus();
        const renders = mounted.renderCount();
        const event = drop(mounted.part('trigger'), png(), pdf('b.pdf'));
        expect(event.defaultPrevented).toBe(true);
        expect(namesOf(mounted)).toEqual(['report.pdf', 'photo.png', 'b.pdf']);
        expect(
          names((mounted.part('input') as HTMLInputElement).files),
        ).toEqual(['report.pdf', 'photo.png', 'b.pdf']);
        expect(changes).toEqual([{ reason: 'drop', source: 'mouse' }]);
        expect(document.activeElement).toBe(message);
        expect(mounted.renderCount()).toBe(renders);
        await expect.poll(heard).toEqual(['polite: Added photo.png, b.pdf']);
      },
      PHASE,
    );

    scenario(
      'without a drop zone the root is the area',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(field({ isPlain: true })),
        });
        drop(mounted.part('description'), pdf());
        expect(namesOf(mounted)).toEqual(['report.pdf']);
      },
      PHASE,
    );

    scenario(
      'every part says that files are over the page, and over the area',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const files = drag({ files: [pdf()] });
        expect(shown(mounted)).toEqual([false, false, false]);
        files.over(find(mounted, 'beside'));
        expect(shown(mounted)).toEqual([true, false, false]);
        expect(withAttribute(mounted, 'data-file-drag')).toEqual([...PARTS]);
        expect(withAttribute(mounted, 'data-drop-target')).toEqual([]);
        for (const part of ['dropZone', 'trigger', 'value', 'dropZone']) {
          expect(files.over(mounted.part(part))).toEqual({
            isTaken: true,
            effect: 'copy',
          });
          expect(shown(mounted), part).toEqual([true, true, false]);
        }
        expect(withAttribute(mounted, 'data-drop-target')).toEqual([...PARTS]);
        // In the root, and not in its drop zone.
        files.over(mounted.part('description'));
        expect(shown(mounted)).toEqual([true, false, false]);
        files.leave();
        expect(shown(mounted)).toEqual([false, false, false]);
        expect(withAttribute(mounted, 'data-file-drag')).toEqual([]);
        files.over(mounted.part('dropZone'));
        files.drop(mounted.part('dropZone'));
        expect(shown(mounted)).toEqual([false, false, false]);
      },
      PHASE,
    );

    scenario(
      'the effect is one that the source allows',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        for (const [effectAllowed, effect] of [
          ['copyMove', 'copy'],
          ['uninitialized', 'copy'],
          ['move', 'move'],
          ['link', 'link'],
        ]) {
          const files = drag({ files: [pdf()], effectAllowed });
          expect(files.over(mounted.part('dropZone')).effect).toBe(effect);
          files.leave();
        }
      },
      PHASE,
    );

    scenario(
      'says that it won’t take files only where it is sure',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { allowsMultiple: true, accept: 'image/*', maxFiles: 2 },
        });
        const isRejecting = (...files: readonly File[]) => {
          const over = drag({ files });
          // The browser sends no drop for an effect of none.
          expect(over.over(mounted.part('dropZone')).effect).toBe('copy');
          const [, isTarget, isRejected] = shown(mounted);
          expect(isTarget).toBe(true);
          expect(
            mounted.part('dropZone').hasAttribute('data-drop-rejecting'),
          ).toBe(isRejected);
          over.leave();
          return isRejected;
        };
        expect(isRejecting(png())).toBe(false);
        expect(isRejecting(pdf())).toBe(true);
        expect(isRejecting(png(), pdf())).toBe(true);
        expect(isRejecting(file('photo.heic'))).toBe(false);
        expect(isRejecting(png('a.png'), png('b.png'), png('c.png'))).toBe(
          true,
        );
        drop(mounted.part('dropZone'), png('a.png'));
        expect(isRejecting(png('b.png'), png('c.png'))).toBe(true);
        // The name, which nobody tells yet, may end with it.
        await mounted.setProps({ accept: 'image/*,.pdf' });
        expect(isRejecting(file('a.txt', 'text/plain'))).toBe(false);
        // One replaces the other.
        await mounted.setProps({ allowsMultiple: false });
        expect(isRejecting(png('b.png'))).toBe(false);
        expect(isRejecting(png('b.png'), png('c.png'))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a refused file and a folder are dropped all the same, with a message',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { allowsMultiple: true, accept: '.pdf' },
        });
        drag({ files: [pdf(), png()], folders: ['photos'] }).drop(
          mounted.part('dropZone'),
        );
        expect(namesOf(mounted)).toEqual(['report.pdf']);
        expect(reasonsOf(mounted).toSorted()).toEqual(['folder', 'type']);
        drag({ folders: ['photos'] }).drop(mounted.part('dropZone'));
        expect(mounted.part('errorText').textContent).toBe(
          '"photos" is a folder',
        );
        expect(namesOf(mounted)).toEqual(['report.pdf']);
      },
      PHASE,
    );

    scenario(
      'a file dropped beside the area does nothing, also while disabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          events: EVENTS,
        });
        for (const isDisabled of [false, true]) {
          await mounted.setProps({ isDisabled });
          const targets = [
            find(mounted, 'beside'),
            find(mounted, 'message'),
            ...(isDisabled ? [mounted.part('dropZone')] : []),
          ];
          for (const target of targets) {
            const files = drag({ files: [pdf()] });
            expect(files.over(target)).toEqual({
              isTaken: true,
              effect: 'none',
            });
            expect(files.drop(target).defaultPrevented).toBe(true);
          }
        }
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'read-only and disabled take nothing, on the input either',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        for (const props of [{ isReadOnly: true }, { isDisabled: true }]) {
          await mounted.setProps({
            isReadOnly: false,
            isDisabled: false,
            ...props,
          });
          for (const part of ['dropZone', 'input']) {
            const files = drag({ files: [pdf()] });
            expect(files.over(mounted.part(part)).effect).toBe('none');
            expect(shown(mounted)).toEqual([true, false, false]);
            expect(files.drop(mounted.part(part)).defaultPrevented).toBe(true);
          }
        }
        expect(namesOf(mounted)).toEqual([]);
        await mounted.setProps({ isDisabled: false });
        drop(mounted.part('input'), pdf());
        expect(namesOf(mounted)).toEqual(['report.pdf']);
      },
      PHASE,
    );

    scenario(
      'an area that turns read-only during a drag lets go of it',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const files = drag({ files: [pdf()] });
        files.over(mounted.part('dropZone'));
        expect(shown(mounted)).toEqual([true, true, false]);
        await mounted.setProps({ isReadOnly: true });
        expect(shown(mounted)).toEqual([true, false, false]);
        expect(withAttribute(mounted, 'data-drop-target')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'another native file input keeps its drop',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(field({ isPlain: true })),
          props: { fileScope: 'page' },
        });
        const own = find(mounted, 'own');
        const files = drag({ files: [pdf()] });
        expect(files.over(own).isTaken).toBe(false);
        expect(shown(mounted)).toEqual([true, false, false]);
        expect(files.drop(own).defaultPrevented).toBe(false);
        expect(namesOf(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'an event that the page prevented stays with the page',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const trigger = mounted.part('trigger');
        const keep = (event: Event) => event.preventDefault();
        for (const type of ['dragover', 'drop']) {
          trigger.addEventListener(type, keep);
        }
        const files = drag({ files: [pdf()] });
        // What the page asked for stays too.
        expect(files.over(trigger).effect).toBe('copy');
        expect(shown(mounted)).toEqual([true, false, false]);
        files.drop(trigger);
        expect(namesOf(mounted)).toEqual([]);
        drop(mounted.part('value'), pdf());
        expect(namesOf(mounted)).toEqual(['report.pdf']);
      },
      PHASE,
    );

    scenario(
      'a drag that began in the page counts for nothing until it ends',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const beside = find(mounted, 'beside');
        // A picture of the page carries a file as well.
        send('dragstart', beside, dataOf({ files: [png()] }));
        drop(mounted.part('dropZone'), png());
        expect(shown(mounted)).toEqual([false, false, false]);
        expect(namesOf(mounted)).toEqual([]);
        send('dragend', beside, dataOf({}));
        drop(mounted.part('dropZone'), png());
        expect(namesOf(mounted)).toEqual(['photo.png']);
      },
      PHASE,
    );

    scenario(
      'a drag without files changes nothing, and an address leaves no page',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(field({ isPlain: true })),
          events: EVENTS,
        });
        const text = drag({ text: { 'text/plain': 'hello' } });
        expect(text.over(mounted.part('trigger')).isTaken).toBe(false);
        expect(shown(mounted)).toEqual([false, false, false]);
        const carried = { text: { 'text/uri-list': 'https://example.com/' } };
        const address = drag(carried);
        expect(address.over(mounted.part('trigger'))).toEqual({
          isTaken: true,
          effect: 'none',
        });
        expect(address.drop(mounted.part('trigger')).defaultPrevented).toBe(
          true,
        );
        // A text entry takes it, and beside the area it is the page's.
        for (const id of ['message', 'beside']) {
          const event = drag(carried).drop(find(mounted, id));
          expect(event.defaultPrevented, id).toBe(false);
        }
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'for the page, a file may be dropped anywhere',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { fileScope: 'page', allowsMultiple: true },
        });
        const files = drag({ files: [pdf()] });
        expect(files.over(find(mounted, 'beside'))).toEqual({
          isTaken: true,
          effect: 'copy',
        });
        expect(shown(mounted)).toEqual([true, true, false]);
        files.drop(find(mounted, 'beside'));
        drop(document.body, png());
        expect(namesOf(mounted)).toEqual(['report.pdf', 'photo.png']);
      },
      PHASE,
    );

    scenario(
      'for the page, not while the field is hidden or under a modal dialog',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(field({ isPlain: true })),
          props: { fileScope: 'page' },
        });
        const around = mounted.container;
        const effect = () => {
          const files = drag({ files: [pdf()] });
          const over = files.over(document.body).effect;
          files.leave();
          return over;
        };
        expect(effect()).toBe('copy');
        around.hidden = true;
        expect(effect()).toBe('none');
        around.hidden = false;
        const dialog = document.createElement('dialog');
        around.append(dialog);
        try {
          dialog.showModal();
          expect(effect()).toBe('none');
          dialog.close();
          expect(effect()).toBe('copy');
        } finally {
          dialog.remove();
        }
        // A root without a box of its own is there with what is around it.
        mounted.part().style.display = 'contents';
        expect(effect()).toBe('copy');
        around.hidden = true;
        expect(effect()).toBe('none');
      },
      PHASE,
    );

    scenario(
      'the innermost area that can take files gets them',
      async ({ mount }) => {
        const inner: string[][] = [];
        const template = (props = {}) =>
          h(
            'div',
            { part: 'root' },
            h('label', { part: 'label' }, 'All'),
            h('label', { part: 'trigger' }, h('input', { part: 'input' })),
            h('span', { part: 'value' }),
            nested(
              COMPONENT,
              {
                ...props,
                onValueChange: (files: readonly File[]) =>
                  inner.push(names(files)),
              },
              field({ isPlain: true, id: 'inner-' }),
            ),
          );
        for (const isDisabled of [false, true]) {
          inner.length = 0;
          const mounted = await mount({ template: template({ isDisabled }) });
          const target = find(mounted, 'inner-trigger');
          drop(target, pdf());
          expect(inner).toEqual(isDisabled ? [] : [['report.pdf']]);
          expect(namesOf(mounted)).toEqual(isDisabled ? ['report.pdf'] : []);
          expect(
            mounted.container.querySelectorAll(partSelector(COMPONENT, 'root')),
          ).toHaveLength(2);
        }
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'is told as the input gains and loses it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: field(),
          events: ['focusChange'],
        });
        await keyboard.press('Tab');
        expect(document.activeElement).toBe(mounted.part('input'));
        await keyboard.press('Tab');
        expect(mounted.events.map(({ detail }) => detail)).toEqual([
          true,
          false,
        ]);
      },
      PHASE,
    );
  });

  group('pasting', () => {
    const PICTURE = '<meta charset="utf-8"><img src="https://a.example/b.png">';
    const CELLS = { 'text/plain': '1\t2', 'text/html': '<table></table>' };

    scenario(
      'files pasted in the root are added like chosen ones',
      async ({ mount, listen }) => {
        const { changes, onValueChange } = asking();
        const mounted = await mount({
          template: page(),
          props: { allowsMultiple: true, onValueChange },
        });
        const heard = await listen();
        // Not its drop zone alone: a message is written beside it.
        const event = paste(find(mounted, 'message'), {
          files: [png('image.png')],
        });
        expect(event.defaultPrevented).toBe(true);
        expect(namesOf(mounted)).toEqual(['image.png']);
        expect(changes.map(({ reason }) => reason)).toEqual(['paste']);
        await expect.poll(heard).toEqual(['polite: Added image.png']);
      },
      PHASE,
    );

    scenario(
      'a paste goes to the root around it, or around the focus',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const beside = find(mounted, 'beside');
        expect(paste(beside, { files: [png()] }).defaultPrevented).toBe(false);
        expect(namesOf(mounted)).toEqual([]);
        // The text selected on the page gets the event, not the focus.
        mounted.part('input').focus();
        expect(paste(beside, { files: [png()] }).defaultPrevented).toBe(true);
        expect(namesOf(mounted)).toEqual(['photo.png']);
      },
      PHASE,
    );

    scenario(
      'for the page, a file may be pasted anywhere',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { fileScope: 'page' },
        });
        paste(find(mounted, 'beside'), { files: [png()] });
        expect(namesOf(mounted)).toEqual(['photo.png']);
      },
      PHASE,
    );

    scenario(
      'text with a picture of itself is text in a text entry, else a file',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const message = find(mounted, 'message');
        const cells = { files: [png()], text: CELLS };
        expect(paste(message, cells).defaultPrevented).toBe(false);
        expect(namesOf(mounted)).toEqual([]);
        expect(paste(mounted.part('value'), cells).defaultPrevented).toBe(true);
        expect(namesOf(mounted)).toEqual(['photo.png']);
      },
      PHASE,
    );

    scenario(
      'a copied picture and a copied file are files in a text entry too',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const message = find(mounted, 'message');
        const copies: Readonly<Record<string, string>>[] = [
          { 'text/html': PICTURE },
          {
            'text/plain': 'https://a.example/b.png',
            'text/html': PICTURE,
          },
          { 'text/plain': 'report.pdf' },
        ];
        for (const [index, text] of copies.entries()) {
          const name = `${index}.png`;
          expect(
            paste(message, { files: [png(name)], text }).defaultPrevented,
          ).toBe(true);
          expect(namesOf(mounted)).toEqual([name]);
        }
      },
      PHASE,
    );

    scenario(
      'a paste without files, one the page took, and a locked field: nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          events: EVENTS,
        });
        const message = find(mounted, 'message');
        expect(
          paste(message, { text: { 'text/plain': 'hello' } }).defaultPrevented,
        ).toBe(false);
        const keep = (event: Event) => event.preventDefault();
        message.addEventListener('paste', keep);
        paste(message, { files: [png()] });
        message.removeEventListener('paste', keep);
        for (const props of [{ isReadOnly: true }, { isDisabled: true }]) {
          await mounted.setProps(props);
          expect(paste(message, { files: [png()] }).defaultPrevented).toBe(
            false,
          );
        }
        expect(mounted.events).toEqual([]);
        expect(namesOf(mounted)).toEqual([]);
      },
      PHASE,
    );
  });
});
