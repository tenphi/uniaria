/** A probe: which pointer moves does a browser send to a resting mouse? */
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, it } from 'vitest';
import { server } from 'vitest/browser';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it('probe: a mouse that rests while content comes', async () => {
  const log: string[] = [];
  const hear = (view: Window, name: string) => {
    for (const type of ['pointermove', 'pointerover', 'mousemove']) {
      view.addEventListener(
        type,
        (event) => {
          const e = event as PointerEvent;
          log.push(
            `${name} ${type} at ${e.clientX},${e.clientY} screen ${e.screenX},${e.screenY} moved ${e.movementX},${e.movementY} trusted ${e.isTrusted}`,
          );
        },
        true,
      );
    }
  };
  const step = async (name: string, run: () => unknown) => {
    log.push(`-- ${name}`);
    await run();
    await wait(400);
  };
  hear(window, 'page');
  const spot = document.createElement('div');
  spot.style.cssText =
    'position:fixed;left:40px;top:40px;width:20px;height:20px';
  document.body.append(spot);
  await step('real move', () => pointer.move(spot));
  await step('the element goes', () => spot.remove());
  await step('a button comes under the mouse', () => {
    document.body.innerHTML =
      '<button style="position:fixed;left:0;top:0;width:200px;height:200px">A</button>';
  });
  await step('the button takes focus', () =>
    document.querySelector('button')!.focus(),
  );
  let frame!: HTMLIFrameElement;
  await step('a frame comes under the mouse', () => {
    frame = document.createElement('iframe');
    frame.style.cssText =
      'position:fixed;left:0;top:0;width:300px;height:300px;border:0';
    document.body.append(frame);
    hear(frame.contentWindow!, 'frame');
  });
  await step('content comes in the frame', () => {
    frame.contentDocument!.body.innerHTML =
      '<button style="position:fixed;left:0;top:0;width:200px;height:200px">B</button><p style="height:3000px"></p>';
  });
  await step('focus moves in the frame', () =>
    frame.contentDocument!.querySelector('button')!.focus(),
  );
  await step('the frame scrolls', () => frame.contentWindow!.scrollTo(0, 50));
  await step('the button goes', () =>
    frame.contentDocument!.querySelector('button')!.remove(),
  );
  await step('a real move in the frame', () => pointer.move(frame));
  console.log(`PROBE ${server.browser}\n${log.join('\n')}`);
});
