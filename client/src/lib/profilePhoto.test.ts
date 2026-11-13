import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareProfilePhoto, profilePhotoDimensions } from "./profilePhoto";
import { isProfilePhotoDataUrl, MAX_PROFILE_PHOTO_CHARS, ownRasterPhotoUrl, PROFILE_PHOTO_ACCEPT } from "@shared/profilePhoto";
const jpeg = "data:image/jpeg;base64,/9j/AA==";
afterEach(() => vi.unstubAllGlobals());
describe("own photo preparation", () => {
  it.each([[1024, 512, 256, 128], [300, 900, 85, 256], [64, 64, 64, 64]])("fits %sx%s without upscaling", (w, h, x, y) => {
    expect(profilePhotoDimensions(w, h)).toEqual({ width: x, height: y });
  });
  it("rejects invalid dimensions", () => expect(() => profilePhotoDimensions(0, 40)).toThrow());
  it("only allows raster data URLs bounded at 220000 characters", () => {
    expect(isProfilePhotoDataUrl(jpeg)).toBe(true);
    expect(isProfilePhotoDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isProfilePhotoDataUrl("data:image/jpeg;base64,PHN2Zz4=")).toBe(false);
    expect(isProfilePhotoDataUrl("data:image/jpeg;base64," + "A".repeat(MAX_PROFILE_PHOTO_CHARS))).toBe(false);
    expect(PROFILE_PHOTO_ACCEPT).toBe("image/jpeg,image/png,image/webp");
  });
  it("keeps absent, generated and vector avatars out while allowing canonical storage photos", () => {
    for (const value of [null, "", "https://api.dicebear.com/9.x/initials/svg", "https://photos.example/fake.svg", "data:image/svg+xml;base64,PHN2Zz4=", "javascript:alert(1)"]) expect(ownRasterPhotoUrl(value)).toBeNull();
    expect(ownRasterPhotoUrl("https://photos.example/uploads/opaque-id")).toBe("https://photos.example/uploads/opaque-id");
  });
  it("uses canvas <=256px and JPEG .8, then revokes its temporary URL", async () => {
    const drawImage = vi.fn(); const toDataURL = vi.fn(() => jpeg); const revoke = vi.fn();
    const canvas = { width: 0, height: 0, getContext: () => ({ fillStyle: "", fillRect: vi.fn(), drawImage }), toDataURL };
    vi.stubGlobal("document", { createElement: vi.fn(() => canvas) });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:chosen-own-photo", revokeObjectURL: revoke });
    vi.stubGlobal("Image", class { naturalWidth = 2048; naturalHeight = 1024; onload?: () => void; set src(_: string) { this.onload?.(); } });
    expect(await prepareProfilePhoto(new File(["raster"], "own.png", { type: "image/png" }))).toBe(jpeg);
    expect(canvas.width).toBe(256); expect(canvas.height).toBe(128); expect(toDataURL).toHaveBeenCalledWith("image/jpeg", 0.8); expect(drawImage).toHaveBeenCalled(); expect(revoke).toHaveBeenCalledWith("blob:chosen-own-photo");
  });
  it("rejects SVG input before reading or requesting any camera", async () => {
    await expect(prepareProfilePhoto(new File(["<svg/>"], "avatar.svg", { type: "image/svg+xml" }))).rejects.toThrow("JPEG, PNG o WebP");
  });
});
