/** Render authorises chat only while the assigned rider carries the order. */
export function customerChatAvailable(status?: string): boolean {
  return status === "picked_up" || status === "on_the_way";
}

/** El pedido terminó: el chat se cierra y se oculta; el siguiente pedido abre uno nuevo (el chat es por pedido). */
export function customerChatFinished(status?: string): boolean {
  return status === "delivered" || status === "cancelled" || status === "completed" || status === "failed" || status === "rejected";
}
