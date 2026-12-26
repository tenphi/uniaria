import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, it } from 'vitest';
import { server } from 'vitest/browser';
import { travel } from '../../core/src/dom/restored.fixture';
import { useOneTimeCodeField } from './one-time-code-field';

afterEach(() => document.body.replaceChildren());
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function Code() {
  const { parts, getItemProps } = useOneTimeCodeField({
    name: 'code',
    length: 4,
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
const all: string[] = [];
const plainForm =
  '<form><input id="plain" name="plain" autocomplete="one-time-code"></form>';
const script = '<script type="module">parent.hydrateCode(document)</script>';
const typeCode = async (first: Document) => {
  const code = first.querySelector<HTMLInputElement>('#root input')!;
  code.focus();
  first.execCommand('selectAll');
  first.execCommand('insertText', false, '1234');
  await wait(300);
};
it.each<[string, number, number, string, ((page: Document) => unknown)?]>([
  ['form', 15, 0, plainForm],
  ['form, slow', 15, 600, plainForm],
  [
    'server html',
    15,
    300,
    `<form><div id="root">SERVER</div>${plainForm.slice(6)}`,
    typeCode,
  ],
  [
    'hydrated',
    40,
    300,
    `<form><div id="root">SERVER</div>${plainForm.slice(6)}${script}`,
    typeCode,
  ],
])(
  '%s',
  async (name, trips, pause, html, use) => {
    const app = <Code />;
    let root: Root | undefined;
    (window as { hydrateCode?: (page: Document) => void }).hydrateCode = (
      page,
    ) => {
      root = hydrateRoot(page.querySelector('#root')!, app);
    };
    const log: string[] = [];
    for (let trip = 0; trip < trips; trip++) {
      const { page, frame, finishLoading } = await travel(
        html.replace('SERVER', renderToString(app)),
        async (first) => {
          await wait(pause);
          const plain = first.querySelector<HTMLInputElement>('#plain');
          if (plain) plain.value = '5678';
          await use?.(first);
        },
      );
      await finishLoading();
      const read = () =>
        ['#proof', '#plain', '#root input']
          .map((each) =>
            page.querySelector<HTMLInputElement>(each)?.value ? 1 : 0,
          )
          .join('');
      let seen = read();
      const at = performance.now();
      while (!seen.startsWith('11') && performance.now() - at < 1000) {
        await wait(20);
        seen = read();
      }
      log.push(seen);
      root?.unmount();
      root = undefined;
      frame.remove();
    }
    all.push(`${name}: ${log.join(' ')}`);
  },
  200_000,
);
it('says it', () => {
  throw new Error(`PROBE ${server.browser} ${all.join(' | ')}`);
});
