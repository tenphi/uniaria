/**
 * The home page's own components, styled with Tasty through Cookbook.
 *
 * - `HomeStats`: the strip of measured numbers under the hero, a grid of
 *   `HomeStat` cards. Each holds a `Value`, a `Label` and a `Caption`, the
 *   paragraph that says what was measured, against what. The caption is the
 *   page's own Markdown, which MDX wraps in a `<p>`, so it is styled as one.
 * - `HomeHeroStyles`: the styles of the hero's visual (`HomeBlueprint`), a
 *   filter picker drawn as a blueprint above four link cards, one per
 *   building block in it. The hero renders it from the page's frontmatter as
 *   plain HTML, so its styles are a global style tree, collected while the
 *   page renders.
 *
 * The drawing's groups carry `data-part`: `popover`, `autocomplete`,
 * `listbox` or `tooltip`. A part is lit, drawn in the accent color, while its
 * card is hovered or focused from the keyboard (the `data-hovered` and
 * `data-focus-visible` UniAria's Button writes on it), or while the root's
 * `data-lit` names it. Each part sets the inks its shapes draw with (`#ink`,
 * `#ink-soft`, `#tint`), so lighting one swaps three colors.
 *
 * `demo/hero.ts` plays the picker once, as a person would use it, by setting
 * `data-step` on the root (`cleared`, `r`, `re`, `first`; none is the end),
 * `data-lit`, and `data-pressed` on the key being pressed. The markup without
 * `data-step` is the end state, so the drawing is complete without script
 * and with reduced motion.
 */

import {
  defineComponent,
  resolveComponentStyles,
  useGlobalStyles,
} from '@tenphi/cookbook/styling';

export const HomeStats = defineComponent('HomeStats', {
  as: 'div',
  // Spaced as a block of prose, while its own text keeps these styles.
  'data-block': '',
  'data-not-content': '',
  styles: {
    display: 'grid',
    gridColumns: {
      '': 'minmax(0, 1fr)',
      '@sm': 'repeat(2, minmax(0, 1fr))',
      '@lg': 'repeat(4, minmax(0, 1fr))',
    },
    gap: '2x',
  },
});

export const HomeStat = defineComponent('HomeStat', {
  as: 'div',
  styles: {
    display: 'flex',
    flow: 'column',
    gap: '.5x',
    padding: '2.5x',
    border: true,
    radius: '1cr',
    fill: '#surface-2',
    Value: {
      color: '#accent-text',
      preset: 'h1',
    },
    Label: {
      color: '#heading',
      preset: 'body / strong',
    },
    Caption: {
      $: '> p',
      margin: '0',
      color: '#text-soft',
      preset: 'small',
    },
  },
});

