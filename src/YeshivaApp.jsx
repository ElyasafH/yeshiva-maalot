import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "./lib/api.js";
import { supabaseConfigured } from "./lib/supabase.js";
import { normalizeBuildings, parseDeepLink } from "./lib/buildings.js";
import { storage, KEYS } from "./lib/storage.js";
import { applyTheme, resetTheme } from "./lib/theme.js";
import useNotice from "./hooks/useNotice.js";
import useStaffSession from "./hooks/useStaffSession.js";
import Header from "./components/Header.jsx";
import Banner from "./components/Banner.jsx";
import PoweredBy from "./components/PoweredBy.jsx";
import ReportView from "./views/ReportView.jsx";
import StaffLogin from "./views/StaffLogin.jsx";
import StaffPortal from "./views/StaffPortal.jsx";

const NO_CONFIG = "חסרים פרטי חיבור ל-Supabase (VITE_SUPABASE_URL ו-VITE_SUPABASE_ANON_KEY). הגדר אותם ב-Vercel ופרוס מחדש.";

export default function YeshivaApp({ slug }) {
  const { notice, notify, clear } = useNotice();
  const session = useStaffSession({ slug, notify });

  const [yeshiva, setYeshiva] = useState(null);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(supabaseConfigured ? null : { code: "config", message: NO_CONFIG });
  const [loadedOnce, setLoadedOnce] = useState(false);

  // הקישור שנסרק ב-QR נקרא פעם אחת בטעינה; רענון נתונים לא מאפס את הטופס
  const deepLink = useMemo(() => parseDeepLink(window.location.search), []);

  // צוות מחובר שרענן את הדף חוזר לפורטל. מי שסרק QR תמיד מקבל את טופס הדיווח.
  const [view, setView] = useState(() => {
    if (window.location.hash === "#staff") return "staff";
    return !deepLink && storage.get(KEYS.staffToken(slug), null) ? "staff" : "report";
  });

  const load = useCallback(async () => {
    if (!supabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [y, b] = await Promise.all([api.getYeshiva(slug), api.loadBuildings(slug)]);
      setYeshiva(y);
      setBuildings(normalizeBuildings(b));
      setLoadError(null);
      setLoadedOnce(true);
    } catch (err) {
      setLoadError({ code: err.code, message: err.message });
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  // מיתוג: צבעים וכותרת הדף לפי הישיבה
  useEffect(() => {
    if (!yeshiva) return undefined;
    applyTheme(yeshiva.primaryColor, yeshiva.accentColor);
    document.title = `${yeshiva.name} · דיווח תקלות | בדק הבית`;
    return () => resetTheme();
  }, [yeshiva]);

  const goHome = () => {
    setView("report");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  };

  async function handleLogin(pin) {
    const user = await session.login(pin);
    clear();
    setView("staff");
    return user;
  }

  async function handleLogout() {
    await session.logout();
    goHome();
  }

  const showingStaff = view === "staff" || view === "staff_login";
  const notFound = loadError?.code === "yeshiva_not_found";

  let content;
  if (!loadedOnce && loading) {
    content = <Spinner label="טוען..." />;
  } else if (!loadedOnce) {
    content = (
      <div className="card mx-auto max-w-md space-y-3 p-6 text-center">
        <h1 className="font-display text-xl font-black text-brand-900">{notFound ? "הישיבה לא נמצאה" : "לא הצלחנו לטעון"}</h1>
        <p className="text-sm text-brand-700">
          {notFound ? "ייתכן שהקישור שגוי או שהישיבה אינה פעילה כרגע. סרוק שוב את הקוד שעל השלט." : loadError?.message}
        </p>
        {!notFound && supabaseConfigured && (
          <button type="button" onClick={load} className="btn btn-primary">
            <RefreshCw className="h-4 w-4" />
            נסה שוב
          </button>
        )}
      </div>
    );
  } else if (showingStaff && session.checking) {
    content = <Spinner label="בודק התחברות..." />;
  } else if (showingStaff && session.user) {
    content = (
      <StaffPortal
        yeshiva={yeshiva}
        session={session}
        buildings={buildings}
        onBuildingsSaved={setBuildings}
        onYeshivaSaved={setYeshiva}
        notify={notify}
        onClearNotice={clear}
      />
    );
  } else if (showingStaff) {
    content = <StaffLogin onLogin={handleLogin} />;
  } else {
    content = <ReportView yeshiva={yeshiva} buildings={buildings} deepLink={deepLink} notify={notify} />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      {loadedOnce && (
        <Header
          yeshiva={yeshiva}
          user={session.user}
          view={showingStaff ? "staff" : "report"}
          onHome={goHome}
          onStaffLogin={() => setView("staff_login")}
          onLogout={handleLogout}
        />
      )}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 pb-10 pt-6 print:max-w-none print:p-0">
        <Banner notice={notice} onClose={clear} />
        {loadedOnce && loadError && (
          <p className="no-print text-xs font-medium text-amber-800">הרענון האחרון נכשל ({loadError.message}). מוצגים נתונים שנטענו קודם.</p>
        )}
        {content}
      </main>
      <footer className="no-print pb-6">
        <PoweredBy />
      </footer>
    </div>
  );
}

function Spinner({ label }) {
  return (
    <div className="card flex flex-col items-center gap-2 p-10 text-sm text-brand-600" role="status">
      <RefreshCw className="h-6 w-6 animate-spin text-brand-700" />
      <span>{label}</span>
    </div>
  );
}
