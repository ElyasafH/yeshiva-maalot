import { Lock, LogOut, FilePlus2 } from "lucide-react";
import BrandMark from "./BrandMark.jsx";

export default function Header({ yeshiva, user, view, onHome, onStaffLogin, onLogout }) {
  const isAdmin = user?.role === "admin";
  return (
    <header
      className="no-print sticky top-0 z-30 border-b border-brand-100 bg-white/95 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
        <button type="button" onClick={onHome} aria-label="חזרה לטופס הדיווח" className="min-w-0 rounded-lg text-right">
          <BrandMark yeshiva={yeshiva} />
        </button>

        <nav className="flex items-center gap-2" aria-label="ניווט ראשי">
          {user ? (
            <>
              {view !== "report" && (
                <button type="button" onClick={onHome} className="btn btn-soft btn-sm" aria-label="לטופס הדיווח">
                  <FilePlus2 className="h-4 w-4" />
                  <span className="hidden sm:inline">לטופס הדיווח</span>
                </button>
              )}
              <span className="hidden max-w-[11rem] truncate rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 md:inline">
                {user.name} · {isAdmin ? "מנהל" : "צוות"}
              </span>
              <button type="button" onClick={onLogout} className="btn btn-danger btn-sm" aria-label="יציאה">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">יציאה</span>
              </button>
            </>
          ) : view === "report" ? (
            <button type="button" onClick={onStaffLogin} className="btn btn-primary btn-sm">
              <Lock className="h-4 w-4" />
              כניסת צוות
            </button>
          ) : (
            <button type="button" onClick={onHome} className="btn btn-soft btn-sm">
              <FilePlus2 className="h-4 w-4" />
              לטופס הדיווח
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
