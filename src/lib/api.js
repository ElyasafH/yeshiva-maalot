import { supabase } from "./supabase";

const REQUEST_TIMEOUT_MS = 20_000;

// קודי השגיאה נזרקים מהפונקציות ב-SQL (raise exception '<code>')
const MESSAGES = {
  config: "חסרים פרטי חיבור ל-Supabase (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).",
  network: "אין תקשורת עם השרת. בדוק חיבור לאינטרנט ונסה שוב.",
  timeout: "השרת לא הגיב בזמן. נסה שוב.",
  unauthorized: "ההתחברות פגה. יש להיכנס מחדש.",
  forbidden: "אין לך הרשאה לפעולה הזו.",
  invalid_pin: "קוד כניסה שגוי או משתמש לא פעיל.",
  too_many_attempts: "יותר מדי ניסיונות כושלים. נסה שוב בעוד כמה דקות.",
  invalid_category: "יש לבחור תחום תקלה.",
  invalid_urgency: "רמת דחיפות לא תקינה.",
  invalid_description: "התיאור חייב להכיל בין 3 ל-1000 תווים.",
  invalid_name: "השם חייב להכיל בין 2 ל-60 תווים.",
  invalid_phone: "מספר הטלפון אינו תקין.",
  invalid_location: "המיקום שנבחר אינו קיים או אינו פעיל יותר. רענן את הדף ובחר מיקום מחדש.",
  rate_limited: "נשלחו יותר מדי בקשות בזמן קצר. נסה שוב מאוחר יותר.",
  invalid_email: "כתובת האימייל אינה תקינה.",
  not_found: "הפריט לא נמצא (ייתכן שנמחק).",
  invalid_status: "סטטוס לא תקין.",
  invalid_reply: "התגובה ארוכה מדי (עד 1000 תווים).",
  invalid_buildings: "נתוני המתחמים אינם תקינים (שם או מזהה חסרים).",
  duplicate_id: "נמצאו מזהים כפולים בין הדירות או המתחמים.",
  invalid_role: "הרשאה לא תקינה.",
  invalid_pin_format: "קוד ה-PIN חייב להכיל 6 עד 12 ספרות.",
  pin_in_use: "קוד ה-PIN כבר בשימוש אצל משתמש אחר. בחר קוד אחר.",
  cannot_demote_self: "אי אפשר להסיר מעצמך הרשאת מנהל או להשבית את עצמך.",
  last_admin: "חייב להישאר לפחות מנהל פעיל אחד.",
  yeshiva_not_found: "הישיבה לא נמצאה או שאינה פעילה כרגע.",
  invalid_login: "אימייל או סיסמה שגויים.",
  invalid_slug: "כתובת הישיבה חייבת להיות 2 עד 30 תווים באנגלית קטנה, ספרות ומקף, ולא מילה שמורה.",
  invalid_logo: "הלוגו אינו תקין או גדול מדי. אפשר PNG, JPG או WEBP עד 150KB אחרי הקטנה.",
  invalid_color: "צבע לא תקין.",
  invalid_task: "פרטי המשימה אינם תקינים (שם, תדירות או תאריכים).",
  too_many_tasks: "הגעת למספר המשימות המרבי (200).",
  photos_disabled: "צירוף תמונות אינו פעיל בישיבה זו.",
  invalid_photo: "התמונה אינה תקינה או גדולה מדי.",
  feedback_not_allowed: "אפשר לתת משוב רק אחרי שהפנייה נסגרה.",
  feedback_exists: "כבר נשלח משוב על הפנייה הזו.",
  invalid_rating: "יש לבחור דירוג בין 1 ל-5.",
  invalid_code: "קוד האימות שגוי או שפג תוקפו.",
  totp_already: "אימות דו-שלבי כבר מופעל.",
};

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function toApiError(err) {
  if (err instanceof ApiError) return err;
  if (err?.name === "AbortError") return new ApiError("timeout", MESSAGES.timeout);
  const raw = String(err?.message || "");
  for (const code of Object.keys(MESSAGES)) {
    // התאמה למילה שלמה בלבד: invalid_pin לא יתפוס את invalid_pin_format
    if (new RegExp(`(^|[^a-z_])${code}($|[^a-z_])`).test(raw)) return new ApiError(code, MESSAGES[code]);
  }
  if (err instanceof TypeError || /fetch|network|failed to load/i.test(raw)) {
    return new ApiError("network", MESSAGES.network);
  }
  return new ApiError("unknown", `שגיאה לא צפויה${raw ? `: ${raw}` : ""}`);
}

async function call(buildQuery) {
  if (!supabase) throw new ApiError("config", MESSAGES.config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const { data, error } = await buildQuery().abortSignal(controller.signal);
    if (error) throw error;
    return data;
  } catch (err) {
    throw toApiError(err);
  } finally {
    clearTimeout(timer);
  }
}

const rpc = (name, args) => call(() => supabase.rpc(name, args));

const toList = (value) => (Array.isArray(value) ? value : []);

