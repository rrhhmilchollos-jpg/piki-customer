// Isolated pure/React SSR tests: no app Vite plugins, .env, DB, native build or release.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-jingle",
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: [
      "client/src/lib/checkoutJingle.test.ts",
      "client/src/lib/checkoutJingle.wiring.test.ts",
      "client/src/lib/checkoutJingleLifecycle.test.ts",
      "client/src/components/CheckoutSoundControl.test.ts",
    ],
    fileParallelism: false,
  },
};