/** Renders nothing: it adds the hero visual's styles to the page. */
export function HomeHeroStyles(): null {
  useGlobalStyles(
    '.hero [data-element="HomeBlueprint"]',
    resolveComponentStyles('HomeBlueprint', {
      display: 'grid',
      gap: '2x',
      inlineSize: '100%',
      padding: { '': '1.5x', '@sm': '2x' },
      border: true,
      radius: '1cr',
      fill: '#surface-2',
      // Graph paper: a line every 12px each way.
      image:
        'linear-gradient(to right, #border.5 1bw, #clear 1bw), linear-gradient(to bottom, #border.5 1bw, #clear 1bw)',
      backgroundSize: '1.5x 1.5x',
      backgroundPosition: '-1bw -1bw',
      textAlign: 'start',
      '#ink': '#text',
      '#ink-soft': '#text-soft',
      // A part is lit while its card is hovered or focused from the
      // keyboard, or while the story names it.
      '@popover':
        'lit=popover | :has([data-card=popover]:is([data-hovered], [data-focus-visible]))',
      '@autocomplete':
        'lit=autocomplete | :has([data-card=autocomplete]:is([data-hovered], [data-focus-visible]))',
      '@listbox':
        'lit=listbox | :has([data-card=listbox]:is([data-hovered], [data-focus-visible]))',
      '@tooltip':
        'lit=tooltip | :has([data-card=tooltip]:is([data-hovered], [data-focus-visible]))',

      Part: {
        '#ink': {
          '': '#text',
          '@own([data-part=popover]) & @popover': '#accent-text',
          '@own([data-part=autocomplete]) & @autocomplete': '#accent-text',
          '@own([data-part=listbox]) & @listbox': '#accent-text',
          '@own([data-part=tooltip]) & @tooltip': '#accent-text',
        },
        '#ink-soft': {
          '': '#text-soft',
          '@own([data-part=popover]) & @popover': '#accent-text',
          '@own([data-part=autocomplete]) & @autocomplete': '#accent-text',
          '@own([data-part=listbox]) & @listbox': '#accent-text',
          '@own([data-part=tooltip]) & @tooltip': '#accent-text',
        },
        '#tint': {
          '': '#clear',
          '@own([data-part=listbox]) & @listbox': '#accent-surface-subtle',
        },
      },

      Drawing: {
        display: 'block',
        inlineSize: '100%',
        blockSize: 'auto',
        overflow: 'visible',
        userSelect: 'none',
      },

      // Shapes and lines.
      Shape: { svgFill: '#surface', stroke: '#ink' },
      Stroke: { svgFill: '#clear', stroke: '#ink' },
      Fill: { svgFill: '#ink' },
      Dot: { svgFill: '#ink' },
      Mask: { svgFill: '#surface-2' },
      Tint: { svgFill: '#tint' },
      Guide: {
        svgFill: '#clear',
        stroke: '#ink-soft',
        strokeOpacity: '.5',
        strokeDasharray: '3 3',
      },
      Dim: { svgFill: '#clear', stroke: '#ink-soft' },
      Ring: { svgFill: '#clear', stroke: '#ink', strokeWidth: '1.5' },
      HatchLine: { stroke: '#text-soft', strokeOpacity: '.6' },
      Ghost: {
        svgFill: '#clear',
        stroke: '#ink-soft',
        strokeDasharray: '3 3',
      },
      Bracket: {
        hide: {
          '': true,
          '@own([data-row=review]) & step=first': false,
          '@own([data-row=ready]) & !step': false,
        },
        svgFill: '#clear',
        stroke: '#ink',
        strokeDasharray: '2 2',
      },
      Thumb: {
        hide: { '': true, 'step=cleared': false },
        stroke: '#ink-soft',
        strokeWidth: '2',
        strokeLinecap: 'round',
      },

      // Text: the interface's own in the page's font, the drawing's notes
      // and the DOM's attributes in its monospace. The presets size it in
      // the drawing's units (`docs.config.ts`).
      Text: { svgFill: '#ink', preset: 'blueprint' },
      Placeholder: {
        hide: { '': true, 'step=cleared': false },
        svgFill: '#text-soft',
        preset: 'blueprint',
      },
      Count: { svgFill: '#ink-soft', preset: 'blueprint-small' },
      OnFill: { svgFill: '#surface', preset: 'blueprint-small' },
      Note: {
        svgFill: '#ink-soft',
        font: 'monospace',
        preset: 'blueprint-note',
      },
      TagNum: {
        svgFill: '#surface',
        font: 'monospace',
        preset: 'blueprint-code',
      },
      Code: { svgFill: '#ink', font: 'monospace', preset: 'blueprint-code' },
      Zero: { svgFill: '#heading', font: 'monospace', preset: 'h2 / strong' },
      Caret: { svgFill: '#ink' },
      Key: {
        '#cap': { '': '#surface', '@own([data-pressed])': '#ink' },
        '#cap-text': { '': '#ink', '@own([data-pressed])': '#surface' },
      },
      Keycap: { svgFill: '#cap', stroke: '#ink' },
      KeyLabel: {
        svgFill: '#cap-text',
        font: 'monospace',
        preset: 'blueprint-note',
      },

      // The matches of the typed text, cut as `matchSegments()` cuts them:
      // bold, and in the accent while Autocomplete is lit.
      MarkR: {
        preset: 'blueprint / strong',
        svgFill: { '': '#ink', '@autocomplete': '#accent-text' },
      },
      MarkE: {
        preset: { '': 'blueprint / strong', 'step=r': 'blueprint' },
        svgFill: { '': '#ink', '@autocomplete & !step=r': '#accent-text' },
      },
      MarkOnlyR: {
        preset: { '': 'blueprint', 'step=r': 'blueprint / strong' },
        svgFill: { '': '#ink', '@autocomplete & step=r': '#accent-text' },
      },

      // The story's steps. Without `data-step`, its end.
      Filtered: { hide: { '': false, 'step=cleared': true } },
      Unfiltered: { hide: { '': true, 'step=cleared': false } },
      Hidden: { hide: { '': false, 'step=cleared': true } },
      TypedR: { hide: { '': false, 'step=cleared': true } },
      TypedE: { hide: { '': false, 'step=cleared | step=r': true } },
      Highlight: {
        hide: {
          '': true,
          '@own([data-row=review]) & step=first': false,
          '@own([data-row=ready]) & !step': false,
        },
      },
      Tip: { hide: { '': false, step: true } },
      AdReview: { hide: { '': true, 'step=first': false } },
      AdReady: { hide: { '': true, '!step': false } },
      Focused: { hide: { '': false, 'step=cleared | step=r | step=re': true } },
      Open: { hide: { '': false, step: true } },

      Cards: {
        display: 'grid',
        // Two columns where "Autocomplete" fits in one, else one.
        gridColumns: 'repeat(auto-fit, minmax(min(100%, 11rem), 1fr))',
        gap: '1x',
        margin: '0',
        padding: '0',
        listStyle: 'none',
      },
      // Each card is a link, a UniAria Button in link mode, which writes
      // the state attributes the styles read.
      Card: {
        $: 'Cards a',
        display: 'grid',
        gridColumns: 'auto minmax(0, 1fr)',
        alignItems: 'center',
        gap: '.5x 1x',
        blockSize: '100%',
        padding: '1.25x 1.5x',
        // The card's accent, while its part is lit: on its border and on
        // its number.
        '#mark': {
          '': '#text',
          '@own([data-hovered]) | @own([data-focus-visible])': '#accent-text',
          '@own([data-card=popover]) & lit=popover': '#accent-text',
          '@own([data-card=autocomplete]) & lit=autocomplete': '#accent-text',
          '@own([data-card=listbox]) & lit=listbox': '#accent-text',
          '@own([data-card=tooltip]) & lit=tooltip': '#accent-text',
        },
        border: {
          '': '1bw #border',
          '@own([data-hovered]) | @own([data-focus-visible])':
            '1bw #accent-text',
          '@own([data-card=popover]) & lit=popover': '1bw #accent-text',
          '@own([data-card=autocomplete]) & lit=autocomplete':
            '1bw #accent-text',
          '@own([data-card=listbox]) & lit=listbox': '1bw #accent-text',
          '@own([data-card=tooltip]) & lit=tooltip': '1bw #accent-text',
        },
        radius: '1r',
        fill: '#surface',
        color: '#text',
        textDecoration: 'none',
        outline: {
          '': '#clear',
          '@own([data-focus-visible])': '2bw #focus / 2bw',
        },
        transition: 'theme',
      },
      Num: {
        display: 'grid',
        placeItems: 'center',
        inlineSize: '2.5x',
        blockSize: '2.5x',
        fill: '#mark',
        color: '#surface',
        font: 'monospace',
        preset: 'control-label',
        transition: 'theme',
      },
      Label: { color: '#heading', font: 'monospace', preset: 'body / strong' },
      Description: {
        gridColumn: '1 / -1',
        color: '#text-soft',
        preset: 'small',
      },
    }),
  );
  return null;
}
