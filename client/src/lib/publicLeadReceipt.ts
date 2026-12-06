export type PublicLeadReceipt = { message?: string; lead: { id: string; status: string; applicationCode?: string } };

/** A 2xx status alone is not evidence that the application was recorded. */
export function parsePublicLeadReceipt(payload: unknown, ok: boolean): PublicLeadReceipt {
  const data = typeof payload === "object" && payload !== null && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
  if (!ok) {
    const message = typeof data.message === "string" ? data.message : typeof data.error === "string" ? data.error : "No se pudo enviar la solicitud.";
    throw new Error(message);
  }
  const lead = typeof data.lead === "object" && data.lead !== null && !Array.isArray(data.lead) ? data.lead as Record<string, unknown> : {};
  if (typeof lead.id !== "string" || !lead.id.trim() || typeof lead.status !== "string" || !lead.status.trim()) {
    throw new Error("No hemos podido confirmar la recepción de tu solicitud. Conserva tus datos y vuelve a comprobarlo; no se ha confirmado ningún alta.");
  }
  const applicationCode = typeof lead.applicationCode === "string" && lead.applicationCode.trim() ? lead.applicationCode.trim() : undefined;
  return { ...(typeof data.message === "string" ? { message: data.message } : {}), lead: { id: lead.id, status: lead.status, ...(applicationCode ? { applicationCode } : {}) } };
}
