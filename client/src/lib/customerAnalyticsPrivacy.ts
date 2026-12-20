/** Documentary links carry a bearer token; none of their query/hash is analytics data. */
export function anonymizeAnalyticsUrl(value: string): string {
  return value.replace(
    /^((?:https?:)?\/\/[^/?#]+)?\/repartidores\/documentacion(?:[/?#].*)?$/i,
    "$1/repartidores/documentacion/:token",
  );
}
