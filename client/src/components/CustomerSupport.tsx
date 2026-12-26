import { useState, type FormEvent } from "react";
import { Loader2, MessageSquare, Phone, Send } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { customerPollingInterval } from "@/lib/polling";

type SupportCategory = "order" | "account" | "technical" | "billing" | "finance" | "other";
type SupportPriority = "low" | "normal" | "high";

const statusLabels: Record<string, string> = {
  open: "Abierto",
  in_progress: "En curso",
  waiting: "Esperando respuesta",
  resolved: "Resuelto",
  closed: "Cerrado",
};

const categoryLabels: Record<SupportCategory, string> = {
  order: "Pedido",
  account: "Cuenta",
  technical: "Problema técnico",
  billing: "Cobros y facturación",
  finance: "Finanzas",
  other: "Otro",
};

export default function CustomerSupport() {
  const utils = trpc.useUtils();
  const { data: tickets = [], isLoading, isError, refetch } = trpc.customer.support.list.useQuery(undefined, { refetchInterval: customerPollingInterval(30_000), refetchIntervalInBackground: false, retry: false });
  const createTicket = trpc.customer.support.create.useMutation({
    onSuccess: () => {
      setSubject("");
      setDescription("");
      setOrderRef("");
      setCategory("order");
      setPriority("normal");
      toast.success("Solicitud enviada", { description: "El equipo de soporte revisará tu incidencia." });
      void utils.customer.support.list.invalidate();
    },
    onError: () => toast.error("No se pudo confirmar el envío", { description: "Conservamos tu mensaje. Revisa Mis solicitudes antes de enviarlo otra vez; si necesitas ayuda urgente, llama al 634 038 662." }),
  });
  const [category, setCategory] = useState<SupportCategory>("order");
  const [priority, setPriority] = useState<SupportPriority>("normal");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [orderRef, setOrderRef] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createTicket.isPending) return;
    if (subject.trim().length < 3 || description.trim().length < 3) { toast.error("Completa el asunto y la descripción", { description: "Escribe al menos tres caracteres en cada campo, sin contar espacios." }); return; }
    createTicket.mutate({ category, priority, subject: subject.trim(), description: description.trim(), orderRef: orderRef.trim() || undefined });
  }

  return <div className="mt-7 space-y-7">
    {isError && <div role="alert" className="rounded-2xl border border-[#6b2d1d] bg-[#2b1710] p-4 text-sm text-[#ffb59d]"><p>No se pudieron cargar tus solicitudes. No significa que no hayas enviado ninguna; comprueba la conexión antes de repetirla.</p><button type="button" className="mt-2 font-bold underline" onClick={() => void refetch()}>Reintentar solicitudes</button></div>}
    <section className="rounded-2xl border border-[#23262e] bg-[#12141a] p-5">
      <div className="flex items-start gap-3"><MessageSquare className="mt-0.5 h-5 w-5 text-[#dc5c35]" /><div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#a7adb8]">Atención PIKI</p><h3 className="font-display text-2xl font-semibold text-white">¿En qué podemos ayudarte?</h3><p className="mt-1 text-sm leading-relaxed text-[#a7adb8]">Cuéntanos qué ha ocurrido y nuestro equipo te responderá desde el centro de soporte.</p><a href="tel:+34634038662" className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-xs font-extrabold text-white transition hover:border-[#FFD72E]"><Phone className="h-3.5 w-3.5 text-[#dc5c35]" /> Soporte PIKI · 634 038 662</a></div></div>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-sm font-bold text-[#c8cdd6]">Tipo de incidencia</span><select value={category} onChange={(event) => setCategory(event.target.value as SupportCategory)} className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]">{Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-sm font-bold text-[#c8cdd6]">Prioridad</span><select value={priority} onChange={(event) => setPriority(event.target.value as SupportPriority)} className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]"><option value="low">Baja</option><option value="normal">Normal</option><option value="high">Alta</option></select></label></div>
        <label className="block"><span className="mb-1.5 block text-sm font-bold text-[#c8cdd6]">Asunto</span><input required minLength={3} maxLength={180} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Ej. No puedo localizar mi pedido" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label>
        <label className="block"><span className="mb-1.5 block text-sm font-bold text-[#c8cdd6]">Código de pedido (opcional)</span><input value={orderRef} onChange={(event) => setOrderRef(event.target.value)} placeholder="PIKI-… o código del pedido" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label>
        <label className="block"><span className="mb-1.5 block text-sm font-bold text-[#c8cdd6]">Describe lo ocurrido</span><textarea required minLength={3} maxLength={4000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Incluye los detalles que nos ayuden a resolverlo…" className="w-full resize-y rounded-xl border border-[#2c2f36] bg-[#171a20] px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#FFD72E]" /></label>
        <button type="submit" disabled={createTicket.isPending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5a623] py-3.5 text-sm font-extrabold text-[#171a20] disabled:opacity-60">{createTicket.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{createTicket.isPending ? "Enviando…" : "Enviar a soporte"}</button>
      </form>
    </section>
    <section><div className="mb-3 flex items-center gap-2"><MessageSquare className="h-5 w-5 text-[#f5a623]" /><h3 className="font-display text-2xl font-semibold text-white">Mis solicitudes</h3></div>{isError ? <p className="text-sm text-[#ff7a59]">Tus solicitudes no están disponibles ahora. Usa el botón de reintento o llama a PIKI.</p> : isLoading ? <div className="rounded-2xl border border-dashed border-[#2c2f36] p-5 text-sm text-[#a7adb8]">Cargando solicitudes…</div> : tickets.length ? <div className="space-y-3">{tickets.map((ticket) => <article key={ticket._id} className="rounded-2xl border border-[#23262e] bg-[#12141a] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#a7adb8]">{ticket.ticketNumber} · {categoryLabels[ticket.category as SupportCategory] || ticket.category}</p><h4 className="mt-1 text-sm font-extrabold text-white">{ticket.subject}</h4></div><span className="rounded-full bg-[#2a2110] px-3 py-1 text-xs font-bold text-[#ffd72e]">{statusLabels[ticket.status] || ticket.status}</span></div><p className="mt-3 text-sm leading-relaxed text-[#a7adb8]">{ticket.description}</p>{ticket.messages?.length ? <div className="mt-3 space-y-2 border-t border-[#23262e] pt-3">{ticket.messages.map((message, index) => <div key={`${message.createdAt}-${index}`} className="rounded-xl bg-[#171a20] p-3"><p className="text-xs font-bold text-white">{message.senderName || "Soporte PIKI"}</p><p className="mt-1 text-sm text-[#a7adb8]">{message.body}</p></div>)}</div> : null}</article>)}</div> : <div className="rounded-2xl border border-dashed border-[#2c2f36] p-5 text-sm text-[#a7adb8]">Todavía no has enviado ninguna solicitud.</div>}</section>
  </div>;
}
