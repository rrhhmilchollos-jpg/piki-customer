// CLI-only regression checks: do not load app plugins, .env, DB or release scripts.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-expansion",
  test: {
    environment: "node",
    include: [
      "shared/catalogGeography.test.ts",
      "shared/catalogAvailability.test.ts",
      "server/publicCatalogAdapter.test.ts",
      "client/src/nativePush.test.ts",
      "client/src/lib/customerExpansion.wiring.test.ts",
    ],
    fileParallelism: false,
  },
};
