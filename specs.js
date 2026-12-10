// אפיונים: שמירה מקומית (תמיד עובדת) + סנכרון ל-Firestore (למנהל ולמכשירים אחרים).
// כשל בכתיבה לענן לא עוצר כלום: האפיון נשמר במכשיר ומסתנכרן בשמירה הבאה.
import {
  getFirestore, doc, setDoc, getDoc, deleteDoc, collection, query, where, onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { productById, subLabel, erpById, erpBase, erpLabel, hasSub, TYPE_LABEL, PRODUCTS, supports } from "./catalog.js";
import { screenFor, getAnswer, formatAnswer, connOwner, selectedIds, SH_QUESTION, needsSH, arr } from "./questions.js";

const COL = "specs";

/* ---------- תבנית שליחה (מוגדרת על ידי המנהל, חלה על כולם) ---------- */
export const DEFAULT_TEMPLATE = {
  preset: "full",
  to: "",
  toApi: "",
  toImpl: "",
  subject: "אפיון התקנה: {customer_code}",
  greeting: "שלום,",
  intro: "להלן אפיון התקנה ללקוח {customer_code}.",
  actionsTitle: "נדרש ממך:",
  noActions: "לא נדרשות פעולות מיוחדות.",
  fullTitle: "האפיון המלא:",
  closing: "בברכה,\n{agent}",
  showActions: true,
  showFull: true,
};
export const TEMPLATE_PRESETS = {
  full: { label: "מלא: מה נדרש מהמנהל + האפיון המלא", showActions: true, showFull: true },
  short: { label: "תמציתי: רק מה נדרש מהמנהל", showActions: true, showFull: false },
  spec: { label: "אפיון בלבד: בלי רשימת פעולות", showActions: false, showFull: true },
};
const TKEY = "si_send_template";
let tpl = (() => { try { return { ...DEFAULT_TEMPLATE, ...JSON.parse(localStorage.getItem(TKEY) || "{}") }; } catch { return { ...DEFAULT_TEMPLATE }; } })();
const tplListeners = new Set();
export const getTemplate = () => tpl;
export const onTemplate = (fn) => { tplListeners.add(fn); return () => tplListeners.delete(fn); };
function setTpl(t) {
  tpl = { ...DEFAULT_TEMPLATE, ...t };
  try { localStorage.setItem(TKEY, JSON.stringify(tpl)); } catch { /* ignore */ }
  tplListeners.forEach((f) => { try { f(tpl); } catch { /* ignore */ } });
}
export async function saveTemplate(t) {
  const clean = { ...DEFAULT_TEMPLATE, ...t, updatedMs: Date.now(), updatedBy: user?.email || "" };
  if (!db) throw new Error("no-db");
  await setDoc(doc(db, "config", "sendTemplate"), clean);
  setTpl(clean);
}
export const fillTpl = (str, v) => String(str ?? "").replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
/* ---------- אנשי קשר: רשימה אחת משותפת. כל משתמש מוסיף, וכולם רואים ---------- */
// כל איש קשר הוא מסמך באוסף contacts (מזהה = המייל), כך ששני סוכנים לא דורסים זה את זה
// role: api = מנהל ה-API, impl = מנהל המיישמים, coord = מתאמת, all = מקבל הכל, none = ללא תפקיד
export const CONTACT_ROLES = { api: "מנהל ה-API", impl: "מנהל המיישמים", coord: "מתאמת", all: "מקבל הכל", none: "ללא תפקיד" };
const CKEY = "si_contacts2";
let contacts = (() => { try { return JSON.parse(localStorage.getItem(CKEY) || "[]"); } catch { return []; } })();
const cListeners = new Set();
const cid = (email) => String(email).trim().toLowerCase().replace(/[/\s]/g, "_");
export const getContacts = () => contacts;
export const onContacts = (fn) => { cListeners.add(fn); return () => cListeners.delete(fn); };
function setContacts(list) {
  contacts = (Array.isArray(list) ? list : []).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, "he"));
  try { localStorage.setItem(CKEY, JSON.stringify(contacts)); } catch { /* ignore */ }
  cListeners.forEach((f) => { try { f(contacts); } catch { /* ignore */ } });
}
// שמירה: רק מה שהשתנה נכתב, ומה שהוסר נמחק
export async function saveContacts(list) {
  if (!db) throw new Error("no-db");
  const before = new Map(contacts.map((c) => [cid(c.email), c]));
  const after = new Map(list.map((c) => [cid(c.email), c]));
  const ops = [];
  for (const [k, c] of after) {
    const o = before.get(k);
    if (!o || o.name !== c.name || o.role !== c.role || o.email !== c.email)
      ops.push(setDoc(doc(db, "contacts", k), { name: c.name || "", email: c.email, role: c.role || "none", byEmail: user?.email || "", updatedMs: Date.now() }));
  }
  for (const k of before.keys()) if (!after.has(k)) ops.push(deleteDoc(doc(db, "contacts", k)));
  await Promise.all(ops);
  setContacts(list);
}
// מעבר חד-פעמי: רשימות קודמות (משותפת של המנהל, אישית של הסוכן) נכנסות לרשימה הכללית
async function migrateContacts(u) {
  const flag = `si_contacts_migrated_${u.uid}`;
  if (localStorage.getItem(flag)) return;
  try {
    const old = [];
    for (const r of [doc(db, "config", "contacts"), doc(db, "userContacts", u.uid)]) {
      try { const sn = await getDoc(r); if (typeof sn.exists === "function" && sn.exists()) old.push(...(sn.data().list || [])); } catch { /* ignore */ }
    }
    try { old.push(...JSON.parse(localStorage.getItem(`si_my_contacts_${u.uid}`) || "[]")); } catch { /* ignore */ }
    const have = new Set(contacts.map((c) => cid(c.email)));
    const add = old.filter((c) => c?.email && !have.has(cid(c.email)));
    if (add.length) await saveContacts([...contacts, ...add]);
    localStorage.setItem(flag, "1");
  } catch { /* ננסה בכניסה הבאה */ }
}

