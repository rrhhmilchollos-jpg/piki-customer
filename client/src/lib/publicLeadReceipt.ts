export type PublicLeadReceipt = { message?: string; lead: { id: string; status: string; applicationCode?: string } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A 2xx status alone is not evidence that the application was recorded. */
export function parsePublicLeadReceipt(payload: unknown, ok: boolean): PublicLeadReceipt {
  const data = isRecord(payload) ? payload : {};
  if (!ok) {
    const message = typeof data.message === "string" ? data.message : typeof data.error === "string" ? data.error : "No se pudo enviar la solicitud.";
    throw new Error(message);
  }
  // Onboarding (including the legacy handler) returns application; partner and
  // older lead endpoints return lead. Never hide a malformed application by
  // falling back to another envelope or manufacture an identity from message.
  const onboarding = Object.hasOwn(data, "application");
  const record = onboarding ? data.application : data.lead;
  const receipt = isRecord(record) ? record : {};
  const applicationCode = typeof receipt.applicationCode === "string" && /^PIKI-R-[A-F0-9]{24}$/.test(receipt.applicationCode) ? receipt.applicationCode : undefined;
  if (typeof receipt.id !== "string" || !receipt.id.trim() || typeof receipt.status !== "string" || !receipt.status.trim() || (onboarding && !applicationCode) || (receipt.applicationCode !== undefined && !applicationCode)) {
    throw new Error("No hemos podido confirmar la recepción de tu solicitud. Conserva tus datos y vuelve a comprobarlo; no se ha confirmado ningún alta.");
  }
  return { ...(typeof data.message === "string" ? { message: data.message } : {}), lead: { id: receipt.id, status: receipt.status, ...(applicationCode ? { applicationCode } : {}) } };
}
