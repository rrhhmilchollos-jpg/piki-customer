import { isProfilePhotoDataUrl, PROFILE_PHOTO_ACCEPT } from "@shared/profilePhoto";

export function profilePhotoDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("La imagen no es válida.");
  const scale = Math.min(1, 256 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function prepareProfilePhoto(file: File): Promise<string> {
  if (!PROFILE_PHOTO_ACCEPT.split(",").includes(file.type)) throw new Error("Elige una foto JPEG, PNG o WebP.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("No se pudo leer la foto."));
      image.src = url;
    });
    const size = profilePhotoDimensions(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la foto.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    const photoUrl = canvas.toDataURL("image/jpeg", 0.8);
    if (!isProfilePhotoDataUrl(photoUrl)) throw new Error("La foto supera el tamaño permitido (220000 caracteres).");
    return photoUrl;
  } finally { URL.revokeObjectURL(url); }
}
