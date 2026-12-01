import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { storage, KEYS } from "../lib/storage.js";

// הטוקן נשמר ב-localStorage, אבל הוא רק מזהה סשן שפג בשרת אחרי 12 שעות או ביציאה.
// ה-PIN עצמו לא נשמר בשום מקום בדפדפן.
export default function useStaffSession({ slug, notify }) {
  const key = KEYS.staffToken(slug);
  const [token, setToken] = useState(() => storage.get(key, null));
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(storage.get(key, null)));
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const drop = useCallback(() => {
    storage.remove(key);
    setToken(null);
    setUser(null);
  }, [key]);

  // שחזור סשן אחרי רענון דף
  useEffect(() => {
    if (!tokenRef.current) return undefined;
    let cancelled = false;
    api
      .staffMe(tokenRef.current)
      .then((u) => !cancelled && setUser(u))
      .catch((err) => {
        if (cancelled) return;
        if (err.code === "unauthorized") drop();
        else notify("error", err.message);
      })
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [drop, notify]);

  const login = useCallback(async (pin) => {
    const res = await api.staffLogin(slug, pin);
    storage.set(key, res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, [slug, key]);

  const logout = useCallback(async () => {
    const t = tokenRef.current;
    drop();
    if (t) api.staffLogout(t).catch(() => {}); // גם אם נכשל, הטוקן כבר נמחק מהדפדפן ויפוג בשרת
  }, [drop]);

  // עוטף קריאת שרת: אם הסשן פג, מנתקים ומודיעים במקום להשאיר מסך שבור
  const run = useCallback(
    async (fn) => {
      try {
        return await fn(tokenRef.current);
      } catch (err) {
        if (err.code === "unauthorized") {
          drop();
          notify("error", err.message);
        }
        throw err;
      }
    },
    [drop, notify]
  );

  return { user, checking, isAdmin: user?.role === "admin", login, logout, run };
}
