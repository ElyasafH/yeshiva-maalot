// זהה ללוגיקה של public._norm_phone ב-SQL: ספרות בלבד, קידומת 972 -> 0
export function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.startsWith("972") ? `0${digits.slice(3)}` : digits;
}

export function isValidPhone(value) {
  const n = normalizePhone(value);
  return n.length >= 9 && n.length <= 11;
}