/* ---------- העדפות לכל משתמש (נשמרות בחשבון, עוברות בין מכשירים) ---------- */
export const DEFAULT_SIGNATURE = "בברכה,\n{agent}\nSmart Printing Solutions | SPS\nwww.sps.co.il";
const PREF_DEF = { qmode: "popup", signature: DEFAULT_SIGNATURE, mailFormat: "" };     // popup = שאלה אחת בחלון קופץ, list = כל השאלות ברשימה
let prefs = { ...PREF_DEF };
const pKey = () => `si_prefs_${user?.uid || "anon"}`;
export const getPref = (k) => prefs[k] ?? PREF_DEF[k];
export async function setPref(k, v) {
  prefs = { ...prefs, [k]: v };
  try { localStorage.setItem(pKey(), JSON.stringify(prefs)); } catch { /* ignore */ }
  if (db && user) { try { await setDoc(doc(db, "userPrefs", user.uid), { ...prefs, uid: user.uid, updatedMs: Date.now() }); } catch { /* מקומי מספיק */ } }
}

const splitMails = (s) => String(s || "").split(/[,;\s]+/).map((x) => x.trim()).filter((x) => x.includes("@"));
const uniq = (a) => [...new Map(a.map((x) => [x.toLowerCase(), x])).values()];
// ברירת מחדל לנמען של כל תפקיד: איש הקשר הראשון עם התפקיד, אחרת השדה בתבנית
export function defaultRecipient(role, t = getTemplate()) {
  const c = contacts.find((x) => x.role === role);
  if (c) return c.email;
  if (role === "api") return splitMails(t.toApi)[0] || "";
  if (role === "impl") return splitMails(t.toImpl)[0] || "";
  return "";
}
// מי רלוונטי לאפיון: רק מי שיש לו מה לעשות מופיע בנמענים
function recipients(t, scope, spec, rel) {
  const pick = spec.recips || {};
  const r = (role) => (pick[role] !== undefined ? pick[role] : defaultRecipient(role, t));
  const general = [...splitMails(t.to), ...contacts.filter((c) => c.role === "all").map((c) => c.email)];
  let out;
  if (scope === "all") out = [...general, ...["api", "impl"].filter((k) => rel[k]).map(r)];
  else out = rel[scope] ? [r(scope)] : [];
  out = out.filter(Boolean);
  if (scope !== "all" && rel[scope] && !out.length) out = general;
  // המתאמת מכותבת תמיד, בכל מייל
  out.push(r("coord"), ...contacts.filter((c) => c.role === "all").map((c) => c.email));
  return uniq(out.filter(Boolean)).join(",");
}
export function recipientFor(role, spec, t = getTemplate()) {
  const pick = spec.recips || {};
  return pick[role] !== undefined ? pick[role] : defaultRecipient(role, t);
}
const contactName = (email) => {
  const c = contacts.find((x) => x.email.toLowerCase() === String(email || "").toLowerCase());
  return c?.name?.trim() || "";
};

// חיוב (נרשם למנהל ה-API)
export const PAY_METHODS = { existing: "חיוב קיים", card: "כרטיס אשראי", standing: "הוראת קבע" };
export function payMethod(spec) {
  const b = spec.billing || {};
  if (spec.type === "existing" && b.useExisting === "yes") return "existing";
  return b.method || "";
}
export function billingLines(spec) {
  const b = spec.billing || {};
  if (b.on !== "yes") return [];
  const n = (x) => String(x ?? "").trim();
  const pm = payMethod(spec);
  return [
    ...(n(b.monthly) ? [`- חיוב חודשי: ${n(b.monthly)} ₪`] : []),
    ...(n(b.once) ? [`- חיוב חד פעמי: ${n(b.once)} ₪`] : []),
    ...(pm ? [`- אמצעי תשלום: ${PAY_METHODS[pm]}`] : []),
  ];
}
export function billingReady(spec) {
  const b = spec.billing || {};
  if (b.on !== "yes") return true;
  if (spec.type === "existing" && b.useExisting === undefined) return false;
  return !!payMethod(spec);
}

