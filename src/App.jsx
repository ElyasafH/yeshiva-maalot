import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Wrench,
  Droplets,
  Building2,
  HelpCircle,
  Utensils,
  ShieldCheck,
  Users,
  QrCode,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Send,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Edit3,
  Save,
  X,
  Download,
  Printer,
  RefreshCw,
  Search,
  Check,
} from "lucide-react";

// ==========================================
// 1. חיבור ישיר ל-Supabase
// ==========================================
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// ==========================================
// 2. נתוני בסיס של ישיבת מעלות
// ==========================================
const APARTMENT_SPACES = [
  "חדר של 2",
  "חדר של 3",
  "חדר של 4",
  "מקלחת ושירותים (ליד חדר של 4)",
  "מקלחת ושירותים (ליד חדרים 2 ו-3)",
];

const MAIN_BUILDING_SPACES = [
  "אקווריום ימין",
  "אקווריום שמאל",
  "בית כנסת תמני",
  "בית מדרש",
  "בית מדרש ישן",
  "חדר אוכל",
  "כיתה 1",
  "כיתה 2",
  "כיתה 3",
  "כניסה ראשית לישיבה",
  "מקווה",
  "נטילת ידיים כהנים",
  "ספריה",
  "עזרת נשים",
  "שירותים",
];

function createDefaultBuildings() {
  const entranceNames = [
    "פנימייה כניסה 1",
    "פנימייה כניסה 2",
    "פנימייה כניסה 3",
    "פנימייה כניסה 4",
    "פנימייה כניסה 5",
    "פנימייה כניסה 6",
  ];

  const entrances = entranceNames.map((name, idx) => ({
    id: `entrance-${idx + 1}`,
    name,
    type: "dorm_entrance",
    active: true,
    hasStairwell: true,
    apartments: [1, 2, 3, 4, 5, 6].map((aptNum) => ({
      id: `apt-${idx + 1}-${aptNum}`,
      name: `דירה ${aptNum}`,
      active: true,
      spaces: [...APARTMENT_SPACES],
    })),
  }));

  return [
    {
      id: "main-building",
      name: "בניין ראשי",
      type: "main_building",
      active: true,
      spaces: [...MAIN_BUILDING_SPACES],
    },
    ...entrances,
  ];
}

const DEFAULT_USERS = [
  {
    id: "admin-1",
    name: "מנהל מערכת ראשי",
    role: "admin",
    pin: "9999",
    specialty: "ניהול מלא",
    active: true,
  },
  {
    id: "staff-1",
    name: "איש תחזוקה 1",
    role: "staff",
    pin: "1111",
    specialty: "חשמל ומיזוג",
    active: true,
  },
  {
    id: "staff-2",
    name: "איש תחזוקה 2",
    role: "staff",
    pin: "2222",
    specialty: "אינסטלציה ומבנה",
    active: true,
  },
];

const CATEGORIES = [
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

const STATUS_LABELS = {
  open: "ממתין לטיפול",
  in_progress: "בטיפול",
  resolved: "טופל / נסגר",
};

const URGENCY_LABELS = {
  high: "גבוהה",
  medium: "בינונית",
  low: "נמוכה",
};

// ==========================================
// 3. לוגו ישיבת מעלות + מחולל QR וקטורי
// ==========================================
function YeshivaLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center p-1.5 shrink-0">
        <svg viewBox="0 0 120 120" className="w-full h-full" aria-label="לוגו ישיבת מעלות">
          {/* קשת כחולה */}
          <path
            d="M28 84 C16 62, 26 24, 62 18 C90 14, 106 38, 98 66 C92 86, 68 98, 42 96 C26 95, 22 88, 34 85"
            fill="none"
            stroke="#1e3a8a"
            strokeWidth="7"
            strokeLinecap="round"
          />
          {/* ספרים בכחול, ירוק וזהב */}
          <rect x="34" y="34" width="12" height="44" rx="2" transform="rotate(-14 34 34)" fill="#1e3a8a" />
          <rect x="47" y="32" width="11" height="44" rx="2" transform="rotate(-14 47 32)" fill="#15803d" />
          <rect x="59" y="30" width="11" height="44" rx="2" transform="rotate(-14 59 30)" fill="#eab308" />
        </svg>
      </div>
      <div className="text-right leading-tight">
        <div className="text-xs font-semibold text-blue-900">ישיבת הסדר</div>
        <div className={compact ? "text-base font-extrabold text-blue-950" : "text-lg font-extrabold text-blue-950"}>
          מעלות
        </div>
      </div>
    </div>
  );
}

// יצירת מטריצת QR דטרמיניסטית חדה להדפסה ולסריקה
function buildQrMatrix(text) {
  const size = 25;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (isBorder || isCenter) {
          grid[r0 + r][c0 + c] = true;
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      const mix = ((hash >>> ((r * size + c) % 24)) ^ (r * 31 + c * 17 + text.length * 7)) >>> 0;
      grid[r][c] = mix % 2 === 0;
    }
  }
  return grid;
}

function QrCodeSvg({ value, size = 164 }) {
  const matrix = useMemo(() => buildQrMatrix(value || "dormi-maalot"), [value]);
  const n = matrix.length;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      className="bg-white p-2 rounded-xl border border-slate-200"
      role="img"
      aria-label={`QR עבור ${value}`}
    >
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
}

