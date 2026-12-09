// אפיונים: שמירה מקומית (תמיד עובדת) + סנכרון ל-Firestore (למנהל ולמכשירים אחרים).
// כשל בכתיבה לענן לא עוצר כלום: האפיון נשמר במכשיר ומסתנכרן בשמירה הבאה.
import {
  getFirestore, doc, setDoc, collection, query, where, onSnapshot,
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
  noActions: "לא נדרשות פעולות מיוחדות ממך.",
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
/* ---------- אנשי קשר לשליחת מיילים (המנהל מנהל, כולם רואים) ---------- */
// role: all = מקבל כל מייל, api = מנהל ה-API, impl = מנהל המיישמים, none = לבחירה ידנית
export const CONTACT_ROLES = { all: "מקבל הכל", api: "מנהל ה-API", impl: "מנהל המיישמים", none: "לבחירה ידנית" };
const CKEY = "si_contacts";
let contacts = (() => { try { return JSON.parse(localStorage.getItem(CKEY) || "[]"); } catch { return []; } })();
let myContacts = [];
const cListeners = new Set();
// which: "shared" | "mine" | ללא = שניהם יחד (אישי גובר)
export const getContacts = (which) => which === "shared" ? contacts : which === "mine" ? myContacts
  : [...new Map([...contacts, ...myContacts].map((c) => [c.email.toLowerCase(), c])).values()];
const myKey = () => `si_my_contacts_${user?.uid || "anon"}`;
function setMyContacts(list) {
  myContacts = Array.isArray(list) ? list : [];
  try { localStorage.setItem(myKey(), JSON.stringify(myContacts)); } catch { /* ignore */ }
  cListeners.forEach((f) => { try { f(getContacts()); } catch { /* ignore */ } });
}
export async function saveMyContacts(list) {
  setMyContacts(list);
  if (db && user) await setDoc(doc(db, "userContacts", user.uid), { list, uid: user.uid, updatedMs: Date.now() });
}
export const onContacts = (fn) => { cListeners.add(fn); return () => cListeners.delete(fn); };
function setContacts(list) {
  contacts = Array.isArray(list) ? list : [];
  try { localStorage.setItem(CKEY, JSON.stringify(contacts)); } catch { /* ignore */ }
  cListeners.forEach((f) => { try { f(getContacts()); } catch { /* ignore */ } });
}
export async function saveContacts(list) {
  if (!db) throw new Error("no-db");
  await setDoc(doc(db, "config", "contacts"), { list, updatedMs: Date.now(), updatedBy: user?.email || "" });
  setContacts(list);
}
// נמענים שנבחרו ידנית במסך הסיום (לאפיון הנוכחי)
let extraTo = [];
export const setExtraRecipients = (emails) => { extraTo = [...emails]; };
export const getExtraRecipients = () => extraTo;
const splitMails = (s) => String(s || "").split(/[,;\s]+/).map((x) => x.trim()).filter((x) => x.includes("@"));
const uniq = (a) => [...new Map(a.map((x) => [x.toLowerCase(), x])).values()];
function recipients(t, scope, list = getContacts(), extra = extraTo) {
  const by = (...roles) => list.filter((c) => roles.includes(c.role)).map((c) => c.email);
  const general = [...splitMails(t.to), ...by("all")];
  let r;
  if (scope === "api") r = [...splitMails(t.toApi), ...by("api")];
  else if (scope === "impl") r = [...splitMails(t.toImpl), ...by("impl")];
  else r = [...general, ...by("api", "impl")];
  if (scope !== "all" && !r.length) r = general;
  return uniq([...r, ...extra]).join(",");
}
let db = null, user = null, stopMine = null, stopTpl = null, stopContacts = null, stopMy = null;
let cloud = [];           // מה שחזר מהענן (של המשתמש)
const listeners = new Set();

const lsKey = () => `si_specs_${user?.uid || "anon"}`;
function readLocal() { try { return JSON.parse(localStorage.getItem(lsKey()) || "[]"); } catch { return []; } }
function writeLocal(list) { try { localStorage.setItem(lsKey(), JSON.stringify(list)); } catch { /* ignore */ } }

export function initSpecs(app, u) {
  user = u;
  try { db = getFirestore(app); } catch { db = null; }
  stopMine?.(); stopTpl?.(); stopContacts?.(); stopMy?.();
  try { myContacts = JSON.parse(localStorage.getItem(myKey()) || "[]"); } catch { myContacts = []; }
  if (db) {
    try { stopMy = onSnapshot(doc(db, "userContacts", u.uid), (snap) => { if (typeof snap.exists === "function" && snap.exists()) setMyContacts(snap.data().list || []); }, () => {}); } catch { /* ignore */ }
    try { stopContacts = onSnapshot(doc(db, "config", "contacts"), (snap) => { if (typeof snap.exists === "function" && snap.exists()) setContacts(snap.data().list || []); }, () => {}); } catch { /* ignore */ }
    try { stopTpl = onSnapshot(doc(db, "config", "sendTemplate"), (snap) => { if (typeof snap.exists === "function" && snap.exists()) setTpl(snap.data()); }, () => {}); } catch { /* ignore */ }
    try {
      stopMine = onSnapshot(query(collection(db, COL), where("uid", "==", u.uid)),
        (snap) => { cloud = snap.docs.map((d) => ({ id: d.id, ...d.data() })); emit(); },
        (e) => console.warn("specs: read failed", e?.code || e));
    } catch (e) { console.warn("specs: watch failed", e); }
  }
  emit();
}
export function endSpecs() { stopMine?.(); stopMine = null; stopTpl?.(); stopTpl = null; stopContacts?.(); stopContacts = null; stopMy?.(); stopMy = null; myContacts = []; cloud = []; user = null; db = null; emit(); }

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

export function buildSummary(spec, tOverride, cOverride) {
  const cList = cOverride || getContacts(), ext = cOverride ? [] : extraTo;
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
  const SCOPES = { all: { label: "", lines: m, to: recipients(t, "all", cList, ext) }, api: { label: "פתיחת API", lines: G.api, to: recipients(t, "api", cList, ext) }, impl: { label: "סביבות עבודה", lines: G.impl, to: recipients(t, "impl", cList, ext) } };
  const mails = {};
  for (const [k, sc] of Object.entries(SCOPES)) {
    const vv = { ...v, scope: sc.label };
    const parts = [fillTpl(t.greeting, vv), fillTpl(t.intro, vv)].filter((x) => x.trim());
    const blocks = [parts.join("\n")];
    if (t.showActions || k !== "all") blocks.push([sc.lines.length ? fillTpl(t.actionsTitle, vv) : fillTpl(t.noActions, vv), ...sc.lines].join("\n"));
    if (t.showFull && k === "all") blocks.push([fillTpl(t.fullTitle, vv), "", full].join("\n"));
    if (t.closing?.trim()) blocks.push(fillTpl(t.closing, vv));
    mails[k] = {
      to: (sc.to || "").trim(),
      subject: fillTpl(t.subject, vv) + (sc.label ? ` - ${sc.label}` : ""),
      body: blocks.filter((x) => x.trim()).join("\n\n"),
    };
  }
  return {
    text: full, mails, groups: G,
    mailSubject: mails.all.subject, mailTo: mails.all.to, mailBody: mails.all.body, managerLines: m,
  };
}

export function mailtoFor(spec, scope = "all") {
  const m = buildSummary(spec).mails[scope] || buildSummary(spec).mails.all;
  return `mailto:${encodeURIComponent(m.to).replace(/%40/g, "@").replace(/%2C/g, ",")}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
}
export { PRODUCTS, supports, arr, SH_QUESTION, connOwner, bidi };
