import { useState, useEffect, useCallback } from "react";
import { loadData, saveData } from "./supabase.js";

// ─── Constants ────────────────────────────────────────────────────────────────
const DEFAULT_ROOMS = [
  { id: "ch101", label: "Chambre 101" },
  { id: "ch102", label: "Chambre 102" },
  { id: "ch103", label: "Chambre 103" },
  { id: "ch104", label: "Chambre 104" },
  { id: "ch203", label: "Chambre 203" },
  { id: "ch205", label: "Chambre 205" },
  { id: "ch206", label: "Chambre 206" },
  { id: "ch207", label: "Chambre 207" },
  { id: "ch308", label: "Chambre 308" },
  { id: "ch309", label: "Chambre 309" },
  { id: "ch310", label: "Chambre 310" },
  { id: "ch311", label: "Chambre 311" },
  { id: "ch312", label: "Chambre 312" },
  { id: "ch413", label: "Chambre 413" },
  { id: "ch414", label: "Chambre 414" },
  { id: "ch415", label: "Chambre 415" },
  { id: "ch416", label: "Chambre 416" },
  { id: "ch417", label: "Chambre 417" },
];

const DEFAULT_STAFF = [
  { id: "malick",    name: "Malick",    role: "Éducateur",            canTour: true },
  { id: "pauline",   name: "Pauline",   role: "Éducatrice",           canTour: true },
  { id: "shannon",   name: "Shannon",   role: "Éducatrice",           canTour: true },
  { id: "mady",      name: "Mady",      role: "Accompagnateur social", canTour: true },
  { id: "abdoulaye", name: "Abdoulaye", role: "Coordinateur",         canTour: false },
];

const CRITERIA_GROUPS = [
  {
    id: "proprete", label: "Propreté générale", color: "#3b82f6",
    items: [
      { id: "sol",      label: "Sol",      icon: "🧹" },
      { id: "poubelle", label: "Poubelle", icon: "🗑" },
      { id: "odeur",    label: "Odeur",    icon: "💨" },
    ]
  },
  {
    id: "interdit", label: "Interdit", color: "#f43f5e",
    items: [
      { id: "nourriture",  label: "Nourriture",  icon: "🍱" },
      { id: "vaisselle",   label: "Vaisselle",   icon: "🍽" },
      { id: "cigarette",   label: "Cigarette",   icon: "🚬" },
    ]
  },
  {
    id: "chambre", label: "Chambre", color: "#7c3aed",
    items: [
      { id: "vetements", label: "Vêtements", icon: "👕" },
      { id: "lit",       label: "Lit",       icon: "🛏" },
      { id: "bureau",    label: "Bureau",    icon: "🖥" },
    ]
  },
  {
    id: "sdb", label: "Salle de bain", color: "#0ea5e9",
    items: [
      { id: "lavabo",     label: "Lavabo",     icon: "🚿" },
      { id: "douche",     label: "Douche",     icon: "🛁" },
      { id: "serviette",  label: "Serviette",  icon: "🧺" },
      { id: "tapis",      label: "Tapis",      icon: "🟫" },
    ]
  },
];

// Flat list for backward compat
const CRITERIA = CRITERIA_GROUPS.flatMap(g => g.items);

const ETAT_LABELS = { bon: "Bon", moyen: "À améliorer", mauvais: "Problème" };
const ETAT_COLORS = { bon: "#10b981", moyen: "#f59e0b", mauvais: "#f43f5e" };
const ETAT_BG    = { bon: "#f0fdf8", moyen: "#fffbeb", mauvais: "#fff1f2" };