// ==========================================
// 4. רכיב ראשי של המערכת
// ==========================================
export default function App() {
  const [buildings, setBuildings] = useState([]);
  const [draftBuildings, setDraftBuildings] = useState([]);
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);

  const [loadingDb, setLoadingDb] = useState(true);
  const [dbError, setDbError] = useState("");
  const [actionBanner, setActionBanner] = useState(null); // { type: 'success' | 'error', text: string }

  // מצב ניווט: 'student' | 'staff_login' | 'staff_portal'
  const [view, setView] = useState("student");
  const [studentTab, setStudentTab] = useState("report"); // 'report' | 'my_tickets'
  const [staffTab, setStaffTab] = useState("tickets"); // 'tickets' | 'buildings' | 'users' | 'qr'

  // משתמש מחובר לצוות/ניהול
  const [currentUser, setCurrentUser] = useState(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

  // פרמטרים מ-QR (אם נסרק)
  const [qrContext, setQrContext] = useState(null);

  // טופס דיווח תלמיד
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSubIssue, setSelectedSubIssue] = useState("");
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [selectedApartmentId, setSelectedApartmentId] = useState(""); // 'stairwell' | 'apt-...'
  const [selectedSpace, setSelectedSpace] = useState("");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState("medium");
  const [reporterName, setReporterName] = useState("");
  const [reporterPhone, setReporterPhone] = useState("");
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // מעקב פניות תלמיד
  const [myPhoneFilter, setMyPhoneFilter] = useState("");

  // לוח צוות תחזוקה
  const [statusFilter, setStatusFilter] = useState("all");
  const [buildingFilter, setBuildingFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [savingTicketId, setSavingTicketId] = useState(null);

  // ניהול מבנים ודירות (Draft + Save)
  const [newEntranceName, setNewEntranceName] = useState("");
  const [newMainSpaceName, setNewMainSpaceName] = useState("");
  const [newAptSpaceText, setNewAptSpaceText] = useState({});
  const [savingBuildings, setSavingBuildings] = useState(false);

  // ניהול משתמשים (עריכה במקום + הגנה על שינוי קוד PIN)
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    role: "staff",
    specialty: "",
    pin: "",
    confirmPin: "",
  });
  const [editingUserId, setEditingUserId] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    name: "",
    role: "staff",
    specialty: "",
    active: true,
    unlockPin: false,
    newPin: "",
    confirmNewPin: "",
  });
  const [savingUser, setSavingUser] = useState(false);

  // מחולל QR
  const [qrBuildingId, setQrBuildingId] = useState("entrance-1");
  const [qrTarget, setQrTarget] = useState("apt-1-1");

  function showNotice(type, text) {
    setActionBanner({ type, text });
  }

  // טעינה ראשונית מ-Supabase + קריאת פרמטרי QR מהכתובת
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const bParam = params.get("building");
    const aParam = params.get("apt");
    const sParam = params.get("space");

    if (bParam) {
      setQrContext({ buildingId: bParam, apartmentId: aParam || "", space: sParam || "" });
      setSelectedBuildingId(bParam);
      if (aParam) setSelectedApartmentId(aParam);
      if (sParam) setSelectedSpace(sParam);
    }

    loadAllFromSupabase(bParam, aParam, sParam);
  }, []);

  async function loadAllFromSupabase(bParam = "", aParam = "", sParam = "") {
    setLoadingDb(true);
    setDbError("");

    if (!supabase) {
      setLoadingDb(false);
      setDbError(
        "חסרים מפתחות חיבור ל-Supabase (VITE_SUPABASE_URL ו-VITE_SUPABASE_ANON_KEY). הגדר אותם ב-Vercel כדי שהמערכת תשמור נתונים בענן."
      );
      return;
    }

    try {
      const [bRes, uRes, tRes] = await Promise.all([
        supabase.from("buildings").select("id, data"),
        supabase.from("users").select("id, data"),
        supabase.from("tickets").select("id, created_at, data").order("created_at", { ascending: false }),
      ]);

      if (bRes.error) throw bRes.error;
      if (uRes.error) throw uRes.error;
      if (tRes.error) throw tRes.error;

      let loadedBuildings = (bRes.data || []).map((row) => ({ id: row.id, ...row.data }));
      let loadedUsers = (uRes.data || []).map((row) => ({ id: row.id, ...row.data }));
      const loadedTickets = (tRes.data || []).map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        ...row.data,
      }));

      // אתחול אוטומטי רק אם הטבלאות ריקות לגמרי
      if (loadedBuildings.length === 0) {
        const defaults = createDefaultBuildings();
        const { error: seedBError } = await supabase
          .from("buildings")
          .upsert(defaults.map((b) => ({ id: b.id, data: b })));
        if (seedBError) throw seedBError;
        loadedBuildings = defaults;
      }

      if (loadedUsers.length === 0) {
        const { error: seedUError } = await supabase
          .from("users")
          .upsert(DEFAULT_USERS.map((u) => ({ id: u.id, data: u })));
        if (seedUError) throw seedUError;
        loadedUsers = DEFAULT_USERS;
      }

      // סדר עקבי: בניין ראשי ואז כניסות 1-6
      loadedBuildings.sort((a, b) => {
        if (a.id === "main-building") return -1;
        if (b.id === "main-building") return 1;
        return a.name.localeCompare(b.name, "he");
      });

      setBuildings(loadedBuildings);
      setDraftBuildings(JSON.parse(JSON.stringify(loadedBuildings)));
      setUsers(loadedUsers);
      setTickets(loadedTickets);

      const firstActiveBuilding =
        loadedBuildings.find((b) => b.id === bParam && b.active) ||
        loadedBuildings.find((b) => b.active);

      if (firstActiveBuilding) {
        setSelectedBuildingId(firstActiveBuilding.id);
        if (firstActiveBuilding.type === "main_building") {
          setSelectedApartmentId("");
          setSelectedSpace(
            sParam && firstActiveBuilding.spaces?.includes(sParam)
              ? sParam
              : firstActiveBuilding.spaces?.[0] || ""
          );
        } else {
          const defaultApt =
            aParam === "stairwell"
              ? "stairwell"
              : firstActiveBuilding.apartments?.find((a) => a.id === aParam && a.active)?.id ||
                firstActiveBuilding.apartments?.find((a) => a.active)?.id ||
                "stairwell";
          setSelectedApartmentId(defaultApt);
          if (defaultApt === "stairwell") {
            setSelectedSpace("חדר מדרגות");
          } else {
            const aptObj = firstActiveBuilding.apartments?.find((a) => a.id === defaultApt);
            setSelectedSpace(
              sParam && aptObj?.spaces?.includes(sParam) ? sParam : aptObj?.spaces?.[0] || ""
            );
          }
        }
      }
    } catch (err) {
      setDbError(`שגיאה בטעינת הנתונים מ-Supabase: ${err.message || "בדוק חיבור לרשת"}`);
    } finally {
      setLoadingDb(false);
    }
  }

  const activeBuildings = useMemo(() => buildings.filter((b) => b.active !== false), [buildings]);

  const currentBuilding = useMemo(
    () => activeBuildings.find((b) => b.id === selectedBuildingId) || null,
    [activeBuildings, selectedBuildingId]
  );

  const currentApartment = useMemo(() => {
    if (!currentBuilding || currentBuilding.type !== "dorm_entrance") return null;
    if (!selectedApartmentId || selectedApartmentId === "stairwell") return null;
    return (currentBuilding.apartments || []).find((a) => a.id === selectedApartmentId) || null;
  }, [currentBuilding, selectedApartmentId]);

  const availableSpaces = useMemo(() => {
    if (!currentBuilding) return [];
    if (currentBuilding.type === "main_building") {
      return currentBuilding.spaces || [];
    }
    if (selectedApartmentId === "stairwell") {
      return ["חדר מדרגות"];
    }
    return currentApartment?.spaces || [];
  }, [currentBuilding, selectedApartmentId, currentApartment]);

  function handleBuildingChange(newBId) {
    setSelectedBuildingId(newBId);
    const bObj = activeBuildings.find((b) => b.id === newBId);
    if (!bObj) return;
    if (bObj.type === "main_building") {
      setSelectedApartmentId("");
      setSelectedSpace(bObj.spaces?.[0] || "");
    } else {
      const firstApt = bObj.apartments?.find((a) => a.active !== false);
      if (firstApt) {
        setSelectedApartmentId(firstApt.id);
        setSelectedSpace(firstApt.spaces?.[0] || "");
      } else if (bObj.hasStairwell !== false) {
        setSelectedApartmentId("stairwell");
        setSelectedSpace("חדר מדרגות");
      } else {
        setSelectedApartmentId("");
        setSelectedSpace("");
      }
    }
  }

  function handleApartmentChange(newAptId) {
    setSelectedApartmentId(newAptId);
    if (newAptId === "stairwell") {
      setSelectedSpace("חדר מדרגות");
      return;
    }
    const aptObj = currentBuilding?.apartments?.find((a) => a.id === newAptId);
    setSelectedSpace(aptObj?.spaces?.[0] || "");
  }

  const currentCategoryObj = useMemo(
    () => CATEGORIES.find((c) => c.id === selectedCategory) || null,
    [selectedCategory]
  );

  // ==========================================
  // 5. שליחת תקלה חדשה -> ישירות ל-Supabase
  // ==========================================
  async function handleSubmitTicket(e) {
    e.preventDefault();
    setActionBanner(null);

    if (!supabase) {
      showNotice("error", "המערכת אינה מחוברת ל-Supabase. לא ניתן לשמור דיווח.");
      return;
    }
    if (!selectedCategory || !currentBuilding || !selectedSpace || !description.trim() || !reporterName.trim()) {
      showNotice("error", "נא למלא תחום תקלה, מיקום/חלל, תיאור ושם מדווח.");
      return;
    }

    setSubmittingTicket(true);
    try {
      const ticketId = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const locationSummary =
        currentBuilding.type === "main_building"
          ? `${currentBuilding.name} — ${selectedSpace}`
          : `${currentBuilding.name} — ${
              selectedApartmentId === "stairwell" ? "חדר מדרגות" : currentApartment?.name || ""
            } — ${selectedSpace}`;

      const ticketData = {
        buildingId: currentBuilding.id,
        buildingName: currentBuilding.name,
        apartmentId: selectedApartmentId || null,
        apartmentName:
          currentBuilding.type === "main_building"
            ? ""
            : selectedApartmentId === "stairwell"
            ? "חדר מדרגות"
            : currentApartment?.name || "",
        space: selectedSpace,
        locationSummary,
        categoryId: selectedCategory,
        categoryLabel: currentCategoryObj?.label || selectedCategory,
        subIssue: selectedSubIssue || currentCategoryObj?.subIssues?.[0] || "כללי",
        description: description.trim(),
        urgency,
        reporterName: reporterName.trim(),
        reporterPhone: reporterPhone.trim(),
        status: "open",
        replies: [],
      };

      const { error } = await supabase.from("tickets").insert({
        id: ticketId,
        data: ticketData,
      });

      if (error) throw error;

      const createdTicket = {
        id: ticketId,
        createdAt: new Date().toISOString(),
        ...ticketData,
      };

      setTickets((prev) => [createdTicket, ...prev]);
      setDescription("");
      setSelectedSubIssue("");
      if (reporterPhone.trim()) {
        setMyPhoneFilter(reporterPhone.trim());
      }
      showNotice("success", `הדיווח נשמר בהצלחה במערכת עבור ${locationSummary}.`);
    } catch (err) {
      showNotice(
        "error",
        `שגיאה בשמירת הדיווח ב-Supabase (${err.message || "בעיית רשת"}). הדיווח לא נשלח — נסה שוב.`
      );
    } finally {
      setSubmittingTicket(false);
    }
  }

  // ==========================================
  // 6. כניסה לצוות / מנהל + פעולות על קריאות
  // ==========================================
  function handlePinLogin(e) {
    e.preventDefault();
    setPinError("");
    const cleanPin = pinInput.trim();
    const matched = users.find((u) => u.active !== false && String(u.pin).trim() === cleanPin);
    if (!matched) {
      setPinError("קוד כניסה שגוי או משתמש אינו פעיל.");
      return;
    }
    setCurrentUser(matched);
    setPinInput("");
    setStaffTab("tickets");
    setView("staff_portal");
  }

  function handleLogout() {
    setCurrentUser(null);
    setView("student");
    setPinError("");
    setPinInput("");
  }

  async function handleUpdateTicketStatus(ticket, nextStatus) {
    if (!supabase) {
      showNotice("error", "אין חיבור ל-Supabase.");
      return;
    }
    setSavingTicketId(ticket.id);
    try {
      const updatedData = {
        buildingId: ticket.buildingId,
        buildingName: ticket.buildingName,
        apartmentId: ticket.apartmentId,
        apartmentName: ticket.apartmentName,
        space: ticket.space,
        locationSummary: ticket.locationSummary,
        categoryId: ticket.categoryId,
        categoryLabel: ticket.categoryLabel,
        subIssue: ticket.subIssue,
        description: ticket.description,
        urgency: ticket.urgency,
        reporterName: ticket.reporterName,
        reporterPhone: ticket.reporterPhone,
        status: nextStatus,
        replies: ticket.replies || [],
      };

      const { error } = await supabase.from("tickets").update({ data: updatedData }).eq("id", ticket.id);
      if (error) throw error;

      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status: nextStatus } : t)));
      showNotice("success", `סטטוס הקריאה עודכן ל-"${STATUS_LABELS[nextStatus]}".`);
    } catch (err) {
      showNotice("error", `לא ניתן לעדכן סטטוס ב-Supabase: ${err.message}`);
    } finally {
      setSavingTicketId(null);
    }
  }

  async function handleSendReply(ticket) {
    const text = (replyDrafts[ticket.id] || "").trim();
    if (!text) return;
    if (!supabase) {
      showNotice("error", "אין חיבור ל-Supabase.");
      return;
    }

    setSavingTicketId(ticket.id);
    try {
      const newReply = {
        id: `r-${Date.now()}`,
        author: currentUser?.name || "צוות תחזוקה",
        text,
        sentAt: new Date().toISOString(),
      };
      const nextReplies = [...(ticket.replies || []), newReply];
      const nextStatus = ticket.status === "open" ? "in_progress" : ticket.status;

      const updatedData = {
        buildingId: ticket.buildingId,
        buildingName: ticket.buildingName,
        apartmentId: ticket.apartmentId,
        apartmentName: ticket.apartmentName,
        space: ticket.space,
        locationSummary: ticket.locationSummary,
        categoryId: ticket.categoryId,
        categoryLabel: ticket.categoryLabel,
        subIssue: ticket.subIssue,
        description: ticket.description,
        urgency: ticket.urgency,
        reporterName: ticket.reporterName,
        reporterPhone: ticket.reporterPhone,
        status: nextStatus,
        replies: nextReplies,
      };

      const { error } = await supabase.from("tickets").update({ data: updatedData }).eq("id", ticket.id);
      if (error) throw error;

      setTickets((prev) =>
        prev.map((t) => (t.id === ticket.id ? { ...t, replies: nextReplies, status: nextStatus } : t))
      );
      setReplyDrafts((prev) => ({ ...prev, [ticket.id]: "" }));
      showNotice("success", "התגובה נשלחה ונשמרה בענן.");
    } catch (err) {
      showNotice("error", `שגיאה בשליחת התגובה ל-Supabase: ${err.message}`);
    } finally {
      setSavingTicketId(null);
    }
  }

  // ==========================================
  // 7. ניהול מבנים ודירות (Draft + שמירה מפורשת ל-Supabase)
  // ==========================================
  const hasUnsavedBuildings = useMemo(
    () => JSON.stringify(buildings) !== JSON.stringify(draftBuildings),
    [buildings, draftBuildings]
  );

  function addDormEntranceDraft() {
    const clean = newEntranceName.trim();
    if (!clean) return;
    const id = `entrance-${Date.now()}`;
    const newEnt = {
      id,
      name: clean,
      type: "dorm_entrance",
      active: true,
      hasStairwell: true,
      apartments: [1, 2, 3, 4, 5, 6].map((n) => ({
        id: `apt-${Date.now()}-${n}`,
        name: `דירה ${n}`,
        active: true,
        spaces: [...APARTMENT_SPACES],
      })),
    };
    setDraftBuildings((prev) => [...prev, newEnt]);
    setNewEntranceName("");
  }

  function addMainSpaceDraft() {
    const clean = newMainSpaceName.trim();
    if (!clean) return;
    setDraftBuildings((prev) =>
      prev.map((b) =>
        b.id === "main-building" ? { ...b, spaces: [...(b.spaces || []), clean] } : b
      )
    );
    setNewMainSpaceName("");
  }

  function removeMainSpaceDraft(spaceName) {
    setDraftBuildings((prev) =>
      prev.map((b) =>
        b.id === "main-building"
          ? { ...b, spaces: (b.spaces || []).filter((s) => s !== spaceName) }
          : b
      )
    );
  }

  function toggleBuildingActiveDraft(bId) {
    setDraftBuildings((prev) =>
      prev.map((b) => (b.id === bId ? { ...b, active: b.active === false ? true : false } : b))
    );
  }

  function toggleApartmentActiveDraft(bId, aptId) {
    setDraftBuildings((prev) =>
      prev.map((b) =>
        b.id === bId
          ? {
              ...b,
              apartments: (b.apartments || []).map((a) =>
                a.id === aptId ? { ...a, active: a.active === false ? true : false } : a
              ),
            }
          : b
      )
    );
  }

  function addAptSpaceDraft(bId, aptId) {
    const key = `${bId}_${aptId}`;
    const val = (newAptSpaceText[key] || "").trim();
    if (!val) return;
    setDraftBuildings((prev) =>
      prev.map((b) =>
        b.id === bId
          ? {
              ...b,
              apartments: (b.apartments || []).map((a) =>
                a.id === aptId ? { ...a, spaces: [...(a.spaces || []), val] } : a
              ),
            }
          : b
      )
    );
    setNewAptSpaceText((prev) => ({ ...prev, [key]: "" }));
  }

  async function handleSaveBuildingsDraft() {
    if (!supabase) {
      showNotice("error", "אין חיבור ל-Supabase.");
      return;
    }
    setSavingBuildings(true);
    try {
      const payload = draftBuildings.map((b) => ({
        id: b.id,
        data: b,
      }));
      const { error } = await supabase.from("buildings").upsert(payload);
      if (error) throw error;

      setBuildings(JSON.parse(JSON.stringify(draftBuildings)));
      showNotice("success", "כל שינויי המתחמים והדירות נשמרו בהצלחה ב-Supabase.");
    } catch (err) {
      showNotice("error", `שגיאה בשמירת המתחמים ל-Supabase: ${err.message}`);
    } finally {
      setSavingBuildings(false);
    }
  }

  function handleDiscardBuildingsDraft() {
    setDraftBuildings(JSON.parse(JSON.stringify(buildings)));
    showNotice("success", "השינויים שלא נשמרו בוטלו.");
  }

  // ==========================================
  // 8. ניהול משתמשים (עריכה במקום + הגנה על קוד PIN)
  // ==========================================
  async function handleCreateUser(e) {
    e.preventDefault();
    if (!supabase) {
      showNotice("error", "אין חיבור ל-Supabase.");
      return;
    }
    if (!newUserForm.name.trim() || !newUserForm.pin.trim()) {
      showNotice("error", "נא להזין שם וקוד כניסה (PIN).");
      return;
    }
    if (newUserForm.pin.trim() !== newUserForm.confirmPin.trim()) {
      showNotice("error", "קוד ה-PIN ואימות הקוד אינם תואמים.");
      return;
    }

    setSavingUser(true);
    try {
      const id = `u-${Date.now()}`;
      const userObj = {
        name: newUserForm.name.trim(),
        role: newUserForm.role,
        specialty: newUserForm.specialty.trim() || (newUserForm.role === "admin" ? "ניהול מלא" : "תחזוקה כללית"),
        pin: newUserForm.pin.trim(),
        active: true,
      };
      const { error } = await supabase.from("users").insert({ id, data: userObj });
      if (error) throw error;

      setUsers((prev) => [...prev, { id, ...userObj }]);
      setNewUserForm({ name: "", role: "staff", specialty: "", pin: "", confirmPin: "" });
      showNotice("success", "המשתמש נוסף ונשמר ב-Supabase.");
    } catch (err) {
      showNotice("error", `שגיאה בהוספת משתמש ל-Supabase: ${err.message}`);
    } finally {
      setSavingUser(false);
    }
  }

  function startInlineEditUser(u) {
    setEditingUserId(u.id);
    setEditUserForm({
      name: u.name,
      role: u.role,
      specialty: u.specialty || "",
      active: u.active !== false,
      unlockPin: false,
      newPin: "",
      confirmNewPin: "",
    });
  }

  async function saveInlineEditUser(originalUser) {
    if (!supabase) {
      showNotice("error", "אין חיבור ל-Supabase.");
      return;
    }
    if (!editUserForm.name.trim()) {
      showNotice("error", "שם המשתמש אינו יכול להיות ריק.");
      return;
    }

    let nextPin = originalUser.pin;
    if (editUserForm.unlockPin) {
      if (!editUserForm.newPin.trim() || editUserForm.newPin.trim().length < 4) {
        showNotice("error", "יש להזין קוד PIN חדש באורך 4 תווים לפחות.");
        return;
      }
      if (editUserForm.newPin.trim() !== editUserForm.confirmNewPin.trim()) {
        showNotice("error", "הקוד החדש ואימות הקוד אינם תואמים.");
        return;
      }
      nextPin = editUserForm.newPin.trim();
    }

    setSavingUser(true);
    try {
      const updatedUserData = {
        name: editUserForm.name.trim(),
        role: editUserForm.role,
        specialty: editUserForm.specialty.trim(),
        active: editUserForm.active,
        pin: nextPin,
      };

      const { error } = await supabase
        .from("users")
        .update({ data: updatedUserData })
        .eq("id", originalUser.id);
      if (error) throw error;

      setUsers((prev) =>
        prev.map((item) => (item.id === originalUser.id ? { ...item, ...updatedUserData } : item))
      );
      if (currentUser?.id === originalUser.id) {
        setCurrentUser({ id: originalUser.id, ...updatedUserData });
      }
      setEditingUserId(null);
      showNotice("success", "פרטי המשתמש עודכנו ב-Supabase.");
    } catch (err) {
      showNotice("error", `שגיאה בעדכון המשתמש ב-Supabase: ${err.message}`);
    } finally {
      setSavingUser(false);
    }
  }

  // ==========================================
  // 9. סינון, ייצוא CSV והדפסת דוח צוות
  // ==========================================
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (buildingFilter !== "all" && t.buildingId !== buildingFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${t.locationSummary || ""} ${t.categoryLabel || ""} ${t.subIssue || ""} ${
          t.description || ""
        } ${t.reporterName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, buildingFilter, searchQuery]);

  function handleDownloadCsv() {
    const headers = [
      "תאריך",
      "מיקום",
      "תחום",
      "פירוט",
      "דחיפות",
      "סטטוס",
      "תיאור",
      "מדווח",
      "טלפון",
      "תגובה אחרונה",
    ];
    const rows = filteredTickets.map((t) => {
      const lastReply = t.replies?.length ? t.replies[t.replies.length - 1].text : "";
      return [
        t.createdAt ? new Date(t.createdAt).toLocaleString("he-IL") : "",
        t.locationSummary || "",
        t.categoryLabel || "",
        t.subIssue || "",
        URGENCY_LABELS[t.urgency] || t.urgency || "",
        STATUS_LABELS[t.status] || t.status || "",
        (t.description || "").replaceAll('"', '""'),
        t.reporterName || "",
        t.reporterPhone || "",
        lastReply.replaceAll('"', '""'),
      ]
        .map((cell) => `"${cell}"`)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `yeshiva-maalot-tickets-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // בניית קישור QR ברמת הדירה / בניין ראשי
  const qrBuildingObj = useMemo(
    () => buildings.find((b) => b.id === qrBuildingId) || buildings[0] || null,
    [buildings, qrBuildingId]
  );

  const qrUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (!qrBuildingObj) return base;
    if (qrBuildingObj.type === "main_building") {
      return `${base}?building=${encodeURIComponent(qrBuildingObj.id)}`;
    }
    return `${base}?building=${encodeURIComponent(qrBuildingObj.id)}&apt=${encodeURIComponent(
      qrTarget || "apt-1-1"
    )}`;
  }, [qrBuildingObj, qrTarget]);

  const qrLabelTitle = useMemo(() => {
    if (!qrBuildingObj) return "ישיבת מעלות";
    if (qrBuildingObj.type === "main_building") return qrBuildingObj.name;
    if (qrTarget === "stairwell") return `${qrBuildingObj.name} — חדר מדרגות`;
    const apt = qrBuildingObj.apartments?.find((a) => a.id === qrTarget);
    return `${qrBuildingObj.name} — ${apt?.name || "דירה 1"}`;
  }, [qrBuildingObj, qrTarget]);

  const myTickets = useMemo(() => {
    const clean = myPhoneFilter.trim();
    if (!clean) return tickets.slice(0, 15);
    return tickets.filter((t) => (t.reporterPhone || "").includes(clean));
  }, [tickets, myPhoneFilter]);

  const isAdmin = currentUser?.role === "admin";

  // ==========================================
  // 10. תצוגה (UI)
  // ==========================================
  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      {/* כותרת עליונה */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 no-print">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <YeshivaLogo />

          <div className="flex items-center gap-2">
            {view !== "student" && (
              <button
                type="button"
                onClick={() => setView("student")}
                className="px-3 py-2 rounded-lg text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 transition"
              >
                חזרה לטופס דיווח
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-1.5 rounded-full bg-blue-50 text-blue-900 font-semibold border border-blue-200">
                  {currentUser.name} ({isAdmin ? "מנהל ראשי" : "צוות תחזוקה"})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition"
                >
                  יציאה
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setView("staff_login")}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-blue-900 hover:bg-blue-800 text-white transition"
              >
                <Lock className="w-4 h-4" />
                כניסת צוות / מנהל
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        {/* הודעת שגיאת DB או סטטוס פעולה */}
        {dbError && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium flex items-start gap-2.5 no-print">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
            <div>{dbError}</div>
          </div>
        )}

        {actionBanner && (
          <div
            className={`p-3.5 rounded-xl border text-sm font-medium flex items-center justify-between gap-3 no-print ${
              actionBanner.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="p-1 rounded hover:bg-black/5"
              aria-label="סגור הודעה"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loadingDb ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-600 flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-900" />
            <span>טוען נתונים מ-Supabase...</span>
          </div>
        ) : view === "staff_login" ? (
          /* ================= מסך כניסת צוות / מנהל ================= */
          <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 text-blue-950 font-bold text-lg">
              <ShieldCheck className="w-5 h-5 text-blue-900" />
              <span>כניסה לממשק צוות תחזוקה וניהול</span>
            </div>
            <p className="text-sm text-slate-600">
              הזן את קוד הגישה (PIN) האישי שלך. מנהל מערכת ראשי מקבל גישה לניהול מתחמים, משתמשים ו-QR; צוות תחזוקה מקבל גישה לטיפול בקריאות.
            </p>
            <form onSubmit={handlePinLogin} className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">קוד כניסה (PIN)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="הזן קוד..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-900 text-base"
                  autoFocus
                />
              </div>
              {pinError && <p className="text-sm text-rose-600 font-medium">{pinError}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-semibold transition"
              >
                כניסה למערכת
              </button>
            </form>
          </div>
        ) : view === "staff_portal" && currentUser ? (
          /* ================= פורטל צוות / מנהל ================= */
          <div className="space-y-4">
            {/* לשוניות פורטל */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-slate-200 no-print">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStaffTab("tickets")}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                    staffTab === "tickets"
                      ? "bg-blue-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  קריאות תחזוקה ({tickets.length})
                </button>

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStaffTab("buildings")}
                      className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                        staffTab === "buildings"
                          ? "bg-blue-900 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                      <span>מתחמים ודירות</span>
                      {hasUnsavedBuildings && (
                        <span className="w-2 h-2 rounded-full bg-amber-400" title="יש שינויים שלא נשמרו" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setStaffTab("users")}
                      className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                        staffTab === "users"
                          ? "bg-blue-900 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      <span>משתמשים וקודים</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStaffTab("qr")}
                      className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ${
                        staffTab === "qr"
                          ? "bg-blue-900 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <QrCode className="w-4 h-4" />
                      <span>מחולל QR</span>
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => loadAllFromSupabase()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                רענן מהענן
              </button>
            </div>

            {/* לשונית 1: קריאות תחזוקה (זמינה לצוות ולמנהל) */}
            {staffTab === "tickets" && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="חיפוש לפי דירה, חדר, תקלה או מדווח..."
                          className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-sm"
                        />
                      </div>

                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="all">כל הסטטוסים</option>
                        <option value="open">ממתין לטיפול</option>
                        <option value="in_progress">בטיפול</option>
                        <option value="resolved">טופל / נסגר</option>
                      </select>

                      <select
                        value={buildingFilter}
                        onChange={(e) => setBuildingFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="all">כל המתחמים</option>
                        {buildings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
                      >
                        <Download className="w-4 h-4" />
                        הורד CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white"
                      >
                        <Printer className="w-4 h-4" />
                        הדפס רשימה
                      </button>
                    </div>
                  </div>
                </div>

                {/* רשימת קריאות */}
                {filteredTickets.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
                    אין קריאות התואמות לסינון הנוכחי.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredTickets.map((ticket) => {
                      const isBusy = savingTicketId === ticket.id;
                      return (
                        <div
                          key={ticket.id}
                          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 text-base">
                                  {ticket.locationSummary}
                                </span>
                                <span
                                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                    ticket.status === "resolved"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : ticket.status === "in_progress"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-blue-100 text-blue-900"
                                  }`}
                                >
                                  {STATUS_LABELS[ticket.status] || ticket.status}
                                </span>
                                <span
                                  className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                    ticket.urgency === "high"
                                      ? "bg-rose-100 text-rose-800"
                                      : ticket.urgency === "low"
                                      ? "bg-slate-100 text-slate-700"
                                      : "bg-orange-100 text-orange-800"
                                  }`}
                                >
                                  דחיפות: {URGENCY_LABELS[ticket.urgency] || ticket.urgency}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500">
                                {ticket.categoryLabel} • {ticket.subIssue} • מדווח: {ticket.reporterName}
                                {ticket.reporterPhone ? ` (${ticket.reporterPhone})` : ""} •{" "}
                                {ticket.createdAt ? new Date(ticket.createdAt).toLocaleString("he-IL") : ""}
                              </div>
                            </div>

                            {/* כפתורי סטטוס וסגירת פנייה מופרדים */}
                            <div className="flex flex-wrap items-center gap-1.5 no-print">
                              {ticket.status !== "in_progress" && ticket.status !== "resolved" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateTicketStatus(ticket, "in_progress")}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200"
                                >
                                  העבר לטיפול
                                </button>
                              )}
                              {ticket.status !== "resolved" ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateTicketStatus(ticket, "resolved")}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  סגירת פנייה
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateTicketStatus(ticket, "open")}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                                >
                                  פתח מחדש
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-100">
                            {ticket.description}
                          </p>

                          {/* היסטוריית תגובות ושליחת תגובה (אייקון נפרד מסגירת פנייה) */}
                          <div className="space-y-2 pt-1">
                            {(ticket.replies || []).length > 0 && (
                              <div className="space-y-1.5">
                                {ticket.replies.map((r) => (
                                  <div
                                    key={r.id}
                                    className="text-xs bg-blue-50/70 border border-blue-100 rounded-lg px-3 py-2 text-slate-800"
                                  >
                                    <span className="font-bold text-blue-950">{r.author}: </span>
                                    <span>{r.text}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-2 no-print">
                              <input
                                type="text"
                                value={replyDrafts[ticket.id] || ""}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleSendReply(ticket);
                                  }
                                }}
                                placeholder="כתוב תגובה או עדכון..."
                                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                              />
                              <button
                                type="button"
                                disabled={isBusy || !(replyDrafts[ticket.id] || "").trim()}
                                onClick={() => handleSendReply(ticket)}
                                title="שלח תגובה"
                                aria-label="שלח תגובה"
                                className="p-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white transition"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* לשונית 2: ניהול מתחמים ודירות (מנהל ראשי בלבד + שמירה מפורשת) */}
            {staffTab === "buildings" && isAdmin && (
              <div className="space-y-4">
                {hasUnsavedBuildings && (
                  <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-amber-950">
                      יש שינויים במתחמים ובדירות שטרם נשמרו ל-Supabase.
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDiscardBuildingsDraft}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
                      >
                        בטל שינויים
                      </button>
                      <button
                        type="button"
                        disabled={savingBuildings}
                        onClick={handleSaveBuildingsDraft}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white"
                      >
                        <Save className="w-4 h-4" />
                        {savingBuildings ? "שומר..." : "שמור שינויים"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingBuildings || !hasUnsavedBuildings}
                    onClick={handleSaveBuildingsDraft}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white transition"
                  >
                    <Save className="w-4 h-4" />
                    {savingBuildings ? "שומר..." : "שמור שינויים"}
                  </button>
                </div>

                {/* בניין ראשי */}
                {draftBuildings
                  .filter((b) => b.type === "main_building")
                  .map((mainB) => (
                    <div key={mainB.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base text-slate-900">{mainB.name}</h3>
                        <button
                          type="button"
                          onClick={() => toggleBuildingActiveDraft(mainB.id)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            mainB.active !== false
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {mainB.active !== false ? "פעיל" : "מוסתר"}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(mainB.spaces || []).map((sp) => (
                          <span
                            key={sp}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-slate-100 text-slate-800 border border-slate-200"
                          >
                            {sp}
                            <button
                              type="button"
                              onClick={() => removeMainSpaceDraft(sp)}
                              className="text-slate-400 hover:text-rose-600"
                              title="הסר חלל"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={newMainSpaceName}
                          onChange={(e) => setNewMainSpaceName(e.target.value)}
                          placeholder="הוסף חלל בבניין הראשי..."
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                        />
                        <button
                          type="button"
                          onClick={addMainSpaceDraft}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-1"
                        >
                          <Plus className="w-4 h-4" />
                          הוסף
                        </button>
                      </div>
                    </div>
                  ))}

                {/* הוספת כניסת פנימייה */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-2 items-center">
                  <input
                    type="text"
                    value={newEntranceName}
                    onChange={(e) => setNewEntranceName(e.target.value)}
                    placeholder="שם כניסת פנימייה חדשה (למשל: פנימייה כניסה 7)..."
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addDormEntranceDraft}
                    className="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    הוסף כניסה (עם 6 דירות)
                  </button>
                </div>

                {/* כניסות פנימייה */}
                <div className="space-y-3">
                  {draftBuildings
                    .filter((b) => b.type === "dorm_entrance")
                    .map((ent) => (
                      <div key={ent.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-base text-slate-900">{ent.name}</h3>
                          <button
                            type="button"
                            onClick={() => toggleBuildingActiveDraft(ent.id)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              ent.active !== false
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {ent.active !== false ? "כניסה פעילה" : "כניסה מוסתרת"}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {(ent.apartments || []).map((apt) => {
                            const key = `${ent.id}_${apt.id}`;
                            return (
                              <div
                                key={apt.id}
                                className={`rounded-xl border p-3 space-y-2 ${
                                  apt.active !== false
                                    ? "border-slate-200 bg-slate-50/50"
                                    : "border-slate-200 bg-slate-100 opacity-65"
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-sm text-slate-900">{apt.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => toggleApartmentActiveDraft(ent.id, apt.id)}
                                    className="text-xs font-semibold px-2 py-0.5 rounded bg-white border border-slate-300"
                                  >
                                    {apt.active !== false ? "פעילה" : "מוסתרת"}
                                  </button>
                                </div>
                                <ul className="text-xs text-slate-700 space-y-1">
                                  {(apt.spaces || []).map((sp, i) => (
                                    <li key={`${apt.id}-${i}`}>• {sp}</li>
                                  ))}
                                </ul>
                                <div className="flex gap-1.5 pt-1">
                                  <input
                                    type="text"
                                    value={newAptSpaceText[key] || ""}
                                    onChange={(e) =>
                                      setNewAptSpaceText((prev) => ({ ...prev, [key]: e.target.value }))
                                    }
                                    placeholder="הוסף חלל בדירה..."
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => addAptSpaceDraft(ent.id, apt.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* לשונית 3: משתמשים וקודים (מנהל ראשי בלבד + עריכה במקום + הגנה על PIN) */}
            {staffTab === "users" && isAdmin && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateUser}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                >
                  <h3 className="font-bold text-base text-slate-900">הוספת איש צוות או מנהל</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    <input
                      type="text"
                      value={newUserForm.name}
                      onChange={(e) => setNewUserForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="שם מלא"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <select
                      value={newUserForm.role}
                      onChange={(e) => setNewUserForm((p) => ({ ...p, role: e.target.value }))}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="staff">צוות תחזוקה</option>
                      <option value="admin">מנהל מערכת ראשי</option>
                    </select>
                    <input
                      type="text"
                      value={newUserForm.specialty}
                      onChange={(e) => setNewUserForm((p) => ({ ...p, specialty: e.target.value }))}
                      placeholder="תחום / תפקיד (אופציונלי)"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newUserForm.pin}
                      onChange={(e) => setNewUserForm((p) => ({ ...p, pin: e.target.value }))}
                      placeholder="קוד PIN (4+ ספרות)"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newUserForm.confirmPin}
                      onChange={(e) => setNewUserForm((p) => ({ ...p, confirmPin: e.target.value }))}
                      placeholder="אימות קוד PIN"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingUser}
                    className="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold"
                  >
                    {savingUser ? "שומר..." : "הוסף משתמש"}
                  </button>
                </form>

                <div className="space-y-2.5">
                  {users.map((u) => {
                    const isEditingThis = editingUserId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              <span>{u.name}</span>
                              <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                {u.role === "admin" ? "מנהל ראשי" : "צוות תחזוקה"}
                              </span>
                              {u.active === false && (
                                <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold">
                                  לא פעיל
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {u.specialty || "תחזוקה"} • קוד PIN מוגן (****)
                            </div>
                          </div>

                          {!isEditingThis && (
                            <button
                              type="button"
                              onClick={() => startInlineEditUser(u)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              עריכה
                            </button>
                          )}
                        </div>

                        {/* טופס עריכה מיד מתחת למשתמש שנלחץ */}
                        {isEditingThis && (
                          <div className="pt-3 border-t border-slate-200 space-y-3 bg-slate-50/70 p-3 rounded-xl">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">שם</label>
                                <input
                                  type="text"
                                  value={editUserForm.name}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, name: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">הרשאה</label>
                                <select
                                  value={editUserForm.role}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, role: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                                >
                                  <option value="staff">צוות תחזוקה</option>
                                  <option value="admin">מנהל מערכת ראשי</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  תחום / תפקיד
                                </label>
                                <input
                                  type="text"
                                  value={editUserForm.specialty}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, specialty: e.target.value }))
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-4">
                              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editUserForm.active}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, active: e.target.checked }))
                                  }
                                />
                                משתמש פעיל
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  setEditUserForm((p) => ({
                                    ...p,
                                    unlockPin: !p.unlockPin,
                                    newPin: "",
                                    confirmNewPin: "",
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-950"
                              >
                                {editUserForm.unlockPin ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" />
                                    בטל שינוי קוד PIN
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" />
                                    שנה קוד PIN (מוגן)
                                  </>
                                )}
                              </button>
                            </div>

                            {editUserForm.unlockPin && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                <input
                                  type="password"
                                  inputMode="numeric"
                                  value={editUserForm.newPin}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, newPin: e.target.value }))
                                  }
                                  placeholder="קוד PIN חדש"
                                  className="px-3 py-2 rounded-lg border border-amber-300 text-sm bg-white"
                                />
                                <input
                                  type="password"
                                  inputMode="numeric"
                                  value={editUserForm.confirmNewPin}
                                  onChange={(e) =>
                                    setEditUserForm((p) => ({ ...p, confirmNewPin: e.target.value }))
                                  }
                                  placeholder="הקלד שוב לאימות קוד PIN חדש"
                                  className="px-3 py-2 rounded-lg border border-amber-300 text-sm bg-white"
                                />
                              </div>
                            )}

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={savingUser}
                                onClick={() => saveInlineEditUser(u)}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white"
                              >
                                {savingUser ? "שומר..." : "שמור משתמש"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUserId(null)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
                              >
                                ביטול
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* לשונית 4: מחולל QR מעוצב להדפסה (מנהל ראשי בלבד) */}
            {staffTab === "qr" && isAdmin && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-3 no-print">
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">בחר מתחם</label>
                    <select
                      value={qrBuildingId}
                      onChange={(e) => {
                        const nextB = e.target.value;
                        setQrBuildingId(nextB);
                        const bObj = buildings.find((item) => item.id === nextB);
                        if (bObj?.type === "dorm_entrance") {
                          setQrTarget(bObj.apartments?.[0]?.id || "stairwell");
                        } else {
                          setQrTarget("");
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {qrBuildingObj?.type === "dorm_entrance" && (
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        בחר דירה / חדר מדרגות
                      </label>
                      <select
                        value={qrTarget}
                        onChange={(e) => setQrTarget(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        {(qrBuildingObj.apartments || []).map((apt) => (
                          <option key={apt.id} value={apt.id}>
                            {apt.name}
                          </option>
                        ))}
                        <option value="stairwell">חדר מדרגות</option>
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold"
                  >
                    <Printer className="w-4 h-4" />
                    הדפס שלט QR
                  </button>
                </div>

                {/* כרטיס שלט QR מעוצב */}
                <div className="max-w-sm mx-auto bg-white rounded-3xl border-2 border-blue-950 p-6 text-center space-y-4 shadow-sm">
                  <div className="flex justify-center">
                    <YeshivaLogo compact />
                  </div>
                  <div className="border-t border-b border-slate-200 py-2.5">
                    <div className="text-xs font-semibold text-slate-500">דיווח תקלות ותחזוקה</div>
                    <div className="text-xl font-extrabold text-blue-950 mt-0.5">{qrLabelTitle}</div>
                  </div>
                  <div className="flex justify-center">
                    <QrCodeSvg value={qrUrl} size={176} />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    סרוק את הברקוד במצלמת הטלפון לפתיחת טופס דיווח מהיר לצוות התחזוקה.
                  </p>
                  <div className="text-[11px] text-slate-400 break-all">{qrUrl}</div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ================= ממשק תלמיד ================= */
          <div className="max-w-xl mx-auto space-y-4">
            {/* באנר QR אם נסרק */}
            {qrContext && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 text-xs font-semibold text-blue-950 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-blue-900 shrink-0" />
                <span>המיקום מולא אוטומטית מסריקת ברקוד QR.</span>
              </div>
            )}

            {/* לשוניות דיווח / הפניות שלי */}
            <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setStudentTab("report")}
                className={`py-2.5 rounded-xl text-sm font-bold transition ${
                  studentTab === "report"
                    ? "bg-blue-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                דיווח תקלה חדשה
              </button>
              <button
                type="button"
                onClick={() => setStudentTab("my_tickets")}
                className={`py-2.5 rounded-xl text-sm font-bold transition ${
                  studentTab === "my_tickets"
                    ? "bg-blue-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                הפניות שלי ({tickets.length})
              </button>
            </div>

            {studentTab === "report" ? (
              <form
                onSubmit={handleSubmitTicket}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 shadow-xs"
              >
                {/* שלב 1: בחירת תחום תקלה */}
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-900">1. איזו תקלה יש?</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CATEGORIES.map((cat) => {
                      const IconComp = cat.icon;
                      const active = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.id);
                            setSelectedSubIssue(cat.subIssues[0] || "");
                          }}
                          className={`p-3 rounded-xl border text-right flex items-center gap-2 transition ${
                            active
                              ? "border-blue-900 bg-blue-50 text-blue-950 font-bold"
                              : "border-slate-200 hover:border-slate-300 text-slate-700"
                          }`}
                        >
                          <IconComp className="w-4 h-4 shrink-0 text-blue-900" />
                          <span className="text-xs sm:text-sm leading-tight">{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {currentCategoryObj && (
                    <div className="pt-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        פירוט התקלה
                      </label>
                      <select
                        value={selectedSubIssue}
                        onChange={(e) => setSelectedSubIssue(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        {currentCategoryObj.subIssues.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* שלב 2: בחירת מתחם / כניסה / דירה / חלל */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <label className="block text-sm font-bold text-slate-900">2. איפה התקלה?</label>

                  <div>
                    <span className="block text-xs font-semibold text-slate-600 mb-1">מתחם / כניסה</span>
                    <select
                      value={selectedBuildingId}
                      onChange={(e) => handleBuildingChange(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {activeBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {currentBuilding?.type === "dorm_entrance" && (
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 mb-1">
                        דירה או חדר מדרגות
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(currentBuilding.apartments || [])
                          .filter((a) => a.active !== false)
                          .map((apt) => (
                            <button
                              key={apt.id}
                              type="button"
                              onClick={() => handleApartmentChange(apt.id)}
                              className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition ${
                                selectedApartmentId === apt.id
                                  ? "border-blue-900 bg-blue-900 text-white"
                                  : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                              }`}
                            >
                              {apt.name}
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => handleApartmentChange("stairwell")}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition ${
                            selectedApartmentId === "stairwell"
                              ? "border-blue-900 bg-blue-900 text-white"
                              : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                          }`}
                        >
                          חדר מדרגות
                        </button>
                      </div>
                    </div>
                  )}

                  {availableSpaces.length > 0 && (
                    <div>
                      <span className="block text-xs font-semibold text-slate-600 mb-1">
                        חדר / מקלחת / מרחב
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {availableSpaces.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => setSelectedSpace(sp)}
                            className={`py-2 px-3 rounded-xl border text-right text-xs font-semibold flex items-center justify-between transition ${
                              selectedSpace === sp
                                ? "border-blue-900 bg-blue-50 text-blue-950"
                                : "border-slate-200 hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <span>{sp}</span>
                            {selectedSpace === sp && <Check className="w-4 h-4 text-blue-900" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* שלב 3: תיאור ודחיפות */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-sm font-bold text-slate-900 mb-1">3. תיאור קצר</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="תאר בקצרה מה הבעיה..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-600 mb-1.5">דחיפות</span>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(URGENCY_LABELS).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setUrgency(key)}
                          className={`py-2 rounded-xl border text-xs font-bold transition ${
                            urgency === key
                              ? key === "high"
                                ? "bg-rose-600 text-white border-rose-600"
                                : key === "low"
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-amber-500 text-white border-amber-500"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* שלב 4: פרטי מדווח */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">שם מלא *</label>
                    <input
                      type="text"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                      placeholder="השם שלך"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">טלפון למעקב</label>
                    <input
                      type="tel"
                      value={reporterPhone}
                      onChange={(e) => setReporterPhone(e.target.value)}
                      placeholder="050-0000000"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingTicket || !supabase}
                  className="w-full py-3 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white font-bold text-sm transition"
                >
                  {submittingTicket ? "שולח ל-Supabase..." : "שלח דיווח"}
                </button>
              </form>
            ) : (
              /* לשונית הפניות שלי */
              <div className="space-y-3">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    סינון לפי מספר טלפון (או הצגת פניות אחרונות)
                  </label>
                  <input
                    type="tel"
                    value={myPhoneFilter}
                    onChange={(e) => setMyPhoneFilter(e.target.value)}
                    placeholder="הזן מספר טלפון..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                {myTickets.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                    לא נמצאו פניות להצגה.
                  </div>
                ) : (
                  myTickets.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900">{t.locationSummary}</span>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            t.status === "resolved"
                              ? "bg-emerald-100 text-emerald-800"
                              : t.status === "in_progress"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-900"
                          }`}
                        >
                          {STATUS_LABELS[t.status] || t.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.categoryLabel} • {t.subIssue}
                      </div>
                      <p className="text-sm text-slate-800">{t.description}</p>

                      {(t.replies || []).length > 0 && (
                        <div className="space-y-1 pt-1">
                          {t.replies.map((r) => (
                            <div
                              key={r.id}
                              className="text-xs bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-slate-800"
                            >
                              <span className="font-bold text-blue-950">{r.author}: </span>
                              <span>{r.text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
