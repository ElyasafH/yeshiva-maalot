import { Wrench, Droplets, Building2, HelpCircle, Utensils } from "lucide-react";

// ה-id-ים חייבים להישאר זהים לרשימה ב-supabase/migrations/001_secure_backend.sql (submit_ticket)
export const CATEGORIES = [
  {
    id: "electricity",
    label: "חשמל ותאורה",
    icon: Wrench,
    subIssues: ["תאורה / נורה", "שקע / מפסק", "מזגן", "לוח חשמל / קצר", "אחר בחשמל"],
  },
  {
    id: "plumbing",
    label: "אינסטלציה",
    icon: Droplets,
    subIssues: ["נזילה / רטיבות", "סתימה", "ברז / ראש מקלחת", "ניאגרה / שירותים", "מים חמים"],
  },
  {
    id: "building",
    label: "מבנה",
    icon: Building2,
    subIssues: ["דלת / מנעול / ידית", "חלון / תריס", "טיח / צבע / קיר", "רצפה / אריח", "ריהוט / מיטה / ארון"],
  },
  {
    id: "food_cleaning",
    label: "מזון וניקיון חדר אוכל",
    icon: Utensils,
    subIssues: ["ניקיון שולחנות / רצפה", "ציוד מטבח / חדר אוכל", "פחי אשפה", "אחר בחדר אוכל"],
  },
  {
    id: "other",
    label: "אחר...",
    icon: HelpCircle,
    subIssues: ["מפגע בטיחות", "מטרד", "בקשה כללית", "אחר"],
  },
];
