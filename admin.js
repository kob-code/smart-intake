// ממשק המנהל: יומן האירועים של כל הסוכנים, בזמן אמת. מוצג רק למנהל.
import { isAdmin, watchEvents } from "./events.js";
import { watchAllSpecs, STATUS, DEFAULT_TEMPLATE, TEMPLATE_PRESETS, getTemplate, saveTemplate, buildSummary } from "./specs.js";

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
    case "sub_toggled": return `${iso(d.product)}: ${d.on ? "סימן" : "ביטל סימון"} ${iso(d.name)}`;
    case "erp_db_selected": return `בחר מסד נתונים ב-${iso(d.erp)}: ${iso(d.db)}`;
    case "spec_cancelled": return `ביטל את האפיון`;
    case "spec_cancel_undone": return `ביטל את הביטול של האפיון`;
    case "sub_changed": return `${iso(d.product)}: שינה מ-${iso(d.fromName)} ל-${iso(d.name)}`;
    case "products_done": return `סיים לבחור מוצרים: ${iso((d.products || []).join(", "))}`;
    case "product_done": return `סיים את השאלות של ${iso(d.name)}`;
    case "answer": return `${iso(d.product)}: ענה על "${iso(d.q)}"`;
    case "answer_changed": return `${iso(d.product)}: שינה תשובה ל"${iso(d.q)}"`;
    case "answer_dk": return `${iso(d.product)}: "לא יודע" ל"${iso(d.q)}"`;
    case "answer_text": return `${iso(d.product)}: כתב הערה ב"${iso(d.q)}"`;
    case "summary_edit": return `חזר מהסיכום לערוך את ${iso(d.name)}`;
    case "spec_completed": return `סיים אפיון: ${iso((d.products || []).join(", "))}`;
    case "contact_toggled": return d.on ? "הוסיף נמען מאנשי הקשר" : "הסיר נמען מאנשי הקשר";
    case "settings_open": return "פתח הגדרות";
    case "mailfmt_set": return d.fmt === "table" ? "בחר מייל בטבלה" : d.fmt === "text" ? "בחר מייל בטקסט" : "בחר פורמט מייל אוטומטי";
    case "signature_set": return "עדכן חתימה";
    case "mail_copied": return "העתיק מייל מעוצב";
    case "link_copied": return "העתיק קישור לאפיון";
    case "text_copied": return "העתיק טקסט מהמסך הסופי";
    case "billing_set": return "עדכן חיוב";
    case "recipient_set": return "בחר נמען";
    case "coord_set": return "ענה על שאלות התיאום";
    case "qmode_set": return d.mode === "list" ? "שינה תצוגת שאלות לרשימה" : "שינה תצוגת שאלות לחלון קופץ";
    case "home_new": return "לחץ על בית: אפיון חדש";
    case "mail_opened": return d.scope === "api" ? "פתח מייל למנהל ה-API" : d.scope === "impl" ? "פתח מייל למנהל המיישמים" : "פתח מייל למנהל";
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
  if (ev.hesitation) body.append(el("em", "", " · נקודה חשובה"));
  row.append(body);
  return row;
}

