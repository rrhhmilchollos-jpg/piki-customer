import { z } from "zod";

// Same normalization and constraints as the central customerOrderEmail contract.
const schema = z.string().trim().max(254).email();
export function checkoutEmail(value: string): string | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data.toLowerCase() : null;
}
