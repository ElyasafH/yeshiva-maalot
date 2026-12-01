export const STAIRWELL_ID = "stairwell";
export const STAIRWELL_SPACE = "חדר מדרגות";

// חללים שנוספים אוטומטית לדירה חדשה
export const DEFAULT_APARTMENT_SPACES = [
  "חדר של 2",
  "חדר של 3",
  "חדר של 4",
  "מקלחת ושירותים (ליד חדר של 4)",
  "מקלחת ושירותים (ליד חדרים 2 ו-3)",
];

export const STATUS_LABELS = {
  open: "ממתין לטיפול",
  in_progress: "בטיפול",
  resolved: "טופל / נסגר",
};

export const URGENCY_LABELS = { high: "גבוהה", medium: "בינונית", low: "נמוכה" };

export const MIN_PIN_LENGTH = 6;
export const POLL_INTERVAL_MS = 45_000;
