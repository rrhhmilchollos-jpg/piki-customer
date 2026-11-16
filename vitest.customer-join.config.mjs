import path from "node:path";

// Isolated React SSR regression: no application plugins, .env, network, DB or release scripts.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-join",
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src") } },
  test: {
    environment: "node",
    include: [
      "client/src/pages/JoinPiki*.test.tsx",
      "client/src/pages/join-i18n/*.test.ts",
      "client/src/lib/recruitmentAreas.test.ts",
      "client/src/lib/publicLeadReceipt.test.ts",
      "client/src/lib/localization.test.ts",
    ],
    fileParallelism: false,
  },
};
