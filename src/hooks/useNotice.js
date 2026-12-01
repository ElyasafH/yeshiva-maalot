import { useCallback, useEffect, useRef, useState } from "react";

export default function useNotice() {
  const [notice, setNotice] = useState(null);
  const timer = useRef(null);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setNotice(null);
  }, []);

  const notify = useCallback((type, text) => {
    clearTimeout(timer.current);
    setNotice({ type, text });
    // הצלחה נעלמת לבד; שגיאה נשארת עד שסוגרים
    if (type === "success") timer.current = setTimeout(() => setNotice(null), 6000);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { notice, notify, clear };
}
