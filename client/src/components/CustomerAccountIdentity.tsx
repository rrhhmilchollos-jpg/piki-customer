import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { customerIdentitySession } from "@/lib/customerIdentitySession";
import { mergeCustomerProfile, normalizeCustomerProfileAck } from "@/lib/customerProfileAck";
import { prepareProfilePhoto } from "@/lib/profilePhoto";
import { PROFILE_PHOTO_ACCEPT } from "@shared/profilePhoto";
import { toast } from "sonner";
import { IdentityPhoto } from "./IdentityPhoto";

export function CustomerIdentityView({ name, photoUrl, children }: { name?: string | null; photoUrl?: string | null; children?: React.ReactNode }) {
  return <div className="flex min-w-0 items-center gap-3" aria-label="Mi cuenta">
    <IdentityPhoto key={`${name}:${photoUrl}`} name={name || "Mi cuenta"} photoUrl={photoUrl} />
    <div className="min-w-0 flex-1">
      <p className="text-[11px] font-bold text-[#657066]">Mi cuenta · Cliente</p>
      <p className="whitespace-normal break-words text-sm font-extrabold text-[#171715] [overflow-wrap:anywhere]">{name || "Mi cuenta"}</p>
      {children}
    </div>
  </div>;
}

export function CustomerAccountIdentity() {
  const { user } = useAuth();
  const client = useQueryClient();
  const utils = trpc.useUtils();
  const session = customerIdentitySession(client, getQueryKey(trpc.auth.me, undefined, "query"));
  const input = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const update = trpc.customer.profile.update.useMutation();
  if (!user) return null;
  const busy = preparing || update.isPending;
  const savePhoto = async (file: File | null) => {
    const scope = session.scope();
    const id = user.id;
    try {
      setPreparing(true);
      const photoUrl = file ? await prepareProfilePhoto(file) : null;
      if (!session.current(scope)) return;
      // Do not preview the selected photo: only the acknowledged account may update.
      const ack = await update.mutateAsync({ photoUrl });
      const updated = normalizeCustomerProfileAck(ack, id);
      if (!session.current(scope) || !updated) return;
      utils.auth.me.setData(undefined, current => session.current(scope) ? mergeCustomerProfile(current, updated, id) : current);
      utils.customer.profile.get.setData(undefined, updated);
      toast.success(file ? "Foto propia actualizada" : "Foto eliminada");
    } catch (error) {
      if (session.current(scope)) toast.error(error instanceof Error ? error.message : "No se pudo guardar la foto.");
    } finally { setPreparing(false); }
  };
  return <CustomerIdentityView name={user.name} photoUrl={user.photoUrl}>
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded text-left text-[11px] font-semibold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 disabled:opacity-50">{busy ? "Guardando foto…" : user.photoUrl ? "Cambiar foto propia" : "Añadir foto propia"}</button>
      {user.photoUrl && <button type="button" disabled={busy} onClick={() => void savePhoto(null)} className="rounded text-[11px] underline underline-offset-2 focus-visible:outline focus-visible:outline-2">Eliminar foto propia</button>}
    </div>
    <input ref={input} type="file" accept={PROFILE_PHOTO_ACCEPT} aria-label="Seleccionar foto propia JPEG, PNG o WebP" className="sr-only" tabIndex={-1} disabled={busy} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void savePhoto(file); }} />
  </CustomerIdentityView>;
}
