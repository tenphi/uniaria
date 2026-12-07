/**
 * The styles of the Copy prompt dialog (`SetupPrompt.astro`), styled with
 * Tasty through Cookbook. The dialog runs on UniAria's own custom elements,
 * so each component here is a UniAria part's root, and its sub-elements are
 * the part markers UniAria matches (`data-element`), as the default styles
 * would target them:
 *
 * - `SetupPromptRoot`: the block around the trigger, kept out of the page's
 *   prose styles.
 * - `SetupPromptButton`: the trigger, the close part and Copy, all UniAria
 *   buttons, with their `hovered`, `pressed` and `focus-visible` states.
 *   `primary` fills it with the accent. Copy's `copied` state swaps its
 *   `Idle` label for `Done`, in one grid cell so its width holds.
 * - `SetupPromptDialog`: the `<dialog>`, its `::backdrop`, `Title`,
 *   `Description`, `Prompt` (the preview) and `Actions`.
 * - `SetupPromptChoice`: a radio group: its `Label` and its `Options`.
 * - `SetupPromptOption`: a radio, a card: `Input` (the native radio, out of
 *   sight but focusable), `Label` and `Indicator`.
 */

import { defineComponent } from '@tenphi/cookbook/styling';

export const SetupPromptRoot = defineComponent('SetupPromptRoot', {
  as: 'div',
  'data-block': '',
  'data-not-content': '',
  styles: {
    display: 'flex',
    flow: 'row wrap',
    alignItems: 'center',
    justifyContent: { '': 'center', '@md': 'flex-start' },
    gap: '1.5x',
    color: '#text-soft',
  },
});

export const SetupPromptButton = defineComponent('SetupPromptButton', {
  as: 'button',
  styles: {
    display: 'inline-grid',
    gridAreas: '"label"',
    placeItems: 'center',
    blockSize: 'min $control-height',
    padding: '1x 2.5x',
    margin: '0',
    color: { '': '#text', primary: '#accent-surface-text' },
    fill: {
      '': '#surface-2',
      hovered: '#surface-2-hover',
      pressed: '#surface-2-pressed',
      primary: '#accent-surface',
    },
    border: { '': true, primary: '#accent-surface' },
    radius: 'round',
    outline: {
      '': '0 #clear',
      'focus-visible': '$outline-width solid #focus / $outline-offset',
    },
    opacity: { '': '1', 'primary & hovered': '.9', 'primary & pressed': '.8' },
    preset: 'navigation / strong',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    transition: 'fill, opacity',
    Idle: {
      gridArea: 'label',
      visibility: { '': 'visible', copied: 'hidden' },
    },
    Done: {
      gridArea: 'label',
      visibility: { '': 'hidden', copied: 'visible' },
    },
  },
});

export const SetupPromptDialog = defineComponent('SetupPromptDialog', {
  as: 'dialog',
  styles: {
    // Shown while the browser holds it open, exit animation included.
    display: 'flex',
    hide: { '': true, '[open]': false },
    flow: 'column',
    gap: '2.5x',
    inlineSize: 'min(40rem, 100% - 2x)',
    // `fit-content`, the native dialog's: centered by `inset: 0`, an `auto`
    // block size would stretch it to the viewport.
    blockSize: 'initial fit-content (100dvh - 4x)',
    margin: 'auto',
    padding: { '': '2x', '@sm': '3x' },
    overflow: 'auto',
    overscrollBehavior: 'contain',
    color: '#text',
    fill: '#surface',
    border: true,
    radius: '1cr',
    shadow: '0 2x 6x #shadow',
    // It takes focus itself on open, which needs no ring.
    outline: '0 #clear',
    textAlign: 'start',
    opacity: { '': '1', 'entering | exiting': '0' },
    translate: { '': '0 0', 'entering | exiting': '0 2x' },
    transition: { '': 'opacity, translate', '@reduced-motion': 'none' },
    Backdrop: {
      $: '&::backdrop',
      fill: '#black.4',
      opacity: { '': '1', 'entering | exiting': '0' },
      transition: { '': 'opacity', '@reduced-motion': 'none' },
    },
    Header: {
      $: '>',
      display: 'flex',
      flow: 'column',
      gap: '.5x',
    },
    Title: {
      margin: '0',
      color: '#heading',
      preset: 'h4',
    },
    Description: {
      margin: '0',
      color: '#text-soft',
      preset: 'small',
    },
    Prompt: {
      blockSize: { '': '12rem', '@sm': '15rem' },
      flexShrink: '0',
      margin: '0',
      padding: '1.5x 2x',
      overflow: 'auto',
      overscrollBehavior: 'contain',
      color: '#syntax-text',
      fill: '#syntax-bg',
      border: true,
      radius: '1r',
      outline: {
        '': '0 #clear',
        '@own(:focus-visible)': '$outline-width solid #focus / $outline-offset',
      },
      preset: 'code',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'anywhere',
    },
    Actions: {
      $: '>',
      display: 'flex',
      flow: 'row wrap',
      justifyContent: 'flex-end',
      gap: '1x',
    },
  },
});

export const SetupPromptChoice = defineComponent('SetupPromptChoice', {
  as: 'div',
  styles: {
    display: 'flex',
    flow: 'column',
    gap: '1x',
    Label: {
      $: '>',
      color: '#text-soft',
      preset: 'control-label',
    },
    Options: {
      $: '>',
      display: 'grid',
      gridColumns: 'repeat(auto-fit, minmax(10rem, 1fr))',
      gap: '1x',
    },
  },
});

export const SetupPromptOption = defineComponent('SetupPromptOption', {
  as: 'label',
  styles: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: '1x',
    blockSize: 'min $control-height',
    padding: '1x 1.5x',
    color: '#text',
    fill: {
      '': '#surface',
      hovered: '#surface-2-hover',
      selected: '#accent-surface-subtle',
    },
    border: { '': true, selected: '#accent-text' },
    radius: '1r',
    outline: {
      '': '0 #clear',
      'focus-visible': '$outline-width solid #focus / $outline-offset',
    },
    preset: 'navigation',
    cursor: 'pointer',
    userSelect: 'none',
    transition: 'fill, border',
    Input: {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      margin: '0',
      opacity: '0',
      cursor: 'pointer',
    },
    Label: {
      flexGrow: '1',
      width: 'min 0',
    },
    Indicator: {
      display: 'block',
      flexShrink: '0',
      width: '2x',
      height: '2x',
      border: { '': '1bw #border-strong', selected: '1bw #accent-surface' },
      radius: 'round',
      fill: { '': '#surface', selected: '#accent-surface' },
      shadow: {
        '': 'inset 0 0 0 0 #surface',
        selected: 'inset 0 0 0 .5x #surface',
      },
      transition: 'fill, border, shadow',
    },
  },
});
