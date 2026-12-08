// ממשק המנהל: יומן האירועים של כל הסוכנים, בזמן אמת. מוצג רק למנהל.
import { isAdmin, watchEvents } from "./events.js";
import { watchAllSpecs, STATUS } from "./specs.js";

const $ = (id) => document.getElementById(id);
const STEP_NAMES = { 1: "סוג לקוח", 2: "פרטי לקוח", 3: "מעבר", 4: "בחירת מוצרים", 5: "שאלות המוצרים", 6: "סיכום", 7: "סיום" };
const TYPE_NAMES = { new: "לקוח חדש", existing: "לקוח קיים" };

let stop = null;
let all = [];
let tab = "sessions";      // sessions | feed
let filter = "all";        // all | hes | err
let agent = "";            // "" = כולם
let lastError = null;
let allSpecs = [];
let specsErr = null;
let stopSpecs = null;
const open = new Set();    // סשנים פתוחים

// בידוד כיווניות: שמות באנגלית בתוך משפט בעברית נשארים במקומם ולא מתהפכים
const iso = (t) => `\u2068${t ?? ""}\u2069`;

export function describe(ev) {
  const d = ev.data || {};
  switch (ev.type) {
    case "session_start": return "נכנס למערכת";
    case "flow_start": return d.resumed ? "חזר להמשיך אפיון שהתחיל" : "התחיל אפיון חדש";
    case "type_selected": return `בחר: ${TYPE_NAMES[d.type] || d.type}`;
    case "type_changed": return `שינה סוג לקוח: מ${TYPE_NAMES[d.from] || d.from} ל${TYPE_NAMES[d.to] || d.to}`;
    case "step_view": return `עבר למסך ${STEP_NAMES[d.step] || d.step}`;
    case "erp_opened": return "פתח את רשימת ה-ERP";
    case "erp_selected": return `בחר ERP: ${iso(d.name)}`;
    case "erp_changed": return `שינה ERP: מ-${iso(d.fromName)} ל-${iso(d.name)}`;
    case "erp_dismissed": return "סגר את רשימת ה-ERP בלי לבחור";
    case "back": return `חזר אחורה ממסך ${STEP_NAMES[d.from] || d.from}`;
    case "customer_edit": return "לחץ על עריכת פרטי הלקוח";
    case "products_edit": return "חזר לשנות או להוסיף מוצרים";
    case "customer_done": return "סיים את פרטי הלקוח";
    case "transition_skipped": return "דילג על מסך המעבר";
    case "product_selected": return `סימן מוצר: ${iso(d.name)}`;
    case "product_deselected": return `ביטל סימון מוצר: ${iso(d.name)}`;
    case "sub_selected": return `${iso(d.product)}: בחר ${iso(d.name)}`;
    case "sub_changed": return `${iso(d.product)}: שינה מ-${iso(d.fromName)} ל-${iso(d.name)}`;
    case "products_done": return `סיים לבחור מוצרים: ${iso((d.products || []).join(", "))}`;
    case "product_done": return `סיים את השאלות של ${iso(d.name)}`;
    case "answer": return `${iso(d.product)}: ענה על "${iso(d.q)}"`;
    case "answer_changed": return `${iso(d.product)}: שינה תשובה ל"${iso(d.q)}"`;
    case "answer_dk": return `${iso(d.product)}: "לא יודע" ל"${iso(d.q)}"`;
    case "answer_text": return `${iso(d.product)}: כתב הערה ב"${iso(d.q)}"`;
    case "summary_edit": return `חזר מהסיכום לערוך את ${iso(d.name)}`;
    case "spec_completed": return `סיים אפיון: ${iso((d.products || []).join(", "))}`;
    case "mail_opened": return "פתח מייל למנהל";
    case "spec_copied": return "העתיק את האפיון";
    case "spec_marked_sent": return "סימן שהאפיון נשלח";
    case "spec_opened": return "פתח אפיון מההיסטוריה";
    case "view_history": return "נכנס להיסטוריה";
    case "view_settings": return "נכנס להגדרות";
    case "unsent_reminder": return `תזכורת: ${d.count} אפיונים לא נשלחו`;
    case "setting_remind": return `תזכורות ${d.on ? "הופעלו" : "כובו"}`;
    case "signout": return "יצא מהמערכת";
    case "error": return `שגיאה: ${iso(d.message || "")}`;
    default: return ev.type;
  }
}

