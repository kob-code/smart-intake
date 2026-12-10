// יומן אירועים: כל פעולה של סוכן נרשמת ב-Firestore, ורק המנהל יכול לקרוא אותה.
// הרישום שקט לגמרי: אין שום סימן שלו בממשק של הסוכנים, וכשל ברישום לעולם לא עוצר את העבודה.
import {
  getFirestore, collection, addDoc, serverTimestamp, query, orderBy, limit, onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { adminEmails } from "./firebase-config.js";

const COLLECTION = "events";
let db = null;
let user = null;
let sessionId = newSessionId();
let getCustomer = () => ({});
const queue = [];

function newSessionId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export const isAdmin = (u) =>
  !!u?.email && adminEmails.map((e) => e.toLowerCase()).includes(u.email.toLowerCase());

export function initEvents(app, u) {
  try { db = getFirestore(app); } catch (e) { console.warn("events: no db", e); }
  user = u;
  flush();
}

export function endEvents() {
  user = null;
  queue.length = 0;
  sessionId = newSessionId();
}

// מאפשר ל-flow לספר מי הלקוח הנוכחי, כך שכל אירוע נושא את ההקשר שלו
export function setCustomerGetter(fn) { getCustomer = fn; }

export function newSession() { sessionId = newSessionId(); return sessionId; }

// hesitation = true: שינוי, ביטול או חזרה אחורה שמסומנים כנקודה חשובה
export function log(type, data = {}, { hesitation = false } = {}) {
  const ev = { type, data, hesitation, clientTs: Date.now(), sessionId, customer: safeCustomer() };
  if (!db || !user) { queue.push(ev); if (queue.length > 200) queue.shift(); return; }
  send(ev);
}

function safeCustomer() {
  try {
    const c = getCustomer() || {};
    return { type: c.type ?? null, name: c.name ?? "", code: c.code ?? "", erp: c.erp ?? null, specId: c.specId ?? null };
  } catch { return {}; }
}

function send(ev) {
  try {
    const doc = {
      ...ev,
      uid: user.uid,
      agent: user.displayName || "",
      email: user.email || "",
      ts: serverTimestamp(),
    };
    addDoc(collection(db, COLLECTION), doc).catch((e) => console.warn("events: write failed", e?.code || e));
  } catch (e) { console.warn("events: send failed", e); }
}

function flush() {
  if (!db || !user) return;
  while (queue.length) send(queue.shift());
}

// שגיאות לא צפויות נרשמות ליומן, וזה הכלי לאיתור תקלות אצל הסוכנים
export function watchErrors() {
  window.addEventListener("error", (e) => log("error", { message: String(e.message || "").slice(0, 300), where: `${e.filename || ""}:${e.lineno || ""}`.slice(0, 200) }));
  window.addEventListener("unhandledrejection", (e) => log("error", { message: String(e.reason?.message || e.reason || "").slice(0, 300), where: "promise" }));
}

// האזנה חיה ליומן (למנהל בלבד). מחזירה פונקציית עצירה.
export function watchEvents(cb, max = 600) {
  if (!db) return () => {};
  const q = query(collection(db, COLLECTION), orderBy("ts", "desc"), limit(max));
  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snap) => cb(snap.docs.map((d) => normalize(d.id, d.data())), null),
    (err) => cb([], err)
  );
}

function normalize(id, d) {
  const ms = d.ts?.toMillis?.() ?? d.ts?.toDate?.().getTime?.() ?? d.clientTs ?? 0;
  return { id, ...d, ms };
}
