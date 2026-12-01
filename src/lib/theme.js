// ערכת צבעים לכל ישיבה: מקבלים צבע ראשי וצבע הדגשה, ומייצרים גוונים.
// הצבע הראשי תמיד מוכהה עד שטקסט לבן עליו קריא (ניגודיות 7:1), כדי שבחירה לא מוצלחת לא תשבור את הממשק.
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

export const DEFAULT_PRIMARY = "#1b2d52";
export const DEFAULT_ACCENT = "#d98a0b";

export const isHex = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const lin = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function ensureDark(rgb, min = 7) {
  let c = rgb;
  for (let i = 0; i < 40 && contrast(c, WHITE) < min; i++) c = mix(c, BLACK, 0.05);
  return c;
}

export function brandScale(hex) {
  const base = ensureDark(hexToRgb(isHex(hex) ? hex : DEFAULT_PRIMARY));
  const mid = mix(base, WHITE, 0.2); // גוון הביניים: ממנו נגזרים הרקעים הבהירים, כדי שישמרו את גוון המותג
  return {
    50: mix(mid, WHITE, 0.955),
    100: mix(mid, WHITE, 0.91),
    200: mix(mid, WHITE, 0.82),
    300: mix(mid, WHITE, 0.68),
    400: mix(mid, WHITE, 0.5),
    500: mix(mid, WHITE, 0.3),
    600: mix(mid, WHITE, 0.12),
    700: mid,
    800: mix(base, WHITE, 0.08),
    900: base,
    950: mix(base, BLACK, 0.4),
  };
}

export function goldScale(hex) {
  const a = hexToRgb(isHex(hex) ? hex : DEFAULT_ACCENT);
  return {
    100: mix(a, WHITE, 0.8),
    300: mix(a, WHITE, 0.35),
    400: a,
    500: mix(a, BLACK, 0.12),
    600: mix(a, BLACK, 0.32),
  };
}

export function themeVars(primary, accent) {
  const vars = {};
  for (const [k, v] of Object.entries(brandScale(primary))) vars[`--brand-${k}`] = v.join(" ");
  for (const [k, v] of Object.entries(goldScale(accent))) vars[`--gold-${k}`] = v.join(" ");
  return vars;
}

export function applyTheme(primary, accent) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(primary, accent))) root.style.setProperty(k, v);
}

export function resetTheme() {
  applyTheme(DEFAULT_PRIMARY, DEFAULT_ACCENT);
}