const pad = (n) => String(n).padStart(2, "0");
const hhmmss = (ms) => { const t = new Date(ms); return `${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`; };
const dayLabel = (ms) => new Date(ms).toLocaleDateString("he-IL", { day: "numeric", month: "short" });

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function groupSessions(events) {
  const map = new Map();
  for (const ev of events) {
    const k = ev.sessionId || ev.id;
    if (!map.has(k)) map.set(k, { id: k, events: [], agent: ev.agent || ev.email || "?", uid: ev.uid });
    map.get(k).events.push(ev);
  }
  const list = [...map.values()];
  for (const s of list) {
    s.events.sort((a, b) => a.ms - b.ms);
    s.start = s.events[0].ms;
    s.end = s.events[s.events.length - 1].ms;
    s.hes = s.events.filter((e) => e.hesitation).length;
    s.err = s.events.filter((e) => e.type === "error").length;
    const last = [...s.events].reverse().find((e) => e.customer && (e.customer.name || e.customer.erp));
    s.customer = last?.customer || {};
  }
  list.sort((a, b) => b.end - a.end);
  return list;
}

function passes(ev) {
  if (agent && (ev.uid !== agent)) return false;
  if (filter === "hes") return !!ev.hesitation;
  if (filter === "err") return ev.type === "error";
  return true;
}

function paintStats(events) {
  const sessions = new Set(events.map((e) => e.sessionId || e.id));
  const set = (id, n) => { $(id).textContent = String(n); };
  set("st-sessions", sessions.size);
  set("st-events", events.length);
  set("st-hes", events.filter((e) => e.hesitation).length);
  set("st-err", events.filter((e) => e.type === "error").length);
}

function paintAgents(events) {
  const sel = $("admin-agent");
  const seen = new Map();
  for (const e of events) if (e.uid && !seen.has(e.uid)) seen.set(e.uid, e.agent || e.email || e.uid);
  const want = ["", ...seen.keys()].join("|");
  if (sel.dataset.sig === want) return;
  sel.dataset.sig = want;
  sel.replaceChildren(new Option("כל הסוכנים", ""));
  for (const [uid, name] of seen) sel.appendChild(new Option(name, uid));
  sel.value = seen.has(agent) ? agent : "";
  if (!seen.has(agent)) agent = "";
}

function eventRow(ev, withAgent) {
  const row = el("div", "ev" + (ev.hesitation ? " hes" : "") + (ev.type === "error" ? " err" : ""));
  row.append(el("span", "dot"), el("span", "tm", hhmmss(ev.ms)));
  const body = el("span", "tx");
  if (withAgent) body.append(el("b", "", (ev.agent || ev.email || "?") + ": "));
  body.append(document.createTextNode(describe(ev)));
  if (ev.hesitation) body.append(el("em", "", " · היסוס"));
  row.append(body);
  return row;
}