export const api = {
  // ציבורי (לפי ישיבה)
  getYeshiva: (slug) => rpc("get_yeshiva", { p_slug: slug }),
  loadBuildings: async (slug) => toList(await rpc("get_buildings", { p_yeshiva: slug })),
  submitFeedback: (yeshivaId, id, phone, rating, comment) =>
    rpc("submit_feedback", { p_yeshiva: yeshivaId, p_id: id, p_phone: phone, p_rating: rating, p_comment: comment || "" }),
  submitTicket: (yeshivaId, payload) => rpc("submit_ticket", { p: { ...payload, yeshivaId } }),
  myTickets: (yeshivaId, phone, ids) =>
    rpc("my_tickets", { p_yeshiva: yeshivaId, p_phone: phone || "", p_ids: ids || [] }),

  // צוות
  staffLogin: async (yeshivaId, pin) => {
    const res = await rpc("staff_login", { p_yeshiva: yeshivaId, p_pin: pin });
    if (res?.error) throw toApiError(new Error(res.error));
    return res;
  },
  staffMe: (token) => rpc("staff_me", { p_token: token }),
  staffLogout: (token) => rpc("staff_logout", { p_token: token }),
  listTickets: (token) => rpc("staff_list_tickets", { p_token: token }),
  updateTicket: (token, id, { status = null, reply = null, hazard = null, assign = null } = {}) =>
    rpc("staff_update_ticket", {
      p_token: token, p_id: id, p_status: status, p_reply: reply, p_hazard: hazard, p_assign: assign,
    }),
  listStaff: async (token) => toList(await rpc("staff_list_staff", { p_token: token })),
  getPhoto: (token, id) => rpc("staff_get_photo", { p_token: token, p_id: id }),
  stats: (token, days = 30) => rpc("staff_stats", { p_token: token, p_days: days }),
  memory: (token, location = null, category = null) =>
    rpc("staff_memory", { p_token: token, p_location: location, p_category: category }),
  listTasks: async (token) => toList(await rpc("staff_list_tasks", { p_token: token })),
  saveTask: (token, task) => rpc("staff_save_task", { p_token: token, p: task }),
  deleteTask: (token, id) => rpc("staff_delete_task", { p_token: token, p_id: id }),
  agenda: async (token, from = null, days = 7) => toList(await rpc("staff_agenda", { p_token: token, p_from: from, p_days: days })),
  deleteTicket: (token, id) => rpc("admin_delete_ticket", { p_token: token, p_id: id }),

  // מנהל ישיבה
  saveBuildings: async (token, buildings) =>
    toList(await rpc("admin_save_buildings", { p_token: token, p_buildings: buildings })),
  listUsers: (token) => rpc("admin_list_users", { p_token: token }),
  saveUser: (token, user, pin = null) =>
    rpc("admin_save_user", { p_token: token, p_user: user, p_pin: pin }),
  saveBrand: (token, brand) => rpc("admin_save_brand", { p_token: token, p_brand: brand }),

  // מפעיל המערכת
  platformLogin: async (email, password, code = null) => {
    const res = await rpc("platform_login", { p_email: email, p_password: password, p_code: code });
    if (res?.error) throw toApiError(new Error(res.error));
    return res;
  },
  platformMe: (token) => rpc("platform_me", { p_token: token }),
  platformLogout: (token) => rpc("platform_logout", { p_token: token }),
  platformListYeshivas: async (token) => toList(await rpc("platform_list_yeshivas", { p_token: token })),
  platformSaveYeshiva: (token, payload) => rpc("platform_save_yeshiva", { p_token: token, p: payload }),
  platformListAdmins: async (token, yeshivaId) =>
    toList(await rpc("platform_list_admins", { p_token: token, p_yeshiva: yeshivaId })),
  platformResetAdminPin: (token, yeshivaId, userId, pin) =>
    rpc("platform_reset_admin_pin", { p_token: token, p_yeshiva: yeshivaId, p_user_id: userId, p_pin: pin }),
  platformSetFeatures: (token, yeshivaId, features) =>
    rpc("platform_set_features", { p_token: token, p_yeshiva: yeshivaId, p_features: features }),
  platformTotpBegin: (token) => rpc("platform_totp_begin", { p_token: token }),
  platformTotpConfirm: async (token, code) => {
    const res = await rpc("platform_totp_confirm", { p_token: token, p_code: code });
    if (res?.error) throw toApiError(new Error(res.error));
    return res;
  },
  platformTotpDisable: async (token, password, code) => {
    const res = await rpc("platform_totp_disable", { p_token: token, p_password: password, p_code: code });
    if (res?.error) throw toApiError(new Error(res.error));
    return res;
  },
  submitYeshivaRequest: (payload) => rpc("submit_yeshiva_request", { p: payload }),
  platformListRequests: async (token) => toList(await rpc("platform_list_requests", { p_token: token })),
  platformSetRequest: (token, id, status) => rpc("platform_set_request", { p_token: token, p_id: id, p_status: status }),
  platformHealth: (token) => rpc("platform_health", { p_token: token }),
  platformAudit: async (token, limit = 100) => toList(await rpc("platform_audit", { p_token: token, p_limit: limit })),
};
