import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { storage, KEYS } from "../lib/storage.js";

// סשן מפעיל: נפרד לגמרי מסשנים של צוות הישיבות. תוקף 8 שעות בשרת.
export default function usePlatformSession({ notify }) {
  const [token, setToken] = useState(() => storage.get(KEYS.platformToken, null));
  const [operator, setOperator] = useState(null);
  const [checking, setChecking] = useState(Boolean(storage.get(KEYS.platformToken, null)));
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const drop = useCallback(() => {
    storage.remove(KEYS.platformToken);
    setToken(null);
    setOperator(null);
  }, []);

  useEffect(() => {
    if (!tokenRef.current) return undefined;
    let cancelled = false;
    api
      .platformMe(tokenRef.current)
      .then((o) => !cancelled && setOperator(o))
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

  const login = useCallback(async (email, password, code = null) => {
    const res = await api.platformLogin(email, password, code);
    if (res.needCode) return { needCode: true };
    storage.set(KEYS.platformToken, res.token);
    setToken(res.token);
    setOperator(res.operator);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    const t = tokenRef.current;
    drop();
    if (t) api.platformLogout(t).catch(() => {});
  }, [drop]);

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

  return { operator, setOperator, checking, login, logout, run };
}
