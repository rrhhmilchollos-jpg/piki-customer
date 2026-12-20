import { fileURLToPath } from "node:url";
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const root = fileURLToPath(new URL("..", import.meta.url));
export default {
  root,
  envDir: false,
  cacheDir: "/tmp/piki-customer-product-vite-cache",
  publicDir: path.join(root, "client/public"),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  server: { host: "127.0.0.1", port: 4318, strictPort: true, fs: { allow: [root] } },
};
