import { defineDocsConfig } from '@tenphi/cookbook/config';

export default defineDocsConfig({
  root: '../..',
  site: {
    title: 'UniAria',
    url: 'https://uniaria.tenphi.me',
    description:
      'Accessible component behavior written once, for React, Vue, custom elements and any framework.',
    repository: 'https://github.com/tenphi/uniaria',
    seo: {
      // Rendered from `social/preview.html` by `pnpm social`.
      image: {
        src: '/social.jpg',
        alt: 'UniAria. Accessible UI. Written once. Zero re-renders. Headless components for React, Vue and plain HTML, ready for AI agents. Beside it, an open select’s button with the role, ARIA and state attributes UniAria writes, and 0 re-renders.',
        width: 2400,
        height: 1260,
      },
    },
  },
  editLink: { baseUrl: 'https://github.com/tenphi/uniaria/edit/main/' },
  content: {
    sources: [{ glob: 'docs/**/*.{md,mdx}', base: 'docs' }],
  },
  navigation: {
    tabs: [
      {
        label: 'Guide',
        link: '/',
        items: [
          '/',
          {
            label: 'Start',
            items: [
              '/guide/introduction',
              '/guide/comparison',
              '/guide/getting-started',
            ],
          },
          {
            label: 'Use',
            items: [
              '/guide/styling',
              '/guide/default-styles',
              '/guide/theming',
              '/guide/state',
              '/guide/composition',
              '/guide/forms',
              '/guide/overlays',
              '/guide/collections',
              '/guide/motion',
            ],
          },
          {
            label: 'Ship',
            items: [
              '/guide/server-rendering',
              '/guide/accessibility',
              '/guide/agents',
              '/guide/browser-support',
            ],
          },
          { label: 'Extend', items: ['/guide/custom-components'] },
        ],
      },
      {
        label: 'Components',
        link: '/components',
        items: [
          '/components',
          {
            label: 'Buttons',
            items: [
              '/components/button',
              '/components/toggle-button',
              '/components/toolbar',
              '/components/pagination',
            ],
          },
          {
            label: 'Forms',
            items: [
              '/components/form',
              '/components/field',
              '/components/fieldset',
              '/components/text-field',
              '/components/number-field',
              '/components/file-field',
              '/components/one-time-code-field',
              '/components/checkbox',
              '/components/checkbox-group',
              '/components/switch',
              '/components/radio-group',
              '/components/rating',
              '/components/slider',
              '/components/color-picker',
              '/components/color-area',
              '/components/color-slider',
              '/components/color-field',
              '/components/color-channel-field',
              '/components/color-swatch-group',
              '/components/calendar',
              '/components/date-field',
              '/components/time-field',
              '/components/date-picker',
            ],
          },
          {
            label: 'Status',
            items: ['/components/progress', '/components/meter'],
          },
          {
            label: 'Overlays',
            items: [
              '/components/dialog',
              '/components/drawer',
              '/components/popover',
              '/components/tooltip',
              '/components/toast-region',
            ],
          },
          {
            label: 'Collections',
            items: [
              '/components/listbox',
              '/components/select',
              '/components/autocomplete',
              '/components/combobox',
              '/components/menu-list',
              '/components/menu',
              '/components/command-list',
              '/components/command-palette',
              '/components/tag-group',
              '/components/tag-field',
              '/components/tabs',
              '/components/tree',
            ],
          },
          {
            label: 'Layout',
            items: ['/components/disclosure', '/components/splitter'],
          },
        ],
      },
      {
        label: 'API',
        link: '/api',
        items: [
          '/api',
          {
            label: '@uniaria/core',
            items: [
              '/api/core',
              '/api/dom',
              '/api/collections',
              '/api/agent',
              '/api/history',
              '/api/async-options',
              '/api/colors',
              '/api/dates',
              '/api/gesture',
              '/api/motion',
              '/api/preferences',
            ],
          },
          {
            label: 'Adapters',
            items: ['/api/react', '/api/vue', '/api/elements'],
          },
          { label: 'Tools', items: ['/api/testing'] },
        ],
      },
      {
        label: 'Contributing',
        link: '/contributing',
        items: [
          '/contributing',
          '/contributing/roadmap',
          '/contributing/architecture',
          '/contributing/component-workflow',
          '/contributing/testing',
          '/contributing/documentation',
        ],
      },
    ],
  },
  theme: {
    brand: { from: 'okhsl(200 75% 45%)' },
    presets: {
      // The home page's title is three short lines, the longest "Zero
      // re-renders." (16ch): a little smaller than Cookbook's, it fits its
      // column at every width without breaking a line (see `Hero` below).
      'hero-title': { fontSize: 'clamp(2.25rem, 6.5vw, 4.5rem)' },
      // The hero's drawing (`HomeHeroStyles`), in the drawing's own units:
      // it scales with its viewBox, about 1:1 beside the text.
      blueprint: { fontSize: '13px' },
      'blueprint-small': { fontSize: '12px' },
      'blueprint-code': { fontSize: '9px' },
      'blueprint-note': {
        fontSize: '9px',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
      },
    },
    styles: {
      Hero: {
        // The drawing (`HomeHeroStyles`) needs 26rem: beside the text once
        // the content column is at its widest (928px, from 64rem).
        // Narrower, it comes after the text, which is centered above it.
        '@wide': '@media(w >= 64rem)',
        // Cookbook's markup puts the visual first, and its cards are links:
        // focus and screen readers follow the grid's order instead, the text
        // first, where the browser supports `reading-flow`.
        readingFlow: 'grid-order',
        gridColumns: { '': 'minmax(0, 1fr)', '@wide': 'minmax(0, 1fr) 26rem' },
        gap: { '': 'clamp(2rem, 5vw, 5rem)', '@wide': '3rem' },
        Stack: {
          alignItems: { '': 'center', '@wide': 'flex-start' },
          textAlign: { '': 'center', '@wide': 'start' },
        },
        Actions: { justifyContent: { '': 'center', '@wide': 'flex-start' } },
        Title: {
          inlineSize: 'max 18ch',
          // Beside the drawing, the title's column is 29rem at most.
          fontSize: { '': '$hero-title-font-size', '@wide': '3.75rem' },
        },
        Visual: {
          order: '2',
          inlineSize: 'min(100%, 26rem)',
          placeItems: 'stretch',
          color: '#text',
        },
      },
    },
  },
});
