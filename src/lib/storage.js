// localStorage "בטוח": במצב גלישה פרטית / חסימת אחסון אסור שהאפליקציה תקרוס
export const storage = {
  get(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* אין אחסון זמין — ממשיכים בלעדיו */
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

// כל המפתחות לפי ישיבה: מכשיר משותף לא מערבב סשנים ופניות בין ישיבות
export const KEYS = {
  staffToken: (slug) => `bedek.${slug}.staff.token`,
  myTicketIds: (slug) => `bedek.${slug}.myTicketIds`,
  publicUrl: (slug) => `bedek.${slug}.qr.publicUrl`,
  reporter: "bedek.reporter", // { name, phone } — משותף, כדי לא להקליד שוב
  platformToken: "bedek.platform.token",
};