function getWeekKey(date = new Date()) {
  const d = new Date(date);
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() - d.getDay() + 1); // Monday
  return d.toISOString().slice(0, 10);
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateShort(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

function getWeekLabel(weekKey) {
  const start = new Date(weekKey);
  const end = new Date(weekKey);
  end.setDate(end.getDate() + 6);
  return `${start.toLocaleDateString("fr-FR", { day: "2-digit", month: "long" })} → ${end.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}`;
}

// ─── Default users ────────────────────────────────────────────────────────────
const DEFAULT_USERS = [
  { id: "abdoulaye", name: "Abdoulaye", role: "Coordinateur",         password: "rouergue2026", canTour: false, isAdmin: true  },
  { id: "malick",    name: "Malick",    role: "Éducateur",            password: "malick123",    canTour: true,  isAdmin: false },
  { id: "pauline",   name: "Pauline",   role: "Éducatrice",           password: "pauline123",   canTour: true,  isAdmin: false },
  { id: "shannon",   name: "Shannon",   role: "Éducatrice",           password: "shannon123",   canTour: true,  isAdmin: false },
  { id: "mady",      name: "Mady",      role: "Accompagnateur social", password: "mady123",     canTour: true,  isAdmin: false },
];

// ─── Components ───────────────────────────────────────────────────────────────

function Badge({ etat, small }) {
  const s = small ? { fontSize: 11, padding: "2px 7px" } : { fontSize: 12, padding: "3px 10px" };
  return (
    <span style={{
      ...s, borderRadius: 20, fontWeight: 700, display: "inline-block",
      background: ETAT_BG[etat], color: ETAT_COLORS[etat],
      border: `1px solid ${ETAT_COLORS[etat]}33`,
      fontFamily: "inherit",
    }}>
      {ETAT_LABELS[etat]}
    </span>
  );
}

function ComplianceMeter({ tours, staff, weekKey }) {
  const weekTours = tours.filter(t => getWeekKey(new Date(t.date)) === weekKey);
  const tourableStaff = staff.filter(s => s.canTour !== false);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8 }}>
      {tourableStaff.map(s => {
        const count = weekTours.filter(t => (t.staffIds ?? [t.staffId]).includes(s.id)).length;
        const ok = count >= 2;
        return (
          <div key={s.id} style={{
            background: ok ? "#f0fdf8" : count === 1 ? "#fffbeb" : "#fff1f2",
            border: `1.5px solid ${ok ? "#10b98133" : count === 1 ? "#f59e0b33" : "#f43f5e33"}`,
            borderRadius: 10, padding: "10px 14px",
            display: "flex", alignItems: "center", gap: 10,
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: "50%",
              background: ok ? "#10b981" : count === 1 ? "#f59e0b" : "#f43f5e",
              color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 15, fontWeight: 800, flexShrink: 0,
            }}>{count}/2</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: "#1e1b4b" }}>{s.name}</div>
              <div style={{ fontSize: 11, color: ok ? "#10b981" : count === 1 ? "#f59e0b" : "#f43f5e", fontWeight: 600 }}>
                {ok ? "✓ Conformité OK" : count === 1 ? "⚠ 1 tour manquant" : "✗ Aucun tour cette semaine"}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Login Screen ─────────────────────────────────────────────────────────────
function LoginScreen({ onLogin, users }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const handleLogin = () => {
    const user = users.find(u => u.name.toLowerCase() === name.trim().toLowerCase() && u.password === password.trim());
    if (user) { setError(""); onLogin(user); }
    else setError("Identifiant ou mot de passe incorrect.");
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg, #0f0a2e 0%, #1e1b4b 60%, #4c1d95 100%)",
      fontFamily: "Georgia, serif",
    }}>
      <div style={{ width: 380, background: "#fff", borderRadius: 20, overflow: "hidden", boxShadow: "0 20px 60px #00000044" }}>
        <div style={{ background: "linear-gradient(135deg, #1e1b4b, #7c3aed)", padding: "32px 32px 24px", textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🏠</div>
          <div style={{ color: "#fff", fontWeight: 800, fontSize: 20, letterSpacing: 0.5 }}>Résidence Le Rouergue</div>
          <div style={{ color: "#c4b5fd", fontSize: 12, letterSpacing: 2, marginTop: 4, textTransform: "uppercase" }}>Suivi des tours de chambres</div>
        </div>
        <div style={{ padding: "28px 32px 32px" }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#6b21a8", marginBottom: 6, letterSpacing: 0.5 }}>Nom</label>
            <input
              value={name} onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              placeholder="Votre prénom"
              style={{ width: "100%", border: "1.5px solid #ddd6fe", borderRadius: 8, padding: "10px 12px", fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}
            />
          </div>
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#6b21a8", marginBottom: 6, letterSpacing: 0.5 }}>Mot de passe</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleLogin()}
              placeholder="••••••••"
              style={{ width: "100%", border: "1.5px solid #ddd6fe", borderRadius: 8, padding: "10px 12px", fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}
            />
          </div>
          {error && <div style={{ background: "#fff1f2", color: "#f43f5e", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 16, fontWeight: 600 }}>{error}</div>}
          <button onClick={handleLogin} style={{
            width: "100%", background: "linear-gradient(135deg, #7c3aed, #1e1b4b)", color: "#fff",
            border: "none", borderRadius: 10, padding: "12px", cursor: "pointer",
            fontWeight: 800, fontSize: 15, fontFamily: "inherit",
          }}>
            Se connecter
          </button>
          <div style={{ textAlign: "center", marginTop: 20 }}>
            <button onClick={() => setShowPasswords(!showPasswords)} style={{ background: "none", border: "none", color: "#a78bfa", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
              {showPasswords ? "Masquer les identifiants" : "Voir les identifiants de connexion"}
            </button>
          </div>
          {showPasswords && (
            <div style={{ marginTop: 12, background: "#faf8ff", borderRadius: 10, padding: "12px", fontSize: 12 }}>
              {users.map(u => (
                <div key={u.id} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: "1px solid #ede9fe", color: "#6b21a8" }}>
                  <span style={{ fontWeight: 700, color: "#1e1b4b" }}>{u.name}</span>
                  <span style={{ fontFamily: "monospace", color: "#7c3aed" }}>{u.password}</span>
                </div>
              ))}
              <div style={{ fontSize: 10, color: "#c4b5fd", marginTop: 8, textAlign: "center" }}>Modifiables dans Paramètres (coordinateur uniquement)</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [tours, setTours] = useState([]);
  const [staff, setStaff] = useState(DEFAULT_STAFF);
  const [rooms] = useState(DEFAULT_ROOMS);
  const [loaded, setLoaded] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(getWeekKey());
  const [currentUser, setCurrentUser] = useState(null);
  const [users, setUsers] = useState(DEFAULT_USERS);
  const [showShare, setShowShare] = useState(false);
  const [exportWeek, setExportWeek] = useState(getWeekKey());

  // Tour form state
  const [form, setForm] = useState({
    staffId: "",
    date: new Date().toISOString().slice(0, 10),
    roomEntries: {},
    activeRoom: null,
  });
  const [formStep, setFormStep] = useState("select"); // select | fill | review
  const [selectedRooms, setSelectedRooms] = useState([]);

  // Settings
  const [editingStaff, setEditingStaff] = useState(false);
  const [staffDraft, setStaffDraft] = useState([]);
  const [alertFilter, setAlertFilter] = useState("nouvelle");
  const [alertStatuses, setAlertStatuses] = useState({});
  const [selectedAlert, setSelectedAlert] = useState(null);

  useEffect(() => {
    (async () => {
      const t = await loadData("rouergue_tours");
      const s = await loadData("rouergue_staff");
      const u = await loadData("rouergue_users");
      const a = await loadData("rouergue_alertStatuses");
      if (t) setTours(t);
      if (s) setStaff(s);
      if (u) setUsers(u);
      else await saveData("rouergue_users", DEFAULT_USERS);
      if (a) setAlertStatuses(a);
      setLoaded(true);
    })();
  }, []);

  const saveAlertStatuses = async (s) => {
    setAlertStatuses(s);
    await saveData("rouergue_alertStatuses", s);
  };

  const saveTours = useCallback(async (t) => {
    setTours(t);
    await saveData("rouergue_tours", t);
  }, []);

  const saveStaff = useCallback(async (s) => {
    setStaff(s);
    await saveData("rouergue_staff", s);
  }, []);

  const saveUsers = useCallback(async (u) => {
    setUsers(u);
    await saveData("rouergue_users", u);
  }, []);

  // ── Dashboard ───────────────────────────────────────────────────────────────
  const weekTours = tours.filter(t => getWeekKey(new Date(t.date)) === selectedWeek);

  const allWeeks = [...new Set(tours.map(t => getWeekKey(new Date(t.date))))].sort().reverse();
  if (!allWeeks.includes(getWeekKey())) allWeeks.unshift(getWeekKey());

  // Room status this week
  const roomStatusMap = {};
  weekTours.forEach(tour => {
    tour.rooms.forEach(r => {
      if (!roomStatusMap[r.roomId] || r.etat === "mauvais") {
        roomStatusMap[r.roomId] = { etat: r.etat, date: tour.date, staffId: tour.staffId };
      }
    });
  });

  // ── New Tour form ────────────────────────────────────────────────────────────
  function startTour() {
    setForm({ staffIds: [], date: new Date().toISOString().slice(0, 10), roomEntries: {}, activeRoom: null });
    setSelectedRooms([]);
    setFormStep("select");
    setTab("newtour");
  }

  function toggleRoom(id) {
    setSelectedRooms(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function initRoomEntries() {
    const entries = {};
    selectedRooms.forEach(id => {
      entries[id] = {
        criteria: Object.fromEntries(CRITERIA.map(c => [c.id, null])),
        etat: "",
        observation: "",
        actionPrise: "",
        jeuneRepris: null,
        presence: "",
      };
    });
    setForm(f => ({ ...f, roomEntries: entries, activeRoom: selectedRooms[0] }));
    setFormStep("fill");
  }

  function updateEntry(roomId, field, val) {
    setForm(f => ({
      ...f,
      roomEntries: {
        ...f.roomEntries,
        [roomId]: { ...f.roomEntries[roomId], [field]: val }
      }
    }));
  }

  function updateCriteria(roomId, cid, val) {
    setForm(f => ({
      ...f,
      roomEntries: {
        ...f.roomEntries,
        [roomId]: {
          ...f.roomEntries[roomId],
          criteria: { ...f.roomEntries[roomId].criteria, [cid]: val }
        }
      }
    }));
  }

  async function submitTour() {
    const tour = {
      id: Date.now().toString(),
      staffIds: form.staffIds,
      date: form.date,
      rooms: selectedRooms.map(id => ({
        roomId: id,
        ...form.roomEntries[id],
      })),
      createdAt: new Date().toISOString(),
    };
    await saveTours([tour, ...tours]);
    setTab("dashboard");
    setFormStep("select");
  }

  const activeEntry = form.activeRoom ? form.roomEntries[form.activeRoom] : null;
  const activeRoomIdx = selectedRooms.indexOf(form.activeRoom);
  const roomLabel = r => rooms.find(x => x.id === r)?.label ?? r;
  const staffName = id => staff.find(s => s.id === id)?.name ?? id;
  const staffNames = ids => (ids ?? []).map(id => staffName(id)).join(" & ");

  function autoEtat(criteria) {
    const vals = Object.values(criteria).filter(v => v !== null);
    if (vals.length === 0) return "";
    const bad = vals.filter(v => v === false).length;
    if (bad === 0) return "bon";
    if (bad <= 2) return "moyen";
    return "mauvais";
  }

  if (!loaded) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "linear-gradient(135deg, #0f0a2e, #1e1b4b, #4c1d95)", fontFamily: "Georgia, serif", color: "#c4b5fd", fontSize: 16, gap: 12 }}>
      <span style={{ fontSize: 24 }}>⏳</span> Chargement…
    </div>
  );

  if (!currentUser) return <LoginScreen onLogin={setCurrentUser} users={users} />;

  // ── Styles ─────────────────────────────────────────────────────────────────
  const styles = {
    app: {
      fontFamily: "'Georgia', 'Times New Roman', serif",
      background: "linear-gradient(160deg, #f5f3ff 0%, #ede9fe 50%, #f0f9ff 100%)",
      minHeight: "100vh",
      color: "#1e1b4b",
    },
    header: {
      background: "linear-gradient(135deg, #0f0a2e 0%, #1e1b4b 50%, #4c1d95 100%)",
      padding: "0 24px",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      height: 64, flexShrink: 0,
      boxShadow: "0 4px 24px #4c1d9544",
    },
    logo: { color: "#fff", fontWeight: 800, fontSize: 17, letterSpacing: 0.5 },
    logoSub: { color: "#a78bfa", fontSize: 11, fontWeight: 400, display: "block", letterSpacing: 2, textTransform: "uppercase" },
    nav: { display: "flex", gap: 4 },
    navBtn: (active) => ({
      padding: "7px 15px", borderRadius: 8, border: "none", cursor: "pointer",
      fontSize: 13, fontWeight: 600, fontFamily: "inherit",
      background: active ? "linear-gradient(135deg, #7c3aed, #6d28d9)" : "transparent",
      color: active ? "#fff" : "#c4b5fd",
      transition: "all .15s",
      boxShadow: active ? "0 2px 10px #7c3aed55" : "none",
    }),
    main: { padding: "28px", maxWidth: 980, margin: "0 auto" },
    card: {
      background: "#fff", borderRadius: 18, padding: "22px 26px",
      boxShadow: "0 4px 20px #7c3aed0d, 0 1px 4px #0000000a",
      marginBottom: 20,
      border: "1px solid #ede9fe",
    },
    sectionTitle: {
      fontSize: 12, fontWeight: 800, color: "#7c3aed",
      textTransform: "uppercase", letterSpacing: 2,
      marginBottom: 14, display: "flex", alignItems: "center", gap: 8,
    },
    primaryBtn: {
      background: "linear-gradient(135deg, #7c3aed, #6d28d9)", color: "#fff", border: "none",
      borderRadius: 10, padding: "11px 22px", cursor: "pointer",
      fontWeight: 700, fontSize: 14, fontFamily: "inherit",
      boxShadow: "0 3px 14px #7c3aed44",
    },
    secondaryBtn: {
      background: "transparent", color: "#7c3aed",
      border: "1.5px solid #a78bfa", borderRadius: 10,
      padding: "10px 20px", cursor: "pointer",
      fontWeight: 600, fontSize: 14, fontFamily: "inherit",
    },
    dangerBtn: {
      background: "linear-gradient(135deg, #f43f5e, #e11d48)", color: "#fff", border: "none",
      borderRadius: 10, padding: "11px 22px", cursor: "pointer",
      fontWeight: 700, fontSize: 14, fontFamily: "inherit",
      boxShadow: "0 3px 14px #f43f5e44",
    },
    input: {
      width: "100%", border: "1.5px solid #ddd6fe", borderRadius: 10,
      padding: "10px 14px", fontSize: 14, fontFamily: "inherit",
      color: "#1e1b4b", background: "#faf8ff", outline: "none",
      boxSizing: "border-box",
    },
    label: { fontSize: 12, fontWeight: 700, color: "#7c3aed", display: "block", marginBottom: 5, letterSpacing: 0.5 },
  };

  // ════════════════════════════════════════════════════════════════
  // TAB: DASHBOARD
  // ════════════════════════════════════════════════════════════════
  const renderDashboard = () => (
    <div>
      {/* Pending alerts banner */}
      {pendingAlerts.length > 0 && (
        <div style={{
          background: "#fff1f2", border: "1.5px solid #f43f5e44", borderRadius: 12,
          padding: "14px 18px", marginBottom: 20,
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 22 }}>🚨</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, color: "#f43f5e" }}>
                {pendingAlerts.length} fiche{pendingAlerts.length > 1 ? "s" : ""} d'alerte en attente
              </div>
              <div style={{ fontSize: 12, color: "#9a3333" }}>
                {pendingAlerts.slice(0,3).map(a => rooms.find(r => r.id === a.roomId)?.label ?? a.roomId).join(", ")}
                {pendingAlerts.length > 3 ? ` +${pendingAlerts.length - 3} autres` : ""}
              </div>
            </div>
          </div>
          <button style={{ ...styles.dangerBtn, padding: "8px 16px", fontSize: 13 }} onClick={() => setTab("alertes")}>
            Voir les alertes →
          </button>
        </div>
      )}

      {/* Week selector + CTA */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={styles.sectionTitle}>Semaine en cours</div>
          <select
            value={selectedWeek}
            onChange={e => setSelectedWeek(e.target.value)}
            style={{ ...styles.input, width: "auto", fontWeight: 600, fontSize: 15, color: "#1e1b4b" }}
          >
            {allWeeks.map(w => (
              <option key={w} value={w}>{getWeekLabel(w)}{w === getWeekKey() ? " (semaine actuelle)" : ""}</option>
            ))}
          </select>
        </div>
        <button style={styles.primaryBtn} onClick={startTour}>
          ＋ Nouveau tour de chambres
        </button>
      </div>

      {/* Conformité */}
      <div style={styles.card}>
        <div style={styles.sectionTitle}>
          <span style={{ background: "#7c3aed", color: "#fff", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>CONFORMITÉ</span>
          Règlement intérieur — 2 tours/semaine par agent
        </div>
        <ComplianceMeter tours={tours} staff={staff} weekKey={selectedWeek} />
      </div>

      {/* Chambres */}
      <div style={styles.card}>
        <div style={styles.sectionTitle}>
          <span style={{ background: "#1e1b4b", color: "#fff", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>CHAMBRES</span>
          État cette semaine · {weekTours.length} tour{weekTours.length !== 1 ? "s" : ""} enregistré{weekTours.length !== 1 ? "s" : ""}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px,1fr))", gap: 8 }}>
          {rooms.map(room => {
            const status = roomStatusMap[room.id];
            const toured = !!status;
            return (
              <button
                key={room.id}
                onClick={() => { setSelectedRoom(room.id); setTab("historique"); }}
                style={{
                  background: toured ? ETAT_BG[status.etat] : "#faf8ff",
                  border: `2px solid ${toured ? ETAT_COLORS[status.etat] + "55" : "#ddd6fe"}`,
                  borderRadius: 10, padding: "12px 8px", cursor: "pointer",
                  textAlign: "center", transition: "all .15s",
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 800, color: toured ? ETAT_COLORS[status.etat] : "#7c3aed", marginBottom: 5 }}>
                  {room.label.replace("Chambre ", "Ch. ")}
                </div>
                {toured
                  ? <Badge etat={status.etat} small />
                  : <span style={{ fontSize: 11, color: "#c4b5fd" }}>Non visité</span>
                }
              </button>
            );
          })}
        </div>
      </div>

      {/* Tours récents */}
      <div style={styles.card}>
        <div style={styles.sectionTitle}>
          <span style={{ background: "#6b21a8", color: "#fff", borderRadius: 6, padding: "2px 8px", fontSize: 11 }}>RÉCENTS</span>
          Tours enregistrés cette semaine
        </div>
        {weekTours.length === 0 ? (
          <div style={{ color: "#a78bfa", fontSize: 14, textAlign: "center", padding: "24px 0" }}>
            Aucun tour enregistré pour cette semaine
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {weekTours.map(tour => {
              const names = staffNames(tour.staffIds ?? [tour.staffId]);
              const initials = (tour.staffIds ?? [tour.staffId]).map(id => staffName(id).slice(0,1)).join("");
              const problems = tour.rooms.filter(r => r.etat === "mauvais").length;
              const warnings = tour.rooms.filter(r => r.etat === "moyen").length;
              return (
                <div key={tour.id} style={{
                  display: "flex", alignItems: "center", gap: 14,
                  padding: "12px 16px", borderRadius: 10,
                  background: "#faf8ff", border: "1px solid #ede9fe",
                }}>
                  <div style={{
                    width: 42, height: 42, borderRadius: "50%",
                    background: "#7c3aed", color: "#fff",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 800, flexShrink: 0,
                  }}>
                    {initials.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{names}</div>
                    <div style={{ fontSize: 12, color: "#6b21a8" }}>
                      {formatDate(tour.date)} · {tour.rooms.length} chambre{tour.rooms.length > 1 ? "s" : ""} visitée{tour.rooms.length > 1 ? "s" : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    {problems > 0 && <span style={{ background: "#fff1f2", color: "#f43f5e", border: "1px solid #f43f5e33", borderRadius: 20, fontSize: 11, padding: "2px 8px", fontWeight: 700 }}>{problems} problème{problems > 1 ? "s" : ""}</span>}
                    {warnings > 0 && <span style={{ background: "#fffbeb", color: "#f59e0b", border: "1px solid #f59e0b33", borderRadius: 20, fontSize: 11, padding: "2px 8px", fontWeight: 700 }}>{warnings} à améliorer</span>}
                    {problems === 0 && warnings === 0 && <span style={{ background: "#f0fdf8", color: "#10b981", border: "1px solid #10b98133", borderRadius: 20, fontSize: 11, padding: "2px 8px", fontWeight: 700 }}>✓ Tout bon</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // ════════════════════════════════════════════════════════════════
  // TAB: NOUVEAU TOUR
  // ════════════════════════════════════════════════════════════════
  const renderNewTour = () => {
    if (formStep === "select") return (
      <div>
        <div style={styles.card}>
          <div style={styles.sectionTitle}>Étape 1 — Identification du tour</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div>
              <label style={styles.label}>Binôme réalisant le tour * (sélectionner 2 agents)</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                {staff.filter(s => s.canTour !== false).map(s => {
                  const sel = (form.staffIds ?? []).includes(s.id);
                  const disabled = !sel && (form.staffIds ?? []).length >= 2;
                  return (
                    <button key={s.id} disabled={disabled} onClick={() => {
                      setForm(f => {
                        const ids = f.staffIds ?? [];
                        return { ...f, staffIds: sel ? ids.filter(x => x !== s.id) : [...ids, s.id] };
                      });
                    }} style={{
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "9px 14px", borderRadius: 8, cursor: disabled ? "not-allowed" : "pointer",
                      border: `2px solid ${sel ? "#7c3aed" : "#ddd6fe"}`,
                      background: sel ? "#7c3aed" : disabled ? "#f0f0f0" : "#faf8ff",
                      fontFamily: "inherit", opacity: disabled ? 0.5 : 1,
                    }}>
                      <div style={{
                        width: 22, height: 22, borderRadius: "50%",
                        background: sel ? "#fff" : "#ddd6fe",
                        color: sel ? "#7c3aed" : "#fff",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 800, flexShrink: 0,
                      }}>{sel ? "✓" : s.name.slice(0,1)}</div>
                      <span style={{ fontWeight: 700, fontSize: 13, color: sel ? "#fff" : "#1e1b4b" }}>{s.name}</span>
                      <span style={{ fontSize: 11, color: sel ? "#c4b5fd" : "#a78bfa", marginLeft: "auto" }}>{s.role}</span>
                    </button>
                  );
                })}
              </div>
              {(form.staffIds ?? []).length === 2 && (
                <div style={{ marginTop: 6, fontSize: 12, color: "#10b981", fontWeight: 600 }}>
                  ✓ Binôme : {staffNames(form.staffIds)}
                </div>
              )}
            </div>
            <div>
              <label style={styles.label}>Date du tour *</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} style={styles.input} />
            </div>
          </div>

          <div style={styles.sectionTitle}>Étape 2 — Chambres visitées</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px,1fr))", gap: 8, marginBottom: 20 }}>
            {rooms.map(room => {
              const sel = selectedRooms.includes(room.id);
              return (
                <button key={room.id} onClick={() => toggleRoom(room.id)} style={{
                  padding: "10px 6px", borderRadius: 10, border: `2px solid ${sel ? "#7c3aed" : "#ddd6fe"}`,
                  background: sel ? "#7c3aed" : "#faf8ff", color: sel ? "#fff" : "#6b21a8",
                  cursor: "pointer", fontWeight: 700, fontSize: 13, fontFamily: "inherit",
                  transition: "all .12s",
                }}>
                  {room.label.replace("Chambre ", "Ch. ")}
                  {sel && <div style={{ fontSize: 16, lineHeight: 1 }}>✓</div>}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              style={{ ...styles.primaryBtn, opacity: ((form.staffIds ?? []).length === 2 && selectedRooms.length > 0) ? 1 : 0.4 }}
              onClick={initRoomEntries}
              disabled={(form.staffIds ?? []).length !== 2 || selectedRooms.length === 0}
            >
              Continuer ({selectedRooms.length} chambre{selectedRooms.length !== 1 ? "s" : ""}) →
            </button>
            <button style={styles.secondaryBtn} onClick={() => setTab("dashboard")}>Annuler</button>
          </div>
        </div>
      </div>
    );

    if (formStep === "fill" && activeEntry) {
      const entry = activeEntry;
      const suggested = autoEtat(entry.criteria);

      return (
        <div>
          {/* Room tabs */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            {selectedRooms.map((id, idx) => {
              const e = form.roomEntries[id];
              const done = e && e.etat !== "";
              return (
                <button key={id} onClick={() => setForm(f => ({ ...f, activeRoom: id }))} style={{
                  padding: "6px 12px", borderRadius: 8,
                  border: `2px solid ${form.activeRoom === id ? "#7c3aed" : done ? "#10b98144" : "#ddd6fe"}`,
                  background: form.activeRoom === id ? "#7c3aed" : done ? "#f0fdf8" : "#faf8ff",
                  color: form.activeRoom === id ? "#fff" : done ? "#10b981" : "#6b21a8",
                  cursor: "pointer", fontWeight: 700, fontSize: 12, fontFamily: "inherit",
                }}>
                  {roomLabel(id).replace("Chambre ", "Ch. ")} {done ? "✓" : ""}
                </button>
              );
            })}
          </div>

          <div style={styles.card}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 20 }}>{roomLabel(form.activeRoom)}</div>
                <div style={{ fontSize: 12, color: "#6b21a8" }}>{staffNames(form.staffIds)} · {formatDate(form.date)}</div>
              </div>
              {entry.etat && <Badge etat={entry.etat} />}
            </div>

            {/* Critères groupés */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 20 }}>
              {CRITERIA_GROUPS.map(group => (
                <div key={group.id}>
                  <div style={{
                    fontSize: 11, fontWeight: 800, color: group.color,
                    textTransform: "uppercase", letterSpacing: 1.5,
                    marginBottom: 6, paddingLeft: 2,
                    borderLeft: `3px solid ${group.color}`, paddingLeft: 8,
                  }}>{group.label}</div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${group.items.length}, 1fr)`, gap: 6 }}>
                    {group.items.map(c => {
                      const val = entry.criteria[c.id];
                      return (
                        <div key={c.id} style={{
                          padding: "8px 10px", borderRadius: 8,
                          border: `1.5px solid ${val === true ? "#10b98155" : val === false ? "#f43f5e55" : "#ede9fe"}`,
                          background: val === true ? "#f0fdf8" : val === false ? "#fff1f2" : "#faf8ff",
                          display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                        }}>
                          <span style={{ fontSize: 18 }}>{c.icon}</span>
                          <div style={{ fontWeight: 700, fontSize: 12, color: "#1e1b4b", textAlign: "center" }}>{c.label}</div>
                          <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
                            {[true, false].map(v => (
                              <button key={String(v)} onClick={() => updateCriteria(form.activeRoom, c.id, v)} style={{
                                width: 28, height: 28, borderRadius: 6, border: "none", cursor: "pointer",
                                background: val === v ? (v ? "#10b981" : "#f43f5e") : "#ede9fe",
                                color: val === v ? "#fff" : "#a78bfa",
                                fontWeight: 800, fontSize: 13, fontFamily: "inherit",
                                display: "flex", alignItems: "center", justifyContent: "center",
                              }}>
                                {v ? "✓" : "✗"}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* État global */}
            <div style={styles.sectionTitle}>État général de la chambre</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              {Object.entries(ETAT_LABELS).map(([k, label]) => (
                <button key={k} onClick={() => updateEntry(form.activeRoom, "etat", k)} style={{
                  flex: 1, padding: "10px 8px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                  border: `2px solid ${entry.etat === k ? ETAT_COLORS[k] : "#ddd6fe"}`,
                  background: entry.etat === k ? ETAT_BG[k] : "#faf8ff",
                  color: entry.etat === k ? ETAT_COLORS[k] : "#a78bfa",
                  fontWeight: 700, fontSize: 13,
                }}>
                  {label}
                </button>
              ))}
            </div>
            {suggested && entry.etat === "" && (
              <div style={{ fontSize: 12, color: "#7c3aed", marginBottom: 16, fontStyle: "italic" }}>
                💡 Suggestion basée sur les critères : <strong>{ETAT_LABELS[suggested]}</strong>
                <button onClick={() => updateEntry(form.activeRoom, "etat", suggested)} style={{
                  marginLeft: 8, background: "#7c3aed", color: "#fff", border: "none",
                  borderRadius: 4, padding: "2px 8px", cursor: "pointer", fontSize: 11, fontFamily: "inherit",
                }}>Appliquer</button>
              </div>
            )}

            {/* Présence + Repris */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 6 }}>Présence du jeune</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {["present", "absent"].map(v => (
                    <button key={v} onClick={() => updateEntry(form.activeRoom, "presence", v)} style={{
                      flex: 1, padding: "8px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
                      border: `2px solid ${entry.presence === v ? (v === "present" ? "#7c3aed" : "#a78bfa") : "#ddd6fe"}`,
                      background: entry.presence === v ? (v === "present" ? "#e0f5f7" : "#f2f4f5") : "#faf8ff",
                      color: entry.presence === v ? (v === "present" ? "#7c3aed" : "#6b21a8") : "#a78bfa",
                      fontWeight: 700, fontSize: 12,
                    }}>
                      {v === "present" ? "👤 Présent" : "— Absent"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 6 }}>Le jeune a été repris ?</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {[true, false].map(v => (
                    <button key={String(v)} onClick={() => updateEntry(form.activeRoom, "jeuneRepris", v)} style={{
                      flex: 1, padding: "8px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
                      border: `2px solid ${entry.jeuneRepris === v ? (v ? "#f59e0b" : "#10b981") : "#ddd6fe"}`,
                      background: entry.jeuneRepris === v ? (v ? "#fffbeb" : "#f0fdf8") : "#faf8ff",
                      color: entry.jeuneRepris === v ? (v ? "#f59e0b" : "#10b981") : "#a78bfa",
                      fontWeight: 700, fontSize: 12,
                    }}>
                      {v ? "⚠ Oui" : "✓ Non"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Action prise */}
            {(entry.etat === "moyen" || entry.etat === "mauvais" || entry.jeuneRepris === true) && (
              <div style={{ marginBottom: 16 }}>
                <label style={styles.label}>Action prise avec le jeune *</label>
                <textarea
                  value={entry.actionPrise}
                  onChange={e => updateEntry(form.activeRoom, "actionPrise", e.target.value)}
                  placeholder="Décrivez ce qui a été dit ou fait avec le jeune (rappel du cadre, remise en état, refus…)"
                  rows={3}
                  style={{ ...styles.input, resize: "vertical" }}
                />
              </div>
            )}

            {/* Observation */}
            <div style={{ marginBottom: 20 }}>
              <label style={styles.label}>Observation libre</label>
              <textarea
                value={entry.observation}
                onChange={e => updateEntry(form.activeRoom, "observation", e.target.value)}
                placeholder="Remarques, éléments particuliers à signaler…"
                rows={2}
                style={{ ...styles.input, resize: "vertical" }}
              />
            </div>

            {/* Navigation */}
            <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
              <button style={styles.secondaryBtn} onClick={() => setTab("dashboard")}>Abandonner</button>
              <div style={{ display: "flex", gap: 8 }}>
                {activeRoomIdx > 0 && (
                  <button style={styles.secondaryBtn} onClick={() => setForm(f => ({ ...f, activeRoom: selectedRooms[activeRoomIdx - 1] }))}>
                    ← Précédent
                  </button>
                )}
                {activeRoomIdx < selectedRooms.length - 1 ? (
                  <button
                    style={{ ...styles.primaryBtn, opacity: entry.etat ? 1 : 0.5 }}
                    disabled={!entry.etat}
                    onClick={() => setForm(f => ({ ...f, activeRoom: selectedRooms[activeRoomIdx + 1] }))}
                  >
                    Chambre suivante →
                  </button>
                ) : (
                  <button
                    style={{ ...styles.primaryBtn, background: "#10b981", opacity: entry.etat ? 1 : 0.5 }}
                    disabled={!entry.etat}
                    onClick={() => setFormStep("review")}
                  >
                    Réviser et signer →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (formStep === "review") return (
      <div style={styles.card}>
        <div style={styles.sectionTitle}>Récapitulatif — Vérification avant enregistrement</div>
        <div style={{ background: "#faf8ff", borderRadius: 10, padding: "14px 18px", marginBottom: 20, border: "1px solid #ede9fe" }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{staffNames(form.staffIds)}</div>
          <div style={{ fontSize: 13, color: "#6b21a8" }}>{formatDate(form.date)} · {selectedRooms.length} chambre{selectedRooms.length > 1 ? "s" : ""}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
          {selectedRooms.map(id => {
            const e = form.roomEntries[id];
            const problems = CRITERIA.filter(c => e.criteria[c.id] === false);
            return (
              <div key={id} style={{
                display: "flex", alignItems: "flex-start", gap: 12,
                padding: "12px 16px", borderRadius: 10,
                background: ETAT_BG[e.etat] || "#faf8ff",
                border: `1px solid ${(ETAT_COLORS[e.etat] || "#ddd6fe") + "44"}`,
              }}>
                <Badge etat={e.etat} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{roomLabel(id)}</div>
                  {problems.length > 0 && (
                    <div style={{ fontSize: 12, color: "#f43f5e", marginTop: 2 }}>
                      Critères NOK : {problems.map(c => c.label).join(", ")}
                    </div>
                  )}
                  {e.actionPrise && <div style={{ fontSize: 12, color: "#6b21a8", marginTop: 2 }}>Action : {e.actionPrise}</div>}
                  {e.observation && <div style={{ fontSize: 12, color: "#6b21a8", marginTop: 2, fontStyle: "italic" }}>{e.observation}</div>}
                </div>
                <button onClick={() => { setForm(f => ({ ...f, activeRoom: id })); setFormStep("fill"); }} style={{
                  background: "none", border: "1px solid #ddd6fe", borderRadius: 6,
                  padding: "3px 8px", cursor: "pointer", fontSize: 11, color: "#6b21a8", fontFamily: "inherit",
                }}>Modifier</button>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={styles.secondaryBtn} onClick={() => setFormStep("fill")}>← Retour</button>
          <button style={{ ...styles.primaryBtn, background: "#10b981" }} onClick={submitTour}>
            ✓ Enregistrer le tour
          </button>
        </div>
      </div>
    );
  };

  // ════════════════════════════════════════════════════════════════
  // TAB: HISTORIQUE
  // ════════════════════════════════════════════════════════════════
  const renderHistorique = () => {
    const roomTours = selectedRoom
      ? tours.filter(t => t.rooms.some(r => r.roomId === selectedRoom)).map(t => ({
          ...t, roomData: t.rooms.find(r => r.roomId === selectedRoom)
        }))
      : [];

    return (
      <div>
        <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={styles.label}>Sélectionner une chambre</label>
            <select value={selectedRoom || ""} onChange={e => setSelectedRoom(e.target.value)} style={styles.input}>
              <option value="">— Choisir une chambre —</option>
              {rooms.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
        </div>

        {!selectedRoom && (
          <div style={{ ...styles.card, textAlign: "center", color: "#a78bfa", padding: "40px 24px" }}>
            Sélectionnez une chambre pour consulter son historique complet
          </div>
        )}

        {selectedRoom && (
          <div style={styles.card}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 20 }}>{rooms.find(r => r.id === selectedRoom)?.label}</div>
                <div style={{ fontSize: 13, color: "#6b21a8" }}>{roomTours.length} passage{roomTours.length !== 1 ? "s" : ""} enregistré{roomTours.length !== 1 ? "s" : ""}</div>
              </div>
              {roomTours.length > 0 && (() => {
                const last = roomTours[0];
                return <Badge etat={last.roomData.etat} />;
              })()}
            </div>

            {roomTours.length === 0 ? (
              <div style={{ color: "#a78bfa", textAlign: "center", padding: "24px 0" }}>
                Aucun tour enregistré pour cette chambre
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {roomTours.map(tour => {
                  const names = staffNames(tour.staffIds ?? [tour.staffId]);
                  const rd = tour.roomData;
                  const badCriteria = CRITERIA.filter(c => rd.criteria?.[c.id] === false);
                  const goodCriteria = CRITERIA.filter(c => rd.criteria?.[c.id] === true);
                  return (
                    <div key={tour.id} style={{
                      borderRadius: 12, overflow: "hidden",
                      border: `1.5px solid ${(ETAT_COLORS[rd.etat] || "#ddd6fe") + "44"}`,
                    }}>
                      <div style={{
                        background: ETAT_BG[rd.etat] || "#faf8ff",
                        padding: "12px 16px",
                        display: "flex", alignItems: "center", gap: 12,
                      }}>
                        <Badge etat={rd.etat} />
                        <div style={{ flex: 1 }}>
                          <span style={{ fontWeight: 700, fontSize: 14 }}>{names}</span>
                          <span style={{ color: "#6b21a8", fontSize: 13, marginLeft: 10 }}>{formatDate(tour.date)}</span>
                        </div>
                        {rd.presence && <span style={{ fontSize: 11, color: "#7c3aed", background: "#e0f5f7", borderRadius: 20, padding: "2px 8px" }}>{rd.presence === "present" ? "👤 Présent" : "— Absent"}</span>}
                        {rd.jeuneRepris === true && <span style={{ fontSize: 11, color: "#f59e0b", background: "#fffbeb", borderRadius: 20, padding: "2px 8px" }}>⚠ Repris</span>}
                        {rd.jeunePresent && !rd.presence && <span style={{ fontSize: 11, color: "#7c3aed", background: "#e0f5f7", borderRadius: 20, padding: "2px 8px" }}>Jeune présent</span>}
                      </div>
                      <div style={{ padding: "12px 16px", background: "#fff" }}>
                        {/* Criteria summary */}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: badCriteria.length > 0 || rd.actionPrise || rd.observation ? 10 : 0 }}>
                          {goodCriteria.map(c => (
                            <span key={c.id} style={{ fontSize: 11, background: "#f0fdf8", color: "#10b981", borderRadius: 20, padding: "2px 8px" }}>
                              ✓ {c.label}
                            </span>
                          ))}
                          {badCriteria.map(c => (
                            <span key={c.id} style={{ fontSize: 11, background: "#fff1f2", color: "#f43f5e", borderRadius: 20, padding: "2px 8px" }}>
                              ✗ {c.label}
                            </span>
                          ))}
                        </div>
                        {rd.actionPrise && (
                          <div style={{ fontSize: 12, color: "#1e1b4b", background: "#fffbeb", borderRadius: 8, padding: "6px 10px", marginBottom: 6 }}>
                            <strong>Action prise :</strong> {rd.actionPrise}
                          </div>
                        )}
                        {rd.observation && (
                          <div style={{ fontSize: 12, color: "#6b21a8", fontStyle: "italic" }}>
                            {rd.observation}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // ════════════════════════════════════════════════════════════════
  // TAB: PARAMÈTRES
  // ════════════════════════════════════════════════════════════════
  const renderSettings = () => (
    <div>
      {/* User management — admin only */}
      {currentUser?.isAdmin && (
        <div style={{ ...styles.card, border: "1.5px solid #7c3aed" }}>
          <div style={styles.sectionTitle}>👤 Gestion des identifiants</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {users.map((u, i) => (
              <div key={u.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 8, alignItems: "center" }}>
                <input value={u.name}
                  onChange={e => { const nu = [...users]; nu[i] = { ...u, name: e.target.value }; setUsers(nu); }}
                  style={styles.input} placeholder="Nom" />
                <input value={u.role}
                  onChange={e => { const nu = [...users]; nu[i] = { ...u, role: e.target.value }; setUsers(nu); }}
                  style={styles.input} placeholder="Rôle" />
                <input value={u.password}
                  onChange={e => { const nu = [...users]; nu[i] = { ...u, password: e.target.value }; setUsers(nu); }}
                  style={{ ...styles.input, fontFamily: "monospace" }} placeholder="Mot de passe" />
                <div style={{ fontSize: 11, color: "#a78bfa", textAlign: "center" }}>
                  {u.isAdmin ? "Admin" : ""}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button style={{ ...styles.primaryBtn, background: "#10b981" }} onClick={() => saveUsers(users)}>
              ✓ Enregistrer les identifiants
            </button>
          </div>
          <div style={{ fontSize: 12, color: "#a78bfa", marginTop: 8 }}>Les modifications sont immédiatement effectives pour tous les utilisateurs.</div>
        </div>
      )}

      <div style={styles.card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={styles.sectionTitle}>Équipe — Agents déclarés</div>
          {!editingStaff
            ? <button style={styles.secondaryBtn} onClick={() => { setStaffDraft([...staff]); setEditingStaff(true); }}>Modifier</button>
            : <div style={{ display: "flex", gap: 8 }}>
                <button style={{ ...styles.primaryBtn, background: "#10b981" }} onClick={async () => { await saveStaff(staffDraft); setEditingStaff(false); }}>Enregistrer</button>
                <button style={styles.secondaryBtn} onClick={() => setEditingStaff(false)}>Annuler</button>
              </div>
          }
        </div>

        {!editingStaff ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {staff.map(s => (
              <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "#faf8ff", borderRadius: 10, border: "1px solid #ede9fe" }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: s.canTour === false ? "#a78bfa" : "#7c3aed", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
                  {s.name.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: "#6b21a8" }}>{s.role}</div>
                </div>
                {s.canTour === false
                  ? <span style={{ fontSize: 11, background: "#f0f0f0", color: "#a78bfa", borderRadius: 20, padding: "2px 10px" }}>Ne fait pas les tours</span>
                  : <span style={{ fontSize: 11, background: "#e0f5f7", color: "#7c3aed", borderRadius: 20, padding: "2px 10px" }}>Participe aux tours</span>
                }
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {staffDraft.map((s, i) => (
              <div key={s.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "center" }}>
                <input value={s.name} onChange={e => setStaffDraft(d => d.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} style={styles.input} placeholder="Nom" />
                <input value={s.role} onChange={e => setStaffDraft(d => d.map((x, j) => j === i ? { ...x, role: e.target.value } : x))} style={styles.input} placeholder="Rôle" />
                <button onClick={() => setStaffDraft(d => d.filter((_, j) => j !== i))} style={{ ...styles.dangerBtn, padding: "8px 12px" }}>✕</button>
              </div>
            ))}
            <button onClick={() => setStaffDraft(d => [...d, { id: `staff${Date.now()}`, name: "", role: "Éducateur" }])} style={{ ...styles.secondaryBtn, alignSelf: "flex-start" }}>
              + Ajouter un agent
            </button>
          </div>
        )}
      </div>

      <div style={styles.card}>
        <div style={styles.sectionTitle}>Résidence</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ padding: "12px 16px", background: "#faf8ff", borderRadius: 10, border: "1px solid #ede9fe" }}>
            <div style={{ fontSize: 12, color: "#6b21a8" }}>Nombre de chambres</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#7c3aed" }}>{rooms.length}</div>
          </div>
          <div style={{ padding: "12px 16px", background: "#faf8ff", borderRadius: 10, border: "1px solid #ede9fe" }}>
            <div style={{ fontSize: 12, color: "#6b21a8" }}>Fréquence réglementaire</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#7c3aed" }}>2×/semaine</div>
          </div>
          <div style={{ padding: "12px 16px", background: "#faf8ff", borderRadius: 10, border: "1px solid #ede9fe" }}>
            <div style={{ fontSize: 12, color: "#6b21a8" }}>Tours enregistrés (total)</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#7c3aed" }}>{tours.length}</div>
          </div>
          <div style={{ padding: "12px 16px", background: "#faf8ff", borderRadius: 10, border: "1px solid #ede9fe" }}>
            <div style={{ fontSize: 12, color: "#6b21a8" }}>Agents déclarés</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#7c3aed" }}>{staff.length}</div>
          </div>
        </div>
      </div>

      {tours.length > 0 && (
        <div style={{ ...styles.card, border: "1.5px solid #f43f5e33" }}>
          <div style={styles.sectionTitle}>Zone de danger</div>
          <p style={{ fontSize: 13, color: "#6b21a8", marginBottom: 12 }}>
            Supprimer tous les tours enregistrés. Cette action est irréversible.
          </p>
          <button style={styles.dangerBtn} onClick={async () => {
            if (window.confirm("Supprimer définitivement tous les tours ? Cette action est irréversible.")) {
              await saveTours([]);
            }
          }}>
            Supprimer tous les tours
          </button>
        </div>
      )}
    </div>
  );

  const TABS = [
    { id: "dashboard",  label: "Tableau de bord" },
    { id: "newtour",    label: "Nouveau tour" },
    { id: "suivi",      label: "Suivi hebdomadaire" },
    { id: "alertes",    label: "Fiches d'alerte" },
    { id: "historique", label: "Historique" },
    { id: "rapports",   label: "Rapports" },
    { id: "settings",   label: "Paramètres" },
  ];

  // ════════════════════════════════════════════════════════════════
  // TAB: RAPPORTS (export pour la direction)
  // ════════════════════════════════════════════════════════════════
  const renderRapports = () => {
    const repWeekTours = tours.filter(t => getWeekKey(new Date(t.date)) === exportWeek);
    const repAlerts = allAlerts.filter(a => getWeekKey(new Date(a.date)) === exportWeek);
    const tourableStaff = staff.filter(s => s.canTour !== false);

    const printReport = () => {
      const win = window.open("", "_blank");
      const toursRows = repWeekTours.map(tour => {
        const names = (tour.staffIds ?? [tour.staffId]).map(id => staff.find(s => s.id === id)?.name ?? id).join(" & ");
        const problems = tour.rooms.filter(r => r.etat === "mauvais").length;
        const warnings = tour.rooms.filter(r => r.etat === "moyen").length;
        const good = tour.rooms.filter(r => r.etat === "bon").length;
        return `<tr>
          <td>${formatDate(tour.date)}</td>
          <td>${names}</td>
          <td>${tour.rooms.length}</td>
          <td style="color:#10b981;font-weight:700">${good} ✓</td>
          <td style="color:#f59e0b;font-weight:700">${warnings} ⚠</td>
          <td style="color:#f43f5e;font-weight:700">${problems} ✗</td>
        </tr>`;
      }).join("");

      const alertRows = repAlerts.map(a => {
        const names = (a.staffIds ?? []).map(id => staff.find(s => s.id === id)?.name ?? id).join(" & ");
        const st = alertStatuses[a.id] ?? "nouvelle";
        const badC = CRITERIA.filter(c => a.criteria?.[c.id] === false).map(c => c.label).join(", ");
        const stepsCompleted = ESCALADE_STEPS.filter((_, i) => alertStatuses[`${a.id}_step${i}`]).length;
        return `<tr>
          <td>${formatDate(a.date)}</td>
          <td><strong>${rooms.find(r => r.id === a.roomId)?.label ?? a.roomId}</strong></td>
          <td>${names}</td>
          <td style="color:${ALERT_STATUS_COLORS[st]};font-weight:700">${ALERT_STATUS_LABELS[st]}</td>
          <td>${badC || "—"}</td>
          <td>${a.actionPrise || "—"}</td>
          <td>${stepsCompleted}/5</td>
        </tr>`;
      }).join("");

      const conformiteRows = tourableStaff.map(s => {
        const count = repWeekTours.filter(t => (t.staffIds ?? [t.staffId]).includes(s.id)).length;
        const ok = count >= 2;
        return `<tr>
          <td><strong>${s.name}</strong></td>
          <td>${s.role}</td>
          <td style="color:${ok ? "#10b981" : "#f43f5e"};font-weight:800">${count}/2</td>
          <td style="color:${ok ? "#10b981" : "#f43f5e"};font-weight:700">${ok ? "✓ Conforme" : "✗ Non conforme"}</td>
        </tr>`;
      }).join("");

      win.document.write(`<!DOCTYPE html><html><head>
        <title>Rapport — Résidence Le Rouergue — ${getWeekLabel(exportWeek)}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1e1b4b; margin: 40px; font-size: 13px; }
          h1 { color: #1e1b4b; font-size: 20px; margin-bottom: 4px; }
          .sub { color: #7c3aed; font-size: 12px; margin-bottom: 30px; letter-spacing: 1px; text-transform: uppercase; }
          h2 { color: #7c3aed; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 2px solid #7c3aed; padding-bottom: 6px; margin-top: 30px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th { background: #1e1b4b; color: #fff; padding: 8px 10px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
          td { padding: 8px 10px; border-bottom: 1px solid #ede9fe; vertical-align: top; }
          tr:nth-child(even) td { background: #faf8ff; }
          .footer { margin-top: 40px; color: #a78bfa; font-size: 11px; border-top: 1px solid #ede9fe; padding-top: 12px; }
          .badge-new { color: #f43f5e; } .badge-vue { color: #f59e0b; } .badge-ok { color: #10b981; }
          @media print { body { margin: 20px; } }
        </style>
      </head><body>
        <h1>Résidence Éducative Le Rouergue</h1>
        <div class="sub">Rapport de suivi — Tours de chambres</div>
        <p><strong>Période :</strong> ${getWeekLabel(exportWeek)}<br>
        <strong>Date de génération :</strong> ${new Date().toLocaleDateString("fr-FR", { weekday:"long", day:"2-digit", month:"long", year:"numeric" })}<br>
        <strong>Généré par :</strong> ${currentUser?.name ?? "—"} (${currentUser?.role ?? ""})</p>

        <h2>1. Conformité réglementaire (2 tours/semaine)</h2>
        <table><thead><tr><th>Agent</th><th>Rôle</th><th>Tours effectués</th><th>Statut</th></tr></thead>
        <tbody>${conformiteRows || "<tr><td colspan='4' style='color:#a78bfa;text-align:center'>Aucun tour cette semaine</td></tr>"}</tbody></table>

        <h2>2. Tours réalisés (${repWeekTours.length})</h2>
        <table><thead><tr><th>Date</th><th>Binôme</th><th>Chambres visitées</th><th>Bon état</th><th>À améliorer</th><th>Problèmes</th></tr></thead>
        <tbody>${toursRows || "<tr><td colspan='6' style='color:#a78bfa;text-align:center'>Aucun tour enregistré</td></tr>"}</tbody></table>

        <h2>3. Fiches d'alerte (${repAlerts.length})</h2>
        <table><thead><tr><th>Date</th><th>Chambre</th><th>Constaté par</th><th>Statut</th><th>Critères NOK</th><th>Action prise</th><th>Escalade</th></tr></thead>
        <tbody>${alertRows || "<tr><td colspan='7' style='color:#a78bfa;text-align:center'>Aucune alerte cette semaine</td></tr>"}</tbody></table>

        <div class="footer">Document généré depuis l'application de suivi — Résidence Le Rouergue · ${new Date().toLocaleDateString("fr-FR")}</div>
      </body></html>`);
      win.document.close();
      setTimeout(() => win.print(), 500);
    };

    return (
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={styles.sectionTitle}>Générer un rapport pour la direction</div>
            <select value={exportWeek} onChange={e => setExportWeek(e.target.value)}
              style={{ ...styles.input, width: "auto", fontWeight: 600, fontSize: 15 }}>
              {allWeeks.map(w => <option key={w} value={w}>{getWeekLabel(w)}{w === getWeekKey() ? " (actuelle)" : ""}</option>)}
            </select>
          </div>
          <button style={{ ...styles.primaryBtn, background: "#1e1b4b", display: "flex", alignItems: "center", gap: 8 }} onClick={printReport}>
            🖨 Imprimer / Exporter PDF
          </button>
        </div>

        {/* Aperçu */}
        <div style={styles.card}>
          <div style={styles.sectionTitle}>Aperçu du rapport</div>
          <div style={{ background: "#f5f3ff", borderRadius: 10, padding: "16px 20px", marginBottom: 16, border: "1px solid #ddd6fe" }}>
            <div style={{ fontWeight: 800, fontSize: 16, color: "#1e1b4b", marginBottom: 4 }}>Résidence Éducative Le Rouergue</div>
            <div style={{ fontSize: 12, color: "#7c3aed", letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>Rapport de suivi — Tours de chambres</div>
            <div style={{ fontSize: 13, color: "#6b21a8" }}><strong>Période :</strong> {getWeekLabel(exportWeek)}</div>
            <div style={{ fontSize: 13, color: "#6b21a8" }}><strong>Généré par :</strong> {currentUser?.name} ({currentUser?.role})</div>
          </div>

          {/* Section 1: Conformité */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#7c3aed", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 10, borderBottom: "2px solid #7c3aed", paddingBottom: 4 }}>
              1. Conformité réglementaire
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8 }}>
              {tourableStaff.map(s => {
                const count = repWeekTours.filter(t => (t.staffIds ?? [t.staffId]).includes(s.id)).length;
                const ok = count >= 2;
                return (
                  <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: ok ? "#f0fdf8" : "#fff1f2", borderRadius: 8, border: `1px solid ${ok ? "#10b98133" : "#f43f5e33"}` }}>
                    <span style={{ fontWeight: 800, fontSize: 15, color: ok ? "#10b981" : "#f43f5e" }}>{count}/2</span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{s.name}</div>
                      <div style={{ fontSize: 11, color: ok ? "#10b981" : "#f43f5e", fontWeight: 600 }}>{ok ? "✓ Conforme" : "✗ Non conforme"}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: Tours */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#7c3aed", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 10, borderBottom: "2px solid #7c3aed", paddingBottom: 4 }}>
              2. Tours réalisés ({repWeekTours.length})
            </div>
            {repWeekTours.length === 0
              ? <div style={{ color: "#a78bfa", fontSize: 13, textAlign: "center", padding: "16px 0" }}>Aucun tour enregistré pour cette semaine</div>
              : repWeekTours.map(tour => {
                  const names = (tour.staffIds ?? [tour.staffId]).map(id => staff.find(s => s.id === id)?.name ?? id).join(" & ");
                  const bad = tour.rooms.filter(r => r.etat === "mauvais").length;
                  const warn = tour.rooms.filter(r => r.etat === "moyen").length;
                  return (
                    <div key={tour.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderBottom: "1px solid #ede9fe", fontSize: 13 }}>
                      <span style={{ color: "#6b21a8", minWidth: 90 }}>{formatDateShort(tour.date)}</span>
                      <span style={{ fontWeight: 700, flex: 1 }}>{names}</span>
                      <span style={{ color: "#6b21a8" }}>{tour.rooms.length} ch.</span>
                      {bad > 0 && <span style={{ color: "#f43f5e", fontWeight: 700, fontSize: 12 }}>{bad} ✗</span>}
                      {warn > 0 && <span style={{ color: "#f59e0b", fontWeight: 700, fontSize: 12 }}>{warn} ⚠</span>}
                      {bad === 0 && warn === 0 && <span style={{ color: "#10b981", fontWeight: 700, fontSize: 12 }}>✓</span>}
                    </div>
                  );
                })
            }
          </div>

          {/* Section 3: Alertes */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#f43f5e", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 10, borderBottom: "2px solid #f43f5e", paddingBottom: 4 }}>
              3. Fiches d'alerte ({repAlerts.length})
            </div>
            {repAlerts.length === 0
              ? <div style={{ color: "#a78bfa", fontSize: 13, textAlign: "center", padding: "16px 0" }}>✓ Aucune alerte cette semaine</div>
              : repAlerts.map(a => {
                  const st = alertStatuses[a.id] ?? "nouvelle";
                  return (
                    <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #ede9fe", fontSize: 13 }}>
                      <span style={{ color: "#6b21a8", minWidth: 90 }}>{formatDateShort(a.date)}</span>
                      <span style={{ fontWeight: 700, flex: 1 }}>{rooms.find(r => r.id === a.roomId)?.label ?? a.roomId}</span>
                      <span style={{ color: ALERT_STATUS_COLORS[st], fontWeight: 700, fontSize: 12 }}>{ALERT_STATUS_LABELS[st]}</span>
                    </div>
                  );
                })
            }
          </div>
        </div>

        {/* Share section */}
        <div style={{ ...styles.card, border: "1.5px solid #7c3aed" }}>
          <div style={styles.sectionTitle}>🔗 Partager l'application</div>
          <div style={{ fontSize: 13, color: "#6b21a8", marginBottom: 16, lineHeight: 1.7 }}>
            Tous les membres de l'équipe accèdent à la <strong>même application</strong> et aux <strong>mêmes données en temps réel</strong>. Pour partager :
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            {[
              { step: "1", text: "Ouvrir cette page sur Claude.ai", detail: "claude.ai → ouvrir cette conversation" },
              { step: "2", text: "Copier le lien de l'artefact", detail: "Bouton ↗ en haut à droite de l'application" },
              { step: "3", text: "Partager le lien + identifiants", detail: "Chaque agent se connecte avec son prénom + mot de passe" },
            ].map(s => (
              <div key={s.step} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#7c3aed", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>{s.step}</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13, color: "#1e1b4b" }}>{s.text}</div>
                  <div style={{ fontSize: 12, color: "#a78bfa" }}>{s.detail}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ background: "#f0fdf8", border: "1px solid #10b98133", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "#10b981", fontWeight: 600 }}>
            ✓ Les données sont partagées entre tous les utilisateurs — chaque saisie est immédiatement visible par l'équipe.
          </div>
        </div>
      </div>
    );
  };

  // Build alert list from all tours
  const allAlerts = tours.flatMap(tour =>
    tour.rooms
      .filter(r => r.etat === "mauvais" || r.jeuneRepris === true)
      .map(r => ({
        id: `${tour.id}_${r.roomId}`,
        tourId: tour.id,
        roomId: r.roomId,
        date: tour.date,
        staffIds: tour.staffIds ?? [tour.staffId],
        etat: r.etat,
        jeuneRepris: r.jeuneRepris,
        presence: r.presence,
        criteria: r.criteria,
        actionPrise: r.actionPrise,
        observation: r.observation,
      }))
  ).sort((a, b) => new Date(b.date) - new Date(a.date));

  const pendingAlerts = allAlerts.filter(a => !alertStatuses[a.id] || alertStatuses[a.id] === "nouvelle");

  // ════════════════════════════════════════════════════════════════
  // TAB: SUIVI HEBDOMADAIRE
  // ════════════════════════════════════════════════════════════════
  const renderSuivi = () => {
    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(selectedWeek);
      d.setDate(d.getDate() + i);
      return d;
    });
    const DAY_LABELS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

    // Build map: roomId → dayIndex → best entry
    const grid = {};
    rooms.forEach(r => { grid[r.id] = {}; });
    tours.forEach(tour => {
      const tourDate = new Date(tour.date);
      tourDate.setHours(0,0,0,0);
      weekDays.forEach((d, idx) => {
        const dd = new Date(d); dd.setHours(0,0,0,0);
        if (tourDate.getTime() === dd.getTime()) {
          tour.rooms.forEach(r => {
            if (!grid[r.roomId]) return;
            // keep worst etat
            const prev = grid[r.roomId][idx];
            if (!prev || r.etat === "mauvais" || (r.etat === "moyen" && prev.etat === "bon")) {
              grid[r.roomId][idx] = { etat: r.etat, staffIds: tour.staffIds ?? [tour.staffId], jeuneRepris: r.jeuneRepris };
            }
          });
        }
      });
    });

    const cellStyle = (entry) => ({
      width: "100%", height: 38, borderRadius: 6, border: "none",
      background: entry ? ETAT_BG[entry.etat] : "#faf8ff",
      color: entry ? ETAT_COLORS[entry.etat] : "#ddd6fe",
      fontWeight: 800, fontSize: 12, cursor: "default",
      display: "flex", alignItems: "center", justifyContent: "center", gap: 3,
      position: "relative",
    });

    const etatIcon = { bon: "✓", moyen: "⚠", mauvais: "✗" };

    return (
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={styles.sectionTitle}>Semaine visualisée</div>
            <select value={selectedWeek} onChange={e => setSelectedWeek(e.target.value)}
              style={{ ...styles.input, width: "auto", fontWeight: 600, fontSize: 15 }}>
              {allWeeks.map(w => <option key={w} value={w}>{getWeekLabel(w)}{w === getWeekKey() ? " (actuelle)" : ""}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 12, fontSize: 12, color: "#6b21a8", alignItems: "center" }}>
            {Object.entries(ETAT_LABELS).map(([k, l]) => (
              <span key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ width: 14, height: 14, borderRadius: 3, background: ETAT_BG[k], border: `1.5px solid ${ETAT_COLORS[k]}66`, display: "inline-block" }}/>
                {l}
              </span>
            ))}
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 14, height: 14, borderRadius: 3, background: "#faf8ff", border: "1.5px solid #ddd6fe", display: "inline-block" }}/>
              Non visité
            </span>
          </div>
        </div>

        <div style={{ ...styles.card, overflowX: "auto", padding: "0" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
            <thead>
              <tr>
                <th style={{ padding: "12px 16px", textAlign: "left", background: "#1e1b4b", color: "#fff", fontSize: 12, fontWeight: 800, borderRadius: "14px 0 0 0", width: 120 }}>Chambre</th>
                {weekDays.map((d, i) => {
                  const isToday = d.toDateString() === new Date().toDateString();
                  return (
                    <th key={i} style={{ padding: "12px 8px", textAlign: "center", background: isToday ? "#7c3aed" : "#1e1b4b", color: isToday ? "#fff" : "#c4b5fd", fontSize: 12, fontWeight: 800, minWidth: 90 }}>
                      <div>{DAY_LABELS[i]}</div>
                      <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.8 }}>{d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}</div>
                    </th>
                  );
                })}
                <th style={{ padding: "12px 8px", textAlign: "center", background: "#1e1b4b", color: "#c4b5fd", fontSize: 12, fontWeight: 800, borderRadius: "0 14px 0 0", minWidth: 80 }}>Bilan</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((room, ri) => {
                const rowVisits = Object.values(grid[room.id]).filter(Boolean);
                const visitCount = rowVisits.length;
                const hasProblem = rowVisits.some(v => v.etat === "mauvais");
                const hasWarning = rowVisits.some(v => v.etat === "moyen");
                const isOk = visitCount >= 2 && !hasProblem;
                return (
                  <tr key={room.id} style={{ background: ri % 2 === 0 ? "#fff" : "#faf8ff" }}>
                    <td style={{ padding: "8px 16px", fontWeight: 700, fontSize: 13, color: "#1e1b4b", borderBottom: "1px solid #ede9fe" }}>
                      {room.label.replace("Chambre ", "Ch. ")}
                    </td>
                    {weekDays.map((_, i) => {
                      const entry = grid[room.id][i];
                      return (
                        <td key={i} style={{ padding: "6px 6px", textAlign: "center", borderBottom: "1px solid #ede9fe" }}>
                          <div style={cellStyle(entry)}>
                            {entry ? (
                              <>
                                <span>{etatIcon[entry.etat]}</span>
                                {entry.jeuneRepris && <span style={{ fontSize: 9, position: "absolute", top: 2, right: 4, color: "#f59e0b" }}>!</span>}
                              </>
                            ) : <span style={{ fontSize: 16, color: "#ede9fe" }}>–</span>}
                          </div>
                        </td>
                      );
                    })}
                    <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: "1px solid #ede9fe" }}>
                      <span style={{
                        display: "inline-block", borderRadius: 20, padding: "3px 10px",
                        fontSize: 11, fontWeight: 700,
                        background: isOk ? "#f0fdf8" : hasProblem ? "#fff1f2" : hasWarning ? "#fffbeb" : visitCount === 0 ? "#fff1f2" : "#fffbeb",
                        color: isOk ? "#10b981" : hasProblem ? "#f43f5e" : hasWarning ? "#f59e0b" : visitCount === 0 ? "#f43f5e" : "#f59e0b",
                      }}>
                        {visitCount === 0 ? "0/2" : visitCount === 1 ? "1/2" : `${visitCount} ✓`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td style={{ padding: "10px 16px", fontWeight: 800, fontSize: 12, color: "#6b21a8", background: "#f5f3ff", borderRadius: "0 0 0 14px" }}>TOTAL TOURS</td>
                {weekDays.map((d, i) => {
                  const count = Object.values(grid).filter(r => r[i]).length;
                  return (
                    <td key={i} style={{ padding: "10px 8px", textAlign: "center", background: "#f5f3ff", fontWeight: 700, fontSize: 12, color: count > 0 ? "#7c3aed" : "#ddd6fe" }}>
                      {count > 0 ? count : "—"}
                    </td>
                  );
                })}
                <td style={{ background: "#f5f3ff", borderRadius: "0 0 14px 0" }}/>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  };

  // ════════════════════════════════════════════════════════════════
  // TAB: FICHES D'ALERTE
  // ════════════════════════════════════════════════════════════════
  const ALERT_STATUS_LABELS = { nouvelle: "Nouvelle", vue: "Vue", traitee: "Traitée" };
  const ALERT_STATUS_COLORS = { nouvelle: "#f43f5e", vue: "#f59e0b", traitee: "#10b981" };
  const ALERT_STATUS_BG    = { nouvelle: "#fff1f2", vue: "#fffbeb", traitee: "#f0fdf8" };

  const ESCALADE_STEPS = [
    "Rappel formel du cadre",
    "Accompagnement à la remise en état immédiate",
    "Note d'incident",
    "Entretien de recadrage avec le coordinateur",
    "Entretien de recadrage SEMNA",
  ];

  const renderAlertes = () => {
    if (selectedAlert) {
      const alert = allAlerts.find(a => a.id === selectedAlert);
      if (!alert) { setSelectedAlert(null); return null; }
      const status = alertStatuses[alert.id] ?? "nouvelle";
      const badCriteria = CRITERIA.filter(c => alert.criteria?.[c.id] === false);

      return (
        <div>
          <button style={{ ...styles.secondaryBtn, marginBottom: 16 }} onClick={() => setSelectedAlert(null)}>
            ← Retour aux fiches
          </button>

          {/* Header fiche */}
          <div style={{ ...styles.card, borderLeft: `5px solid ${ALERT_STATUS_COLORS[status]}` }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, color: "#6b21a8", letterSpacing: 2, marginBottom: 4, textTransform: "uppercase" }}>Fiche d'alerte — Tour des chambres</div>
                <div style={{ fontWeight: 800, fontSize: 22, color: "#1e1b4b" }}>
                  {rooms.find(r => r.id === alert.roomId)?.label ?? alert.roomId}
                </div>
                <div style={{ fontSize: 13, color: "#6b21a8", marginTop: 4 }}>
                  {formatDate(alert.date)} · {staffNames(alert.staffIds)}
                </div>
              </div>
              <div style={{ display: "flex", flex: "column", gap: 8, alignItems: "flex-end" }}>
                <span style={{ background: ALERT_STATUS_BG[status], color: ALERT_STATUS_COLORS[status], border: `1.5px solid ${ALERT_STATUS_COLORS[status]}44`, borderRadius: 20, padding: "4px 14px", fontWeight: 800, fontSize: 12 }}>
                  {ALERT_STATUS_LABELS[status]}
                </span>
                {alert.etat === "mauvais" && <Badge etat="mauvais" />}
                {alert.jeuneRepris && <span style={{ background: "#fffbeb", color: "#f59e0b", border: "1px solid #f59e0b33", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>⚠ Jeune repris</span>}
              </div>
            </div>

            {/* Section 1 — Problèmes constatés */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#f43f5e", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>Critères non conformes</div>
              {badCriteria.length === 0
                ? <span style={{ fontSize: 13, color: "#a78bfa", fontStyle: "italic" }}>Aucun critère en échec — alerte déclenchée par reprise du jeune</span>
                : <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {badCriteria.map(c => (
                      <span key={c.id} style={{ background: "#fff1f2", color: "#f43f5e", border: "1px solid #f43f5e33", borderRadius: 20, padding: "4px 12px", fontSize: 12, fontWeight: 700 }}>
                        {c.icon} {c.label}
                      </span>
                    ))}
                  </div>
              }
            </div>

            {/* Section 2 — Présence & Reprise */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
              <div style={{ background: "#faf8ff", borderRadius: 10, padding: "12px 16px", border: "1px solid #ede9fe" }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 4 }}>Présence</div>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#1e1b4b" }}>
                  {alert.presence === "present" ? "👤 Présent" : alert.presence === "absent" ? "— Absent" : "Non renseigné"}
                </div>
              </div>
              <div style={{ background: alert.jeuneRepris ? "#fffbeb" : "#faf8ff", borderRadius: 10, padding: "12px 16px", border: `1px solid ${alert.jeuneRepris ? "#f59e0b33" : "#ede9fe"}` }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 4 }}>Reprise</div>
                <div style={{ fontWeight: 700, fontSize: 14, color: alert.jeuneRepris ? "#f59e0b" : "#1e1b4b" }}>
                  {alert.jeuneRepris === true ? "⚠ Oui — jeune repris" : alert.jeuneRepris === false ? "✓ Non nécessaire" : "Non renseigné"}
                </div>
              </div>
            </div>

            {/* Section 3 — Action prise */}
            {alert.actionPrise && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 6 }}>Action déjà prise</div>
                <div style={{ background: "#faf8ff", borderRadius: 10, padding: "12px 16px", border: "1px solid #ede9fe", fontSize: 13, color: "#1e1b4b", lineHeight: 1.6 }}>
                  {alert.actionPrise}
                </div>
              </div>
            )}

            {/* Section 4 — Observation */}
            {alert.observation && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 6 }}>Observation</div>
                <div style={{ background: "#faf8ff", borderRadius: 10, padding: "12px 16px", border: "1px solid #ede9fe", fontSize: 13, color: "#1e1b4b", fontStyle: "italic", lineHeight: 1.6 }}>
                  {alert.observation}
                </div>
              </div>
            )}
          </div>

          {/* Procédure d'escalade */}
          <div style={styles.card}>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#7c3aed", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 14 }}>
              Procédure d'escalade institutionnelle
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
              {ESCALADE_STEPS.map((step, i) => {
                const stepKey = `${alert.id}_step${i}`;
                const done = alertStatuses[stepKey];
                return (
                  <div key={i} style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "10px 14px", borderRadius: 10,
                    background: done ? "#f0fdf8" : "#faf8ff",
                    border: `1.5px solid ${done ? "#10b98144" : "#ede9fe"}`,
                    transition: "all .15s",
                  }}>
                    <button onClick={async () => {
                      const ns = { ...alertStatuses, [stepKey]: !done };
                      await saveAlertStatuses(ns);
                    }} style={{
                      width: 26, height: 26, borderRadius: "50%", border: `2px solid ${done ? "#10b981" : "#ddd6fe"}`,
                      background: done ? "#10b981" : "#fff", cursor: "pointer", flexShrink: 0,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {done && <span style={{ color: "#fff", fontSize: 13, fontWeight: 800 }}>✓</span>}
                    </button>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: "#a78bfa", marginRight: 8 }}>Étape {i + 1}</span>
                      <span style={{ fontSize: 13, fontWeight: done ? 700 : 400, color: done ? "#10b981" : "#1e1b4b", textDecoration: done ? "line-through" : "none" }}>{step}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Statut de la fiche */}
            <div style={{ fontSize: 11, fontWeight: 800, color: "#6b21a8", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>Statut de la fiche</div>
            <div style={{ display: "flex", gap: 8 }}>
              {Object.entries(ALERT_STATUS_LABELS).map(([k, label]) => (
                <button key={k} onClick={async () => {
                  await saveAlertStatuses({ ...alertStatuses, [alert.id]: k });
                }} style={{
                  flex: 1, padding: "9px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
                  border: `2px solid ${status === k ? ALERT_STATUS_COLORS[k] : "#ddd6fe"}`,
                  background: status === k ? ALERT_STATUS_BG[k] : "#faf8ff",
                  color: status === k ? ALERT_STATUS_COLORS[k] : "#a78bfa",
                  fontWeight: 700, fontSize: 13,
                }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // Alert list view
    const filterStatus = ["toutes", "nouvelle", "vue", "traitee"];

    const filtered = allAlerts.filter(a => {
      const s = alertStatuses[a.id] ?? "nouvelle";
      return alertFilter === "toutes" || s === alertFilter;
    });

    return (
      <div>
        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 20 }}>
          {[
            { label: "Total alertes", count: allAlerts.length, color: "#7c3aed", bg: "#e0f5f7" },
            { label: "Nouvelles", count: allAlerts.filter(a => !alertStatuses[a.id] || alertStatuses[a.id] === "nouvelle").length, color: "#f43f5e", bg: "#fff1f2" },
            { label: "En cours", count: allAlerts.filter(a => alertStatuses[a.id] === "vue").length, color: "#f59e0b", bg: "#fffbeb" },
            { label: "Traitées", count: allAlerts.filter(a => alertStatuses[a.id] === "traitee").length, color: "#10b981", bg: "#f0fdf8" },
          ].map(s => (
            <div key={s.label} style={{ background: s.bg, border: `1.5px solid ${s.color}22`, borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: s.color }}>{s.count}</div>
              <div style={{ fontSize: 12, color: s.color, fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Filter tabs */}
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
          {filterStatus.map(f => (
            <button key={f} onClick={() => setAlertFilter(f)} style={{
              padding: "6px 14px", borderRadius: 20, border: "none", cursor: "pointer", fontFamily: "inherit",
              background: alertFilter === f ? "#1e1b4b" : "#ede9fe",
              color: alertFilter === f ? "#fff" : "#6b21a8",
              fontWeight: 700, fontSize: 12,
            }}>
              {f === "toutes" ? "Toutes" : ALERT_STATUS_LABELS[f]}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div style={{ ...styles.card, textAlign: "center", color: "#a78bfa", padding: "40px 24px" }}>
            {activeFilter === "nouvelle" ? "✓ Aucune alerte en attente" : "Aucune fiche dans cette catégorie"}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filtered.map(alert => {
              const status = alertStatuses[alert.id] ?? "nouvelle";
              const badCriteria = CRITERIA.filter(c => alert.criteria?.[c.id] === false);
              const stepsCompleted = ESCALADE_STEPS.filter((_, i) => alertStatuses[`${alert.id}_step${i}`]).length;
              return (
                <div key={alert.id} style={{
                  background: "#fff", borderRadius: 12, overflow: "hidden",
                  border: `1.5px solid ${ALERT_STATUS_COLORS[status]}44`,
                  cursor: "pointer", transition: "box-shadow .15s",
                  boxShadow: "0 1px 4px #0000000a",
                }} onClick={() => setSelectedAlert(alert.id)}>
                  {/* Color strip */}
                  <div style={{ height: 4, background: ALERT_STATUS_COLORS[status] }} />
                  <div style={{ padding: "14px 18px", display: "flex", alignItems: "flex-start", gap: 14 }}>
                    {/* Icon */}
                    <div style={{
                      width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                      background: ALERT_STATUS_BG[status],
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 20,
                    }}>
                      {alert.etat === "mauvais" ? "🚨" : "⚠️"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                        <span style={{ fontWeight: 800, fontSize: 15, color: "#1e1b4b" }}>
                          {rooms.find(r => r.id === alert.roomId)?.label ?? alert.roomId}
                        </span>
                        <span style={{ background: ALERT_STATUS_BG[status], color: ALERT_STATUS_COLORS[status], borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>
                          {ALERT_STATUS_LABELS[status]}
                        </span>
                        {alert.jeuneRepris && <span style={{ background: "#fffbeb", color: "#f59e0b", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>⚠ Repris</span>}
                      </div>
                      <div style={{ fontSize: 12, color: "#6b21a8", marginBottom: 6 }}>
                        {formatDate(alert.date)} · {staffNames(alert.staffIds)}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {badCriteria.slice(0, 4).map(c => (
                          <span key={c.id} style={{ fontSize: 11, background: "#fff1f2", color: "#f43f5e", borderRadius: 20, padding: "2px 8px" }}>
                            {c.icon} {c.label}
                          </span>
                        ))}
                        {badCriteria.length > 4 && <span style={{ fontSize: 11, color: "#a78bfa" }}>+{badCriteria.length - 4} autres</span>}
                      </div>
                    </div>
                    <div style={{ flexShrink: 0, textAlign: "right" }}>
                      {stepsCompleted > 0 && (
                        <div style={{ fontSize: 11, color: "#7c3aed", fontWeight: 700, marginBottom: 4 }}>
                          Escalade : {stepsCompleted}/5
                        </div>
                      )}
                      <span style={{ fontSize: 12, color: "#a78bfa" }}>Voir →</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={styles.app}>
      <div style={styles.header}>
        <div>
          <span style={styles.logo}>Résidence Le Rouergue</span>
          <span style={styles.logoSub}>SUIVI DES TOURS DE CHAMBRES</span>
        </div>
        <nav style={styles.nav}>
          {TABS.map(t => (
            <button key={t.id} style={styles.navBtn(tab === t.id)} onClick={() => setTab(t.id)}>
              {t.label}
              {t.id === "alertes" && pendingAlerts.length > 0 && (
                <span style={{
                  marginLeft: 6, background: "#f43f5e", color: "#fff",
                  borderRadius: "50%", width: 16, height: 16, fontSize: 10,
                  fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center",
                }}>{pendingAlerts.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginLeft: 12 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>{currentUser?.name}</div>
            <div style={{ color: "#c4b5fd", fontSize: 10 }}>{currentUser?.role}</div>
          </div>
          <button onClick={() => setCurrentUser(null)} style={{
            background: "#ffffff22", border: "1px solid #ffffff33", color: "#c4b5fd",
            borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontSize: 11, fontFamily: "inherit",
          }}>Déconnexion</button>
        </div>
      </div>
      <div style={styles.main}>
        {tab === "dashboard"  && renderDashboard()}
        {tab === "newtour"    && renderNewTour()}
        {tab === "suivi"      && renderSuivi()}
        {tab === "alertes"    && renderAlertes()}
        {tab === "historique" && renderHistorique()}
        {tab === "rapports"   && renderRapports()}
        {tab === "settings"   && renderSettings()}
      </div>
    </div>
  );
}
