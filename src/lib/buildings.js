import { STAIRWELL_ID, STAIRWELL_SPACE, DEFAULT_APARTMENT_SPACES } from "./constants.js";

const collator = new Intl.Collator("he", { numeric: true });
export const compareNames = (a, b) => collator.compare(a, b);

/* ---------- נרמול: כל מה שמגיע מהשרת עובר כאן לפני שהוא נכנס ל-state ---------- */

function cleanSpaces(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const s = String(raw ?? "").trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function normalizeApartment(a) {
  const id = String(a.id);
  return { ...a, id, name: String(a.name || id).trim(), active: a.active !== false, spaces: cleanSpaces(a.spaces) };
}

export function normalizeBuilding(raw) {
  const id = String(raw.id);
  const base = { ...raw, id, name: String(raw.name || id).trim(), active: raw.active !== false };
  if (raw.type === "main_building") {
    return { ...base, type: "main_building", spaces: cleanSpaces(raw.spaces) };
  }
  return {
    ...base,
    type: "dorm_entrance",
    hasStairwell: raw.hasStairwell !== false,
    apartments: (Array.isArray(raw.apartments) ? raw.apartments : [])
      .map(normalizeApartment)
      .sort((a, b) => compareNames(a.name, b.name)),
  };
}

export function normalizeBuildings(list) {
  return (list || [])
    .filter((b) => b && b.id && (b.type === "main_building" || b.type === "dorm_entrance"))
    .map(normalizeBuilding)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "main_building" ? -1 : 1;
      return compareNames(a.name, b.name);
    });
}

export const cloneBuildings = (list) => JSON.parse(JSON.stringify(list));
export const isSameBuildings = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- יצירת מזהים: לא מסתמכים על ספירת כניסות (שנשברת אחרי הסתרה/עריכה) ---------- */

