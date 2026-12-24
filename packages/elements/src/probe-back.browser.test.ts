/** Throwaway (#585): when each engine puts values back after Back. */
import { it } from 'vitest';

it('prints the order', async () => {
  const log: string[] = [];
  const holder = window as { note?: (step: string, page: Document) => void };
  holder.note = (step, page) => {
    const text = page.querySelector<HTMLInputElement>('#text')!;
    const tick = page.querySelector<HTMLInputElement>('#tick')!;
    const [nav] = page.defaultView!.performance.getEntriesByType(
      'navigation',
    ) as PerformanceNavigationTiming[];
    log.push(
      `${step}: "${text.value}" ${tick.checked} ${page.readyState} end=${nav ? nav.loadEventEnd > 0 : 'none'} type=${nav?.type}`,
    );
  };
  const url = (html: string) =>
    URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const form =
    url(`<!doctype html><form><input id="text" name="text"><input id="tick" type="checkbox" name="tick"></form>
    <script>const n = (s) => parent.note(s, document); n('parsed');
    addEventListener('DOMContentLoaded', () => n('DOMContentLoaded'));
    addEventListener('load', () => n('load')); addEventListener('pageshow', () => { n('pageshow'); setTimeout(() => n('100 ms later'), 100); });</script>`);
  const other = url('<!doctype html><p>other');
  const frame = document.createElement('iframe');
  const loaded = () =>
    new Promise((resolve) =>
      frame.addEventListener('load', resolve, { once: true }),
    );
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));
  let next = loaded();
  frame.src = form;
  document.body.append(frame);
  await next;
  await wait(200);
  const page = frame.contentDocument!;
  page.querySelector<HTMLInputElement>('#text')!.value = 'hello';
  page.querySelector<HTMLInputElement>('#tick')!.checked = true;
  log.push('--- leaves, then Back');
  next = loaded();
  frame.contentWindow!.location.href = other;
  await next;
  await wait(100);
  next = loaded();
  frame.contentWindow!.history.back();
  await Promise.race([next, wait(3000)]);
  await wait(300);
  const opened = document.createElement('iframe');
  document.body.append(opened);
  const doc = opened.contentDocument!;
  doc.open();
  doc.write('<body>');
  for (const type of ['load', 'pageshow'])
    opened.contentWindow!.addEventListener(type, () =>
      log.push(`opened: ${type}`),
    );
  await wait(50);
  doc.close();
  await wait(300);
  log.push(
    `opened: readyState ${doc.readyState}, same document ${opened.contentDocument === doc}`,
  );
  throw new Error(
    `[back] ${navigator.userAgent.match(/Firefox|Chrome|Safari/)?.[0]}\n${log.join('\n')}`,
  );
});
