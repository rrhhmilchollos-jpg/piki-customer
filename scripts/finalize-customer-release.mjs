import path from "node:path";
import { fileURLToPath } from "node:url";
import { finalizeCustomerRelease } from "./customer-release-validation.mjs";

finalizeCustomerRelease(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