// שורות התיאום (למתאמת)
export function coordLines(spec) {
  const c = spec.coord || {};
  if (c.send !== "yes") return [];
  // מה שלא נדרש פשוט לא מופיע
  const n = (x) => String(x ?? "").trim();
  return [
    ...(n(c.contactName) ? [`- איש קשר בלקוח: ${[n(c.contactName), n(c.contactPhone), n(c.contactEmail)].filter(Boolean).join(", ")}`] : []),
    ...(c.hw === "yes" ? [`- חומרה: ${n(c.hwText) || "נדרשת"}`] : []),
    ...(c.quote === "yes" && n(c.quoteNo) ? [`- הצעת מחיר: ${n(c.quoteNo)}`] : []),
  ];
}
export function coordReady(spec) {
  const c = spec.coord || {};
  if (c.send !== "yes") return false;
  return !!String(c.contactName || "").trim() && !!c.hw && !!c.quote && (c.quote !== "yes" || !!String(c.quoteNo || "").trim());
}

let db = null, user = null, stopMine = null, stopTpl = null, stopContacts = null, stopPrefs = null;
let cloud = [];           // מה שחזר מהענן (של המשתמש)
const listeners = new Set();

const lsKey = () => `si_specs_${user?.uid || "anon"}`;
function readLocal() { try { return JSON.parse(localStorage.getItem(lsKey()) || "[]"); } catch { return []; } }
function writeLocal(list) { try { localStorage.setItem(lsKey(), JSON.stringify(list)); } catch { /* ignore */ } }

export function initSpecs(app, u) {
  user = u;
  try { db = getFirestore(app); } catch { db = null; }
  stopMine?.(); stopTpl?.(); stopContacts?.(); stopPrefs?.();
  try { prefs = { ...PREF_DEF, ...JSON.parse(localStorage.getItem(pKey()) || "{}") }; } catch { prefs = { ...PREF_DEF }; }
  if (db) {
    try { stopPrefs = onSnapshot(doc(db, "userPrefs", u.uid), (snap) => { if (typeof snap.exists === "function" && snap.exists()) { const { uid, updatedMs, ...p } = snap.data(); prefs = { ...PREF_DEF, ...p }; try { localStorage.setItem(pKey(), JSON.stringify(prefs)); } catch { /* ignore */ } } }, () => {}); } catch { /* ignore */ }
    try { stopContacts = onSnapshot(collection(db, "contacts"), (snap) => { const l = []; snap.forEach((d) => { const x = d.data(); if (x?.email) l.push({ name: x.name || "", email: x.email, role: x.role || "none" }); }); setContacts(l); migrateContacts(u); }, () => {}); } catch { /* ignore */ }
    try { stopTpl = onSnapshot(doc(db, "config", "sendTemplate"), (snap) => { if (typeof snap.exists === "function" && snap.exists()) setTpl(snap.data()); }, () => {}); } catch { /* ignore */ }
    try {
      stopMine = onSnapshot(query(collection(db, COL), where("uid", "==", u.uid)),
        (snap) => { cloud = snap.docs.map((d) => ({ id: d.id, ...d.data() })); emit(); },
        (e) => console.warn("specs: read failed", e?.code || e));
    } catch (e) { console.warn("specs: watch failed", e); }
  }
  emit();
}
export function endSpecs() { stopMine?.(); stopMine = null; stopTpl?.(); stopTpl = null; stopContacts?.(); stopContacts = null; stopPrefs?.(); stopPrefs = null; cloud = []; user = null; db = null; emit(); }

export function listSpecs() {
  const map = new Map();
  for (const s of [...readLocal(), ...cloud]) {
    const p = map.get(s.id);
    if (!p || (s.updatedMs || 0) >= (p.updatedMs || 0)) map.set(s.id, s);
  }
  return [...map.values()].filter((s) => !s.cancelled).sort((a, b) => (b.updatedMs || 0) - (a.updatedMs || 0));
}
// ביטול רך: האפיון נשאר בענן (לניהול) אך נעלם מהמשתמש. אפשר לשחזר
function rawSpec(id) { return [...readLocal(), ...cloud].filter((s) => s.id === id).sort((a, b) => (b.updatedMs || 0) - (a.updatedMs || 0))[0]; }
export function cancelSpecDoc(id) { const s = rawSpec(id); if (s) saveSpec({ ...s, cancelled: true }); }
export function restoreSpecDoc(id) { const s = rawSpec(id); if (s) saveSpec({ ...s, cancelled: false }); }
export const getSpec = (id) => listSpecs().find((s) => s.id === id);
export const onSpecs = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function emit() { listeners.forEach((f) => { try { f(listSpecs()); } catch { /* ignore */ } }); }

export const newSpecId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// שמירה: מקומית מיד, ובענן ברקע
export function saveSpec(spec) {
  if (!user) return;
  const s = { ...spec, uid: user.uid, agent: user.displayName || "", email: user.email || "", updatedMs: Date.now() };
  const list = readLocal().filter((x) => x.id !== s.id);
  list.push(s);
  writeLocal(list);
  emit();
  if (db) {
    try { setDoc(doc(db, COL, s.id), s).catch((e) => console.warn("specs: write failed", e?.code || e)); } catch { /* ignore */ }
  }
  return s;
}

// למנהל: כל האפיונים של כולם
export function watchAllSpecs(cb) {
  if (!db) return () => {};
  return onSnapshot(collection(db, COL),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })), null),
    (e) => cb([], e));
}

