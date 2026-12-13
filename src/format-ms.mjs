/** Table and card latency. Totals at or above 100 ms are grouped integers. Sub-100 ms keep one decimal.
 * @param {number} value
 */
export function formatMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "not recorded";
  if (Math.abs(value) >= 100) {
    return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(value))} ms`;
  }
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value)} ms`;
}