function maxTrailingNumber(strings) {
  let max = 0;
  for (const s of strings) {
    const m = String(s).match(/(\d+)\s*$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max;
}

export function nextApartmentNumber(buildings) {
  const ids = [];
  const names = [];
  for (const b of buildings) {
    for (const a of b.apartments || []) {
      ids.push(a.id);
      names.push(a.name);
    }
  }
  return Math.max(maxTrailingNumber(ids), maxTrailingNumber(names)) + 1;
}

export function createApartment(number) {
  return { id: `apt-${number}`, name: `דירה ${number}`, active: true, spaces: [...DEFAULT_APARTMENT_SPACES] };
}

export function createEntrance(name, buildings, apartmentCount = 6) {
  const ids = new Set(buildings.map((b) => b.id));
  let n = maxTrailingNumber(buildings.filter((b) => b.type === "dorm_entrance").map((b) => b.id)) + 1;
  while (ids.has(`entrance-${n}`)) n += 1;
  const first = nextApartmentNumber(buildings);
  return {
    id: `entrance-${n}`,
    name: name.trim(),
    type: "dorm_entrance",
    active: true,
    hasStairwell: true,
    apartments: Array.from({ length: apartmentCount }, (_, i) => createApartment(first + i)),
  };
}

/* ---------- בדיקת טיוטה לפני שמירה ---------- */

export function validateBuildings(list) {
  const errors = [];
  const names = new Set();
  for (const b of list) {
    const key = b.name.trim();
    if (!key) errors.push("יש מתחם ללא שם.");
    else if (names.has(key)) errors.push(`השם "${key}" מופיע יותר מפעם אחת בין המתחמים.`);
    names.add(key);

    if (b.type === "dorm_entrance") {
      const aptNames = new Set();
      for (const a of b.apartments || []) {
        const an = a.name.trim();
        if (!an) errors.push(`ב"${b.name}" יש דירה ללא שם.`);
        else if (aptNames.has(an)) errors.push(`ב"${b.name}" השם "${an}" מופיע יותר מפעם אחת.`);
        aptNames.add(an);
        if ((a.spaces || []).length === 0) errors.push(`ל"${an || a.id}" ב"${b.name}" אין אף חלל, אי אפשר יהיה לדווח עליה.`);
      }
    }
  }
  return errors;
}

/* ---------- מיקום: חללים, ברירות מחדל ותיאור ---------- */

export function spacesFor(building, apartmentId) {
  if (!building) return [];
  if (building.type === "main_building") return building.spaces || [];
  if (apartmentId === STAIRWELL_ID) return building.hasStairwell !== false ? [STAIRWELL_SPACE] : [];
  return building.apartments?.find((a) => a.id === apartmentId)?.spaces || [];
}

export function defaultLocation(building) {
  if (!building) return { buildingId: "", apartmentId: "", space: "" };
  if (building.type === "main_building") {
    return { buildingId: building.id, apartmentId: "", space: building.spaces?.[0] || "" };
  }
  const apt = building.apartments?.find((a) => a.active);
  if (apt) return { buildingId: building.id, apartmentId: apt.id, space: apt.spaces?.[0] || "" };
  if (building.hasStairwell !== false) {
    return { buildingId: building.id, apartmentId: STAIRWELL_ID, space: STAIRWELL_SPACE };
  }
  return { buildingId: building.id, apartmentId: "", space: "" };
}

export function isValidLocation(buildings, loc) {
  const b = buildings.find((x) => x.id === loc.buildingId && x.active);
  if (!b) return false;
  if (b.type === "dorm_entrance") {
    if (loc.apartmentId === STAIRWELL_ID) {
      if (b.hasStairwell === false) return false;
    } else if (!b.apartments?.some((a) => a.id === loc.apartmentId && a.active)) {
      return false;
    }
  }
  return spacesFor(b, loc.apartmentId).includes(loc.space);
}

export function describeLocation(building, apartmentId, space) {
  if (!building) return "";
  if (building.type === "main_building") return `${building.name} — ${space}`;
  const aptName =
    apartmentId === STAIRWELL_ID ? STAIRWELL_SPACE : building.apartments?.find((a) => a.id === apartmentId)?.name || "";
  return [building.name, aptName, space].filter(Boolean).join(" — ");
}

/* ---------- קישורי QR ---------- */

export function parseDeepLink(search) {
  const p = new URLSearchParams(search);
  const buildingId = p.get("building");
  if (!buildingId) return null;
  return { buildingId, apartmentId: p.get("apt") || "", space: p.get("space") || "" };
}

// status: "none" (אין קישור) | "ok" | "stale" (הקישור מצביע על מיקום שכבר לא קיים/פעיל)
export function resolveDeepLink(buildings, link) {
  if (!link) return { status: "none", location: null };
  const b = buildings.find((x) => x.id === link.buildingId && x.active);
  if (!b) return { status: "stale", location: null };

  if (b.type === "main_building") {
    const space = b.spaces.includes(link.space) ? link.space : b.spaces[0] || "";
    return { status: "ok", location: { buildingId: b.id, apartmentId: "", space } };
  }

  let apartmentId = link.apartmentId;
  if (!apartmentId) return { status: "ok", location: defaultLocation(b) };
  if (apartmentId === STAIRWELL_ID) {
    if (b.hasStairwell === false) return { status: "stale", location: null };
    return { status: "ok", location: { buildingId: b.id, apartmentId, space: STAIRWELL_SPACE } };
  }
  const apt = b.apartments.find((a) => a.id === apartmentId && a.active);
  if (!apt) return { status: "stale", location: null };
  const space = apt.spaces.includes(link.space) ? link.space : apt.spaces[0] || "";
  return { status: "ok", location: { buildingId: b.id, apartmentId, space } };
}

export function buildQrUrl(baseUrl, { buildingId, apartmentId, space }) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    return "";
  }
  url.hash = "";
  url.search = "";
  if (buildingId) url.searchParams.set("building", buildingId);
  if (apartmentId) url.searchParams.set("apt", apartmentId);
  if (space) url.searchParams.set("space", space);
  return url.toString();
}

export function defaultPublicUrl(slug) {
  const fromEnv = (import.meta.env?.VITE_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const origin = fromEnv || (typeof window !== "undefined" && /^https?:/.test(window.location.origin) ? window.location.origin : "");
  return origin ? `${origin}/y/${slug}` : "";
}

// כתובת שאסור להדפיס עליה QR: לא תעבוד מחוץ למחשב הנוכחי
export function isUnsafePrintUrl(url) {
  try {
    const { hostname } = new URL(url);
    return (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
    );
  } catch {
    return true;
  }
}
