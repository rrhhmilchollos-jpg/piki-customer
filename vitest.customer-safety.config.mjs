// Finite CLI validation only: no application plugins, .env, server or database.
import path from 'node:path';
export default {
  envDir: false,
  cacheDir: './node_modules/.vite/customer-safety',
  esbuild: { jsx: 'automatic' },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'client/src'), '@shared': path.resolve(import.meta.dirname, 'shared') } },
  test: {
    environment: 'node',
    include: [
      'shared/**/*.test.ts',
      'client/src/**/*.test.ts',
      'server/catalog.test.ts',
      'server/publicCatalog*.test.ts',
      'server/customerTrackingPolicy.test.ts',
      'server/customerTrackingIdentity.test.ts',
      'server/operationalSync*.test.ts',
      'server/orderStatePolicy.test.ts',
      'server/originPolicy.test.ts',
    ],
    fileParallelism: false,
    pool: 'forks',
    setupFiles: ['./scripts/customer-offline-setup.ts'],
  },
};
