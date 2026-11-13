import { useState } from "react";
import { UserRound } from "lucide-react";
import { ownRasterPhotoUrl } from "@shared/profilePhoto";

export function IdentityPhoto({ name, photoUrl, className = "h-12 w-12" }: { name: string; photoUrl?: string | null; className?: string }) {
  const url = ownRasterPhotoUrl(photoUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return <span className={`flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-full bg-[#edf0eb] text-[#657066] ${className}`}>
    {url && failedUrl !== url ? <img src={url} alt={`Foto de ${name}`} className="h-full w-full object-cover" onError={() => setFailedUrl(url)} /> : <><UserRound aria-hidden="true" className="h-5 w-5" /><span className="text-[9px] leading-tight">Sin foto</span></>}
  </span>;
}