// סימוני "נבדק" של המנהל לנקודות החשובות
export function watchReviews(cb) {
  if (!db) return () => {};
  return onSnapshot(collection(db, "reviews"), (snap) => cb(new Set(snap.docs.map((d) => d.id)), null), (e) => cb(new Set(), e));
}
export async function setReviewed(ids, on) {
  if (!db) throw new Error("no-db");
  await Promise.all(ids.map((id) => (on ? setDoc(doc(db, "reviews", id), { by: user?.email || "", ms: Date.now() }) : deleteDoc(doc(db, "reviews", id)))));
}

export const STATUS = { draft: "טיוטה", completed: "הושלם, לא נשלח", sent: "נשלח", cancelled: "בוטל" };
export const isUnsent = (s) => s.status === "completed" && !s.cancelled;

/* ---------- בניית הסיכום ---------- */
const bidi = (t) => `⁨${t}⁩`;
// עברית ואנגלית באותה שורה: סימן כיוון (RLM) בתחילת השורה ולצד כל סוגר, כדי שהסוגריים לא יתהפכו
const RLM = "\u200F";
export const rtlLine = (x) => {
  const t = String(x ?? "").replace(/[\u2066-\u2069]/g, "");
  if (!t.trim()) return t;
  return RLM + t.replace(/\(/g, RLM + "(").replace(/\)/g, ")" + RLM).replace(/([.,:])$/, "$1" + RLM);
};
const rtlText = (x) => String(x).split("\n").map(rtlLine).join("\n");

export function ctxOf(spec) {
  return { type: spec.customer.type, erp: erpBase(spec.customer.erp), zoom: spec.customer.erp === "priorityzoom", erpLabel: erpLabel(spec.customer), products: new Set(spec.products), subs: spec.subs || {}, answers: spec.answers || {} };
}

// שורות לכל מוצר: [{label, value}] + שורות אוטומטיות
export function productLines(ctx, pid) {
  const { questions, auto, connNote } = screenFor(pid, ctx);
  const rows = [];
  for (const qq of questions) {
    if (qq.bind === "sub") continue;
    const v = getAnswer(ctx, pid, qq);
    const t = formatAnswer(qq, v);
    if (t) rows.push({ label: qq.label.replace(/[?:]$/, ""), value: t, dk: v === "dk" });
  }
  return { rows, auto, connNote };
}

// שם הסוכן: מה שהגדיר בהגדרות, אחרת השם בחשבון
function agentFor(spec) {
  if (spec.uid && user && spec.uid !== user.uid) return spec.agent || spec.email || "";
  try { const n = JSON.parse(localStorage.getItem("si_settings") || "{}").agentName; if (n && n.trim()) return n.trim(); } catch { /* ignore */ }
  return spec.agent || user?.displayName || spec.email || user?.email || "";
}

