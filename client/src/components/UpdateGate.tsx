/** Compatibility export. PikiReleaseGate in main.tsx exclusively owns update UI,
 * embedded build identity, sensitive-activity checks and confirmed SW activation.
 * Never clear caches or reload from a second coordinator (including native).
 */
export default function UpdateGate() {
  return null;
}
