import { describe, expect, it } from "vitest";
import { isPublicStorageImageKey } from "./publicStorageKey";

describe("claves anónimas del proxy de storage", () => {
  it("permite solo imágenes de catálogo y claves heredadas explícitas", () => {
    expect(isPublicStorageImageKey("partners/partner_123/1729600000000-menu.webp")).toBe(true);
    expect(isPublicStorageImageKey("generated/1729600000000.png")).toBe(true);
    expect(isPublicStorageImageKey("mesago-hero_6c5f0245.jpg")).toBe(true);
  });

  it("deniega documentos de riders, formatos no visuales y traversal", () => {
    expect(isPublicStorageImageKey("riders/rider_123/documents/license.pdf")).toBe(false);
    expect(isPublicStorageImageKey("partners/partner_123/document.pdf")).toBe(false);
    expect(isPublicStorageImageKey("partners/partner_123/../../private.jpg")).toBe(false);
    expect(isPublicStorageImageKey("partners%2Fpartner_123%2Fphoto.jpg")).toBe(false);
    expect(isPublicStorageImageKey("https://attacker.example/photo.jpg")).toBe(false);
  });
});
