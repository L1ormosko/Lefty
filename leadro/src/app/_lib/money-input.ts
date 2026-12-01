/**
 * Money typed by a person ("25", "25.5", "1,250.00") as the minor-unit string the money schemas expect (`"2550"`). Text
 * handling only: the services validate the amount (positive, range, currency). Returns null for text that is not an amount.
 * The fraction digits come from the currency (2 for USD, 0 for JPY), read from Intl.
 */
export function majorToMinor(text: string | undefined, currency: string): string | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/[\s,]/g, "");
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;
  let digits = 2;
  try {
    digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return null;
  }
  const fraction = match[3] ?? "";
  if (fraction.length > digits) return null;
  const minor = `${match[2]}${fraction.padEnd(digits, "0")}`.replace(/^0+(?=\d)/, "");
  return `${match[1] && minor !== "0" ? "-" : ""}${minor}`;
}
