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
            ],
          },
          {
            label: 'Forms',
            items: [
              '/components/form',
              '/components/field',
              '/components/text-field',
              '/components/number-field',
              '/components/checkbox',
              '/components/checkbox-group',
              '/components/switch',
              '/components/radio-group',
              '/components/slider',
            ],
          },
          {
            label: 'Overlays',
            items: [
              '/components/dialog',
              '/components/popover',
              '/components/tooltip',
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
              '/components/tabs',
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
              '/api/gesture',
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
    // The home page's title is three short lines, the longest "Zero
    // re-renders." (16ch): a little smaller than Cookbook's, it fits its
    // column at every width without breaking a line.
    presets: { 'hero-title': { fontSize: 'clamp(2.25rem, 6.5vw, 4.5rem)' } },
    styles: {
      Hero: {
        Title: { inlineSize: 'max 18ch' },
        // A card of code (`HomeHeroStyles`): it comes after the text on
        // narrow screens too, and is a little wider.
        Visual: { order: '2', inlineSize: 'min(100%, 24rem)', color: '#text' },
      },
    },
  },
});
