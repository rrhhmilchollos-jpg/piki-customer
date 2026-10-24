const PARTNER_IMAGE_KEY = /^partners\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/i;
const GENERATED_IMAGE_KEY = /^generated\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)$/i;
const LEGACY_CATALOG_IMAGE_KEY = /^mesago-[A-Za-z0-9_-]+_[a-f0-9]+\.(?:jpe?g|png|webp)$/i;

/** Only public catalog imagery is served anonymously; rider documents are never public. */
export function isPublicStorageImageKey(key: string): boolean {
  if (!key || key.length > 512 || key.includes("\\") || key.includes("%") || key.includes("..")) return false;
  return PARTNER_IMAGE_KEY.test(key) || GENERATED_IMAGE_KEY.test(key) || LEGACY_CATALOG_IMAGE_KEY.test(key);
}
