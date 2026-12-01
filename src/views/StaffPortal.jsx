import { useCallback, useState } from "react";
import { BarChart3, Building2, CalendarClock, History, ListChecks, Palette, QrCode, Repeat, Users } from "lucide-react";
import TicketsTab from "./TicketsTab.jsx";
import BuildingsTab from "./BuildingsTab.jsx";
import UsersTab from "./UsersTab.jsx";
import QrTab from "./QrTab.jsx";
import BrandTab from "./BrandTab.jsx";
import DashboardTab from "./DashboardTab.jsx";
import AgendaTab from "./AgendaTab.jsx";
import TasksTab from "./TasksTab.jsx";
import MemoryTab from "./MemoryTab.jsx";

export default function StaffPortal({ yeshiva, session, buildings, onBuildingsSaved, onYeshivaSaved, notify, onClearNotice }) {
  const [tab, setTab] = useState("tickets");
  const [buildingsDirty, setBuildingsDirty] = useState(false);
  const onDirtyChange = useCallback(setBuildingsDirty, []);

  const tabs = [
    ["tickets", "קריאות תחזוקה", ListChecks, false],
    ["agenda", "היערכות למחר", CalendarClock, false],
    ["stats", "מדדים", BarChart3, false],
    ["tasks", "משימות חוזרות", Repeat, false],
    ["memory", "זיכרון חדרים", History, false],
    ["buildings", "מתחמים ודירות", Building2, true],
    ["users", "משתמשים וקודים", Users, true],
    ["qr", "מחולל QR", QrCode, true],
    ["brand", "מיתוג", Palette, true],
  ].filter(([, , , adminOnly]) => !adminOnly || session.isAdmin);

  return (
    <div className="space-y-4">
      <div className="card no-print flex gap-1.5 overflow-x-auto p-2" role="tablist">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => {
              setTab(id);
              onClearNotice?.();
            }} className={`tab ${tab === id ? "tab-active" : ""}`}>
            <Icon className="h-4 w-4" />
            {label}
            {id === "buildings" && buildingsDirty && <span className="h-2 w-2 rounded-full bg-gold-400" title="יש שינויים שלא נשמרו" />}
          </button>
        ))}
      </div>

      {tab === "tickets" && <TicketsTab session={session} yeshiva={yeshiva} buildings={buildings} notify={notify} />}
      {tab === "agenda" && <AgendaTab session={session} notify={notify} />}
      {tab === "stats" && <DashboardTab session={session} notify={notify} />}
      {tab === "tasks" && <TasksTab session={session} notify={notify} />}
      {tab === "memory" && <MemoryTab session={session} notify={notify} />}

      {session.isAdmin && (
        // נשאר מוצמד ב-DOM (מוסתר) כדי שטיוטת עריכה לא תאבד במעבר בין לשוניות
        <div hidden={tab !== "buildings"}>
          <BuildingsTab session={session} buildings={buildings} onSaved={onBuildingsSaved} onDirtyChange={onDirtyChange} notify={notify} />
        </div>
      )}
      {session.isAdmin && tab === "users" && <UsersTab session={session} notify={notify} />}
      {session.isAdmin && tab === "qr" && <QrTab yeshiva={yeshiva} buildings={buildings} notify={notify} />}
      {session.isAdmin && tab === "brand" && <BrandTab session={session} yeshiva={yeshiva} onSaved={onYeshivaSaved} notify={notify} />}
    </div>
  );
}
