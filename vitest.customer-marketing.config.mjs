import path from "node:path";

// Same default Vitest discovery as pnpm test, without application/Vite runtime plugins.
// Every test process blocks network and .env; individual tests only use explicit mocks.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-marketing",
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  test: {
    environment: "node",
    fileParallelism: false,
    pool: "forks",
    setupFiles: ["./scripts/customer-marketing-offline-setup.ts"],
  },
};
