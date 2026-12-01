import { LogOut, RefreshCw } from "lucide-react";
import { supabaseConfigured } from "../lib/supabase.js";
import useNotice from "../hooks/useNotice.js";
import usePlatformSession from "../hooks/usePlatformSession.js";
import Banner from "../components/Banner.jsx";
import PlatformLogin from "./PlatformLogin.jsx";
import PlatformDashboard from "./PlatformDashboard.jsx";

export default function PlatformApp() {
  const { notice, notify, clear } = useNotice();
  const session = usePlatformSession({ notify });
  document.title = "מרכז הבקרה | בדק הבית";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-brand-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            <img src="/bedek-logo.png" alt="בדק הבית" className="h-11 w-auto" />
            <span className="hidden text-xs font-semibold text-brand-500 sm:inline">מרכז הבקרה</span>
          </div>
          {session.operator && (
            <div className="flex items-center gap-2">
              <span className="hidden max-w-[12rem] truncate text-xs font-semibold text-brand-700 md:inline">{session.operator.name}</span>
              <button type="button" className="btn btn-danger btn-sm" onClick={session.logout}>
                <LogOut className="h-4 w-4" />
                יציאה
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 pb-12 pt-6">
        <Banner notice={notice} onClose={clear} />
        {!supabaseConfigured ? (
          <div className="card p-6 text-center text-sm text-rose-800">חסרים פרטי חיבור ל-Supabase.</div>
        ) : session.checking ? (
          <div className="card flex flex-col items-center gap-2 p-10 text-sm text-brand-600" role="status">
            <RefreshCw className="h-6 w-6 animate-spin" />
            בודק התחברות...
          </div>
        ) : session.operator ? (
          <PlatformDashboard session={session} notify={notify} />
        ) : (
          <PlatformLogin onLogin={session.login} />
        )}
      </main>
    </div>
  );
}
