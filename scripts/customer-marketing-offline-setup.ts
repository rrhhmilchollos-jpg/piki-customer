import { createRequire } from "node:module";
// Tests may explicitly mock fetch. Unmocked requests are restricted to the
// ephemeral loopback fixtures registered in this same process; never APIs/DBs.
createRequire(import.meta.url)("./customer-marketing-offline-guard.cjs");
