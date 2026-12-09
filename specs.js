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
const PREF_DEF = { qmode: "popup" };     // popup = שאלה אחת בחלון קופץ, list = כל השאלות ברשימה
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
  if (scope === "all") out = [...general, ...["api", "impl", "coord"].filter((k) => rel[k]).map(r)];
  else out = rel[scope] ? [r(scope)] : [];
  out = out.filter(Boolean);
  if (scope !== "all" && rel[scope] && !out.length) out = general;
  return uniq(out).join(",");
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
export function billingLines(spec) {
  const b = spec.billing || {};
  if (b.on !== "yes") return [];
  const n = (x) => String(x ?? "").trim();
  return [
    ...(n(b.monthly) ? [`- חיוב חודשי: ${n(b.monthly)} ₪`] : []),
    ...(n(b.once) ? [`- חיוב חד פעמי: ${n(b.once)} ₪`] : []),
  ];
}

// שורות התיאום (למתאמת)
export function coordLines(spec) {
  const c = spec.coord || {};
  if (c.send !== "yes") return [];
  return [
    `- חומרה: ${c.hw === "yes" ? `נדרשת${c.hwText ? `: ${c.hwText}` : ""}` : c.hw === "no" ? "לא נדרשת" : "לא צוין"}`,
    `- הצעת מחיר: ${c.quote === "yes" ? `יש, מספר ${c.quoteNo || ""}`.trim() : c.quote === "no" ? "אין" : "לא צוין"}`,
  ];
}
export function coordReady(spec) {
  const c = spec.coord || {};
  if (c.send !== "yes") return false;
  return !!c.hw && !!c.quote && (c.quote !== "yes" || !!String(c.quoteNo || "").trim());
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

export const STATUS = { draft: "טיוטה", completed: "הושלם, לא נשלח", sent: "נשלח", cancelled: "בוטל" };
export const isUnsent = (s) => s.status === "completed" && !s.cancelled;

/* ---------- בניית הסיכום ---------- */
const bidi = (t) => `⁨${t}⁩`;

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

export function buildSummary(spec, tOverride) {
  const ctx = ctxOf(spec);
  const erp = erpById(ctx.erp);
  const ids = selectedIds(ctx);
  const head = [
    `אפיון התקנה: ${spec.customer.name}${spec.customer.code ? ` (קוד ${spec.customer.code})` : ""}`,
    `סוג לקוח: ${TYPE_LABEL[ctx.type] || ""}`,
    `מערכת ERP: ${ctx.erpLabel || ""}`,
    `סוכן: ${spec.agent || spec.email || ""}`,
    "",
  ];
  const body = [];
  for (const pid of ids) {
    const p = productById(pid);
    const sub = ctx.subs[pid];
    body.push(`■ ${p.name}${sub ? ` (${subLabel(pid, sub)})` : ""}`);
    const { rows, auto, connNote } = productLines(ctx, pid);
    for (const r of rows) body.push(`  - ${r.label}: ${r.value}`);
    for (const a of auto) body.push(`  - ${a}`);
    if (connNote) body.push(`  - ${connNote}`);
    body.push("");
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
    erp: ctx.erpLabel || "", agent: spec.agent || spec.email || "", date: new Date().toLocaleDateString("he-IL"),
    type: TYPE_LABEL[ctx.type] || "",
  };
  const CL = coordLines(spec);
  G.api.push(...billingLines(spec));
  const rel = { api: G.api.length > 0, impl: G.impl.length > 0, coord: spec.coord?.send === "yes" };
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
  const mails = {};
  for (const [k, sc] of Object.entries(SCOPES)) {
    const vv = { ...v, scope: sc.label };
    const parts = [fillTpl(hello(k === "all" ? "" : who(k)), vv), fillTpl(t.intro, vv)].filter((x) => x.trim());
    const blocks = [parts.join("\n")];
    if (k === "all") {
      if (t.showActions) {
        const secs = ["api", "impl", "coord"].filter((r) => rel[r] && LINES[r].length).map((r) => [secHead(r), ...LINES[r]].join("\n"));
        blocks.push(secs.length ? secs.join("\n\n") : fillTpl(t.noActions, vv));
      }
    } else {
      blocks.push(LINES[k].length ? LINES[k].join("\n") : fillTpl(t.noActions, vv));
    }
    if (t.showFull && (k === "all" || k === "coord")) blocks.push([fillTpl(t.fullTitle, vv), "", full].join("\n"));
    if (t.closing?.trim()) blocks.push(fillTpl(t.closing, vv));
    mails[k] = {
      to: (sc.to || "").trim(),
      subject: fillTpl(t.subject, vv) + (sc.label ? ` - ${sc.label}` : ""),
      body: blocks.filter((x) => x.trim()).join("\n\n"),
    };
  }
  return {
    text: full, mails, groups: G, rel,
    mailSubject: mails.all.subject, mailTo: mails.all.to, mailBody: mails.all.body, managerLines: m,
  };
}

export function mailtoFor(spec, scope = "all") {
  const m = buildSummary(spec).mails[scope] || buildSummary(spec).mails.all;
  return `mailto:${encodeURIComponent(m.to).replace(/%40/g, "@").replace(/%2C/g, ",")}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
}
export { PRODUCTS, supports, arr, SH_QUESTION, connOwner, bidi };