export function buildSummary(spec, tOverride) {
  const ctx = ctxOf(spec);
  const erp = erpById(ctx.erp);
  const ids = selectedIds(ctx);
  const head = [
    `אפיון התקנה: ${spec.customer.name}${spec.customer.code ? ` (קוד ${spec.customer.code})` : ""}`,
    `סוג לקוח: ${TYPE_LABEL[ctx.type] || ""}`,
    `מערכת ERP: ${ctx.erpLabel || ""}`,
    `סוכן: ${agentFor(spec)}`,
    "",
  ];
  const body = [];
  const prodData = [];
  const mailBody = [];
  for (const pid of ids) {
    const p = productById(pid);
    const sub = ctx.subs[pid];
    const title = `${p.name}${sub ? ` (${subLabel(pid, sub)})` : ""}`;
    body.push(`■ ${title}`);
    const { rows, auto, connNote } = productLines(ctx, pid);
    for (const r of rows) body.push(`  - ${r.label}: ${r.value}`);
    for (const a of auto) body.push(`  - ${a}`);
    if (connNote) body.push(`  - ${connNote}`);
    body.push("");
    // במייל: מה שלא נדרש (תשובה "לא") לא מופיע
    const mrows = rows.filter((r) => String(r.value).trim() !== "לא");
    prodData.push({ title, rows: mrows.map((r) => [r.label, r.value]), notes: [...auto, ...(connNote ? [connNote] : [])] });
    mailBody.push(`■ ${title}`, ...mrows.map((r) => `  - ${r.label}: ${r.value}`), ...auto.map((a) => `  - ${a}`), ...(connNote ? [`  - ${connNote}`] : []), "");
  }
  const sh = ctx.answers.__shared?.sh;
  if (needsSH(ctx) && sh) body.push(`קבצי SH: ${sh === "tosend" ? "יש לשלוח ללקוח" : "כבר נשלחו ללקוח"}`, "");
  const full = [...head, ...body].join("\n").trim();

  // מייל למנהל: רק מה שנדרש ממנו, ובסוף האפיון המלא
  const A = (pid) => ctx.answers[pid] || {};
  const G = { api: [], impl: [] };
  const sel = (pid) => ids.includes(pid);
  const shared = ctx.answers.__shared || {};
  if (erp?.id === "priority" && shared.conn === "api_ours") G.api.push("- לפתוח ללקוח API (ה-API שלנו).");
  if (sel("smadarmobile")) G.impl.push(`- לפתוח סביבת עבודה Smadar Mobile${ctx.subs.smadarmobile ? ` (${subLabel("smadarmobile", ctx.subs.smadarmobile)})` : ""}: נהגים ${A("smadarmobile").drivers ?? "?"}, סדרנים ${A("smadarmobile").dispatchers ?? "?"}.`);
  if (sel("doccycle")) {
    const a = A("doccycle");
    const ch = formatAnswer({ type: "multi", options: [{ id: "sms", label: "SMS" }, { id: "whatsapp", label: "WhatsApp" }] }, a.channels);
    G.impl.push(`- לפתוח סביבת עבודה DocCycle (${subLabel("doccycle", ctx.subs.doccycle) || ""})${hasSub(ctx.subs.doccycle, "cycle") ? `, משתמשים: ${a.users ?? "?"}` : ""}${ch ? `, ערוצים: ${ch}` : ""}.`);
  }
  if (sel("docserver")) {
    const ch = formatAnswer({ type: "multi", options: [{ id: "sms", label: "SMS" }, { id: "whatsapp", label: "WhatsApp" }, { id: "mail", label: "מייל" }] }, A("docserver").channels);
    G.impl.push(`- לפתוח סביבת עבודה DocServer${ch ? `, ערוצים: ${ch}` : ""}.`);
  }
  if (sel("docrelay")) G.api.push(`- DocRelay: חיבור API מול Priority, מדפסות: ${A("docrelay").printers ?? "?"}.`);
  if (needsSH(ctx) && sh === "tosend") G.impl.push("- יש לשלוח ללקוח את קבצי ה-SH.");
  const m = [...G.api, ...G.impl];
  const t = tOverride || tpl;
  const v = {
    customer: spec.customer.name, code: spec.customer.code || "",
    customer_code: `${spec.customer.name}${spec.customer.code ? ` (${spec.customer.code})` : ""}`,
    erp: ctx.erpLabel || "", agent: agentFor(spec), date: new Date().toLocaleDateString("he-IL"),
    type: TYPE_LABEL[ctx.type] || "",
  };
  const CL = coordLines(spec);
  G.api.push(...billingLines(spec));
  // המתאמת תמיד מקבלת את המייל של הכל יחד (היא מעבירה לכולם). פרטי תיאום רק אם ביקשו תיאום
  const rel = { api: G.api.length > 0, impl: G.impl.length > 0, coord: true };
  const ROLE = { api: "מנהל ה-API", impl: "מנהל המיישמים", coord: "תיאום" };
  const LINES = { api: G.api, impl: G.impl, coord: CL };
  const who = (k) => contactName(recipientFor(k, spec, t));
  const secHead = (k) => (who(k) ? `${who(k)} (${ROLE[k]}):` : `${ROLE[k]}:`);
  const hello = (name) => {
    const g = t.greeting || "";
    if (g.includes("{name}")) return g.replace(/\{name\}/g, name || "").replace(/\s+,/, ",");
    return name && /^שלום\s*,?$/.test(g.trim()) ? `שלום ${name},` : g;
  };
  const SCOPES = {
    all: { label: "", to: recipients(t, "all", spec, rel) },
    api: { label: "פתיחת API", to: recipients(t, "api", spec, rel) },
    impl: { label: "סביבות עבודה", to: recipients(t, "impl", spec, rel) },
    coord: { label: "תיאום התקנה", to: recipients(t, "coord", spec, rel) },
  };
  const sig = fillTpl(String(getPref("signature") ?? "").trim() || t.closing || "", v);
  const info = [["לקוח", spec.customer.name], ["קוד לקוח", spec.customer.code || ""], ["סוג לקוח", TYPE_LABEL[ctx.type] || ""], ["מערכת ERP", ctx.erpLabel || ""], ["סוכן", v.agent], ["תאריך", v.date]].filter(([, x]) => x);
  // "יש לשלוח" כבר מופיע אצל מנהל המיישמים, אז לא חוזרים עליו בכללי
  const shRow = needsSH(ctx) && sh && sh !== "tosend" ? [["קבצי SH", "כבר נשלחו ללקוח"]] : [];
  const mails = {};
  for (const [k, sc] of Object.entries(SCOPES)) {
    const vv = { ...v, scope: sc.label };
    const greet = fillTpl(hello(k === "all" ? "" : who(k)), vv);
    const intro = fillTpl(t.intro, vv);
    // כל נמען בתא משלו, בלי לערבב
    const secs = (k === "all" ? (t.showActions ? ["api", "impl", "coord"] : []) : [k])
      .filter((r) => rel[r] && LINES[r].length)
      .map((r) => ({ head: who(r) || ROLE[r], items: LINES[r].map((x) => x.replace(/^-\s*/, "")) }));
    const link = shareUrl(spec);
    // האפיון המלא נשאר בגוף המייל, והקישור נוסף עליו
    const withFull = t.showFull && (k === "all" || k === "coord");
    const quiet = k === "coord" && !LINES.coord.length;   // למתאמת בלי תיאום: רק האפיון
    const LINE = "━━━━━━━━━━━━━━━━━━━━";
    const blocks = [[greet, intro].filter((x) => x.trim()).join("\n")];
    blocks.push([LINE, ...info.map(([a, b]) => `${a}: ${b}`), LINE].join("\n"));
    if (secs.length) blocks.push(secs.map((x) => [`▪ ${x.head}`, ...x.items.map((i) => `   • ${i}`)].join("\n")).join("\n\n"));
    else if (!quiet && (k !== "all" || t.showActions)) blocks.push(fillTpl(t.noActions, vv));
    if (withFull) blocks.push([fillTpl(t.fullTitle, vv), "", ...mailBody, ...shRow.map(([a, b]) => `${a}: ${b}`)].join("\n").trim());
    if (link) blocks.push([LINE, "האפיון המלא (מוצרים וכל הפרטים):", link, LINE].join("\n"));
    if (sig) blocks.push(sig);
    mails[k] = {
      to: (sc.to || "").trim(),
      subject: fillTpl(t.subject, vv) + (sc.label ? ` - ${sc.label}` : ""),
      body: rtlText(blocks.filter((x) => x.trim()).join("\n\n")),
      html: mailHtml({ greet, intro, info, secs, noActions: secs.length || quiet ? "" : (k !== "all" || t.showActions ? fillTpl(t.noActions, vv) : ""), full: withFull ? { title: fillTpl(t.fullTitle, vv), prods: prodData, extra: shRow } : null, sig, link }),
    };
  }
  // טקסטים להעתקה מהירה: נקיים, בלי סימונים, כל אחד לנמען אחר
  const infoText = info.map(([a, b]) => `${a}: ${b}`).join("\n");
  const prodText = [...mailBody, ...shRow.map(([a, b]) => `${a}: ${b}`)].join("\n").trim();
  const roleText = (r) => {
    const name = who(r) || ROLE[r];
    return [`אפיון התקנה: ${spec.customer.name}`, "", infoText, "", name, ...LINES[r].map((x) => `• ${x.replace(/^-\s*/, "")}`)].join("\n");
  };
  const copies = [
    { k: "spec", label: "אפיון מלא", text: [`אפיון התקנה: ${spec.customer.name}`, "", infoText, "", prodText].join("\n") },
    { k: "customer", label: "ללקוח", text: ["שלום,", `להלן סיכום האפיון שביצענו עבור ${spec.customer.name}:`, "", mailBody.join("\n").trim(), ...(sig ? ["", sig] : [])].join("\n") },
    ...["api", "impl", "coord"].filter((r) => rel[r] && LINES[r].length).map((r) => ({ k: r, label: who(r) || ROLE[r], text: roleText(r) })),
  ].map((c) => ({ ...c, text: rtlText(c.text), html: textHtml(c.text) }));
  const specPage = specPageHtml({ info, prods: prodData, extra: [...shRow, ...coordLines(spec).map((x) => x.replace(/^-\s*/, "")).map((x) => { const i = x.indexOf(":"); return i > 0 ? [x.slice(0, i), x.slice(i + 1).trim()] : ["תיאום", x]; })] });
  return {
    agent: v.agent, specPage,
    text: full, mails, groups: G, rel, copies,
    mailSubject: mails.all.subject, mailTo: mails.all.to, mailBody: mails.all.body, managerLines: m,
  };
}

