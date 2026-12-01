import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { api } from "../lib/api.js";
import {
  cloneBuildings,
  createApartment,
  createEntrance,
  isSameBuildings,
  nextApartmentNumber,
  normalizeBuildings,
  validateBuildings,
} from "../lib/buildings.js";

export default function BuildingsTab({ session, buildings, onSaved, onDirtyChange, notify }) {
  const { run } = session;
  const [draft, setDraft] = useState(() => cloneBuildings(buildings));
  const [saving, setSaving] = useState(false);
  const [newEntranceName, setNewEntranceName] = useState("");
  const [newEntranceApts, setNewEntranceApts] = useState(6);
  const [newSpace, setNewSpace] = useState({});
  const lastSynced = useRef(buildings);

  const dirty = useMemo(() => !isSameBuildings(draft, buildings), [draft, buildings]);

  // אם הנתונים מהשרת התרעננו ואין שינויים לא שמורים — מסנכרנים את הטיוטה
  useEffect(() => {
    if (isSameBuildings(draft, lastSynced.current)) setDraft(cloneBuildings(buildings));
    lastSynced.current = buildings;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildings]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const updateBuilding = (id, fn) => setDraft((prev) => prev.map((b) => (b.id === id ? fn(b) : b)));
  const updateApartment = (bId, aId, fn) =>
    updateBuilding(bId, (b) => ({ ...b, apartments: b.apartments.map((a) => (a.id === aId ? fn(a) : a)) }));

  function addEntrance() {
    const name = newEntranceName.trim();
    if (!name) return notify("error", "הזן שם לכניסה החדשה.");
    const count = Math.min(Math.max(parseInt(newEntranceApts, 10) || 0, 0), 20);
    setDraft((prev) => [...prev, createEntrance(name, prev, count)]);
    setNewEntranceName("");
  }

  function addApartment(bId) {
    setDraft((prev) => {
      const number = nextApartmentNumber(prev);
      return prev.map((b) => (b.id === bId ? { ...b, apartments: [...b.apartments, createApartment(number)] } : b));
    });
  }

  function removeApartment(bId, apt) {
    if (!window.confirm(`להסיר את "${apt.name}"?\nקודי QR שהודפסו עבורה יפסיקו לעבוד. קריאות קיימות יישמרו. כדי רק להסתיר אותה זמנית, השתמש במתג "פעילה".`)) return;
    updateBuilding(bId, (b) => ({ ...b, apartments: b.apartments.filter((a) => a.id !== apt.id) }));
  }

  function addSpace(bId, aId) {
    const key = `${bId}/${aId || ""}`;
    const value = (newSpace[key] || "").trim();
    if (!value) return;
    const add = (spaces) => (spaces.includes(value) ? spaces : [...spaces, value]);
    if (aId) updateApartment(bId, aId, (a) => ({ ...a, spaces: add(a.spaces) }));
    else updateBuilding(bId, (b) => ({ ...b, spaces: add(b.spaces) }));
    setNewSpace((p) => ({ ...p, [key]: "" }));
  }

  function removeSpace(bId, aId, space) {
    if (aId) updateApartment(bId, aId, (a) => ({ ...a, spaces: a.spaces.filter((s) => s !== space) }));
    else updateBuilding(bId, (b) => ({ ...b, spaces: b.spaces.filter((s) => s !== space) }));
  }

  async function save() {
    const problems = validateBuildings(draft);
    if (problems.length) return notify("error", `לא ניתן לשמור: ${problems[0]}`);
    setSaving(true);
    try {
      const saved = normalizeBuildings(await run((t) => api.saveBuildings(t, draft)));
      onSaved(saved);
      setDraft(cloneBuildings(saved));
      notify("success", "המתחמים והדירות נשמרו. הטופס וקודי ה-QR מעודכנים.");
    } catch (err) {
      if (err.code !== "unauthorized") notify("error", `השמירה נכשלה. ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  const main = draft.filter((b) => b.type === "main_building");
  const entrances = draft.filter((b) => b.type === "dorm_entrance");

  return (
    <div className="space-y-4">
      <div
        className={`sticky top-[4.25rem] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 ${
          dirty ? "border-amber-300 bg-amber-50" : "border-brand-100 bg-white"
        }`}
      >
        <span className={`text-sm font-semibold ${dirty ? "text-amber-950" : "text-brand-600"}`}>
          {dirty ? "יש שינויים שלא נשמרו." : "אין שינויים לא שמורים."}
        </span>
        <div className="flex gap-2">
          <button type="button" disabled={!dirty || saving} onClick={() => setDraft(cloneBuildings(buildings))} className="btn btn-soft btn-sm">
            בטל שינויים
          </button>
          <button type="button" disabled={!dirty || saving} onClick={save} className="btn btn-primary btn-sm">
            <Save className="h-4 w-4" />
            {saving ? "שומר..." : "שמור שינויים"}
          </button>
        </div>
      </div>

      {main.map((b) => (
        <section key={b.id} className="card space-y-3 p-4">
          <HeaderRow
            building={b}
            onName={(name) => updateBuilding(b.id, (x) => ({ ...x, name }))}
            onToggle={() => updateBuilding(b.id, (x) => ({ ...x, active: !x.active }))}
            activeLabel="פעיל"
            hiddenLabel="מוסתר"
          />
          <SpaceChips spaces={b.spaces} onRemove={(s) => removeSpace(b.id, null, s)} />
          <SpaceAdder
            value={newSpace[`${b.id}/`] || ""}
            onChange={(v) => setNewSpace((p) => ({ ...p, [`${b.id}/`]: v }))}
            onAdd={() => addSpace(b.id, null)}
            placeholder="הוסף חלל בבניין הראשי..."
          />
        </section>
      ))}

      <div className="card flex flex-wrap items-end gap-2 p-4">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="ne-name" className="label">
            כניסת פנימייה חדשה
          </label>
          <input id="ne-name" value={newEntranceName} onChange={(e) => setNewEntranceName(e.target.value)} placeholder="למשל: פנימייה כניסה 7" className="field" />
        </div>
        <div className="w-28">
          <label htmlFor="ne-apts" className="label">
            מספר דירות
          </label>
          <input id="ne-apts" type="number" min={0} max={20} value={newEntranceApts} onChange={(e) => setNewEntranceApts(e.target.value)} className="field" />
        </div>
        <button type="button" onClick={addEntrance} className="btn btn-primary">
          <Plus className="h-4 w-4" />
          הוסף כניסה
        </button>
      </div>

      {entrances.map((ent) => (
        <section key={ent.id} className="card space-y-3 p-4">
          <HeaderRow
            building={ent}
            onName={(name) => updateBuilding(ent.id, (x) => ({ ...x, name }))}
            onToggle={() => updateBuilding(ent.id, (x) => ({ ...x, active: !x.active }))}
            activeLabel="כניסה פעילה"
            hiddenLabel="כניסה מוסתרת"
          />
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-700">
              <input
                type="checkbox"
                checked={ent.hasStairwell}
                onChange={(e) => updateBuilding(ent.id, (x) => ({ ...x, hasStairwell: e.target.checked }))}
              />
              יש חדר מדרגות לדיווח
            </label>
            <button type="button" onClick={() => addApartment(ent.id)} className="btn btn-soft btn-sm">
              <Plus className="h-3.5 w-3.5" />
              הוסף דירה
            </button>
            <span className="text-xs text-brand-400">מזהה: {ent.id}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {ent.apartments.map((apt) => {
              const key = `${ent.id}/${apt.id}`;
              return (
                <div key={apt.id} className={`space-y-2 rounded-xl border p-3 ${apt.active ? "border-brand-100 bg-paper" : "border-brand-100 bg-brand-50 opacity-70"}`}>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={apt.name}
                      onChange={(e) => updateApartment(ent.id, apt.id, (a) => ({ ...a, name: e.target.value }))}
                      className="field px-2.5 py-1.5 font-bold"
                      aria-label={`שם הדירה ${apt.id}`}
                    />
                    <button
                      type="button"
                      onClick={() => updateApartment(ent.id, apt.id, (a) => ({ ...a, active: !a.active }))}
                      className="btn btn-soft btn-sm shrink-0"
                      aria-pressed={apt.active}
                    >
                      {apt.active ? "פעילה" : "מוסתרת"}
                    </button>
                    <button type="button" onClick={() => removeApartment(ent.id, apt)} className="btn btn-danger btn-sm shrink-0 px-2" aria-label={`הסר את ${apt.name}`} title="הסר דירה">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] text-brand-400">מזהה: {apt.id}</div>
                  <SpaceChips spaces={apt.spaces} onRemove={(s) => removeSpace(ent.id, apt.id, s)} small />
                  <SpaceAdder
                    value={newSpace[key] || ""}
                    onChange={(v) => setNewSpace((p) => ({ ...p, [key]: v }))}
                    onAdd={() => addSpace(ent.id, apt.id)}
                    placeholder="הוסף חלל..."
                    small
                  />
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function HeaderRow({ building, onName, onToggle, activeLabel, hiddenLabel }) {
  return (
    <div className="flex items-center gap-2">
      <input value={building.name} onChange={(e) => onName(e.target.value)} className="field font-display text-lg font-black" aria-label="שם המתחם" />
      <button type="button" onClick={onToggle} aria-pressed={building.active} className={`btn btn-sm shrink-0 ${building.active ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "bg-slate-200 text-slate-600 hover:bg-slate-300"}`}>
        {building.active ? activeLabel : hiddenLabel}
      </button>
    </div>
  );
}

function SpaceChips({ spaces, onRemove, small = false }) {
  if (!spaces.length) return <p className="text-xs font-medium text-rose-700">אין חללים. אי אפשר לדווח על המקום הזה.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {spaces.map((s) => (
        <span key={s} className={`inline-flex items-center gap-1 rounded-full border border-brand-100 bg-white text-brand-800 ${small ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"}`}>
          {s}
          <button type="button" onClick={() => onRemove(s)} className="text-brand-300 hover:text-rose-600" aria-label={`הסר את ${s}`}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

function SpaceAdder({ value, onChange, onAdd, placeholder, small = false }) {
  return (
    <div className="flex gap-1.5">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onAdd();
          }
        }}
        placeholder={placeholder}
        className={`field ${small ? "px-2.5 py-1.5 text-xs" : ""}`}
      />
      <button type="button" onClick={onAdd} className="btn btn-primary btn-sm shrink-0" aria-label="הוסף חלל">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
