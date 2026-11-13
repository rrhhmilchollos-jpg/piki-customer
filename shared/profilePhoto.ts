export const MAX_PROFILE_PHOTO_CHARS = 220_000;
export const PROFILE_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

export function isProfilePhotoDataUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_PROFILE_PHOTO_CHARS || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  try {
    const header = atob(value.slice(value.indexOf(",") + 1, value.indexOf(",") + 33));
    if (value.startsWith("data:image/jpeg;")) return header.startsWith("\xff\xd8\xff");
    if (value.startsWith("data:image/png;")) return header.startsWith("\x89PNG\r\n\x1a\n");
    return header.startsWith("RIFF") && header.slice(8, 12) === "WEBP";
  } catch { return false; }
}

/** Display only raster photos, never legacy avatar generators or vector data. */
export function ownRasterPhotoUrl(value: unknown): string | null {
  if (isProfilePhotoDataUrl(value)) return value;
  if (typeof value !== "string" || !value || /dicebear|\/kyc(?:\/|\b)|\.svg(?:[?#]|$)/i.test(value)) return null;
  if (value.startsWith("/") && !value.startsWith("//") && !/[\s<>]/.test(value) && /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(value)) return value;
  try {
    const url = new URL(value);
    // The public backend's photoUrl contract guarantees a raster upload;
    // storage URLs need not expose a filename or extension.
    return url.protocol === "https:" && !url.username && !url.password ? value : null;
  } catch { return null; }
}
