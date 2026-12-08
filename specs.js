// אפיונים: שמירה מקומית (תמיד עובדת) + סנכרון ל-Firestore (למנהל ולמכשירים אחרים).
// כשל בכתיבה לענן לא עוצר כלום: האפיון נשמר במכשיר ומסתנכרן בשמירה הבאה.
import {
  getFirestore, doc, setDoc, collection, query, where, onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { productById, subLabel, erpById, erpBase, erpLabel, hasSub, TYPE_LABEL, PRODUCTS, supports } from "./catalog.js";
import { screenFor, getAnswer, formatAnswer, connOwner, selectedIds, SH_QUESTION, needsSH, arr } from "./questions.js";

const COL = "specs";
let db = null, user = null, stopMine = null;
let cloud = [];           // מה שחזר מהענן (של המשתמש)
const listeners = new Set();

const lsKey = () => `si_specs_${user?.uid || "anon"}`;
function readLocal() { try { return JSON.parse(localStorage.getItem(lsKey()) || "[]"); } catch { return []; } }
function writeLocal(list) { try { localStorage.setItem(lsKey(), JSON.stringify(list)); } catch { /* ignore */ } }

export function initSpecs(app, u) {
  user = u;
  try { db = getFirestore(app); } catch { db = null; }
  stopMine?.();
  if (db) {
    try {
      stopMine = onSnapshot(query(collection(db, COL), where("uid", "==", u.uid)),
        (snap) => { cloud = snap.docs.map((d) => ({ id: d.id, ...d.data() })); emit(); },
        (e) => console.warn("specs: read failed", e?.code || e));
    } catch (e) { console.warn("specs: watch failed", e); }
  }
  emit();
}
export function endSpecs() { stopMine?.(); stopMine = null; cloud = []; user = null; db = null; emit(); }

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

export function buildSummary(spec) {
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
  const m = [];
  const sel = (pid) => ids.includes(pid);
  const shared = ctx.answers.__shared || {};
  if (erp?.id === "priority" && shared.conn === "api_ours") m.push("- לפתוח ללקוח API (ה-API שלנו).");
  if (sel("smadarmobile")) m.push(`- לפתוח סביבת עבודה Smadar Mobile${ctx.subs.smadarmobile ? ` (${subLabel("smadarmobile", ctx.subs.smadarmobile)})` : ""}: נהגים ${A("smadarmobile").drivers ?? "?"}, סדרנים ${A("smadarmobile").dispatchers ?? "?"}.`);
  if (sel("doccycle")) {
    const a = A("doccycle");
    const ch = formatAnswer({ type: "multi", options: [{ id: "sms", label: "SMS" }, { id: "whatsapp", label: "WhatsApp" }] }, a.channels);
    m.push(`- לפתוח סביבת עבודה DocCycle (${subLabel("doccycle", ctx.subs.doccycle) || ""})${hasSub(ctx.subs.doccycle, "cycle") ? `, משתמשים: ${a.users ?? "?"}` : ""}${ch ? `, ערוצים: ${ch}` : ""}.`);
  }
  if (sel("docserver")) {
    const ch = formatAnswer({ type: "multi", options: [{ id: "sms", label: "SMS" }, { id: "whatsapp", label: "WhatsApp" }, { id: "mail", label: "מייל" }] }, A("docserver").channels);
    m.push(`- לפתוח סביבת עבודה DocServer${ch ? `, ערוצים: ${ch}` : ""}.`);
  }
  if (sel("docrelay")) m.push(`- DocRelay: חיבור API מול Priority, מדפסות: ${A("docrelay").printers ?? "?"}.`);
  if (needsSH(ctx) && sh === "tosend") m.push("- יש לשלוח ללקוח את קבצי ה-SH.");
  const mailBody = [
    `שלום,`, `להלן אפיון התקנה ללקוח ${spec.customer.name}${spec.customer.code ? ` (${spec.customer.code})` : ""}.`, "",
    m.length ? "נדרש ממך:" : "לא נדרשות פעולות מיוחדות ממך.", ...m, "", "האפיון המלא:", "", full,
  ].join("\n");
  return { text: full, mailSubject: `אפיון התקנה: ${spec.customer.name}${spec.customer.code ? ` (${spec.customer.code})` : ""}`, mailBody, managerLines: m };
}

export function mailtoFor(spec) {
  const s = buildSummary(spec);
  return `mailto:?subject=${encodeURIComponent(s.mailSubject)}&body=${encodeURIComponent(s.mailBody)}`;
}
export { PRODUCTS, supports, arr, SH_QUESTION, connOwner, bidi };
