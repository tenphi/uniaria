import cookbook from '@tenphi/cookbook';
import { defineConfig } from 'astro/config';
import { defaultClientConditions } from 'vite';

export default defineConfig({
  integrations: [cookbook()],
  vite: {
    // The site's own scripts, such as the Copy prompt dialog's, run
    // UniAria's elements from the workspace sources, as the demo bundles
    // do, so the site needs no package build.
    resolve: { conditions: ['uniaria-source', ...defaultClientConditions] },
  },
});
