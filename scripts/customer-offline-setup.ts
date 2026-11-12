import { createRequire } from 'node:module';
// Test-specific mocks may replace fetch; otherwise all external I/O fails closed.
createRequire(import.meta.url)('./customer-offline-guard.cjs');
