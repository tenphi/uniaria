/** PROBE, never to be merged: sliders, swatches and the open popover. */

import {
  area,
  probe,
  wireArea,
  wireSlider,
} from '../../testing/src/probe/page';

const hue = (id = 'hue') => `
  <div role="group">
    <input id="${id}" type="range" min="0" max="360" value="264" aria-label="Hue">
  </div>`;
const wireHue = (page: HTMLElement) =>
  wireSlider(page, '#hue', (value) =>
    value < 284 ? `${value}°, blue purple` : `${value}°, purple`,
  );

const swatches = (role = '') => `
  <span id="swatches">Brand colors</span>
  <div role="radiogroup" aria-labelledby="swatches">
    <input type="radio" name="s" value="#7a4dbf" aria-label="Brand" checked ${role}>
    <input type="radio" name="s" value="#ff0000" aria-label="vibrant red" ${role}>
    <input type="radio" name="s" value="#00ff00" aria-label="light vibrant green" ${role}>
  </div>`;

/** The spec's: a group around a trigger and its dialog, both described. */
const picker = ({ isRootDescribed = true } = {}) => `
  <div role="group" aria-labelledby="label" ${isRootDescribed ? 'aria-describedby="help"' : ''}>
    <span id="label">Accent color</span>
    <button id="trigger" type="button" aria-haspopup="dialog" aria-expanded="false"
      aria-controls="popover" aria-describedby="help"
      aria-label="Choose color, dark vibrant purple">Purple</button>
    <div id="popover" role="dialog" aria-labelledby="label" tabindex="-1" popover="manual">
      ${area()}
      ${hue()}
    </div>
    <p id="help">For buttons and links</p>
  </div>`;
const wirePicker = (page: HTMLElement) => {
  wireArea(page);
  wireHue(page);
  const trigger = page.querySelector<HTMLElement>('#trigger')!;
  const popover = page.querySelector<HTMLElement>('#popover')!;
  trigger.addEventListener('click', () => {
    popover.showPopover();
    trigger.setAttribute('aria-expanded', 'true');
    popover.focus();
  });
  popover.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    popover.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  });
};
const open = [
  'Tab',
  'Enter',
  'Tab',
  'ArrowRight',
  'Tab',
  'ArrowRight',
  'Escape',
];

probe([
  {
    name: 'hue slider, a name in its value',
    html: hue(),
    wire: wireHue,
    keys: ['Tab', 'ArrowRight', 'ArrowRight', 'Home'],
  },
  {
    name: 'swatches',
    html: swatches(),
    keys: ['Tab', 'ArrowRight', 'ArrowRight'],
  },
  {
    name: 'swatches, called color swatches',
    html: swatches('aria-roledescription="color swatch"'),
    keys: ['Tab', 'ArrowRight'],
  },
  {
    name: 'picker, the group and the trigger described',
    html: picker(),
    wire: wirePicker,
    keys: open,
  },
  {
    name: 'picker, only the trigger described',
    html: picker({ isRootDescribed: false }),
    wire: wirePicker,
    keys: open,
  },
]);
