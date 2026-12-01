import { createClient } from "@supabase/supabase-js";

// אין יותר כתובת/מפתח "ברירת מחדל" בקוד: כל סביבה (פיתוח / בדיקה / ייצור) חייבת להגדיר
// את המשתנים שלה, כדי שלא יקרה שסביבת בדיקות תכתוב בטעות לנתוני הייצור.
const url = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

export const supabaseConfigured = url.startsWith("http") && key.length > 0;

export const supabase = supabaseConfigured
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;
