export type CustomerOrderSelection = { groupId: string; optionIds: string[] };
export type CustomerOrderLine = { id: string; quantity: number; selections?: CustomerOrderSelection[] };

/** Parse only the public-safe product references needed to reconstruct a customer receipt. */
export function parseCustomerOrderLines(value: string): CustomerOrderLine[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((line): CustomerOrderLine[] => {
      if (!line || typeof line !== "object") return [];
      const row = line as Record<string, unknown>;
      if (typeof row.id !== "string" || !row.id.trim() || typeof row.quantity !== "number" || !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 20) return [];
      const selections = Array.isArray(row.selections) ? row.selections.flatMap((selection): CustomerOrderSelection[] => {
        if (!selection || typeof selection !== "object") return [];
        const value = selection as Record<string, unknown>;
        if (typeof value.groupId !== "string" || !Array.isArray(value.optionIds) || !value.optionIds.every((id) => typeof id === "string")) return [];
        return [{ groupId: value.groupId, optionIds: value.optionIds }];
      }) : undefined;
      return [{ id: row.id, quantity: row.quantity, ...(selections?.length ? { selections } : {}) }];
    });
  } catch {
    return [];
  }
}
