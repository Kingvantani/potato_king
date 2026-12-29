const DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Convert any latin digits inside a value to Persian digits. */
export function fa(value: number | string): string {
  return String(value).replace(/\d/g, (d) => DIGITS[Number(d)]);
}