/* ---------- תבניות שליחה ---------- */
let tplBuilt = false;
const SAMPLE = {
  id: "sample", status: "completed", agent: "שם הסוכן", email: "agent@example.com",
  customer: { type: "new", name: "חברת לדוגמה", code: "C100", erp: "priority" },
  products: ["smadar", "docserver", "smadarmobile"], subs: { smadarmobile: "pro" },
  answers: { smadar: { stations: 3, barcode: "no", smartcard: "no" }, docserver: { channels: ["sms", "mail"], attachments: "yes" }, smadarmobile: { drivers: 12, dispatchers: 2 }, __shared: { conn: "api_ours", sh: "tosend" } },
};
function buildTemplates() {
  const box = $("admin-list");
  box.replaceChildren();
  const t = { ...DEFAULT_TEMPLATE, ...getTemplate() };
  const wrap = el("div", "tpl");
  const msg = el("span", "save-msg", "");
  const pre = el("pre", "preview");
  const inputs = {};
  const refresh = () => {
    for (const [k, i] of Object.entries(inputs)) t[k] = i.type === "checkbox" ? i.checked : i.value;
    const s = buildSummary(SAMPLE, { ...DEFAULT_TEMPLATE, ...t });
    pre.textContent = `${s.mailTo ? `אל: ${s.mailTo}\n` : ""}נושא: ${s.mailSubject}\n\n${s.mailBody}`;
  };

  const c1 = el("div", "card");
  c1.append(el("h3", "", "סגנון המייל"));
  const presets = el("div", "presets");
  const pbtns = {};
  for (const [id, p] of Object.entries(TEMPLATE_PRESETS)) {
    const b = el("button", "preset" + (t.preset === id ? " on" : ""), p.label); b.type = "button";
    b.addEventListener("click", () => {
      t.preset = id; inputs.showActions.checked = p.showActions; inputs.showFull.checked = p.showFull;
      Object.entries(pbtns).forEach(([k, x]) => x.classList.toggle("on", k === id)); refresh();
    });
    pbtns[id] = b; presets.append(b);
  }
  c1.append(presets);
  const tg = (key, label) => { const l = el("label", "tgl"); const i = document.createElement("input"); i.type = "checkbox"; i.checked = !!t[key]; inputs[key] = i; i.addEventListener("input", () => { Object.values(pbtns).forEach((x) => x.classList.remove("on")); t.preset = "custom"; refresh(); }); l.append(i, document.createTextNode(label)); return l; };
  c1.append(tg("showActions", "להציג רשימת מה נדרש מהמנהל"), tg("showFull", "להציג את האפיון המלא"));

  const c2 = el("div", "card");
  c2.append(el("h3", "", "הטקסט"));
  const fld = (key, label, multi) => { const l = el("label", "f", label); const i = document.createElement(multi ? "textarea" : "input"); if (!multi) i.type = "text"; i.value = t[key] ?? ""; inputs[key] = i; i.addEventListener("input", refresh); l.append(i); return l; };
  c2.append(fld("to", "נמען ל\"שלח הכל יחד\" (אפשר כמה, מופרדים בפסיק)"), fld("toApi", "נמען ל\"רק מנהל ה-API\" (אם ריק, כמו שלמעלה)"), fld("toImpl", "נמען ל\"רק מנהל המיישמים\" (אם ריק, כמו שלמעלה)"), fld("subject", "נושא המייל"), fld("greeting", "פתיחה (שלום, יקבל את שם הנמען, או {name})"), fld("intro", "משפט פתיחה", true),
    fld("noActions", "טקסט כשאין פעולות"), fld("fullTitle", "כותרת האפיון המלא"), fld("closing", "סיום וחתימה", true));
  c2.append(el("p", "hint2", "אפשר להשתמש בשדות: {customer} שם לקוח, {code} קוד לקוח, {customer_code} שם וקוד, {erp} מערכת, {type} סוג לקוח, {agent} שם הסוכן, {date} תאריך."));

  const c3 = el("div", "card wide");
  c3.append(el("h3", "", "תצוגה מקדימה (עם נתוני דוגמה)"), pre);
  const row = el("div", "save-row");
  const save = el("button", "cta", "שמירה לכל הסוכנים"); save.type = "button";
  save.addEventListener("click", async () => {
    refresh(); save.disabled = true; msg.textContent = "שומר...";
    try { await saveTemplate({ ...t }); msg.textContent = "נשמר. כל הסוכנים יראו את התבנית החדשה"; }
    catch (e) { msg.textContent = e?.code === "permission-denied" ? "אין הרשאה: כללי Firestore עדיין לא עודכנו" : "השמירה נכשלה"; }
    save.disabled = false;
  });
  const reset = el("button", "btn2 sm", "איפוס לברירת מחדל"); reset.type = "button";
  reset.addEventListener("click", () => {
    for (const [k, i] of Object.entries(inputs)) { if (i.type === "checkbox") i.checked = !!DEFAULT_TEMPLATE[k]; else i.value = DEFAULT_TEMPLATE[k] ?? ""; }
    Object.entries(pbtns).forEach(([k, x]) => x.classList.toggle("on", k === "full"));
    t.preset = "full"; refresh(); msg.textContent = "הוחזר לברירת מחדל. לחץ שמירה כדי להחיל על כולם";
  });
  row.append(save, reset, msg); c3.append(row);
  wrap.append(c1, c2, c3);
  box.append(wrap);
  tplBuilt = true;
  refresh();
}

function render() {
  const listEl = $("admin-list");
  $("admin-view").classList.toggle("tpl-mode", tab === "templates" || tab === "contacts");
  if (tab === "templates") { if (!tplBuilt) buildTemplates(); return; }
  tplBuilt = false;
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
    if (s.hes) badges.append(el("span", "bd hes", `${s.hes} נקודות חשובות`));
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
let curUser = null;
export function setupAdmin(user) {
  curUser = user;
  // הניהול מוסתר: נפתח רק בשלוש לחיצות על בס"ד, ורק למנהל
  $("admin-open").classList.add("hidden");
  if (!isAdmin(user)) return;
  if (wired) return;
  wired = true;
  const bsd = document.querySelector(".sitebar .bsd");
  let taps = [];
  bsd?.addEventListener("click", () => {
    const now = Date.now();
    taps = [...taps.filter((t) => now - t < 1200), now];
    if (taps.length >= 3) {
      taps = [];
      if (isAdmin(curUser)) showAdmin(true);   // בודקים שוב: אולי בינתיים התחבר משתמש אחר
    }
  });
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
  curUser = null;
  stop?.(); stop = null; all = []; stopSpecs?.(); stopSpecs = null; allSpecs = [];
  $("admin-view").classList.add("hidden");
  $("admin-open").classList.add("hidden");
  $("app-view").querySelector(".topbar")?.classList.remove("has-admin");
}
