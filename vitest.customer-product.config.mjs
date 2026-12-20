import { fileURLToPath } from "node:url";
export default {
  envDir: false,
  cacheDir: "/tmp/piki-customer-product-vitest-cache",
  resolve: { alias: { "@": fileURLToPath(new URL("./client/src", import.meta.url)) } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: [
      "client/src/components/ProductCustomizer.test.ts",
      "client/src/components/ProductAllergens.test.ts",
      "client/src/lib/productImages.test.ts",
      "client/src/lib/productNotes.test.ts",
      "client/src/lib/basketPersistence.test.ts",
      "client/src/lib/customerCatalog.integration.test.ts",
      "client/src/lib/customerAllergens.wiring.test.ts",
      "server/publicCatalogAdapter.test.ts",
      "server/catalog.test.ts",
      "shared/catalogAvailability.test.ts",
    ],
    fileParallelism: false,
  },
};