// נמענים מופרדים ב-; (כך Outlook מקבל כמה נמענים)
// מפריד נמענים: Outlook במחשב רוצה ; ואפליקציות מייל בטלפון רוצות ,
export function mailtoFor(spec, scope = "all", { body = true, sep = ";" } = {}) {
  const m = buildSummary(spec).mails[scope] || buildSummary(spec).mails.all;
  const to = m.to.split(/[,;]\s*/).filter(Boolean).join(sep);
  const base = `mailto:${encodeURIComponent(to).replace(/%40/g, "@").replace(/%3B/gi, ";").replace(/%2C/gi, ",")}?subject=${encodeURIComponent(m.subject)}`;
  return body ? `${base}&body=${encodeURIComponent(m.body)}` : base;
}

/* ---------- מייל מעוצב: טבלה, תא לכל נמען ---------- */
const esc = (x) => rtlLine(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const br = (x) => String(x ?? "").split("\n").map(esc).join("<br>");
export const LOGO_URL = "https://smart-intake-cfe72.web.app/icons/logos/sps.png";
export const SHARE_BASE = "https://smart-intake-cfe72.web.app/copy.html#";
const SHARE_DAYS = 90;
export const shareUrl = (spec) => (spec.shareToken ? SHARE_BASE + spec.shareToken : "");
// שומר את הטקסטים להעתקה, כדי שגם מי שאין לו את האפליקציה יעתיק מתוך המייל
export async function publishShare(spec) {
  if (!db || !user || !spec.shareToken) return false;
  const sm = buildSummary(spec);
  const full = sm.copies.find((c) => c.k === "spec");
  await setDoc(doc(db, "shares", spec.shareToken), {
    uid: user.uid, customer: spec.customer.name || "", agent: sm.agent || "",
    // רק האפיון: פרטי הלקוח, המוצרים וכל הפרטים. בלי הוראות פנימיות ובלי חיוב
    copies: full ? [{ k: "spec", label: full.label, text: full.text, html: full.html }] : [],
    specHtml: sm.specPage,
    createdMs: Date.now(), expiresMs: Date.now() + SHARE_DAYS * 864e5,
  });
  return true;
}
// מייל לרוחב: פרטי הלקוח בשורה אחת, נמען בעמודה משלו זה לצד זה, והמוצרים בשתי עמודות
function mailHtml({ greet, intro, info, secs, noActions, full, sig, link }, logo = LOGO_URL) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const cell = "padding:8px 12px;border-bottom:1px solid #e3e9f3;";
  const W = 1000;
  const infoHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px;border:1px solid #e3e9f3"><tr>
${info.map(([k]) => `<td style="${F}background:#f3f7fc;color:#5a6b85;font-size:12px;padding:7px 12px;border-left:1px solid #e3e9f3">${esc(k)}</td>`).join("")}</tr><tr>
${info.map(([, x]) => `<td style="${F}font-size:15px;font-weight:bold;color:#1b2b45;padding:9px 12px;border-left:1px solid #e3e9f3">${esc(x)}</td>`).join("")}</tr></table>`;
  const secTable = (x) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #cfe0f1">
<tr><td style="${F}background:#0b7ec4;color:#ffffff;font-size:15px;font-weight:bold;padding:10px 14px">${esc(x.head)}</td></tr>
${x.items.map((i, n) => `<tr><td style="${F}${cell}font-size:14px;color:#1b2b45;background:${n % 2 ? "#f6f9fd" : "#ffffff"}">&#8226;&nbsp; ${esc(i)}</td></tr>`).join("")}
</table>`;
  const gap = `<td width="16" style="width:16px;min-width:16px;font-size:1px;line-height:1px">&nbsp;</td>`;
  const pct = secs.length ? Math.floor(100 / secs.length) : 100;
  const secHtml = secs.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 6px"><tr>
${secs.map((x) => `<td valign="top" width="${pct}%" style="width:${pct}%">${secTable(x)}</td>`).join(gap)}</tr></table>` : "";
  const prodTable = (p) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #dde6f2;margin:0 0 14px">
<tr><td colspan="2" style="${F}background:#eaf3fb;color:#0b5f96;font-weight:bold;font-size:14px;padding:9px 12px">${esc(p.title)}</td></tr>
${p.rows.map(([k, x], n) => `<tr><td width="38%" style="${F}${cell}color:#5a6b85;font-size:13px;width:38%;background:${n % 2 ? "#fafcfe" : "#ffffff"}">${esc(k)}</td><td style="${F}${cell}font-size:13px;color:#1b2b45;font-weight:bold;background:${n % 2 ? "#fafcfe" : "#ffffff"}">${esc(x)}</td></tr>`).join("")}
${p.notes.map((x) => `<tr><td colspan="2" style="${F}${cell}font-size:13px;color:#2c7a4b">&#10003; ${esc(x)}</td></tr>`).join("")}
</table>`;
  let fullHtml = "";
  if (full) {
    // כל מוצר בטבלה ברוחב מלא, אחד מתחת לשני: עמודת שאלה ועמודת תשובה מיושרות בכל המוצרים
    const items = [...full.prods.map(prodTable), ...(full.extra.length ? [prodTable({ title: "כללי", rows: full.extra, notes: [] })] : [])];
    fullHtml = `<p style="${F}font-size:15px;font-weight:bold;color:#0b5f96;margin:22px 0 10px">${esc(full.title.replace(/:$/, ""))}</p>
${items.join("")}`;
  }
  // חתימה בצד שמאל של המייל: הטקסט ואחריו הלוגו
  const sigHtml = sig ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0;border-collapse:collapse"><tr><td align="left" dir="ltr">
<table role="presentation" align="left" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
<td valign="middle" style="padding-right:16px;border-right:2px solid #0b7ec4"><img src="${logo}" width="110" height="62" alt="SPS" style="display:block;width:110px;height:auto;border:0"></td>
<td valign="middle" dir="rtl" align="right" style="${F}font-size:14px;color:#1b2b45;line-height:1.5;padding-left:16px;text-align:right">${br(sig)}</td>
</tr></table></td></tr></table>` : "";
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f2f5fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f5fa"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="${W}" cellpadding="0" cellspacing="0" dir="rtl" style="width:${W}px;max-width:100%;background:#ffffff;border-collapse:separate">
<tr><td style="${F}background:#0b7ec4;background-image:linear-gradient(90deg,#0b7ec4,#5b5bd6);color:#ffffff;padding:16px 22px;font-size:19px;font-weight:bold">אפיון התקנה</td></tr>
<tr><td style="padding:18px 22px" dir="rtl">
<p style="${F}font-size:15px;color:#1b2b45;margin:0 0 6px">${br(greet)}</p>
<p style="${F}font-size:14px;color:#1b2b45;margin:0 0 16px">${br(intro)}</p>
${infoHtml}
${secHtml}${noActions ? `<p style="${F}font-size:14px;color:#5a6b85">${esc(noActions)}</p>` : ""}
${link ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 4px"><tr><td style="background:#0b7ec4;border-radius:8px"><a href="${link}" target="_blank" style="${F}display:inline-block;padding:11px 22px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">&#128203; פתיחת האפיון</a></td><td style="${F}font-size:13px;color:#5a6b85;padding-right:12px">צפייה באפיון בדפדפן, עם כפתור העתקה לכל חלק</td></tr></table>` : ""}${fullHtml}
${sigHtml}
</td></tr></table></td></tr></table></body></html>`;
}

// דף האפיון (בקישור מהמייל): פרטי הלקוח ומוצר בטבלה מסודרת, בלי ברכות ובלי הוראות
function specPageHtml({ info, prods, extra }) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const cell = "padding:9px 12px;border-bottom:1px solid #e3e9f3;";
  const infoRows = info.map(([k, x], n) => `<tr><td width="34%" style="${F}${cell}color:#5a6b85;font-size:13px;background:${n % 2 ? "#fafcfe" : "#fff"}">${esc(k)}</td><td style="${F}${cell}font-size:14px;font-weight:bold;color:#1b2b45;background:${n % 2 ? "#fafcfe" : "#fff"}">${esc(x)}</td></tr>`).join("");
  const table = (title, rows, notes = []) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #dde6f2;margin:0 0 14px;background:#fff">
<tr><td colspan="2" style="${F}background:#0b7ec4;color:#fff;font-weight:bold;font-size:15px;padding:10px 12px">${esc(title)}</td></tr>
${rows.map(([k, x], n) => `<tr><td width="34%" style="${F}${cell}color:#5a6b85;font-size:13px;background:${n % 2 ? "#fafcfe" : "#fff"}">${esc(k)}</td><td style="${F}${cell}font-size:14px;color:#1b2b45;font-weight:bold;background:${n % 2 ? "#fafcfe" : "#fff"}">${esc(x)}</td></tr>`).join("")}
${notes.map((x) => `<tr><td colspan="2" style="${F}${cell}font-size:13px;color:#2c7a4b">&#10003; ${esc(x)}</td></tr>`).join("")}
</table>`;
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f2f5fa"><div dir="rtl" style="padding:2px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #dde6f2;margin:0 0 14px;background:#fff">${infoRows}</table>
${prods.map((p) => table(p.title, p.rows, p.notes)).join("")}
${extra.length ? table("כללי", extra) : ""}
</div></body></html>`;
}

// טקסט להעתקה גם כ-HTML: כותרות מודגשות, מימין לשמאל, נשמר יפה בהדבקה למייל
function textHtml(t) {
  const F = "font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1b2b45;";
  return `<div dir="rtl" style="${F}line-height:1.6">` + String(t).split("\n").map((l) => {
    if (!l.trim()) return "<div>&nbsp;</div>";
    if (/^-{4,}$/.test(l)) return "";
    if (l.startsWith("■ ")) return `<div style="font-weight:bold;color:#0b5f96;margin-top:6px">${esc(l.slice(2))}</div>`;
    if (/^\s+-\s/.test(l)) return `<div style="padding-right:14px">&#8226; ${esc(l.replace(/^\s+-\s/, ""))}</div>`;
    return `<div>${esc(l)}</div>`;
  }).join("") + "</div>";
}

// טיוטת Outlook (קובץ eml עם X-Unsent): נפתחת כמייל חדש לעריכה, עם הטבלה המעוצבת
const b64 = (str) => { const bytes = new TextEncoder().encode(str); let bin = ""; for (const x of bytes) bin += String.fromCharCode(x); return btoa(bin).replace(/.{76}/g, "$&\r\n"); };
let logoB64 = null;
async function logoData() {
  if (logoB64) return logoB64;
  try {
    const buf = new Uint8Array(await (await fetch("icons/logos/sps.png")).arrayBuffer());
    let bin = ""; for (const x of buf) bin += String.fromCharCode(x);
    logoB64 = btoa(bin).replace(/.{76}/g, "$&\r\n");
  } catch { logoB64 = ""; }
  return logoB64;
}
// הלוגו מוטמע בקובץ עצמו (cid), כך ש-Outlook מציג אותו בלי לחסום תמונות מהרשת
export async function emlFor(spec, scope = "all") {
  const m = buildSummary(spec).mails[scope] || buildSummary(spec).mails.all;
  const to = m.to.split(/[,;]\s*/).filter(Boolean).join(", ");
  const logo = await logoData();
  const html = logo ? m.html.split(LOGO_URL).join("cid:spslogo") : m.html;
  const alt = "=_a_" + Date.now().toString(36), rel = "=_r_" + Date.now().toString(36);
  const enc = (x) => `=?UTF-8?B?${b64(x).replace(/\r\n/g, "")}?=`;
  const htmlPart = ["Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(html), ""];
  const body = logo ? [
    `Content-Type: multipart/related; boundary="${rel}"`, "",
    `--${rel}`, ...htmlPart,
    `--${rel}`, "Content-Type: image/png; name=\"sps.png\"", "Content-Transfer-Encoding: base64", "Content-ID: <spslogo>", "Content-Disposition: inline; filename=\"sps.png\"", "", logo, "",
    `--${rel}--`, "",
  ] : htmlPart;
  const eml = [
    `To: ${to}`, `Subject: ${enc(m.subject)}`, "X-Unsent: 1", "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${alt}"`, "",
    `--${alt}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(m.body), "",
    `--${alt}`, ...body,
    `--${alt}--`, "",
  ].join("\r\n");
  return { blob: new Blob([eml], { type: "message/rfc822" }), name: `${m.subject.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)}.eml`, mail: m };
}
export { PRODUCTS, supports, arr, SH_QUESTION, connOwner, bidi };
