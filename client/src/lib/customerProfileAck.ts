type AccountId = number | string;
type ProfileIdentity = { id: AccountId };
const validId = (id: unknown): id is AccountId => typeof id === "number" ? Number.isFinite(id) : typeof id === "string" && Boolean(id.trim());

/** Central API returns { saved, profile }; the local compatibility router returns profile. */
export function normalizeCustomerProfileAck<T extends ProfileIdentity>(ack: T | { saved?: boolean; profile?: T | null } | null | undefined, verifiedId: AccountId | null | undefined): T | null {
  const profile = (ack as { profile?: T | null } | null)?.profile ?? ack;
  if (!profile || typeof profile !== "object" || !("id" in profile) || !validId(profile.id) || !validId(verifiedId) || String(profile.id) !== String(verifiedId)) return null;
  return profile as T;
}

/** A profile ACK must not replace auth.me or resurrect a different/cleared account. */
export function mergeCustomerProfile<T extends ProfileIdentity>(current: T | null | undefined, profile: Partial<T> & ProfileIdentity, verifiedId: AccountId | null | undefined): T | null | undefined {
  if (!current || !normalizeCustomerProfileAck(current, verifiedId) || !normalizeCustomerProfileAck(profile, verifiedId)) return current;
  const definedFields = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined));
  return { ...current, ...definedFields, id: current.id };
}
