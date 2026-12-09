/** « recrutement » is open on every plan. Any feature not listed here is open. */
export function hasFeature(_user: unknown, feature: string): boolean {
  if (feature === "recrutement") return true;
  return true;
}
