/**
 * A code is spent once it is sent: after a real Back to a page from the server
 * the field is empty, and nothing is reported or submitted (#647). A plain
 * input beside it shows that the browser did put its values back.
 */

import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';

import { goBackTo, PROBE } from '../../core/src/dom/restored.fixture';

import { useOneTimeCodeField } from './one-time-code-field';

let root: Root | undefined;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const reported = vi.fn();
const submitted = vi.fn();

function Code({ start }: { readonly start?: string | undefined }) {
  const { parts, getItemProps } = useOneTimeCodeField({
    name: 'code',
    length: 4,
    shouldSubmitOnComplete: true,
    ...(start === undefined ? {} : { defaultValue: start }),
    onValueChange: (value) => reported('change', value),
    onValueComplete: (value) => reported('complete', value),
  });
  return (
    <div {...parts.root}>
      <label {...parts.label}>Code</label>
      <div {...parts.wrapper}>
        {['0', '1', '2', '3'].map((key) => (
          <span key={key} {...getItemProps('slot', key)} />
        ))}
        <input {...parts.input} />
      </div>
    </div>
  );
}

it.each<[string, string, string | undefined]>([
  ['as the page is parsed', 'start()', undefined],
  [
    'once the page has loaded',
    "addEventListener('load', () => setTimeout(start, 100))",
    undefined,
  ],
  ['with a default, which stays', 'start()', '12'],
])('scripts that start %s', async (_name, script, start) => {
  const app = <Code start={start} />;
  const holder = window as { hydrateCode?: (page: Document) => void };
  holder.hydrateCode = (page) => {
    page.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      submitted();
    });
    root = hydrateRoot(page.querySelector('#root')!, app);
  };
  const controls = (page: Document) => ({
    code: page.querySelector<HTMLInputElement>('#root input')!,
    plain: page.querySelector<HTMLInputElement>('#plain')!,
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 300));
  const { page, finishLoading } = await goBackTo(
    `<form><div id="root">${renderToString(app)}</div>
      <input id="plain" name="plain" autocomplete="one-time-code"></form>
      <script type="module">
        const start = () => parent.hydrateCode(document);
        ${script};
      </script>`,
    async (first) => {
      await settle();
      const { code, plain } = controls(first);
      plain.value = '5678';
      code.focus();
      first.execCommand('selectAll');
      first.execCommand('insertText', false, '1234');
      await settle();
      expect(code.value).toBe('1234');
      reported.mockClear();
      submitted.mockClear();
    },
  );
  await finishLoading();
  await settle();
  delete holder.hydrateCode;
  const { code, plain } = controls(page);
  expect(plain.value).toBe('5678');
  expect(code.value).toBe(start ?? '');
  expect(new FormData(code.form!).get('code')).toBe(start ?? '');
  // Focus that comes and goes doesn't bring it up either.
  code.focus();
  code.blur();
  await settle();
  expect(code.value).toBe(start ?? '');
  expect(reported).not.toHaveBeenCalled();
  expect(submitted).not.toHaveBeenCalled();
});

it('says it', () => {
  throw new Error(`PROBE ${server.browser} ${PROBE.join(' | ')}`);
});