function render() {
  const listEl = $("admin-list");
  if (lastError) {
    listEl.replaceChildren(el("p", "admin-empty",
      lastError.code === "permission-denied"
        ? "אין הרשאה לקרוא את היומן. כללי האבטחה של Firestore עדיין לא פורסמו, או שהחשבון הזה אינו מנהל."
        : "לא ניתן לטעון את היומן כרגע: " + (lastError.code || lastError.message || "שגיאה")));
    return;
  }
  const events = all.filter((e) => !agent || e.uid === agent);
  paintStats(events);
  paintAgents(all);

  if (tab === "specs") {
    if (specsErr) { listEl.replaceChildren(el("p", "admin-empty", specsErr.code === "permission-denied" ? "אין הרשאה לקרוא אפיונים. כללי Firestore החדשים עדיין לא פורסמו." : "לא ניתן לטעון אפיונים: " + (specsErr.code || "שגיאה"))); return; }
    const rows = allSpecs.filter((x) => (!agent || x.uid === agent) && (filter === "all" || filter === "hes" ? true : false))
      .sort((a, b) => (a.status === "completed" ? 0 : 1) - (b.status === "completed" ? 0 : 1) || (b.updatedMs || 0) - (a.updatedMs || 0));
    if (!rows.length) { listEl.replaceChildren(el("p", "admin-empty", "עדיין אין אפיונים")); return; }
    const frag = document.createDocumentFragment();
    const n = rows.filter((x) => x.status === "completed").length;
    if (n) frag.append(el("p", "admin-empty", `${n} אפיונים הושלמו ועדיין לא נשלחו`));
    for (const x of rows) {
      const c = el("article", "acard" + (x.status === "completed" ? " unsent" : ""));
      const t = el("div", "s1");
      t.append(el("b", "", `${x.customer?.name || "?"} (${x.customer?.code || ""})`), el("span", `pill ${x.cancelled ? "cancelled" : x.status}`, x.cancelled ? "בוטל" : (STATUS[x.status] || x.status)));
      c.append(t, el("div", "s2", `${x.agent || x.email || "?"} · ${dayLabel(x.updatedMs || 0)} ${hhmmss(x.updatedMs || 0)}`),
        el("div", "s2", (x.products || []).length + " מוצרים"));
      frag.append(c);
    }
    listEl.replaceChildren(frag);
    return;
  }

  if (tab === "feed") {
    const rows = all.filter(passes);
    if (!rows.length) { listEl.replaceChildren(el("p", "admin-empty", "אין אירועים להצגה")); return; }
    const frag = document.createDocumentFragment();
    let day = "";
    for (const ev of rows) {
      const d = dayLabel(ev.ms);
      if (d !== day) { day = d; frag.append(el("h4", "day", d)); }
      frag.append(eventRow(ev, true));
    }
    listEl.replaceChildren(frag);
    return;
  }

  let sessions = groupSessions(all.filter((e) => !agent || e.uid === agent));
  if (filter === "hes") sessions = sessions.filter((s) => s.hes);
  if (filter === "err") sessions = sessions.filter((s) => s.err);
  if (!sessions.length) { listEl.replaceChildren(el("p", "admin-empty", "אין סשנים להצגה")); return; }
  const frag = document.createDocumentFragment();
  for (const s of sessions) {
    const card = el("article", "sess" + (open.has(s.id) ? " open" : ""));
    const head = el("button", "sess-head");
    head.type = "button";
    head.setAttribute("aria-expanded", open.has(s.id) ? "true" : "false");
    const t1 = el("div", "s1");
    t1.append(el("b", "", s.agent), el("span", "when", `${dayLabel(s.start)} ${hhmmss(s.start)}`));
    const c = s.customer;
    const who = c.name ? `${c.name}${c.code ? ` (${c.code})` : ""}` : "עדיין בלי לקוח";
    const t2 = el("div", "s2", who);
    const badges = el("div", "badges");
    badges.append(el("span", "bd", `${s.events.length} אירועים`));
    if (s.hes) badges.append(el("span", "bd hes", `${s.hes} היסוסים`));
    if (s.err) badges.append(el("span", "bd err", `${s.err} שגיאות`));
    head.append(t1, t2, badges);
    head.addEventListener("click", () => {
      open.has(s.id) ? open.delete(s.id) : open.add(s.id);
      render();
    });
    card.append(head);
    if (open.has(s.id)) {
      const tl = el("div", "timeline");
      for (const ev of s.events) tl.append(eventRow(ev, false));
      card.append(tl);
    }
    frag.append(card);
  }
  listEl.replaceChildren(frag);
}

function showAdmin(on) {
  $("admin-view").classList.toggle("hidden", !on);
  $("app-view").classList.toggle("hidden", on);
  if (on) {
    lastError = null;
    stop?.();
    stop = watchEvents((events, err) => { all = events; lastError = err; render(); });
    stopSpecs?.();
    stopSpecs = watchAllSpecs((list, err) => { allSpecs = list; specsErr = err; render(); });
    render();
  } else {
    stop?.(); stop = null; stopSpecs?.(); stopSpecs = null;
  }
}

let wired = false;
export function setupAdmin(user) {
  const btn = $("admin-open");
  const admin = isAdmin(user);
  btn.classList.toggle("hidden", !admin);
  $("app-view").querySelector(".topbar").classList.toggle("has-admin", admin);
  if (!admin) return;
  if (wired) return;
  wired = true;
  btn.addEventListener("click", () => showAdmin(true));
  $("admin-back").addEventListener("click", () => showAdmin(false));
  document.querySelectorAll(".atab").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab;
    document.querySelectorAll(".atab").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  document.querySelectorAll(".achip").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll(".achip").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  $("admin-agent").addEventListener("change", (e) => { agent = e.target.value; render(); });
}

export function teardownAdmin() {
  stop?.(); stop = null; all = []; stopSpecs?.(); stopSpecs = null; allSpecs = [];
  $("admin-view").classList.add("hidden");
  $("admin-open").classList.add("hidden");
  $("app-view").querySelector(".topbar")?.classList.remove("has-admin");
}
