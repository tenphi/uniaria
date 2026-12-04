/**
 * The home page's own components, styled with Tasty through Cookbook.
 *
 * - `HomeStats`: the strip of measured numbers under the hero, a grid of
 *   `HomeStat` cards. Each holds a `Value`, a `Label` and a `Caption`, the
 *   paragraph that says what was measured, against what. The caption is the
 *   page's own Markdown, which MDX wraps in a `<p>`, so it is styled as one.
 * - `HomeHeroStyles`: the styles of the hero's visual, a card of a select's
 *   trigger as the DOM has it (`HeroDom`). The hero renders it from the
 *   page's frontmatter as plain HTML, so its styles are a global style tree,
 *   collected while the page renders. Parts: `Bar`, `Renders`, `Code`,
 *   `Line`, `Add` (a line UniAria writes), `Tag`, `Attr`, `Value` and
 *   `Caption`.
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
    '.hero [data-element="HeroDom"]',
    resolveComponentStyles('HeroDom', {
      display: 'grid',
      inlineSize: '100%',
      margin: '0',
      overflow: 'hidden',
      border: true,
      radius: '1cr',
      fill: '#syntax-bg',
      textAlign: 'start',
      Bar: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1x',
        padding: '1x 2x',
        border: '1bw bottom',
        color: '#text-soft',
        preset: 'small',
      },
      Renders: {
        padding: '0 1x',
        radius: 'round',
        color: '#accent-surface-text',
        fill: '#accent-surface',
        preset: 'small / strong',
      },
      Code: {
        display: 'grid',
        padding: '1.5x 0',
        overflowX: 'auto',
        color: '#syntax-text',
        preset: 'code',
      },
      Line: { padding: '0 2x', whiteSpace: 'pre' },
      // One color for a whole added line: the syntax colors are at 4.5:1 on
      // the card, and any tint behind them would take them under it.
      Add: {
        padding: '0 2x',
        whiteSpace: 'pre',
        color: '#green-text',
        fill: '#green-surface',
      },
      Tag: { color: '#syntax-keyword' },
      Attr: { color: '#syntax-property' },
      Value: { color: '#syntax-string' },
      Caption: {
        padding: '1x 2x',
        border: '1bw top',
        color: '#text-soft',
        preset: 'small',
      },
    }),
  );
  return null;
}
