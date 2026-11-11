// Plain CLI regression checks: no Vite application config, plugins or .env.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-cod",
  test: {
    environment: "node",
    include: [
      "client/src/lib/checkoutSafety.test.ts",
      "client/src/lib/checkoutSafety.wiring.test.ts",
      "client/src/lib/orderVisibility.test.ts",
    ],
    fileParallelism: false,
  },
};
