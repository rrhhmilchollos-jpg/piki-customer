/** Render authorises chat only while the assigned rider carries the order. */
export function customerChatAvailable(status?: string): boolean {
  return status === "picked_up" || status === "on_the_way";
}
