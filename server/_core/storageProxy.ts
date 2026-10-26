import type { Express } from "express";
import { ENV } from "./env";
import { isPublicStorageImageKey } from "./publicStorageKey";

export function registerStorageProxy(app: Express) {
  // A RegExp capture is stable across Express 4 and 5, unlike an unnamed *.
  app.get(/^\/manus-storage\/(.*)$/, async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    if (!isPublicStorageImageKey(key)) {
      res.status(404).send("Not found");
      return;
    }

    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/",
      );
      forgeUrl.searchParams.set("path", key);

      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` },
      });

      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }

      const { url } = (await forgeResp.json()) as { url: string };
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }

      let destination: URL;
      try {
        destination = new URL(url);
      } catch {
        res.status(502).send("Invalid signed URL from backend");
        return;
      }
      if (destination.protocol !== "https:" || destination.username || destination.password) {
        res.status(502).send("Invalid signed URL from backend");
        return;
      }

      res.set("Cache-Control", "public, max-age=300, immutable");
      res.redirect(307, destination.toString());
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
