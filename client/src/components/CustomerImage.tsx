import { useState, type ImgHTMLAttributes } from "react";
import { ImageOff } from "lucide-react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "onError" | "alt"> & { alt: string };

/** Failure is scoped to the source; a newer catalogue photo gets another chance. */
export function CustomerImage({ src, alt, className, ...props }: Props) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  if (!src || failedSource === src) return <span role="img" aria-label={`${alt}. Imagen no disponible`} className={`inline-flex items-center justify-center bg-[#f1ebe2] text-[#68746a] ${className ?? ""}`}><ImageOff aria-hidden="true" className="h-6 w-6" /></span>;
  return <img {...props} src={src} alt={alt} className={className} onError={() => setFailedSource(src)} />;
}
