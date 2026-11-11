import { fileURLToPath } from "node:url";

// Isolated pure/React SSR checks: no app plugins, .env, network, DB or release.
export default {
  envDir: false,
  cacheDir: "./node_modules/.vite/customer-allergens",
  resolve: { alias: { "@": fileURLToPath(new URL("./client/src", import.meta.url)) } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: [
      "shared/menuAllergens.test.ts",
      "server/publicCatalogAllergens.test.ts",
      "client/src/components/ProductAllergens.test.ts",
      "client/src/lib/customerAllergens.wiring.test.ts",
      "server/catalog.test.ts",
      "server/publicCatalogAdapter.test.ts",
      "shared/catalogAvailability.test.ts",
      "shared/catalogGeography.test.ts",
      "client/src/lib/customerExpansion.wiring.test.ts",
    ],
    fileParallelism: false,
  },
};
