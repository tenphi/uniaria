import { defaultClientConditions, defineConfig } from 'vite';

// Port 5410 is the one UI SDK's harness looks for first; it finds this
// screen by the `agent-benchmark` meta tag and starts nothing of its own.
export default defineConfig({
  resolve: { conditions: ['uniaria-source', ...defaultClientConditions] },
  server: {
    port: Number(process.env.BENCHMARK_PORT ?? 5410),
    strictPort: true,
  },
});
