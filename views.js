// ניווט תחתון, היסטוריית אפיונים, הגדרות והתראות.
import { getContacts, saveContacts, getPref, setPref, DEFAULT_SIGNATURE, listSpecs, onSpecs, STATUS, isUnsent, cancelSpecDoc, restoreSpecDoc } from "./specs.js";
import { erpById, erpLabel, makeBadge, productById } from "./catalog.js";
import { openSpec, currentStep, newSpec } from "./flow.js";
import { log } from "./events.js";
import { buildContactsUI } from "./contacts.js";

const $ = (id) => document.getElementById(id);
const SKEY = "si_settings";
const RKEY = "si_reminded";
const REMIND_AFTER = 30 * 60 * 1000;   // אפיון שהושלם ולא נשלח 30 דקות
const REMIND_EVERY = 60 * 60 * 1000;

let view = "new";
let hfilter = "all";
let user = null;
let timer = null;
let toastT = null;

const getSettings = () => { try { return { remind: true, notif: false, ...JSON.parse(localStorage.getItem(SKEY) || "{}") }; } catch { return { remind: true, notif: false }; } };
export const agentName = () => {
  const s = getSettings().agentName;
  if (s && s.trim()) return s.trim();
  const dn = (user?.displayName || "").trim();
  return dn ? dn.split(/\s+/)[0] : ((user?.email || "").split("@")[0] || "");
};
export function paintGreeting() {
  const n = agentName();
  const g = document.getElementById("greet-hi");
  if (g) g.textContent = n ? `שלום ${n}` : "שלום";
  const sn = document.getElementById("side-name"); if (sn) sn.textContent = n;
}
const putSettings = (s) => { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* ignore */ } };

export function toast(msg, ms = 3600) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.add("hidden"), ms);
}

// הודעה עם כפתור ביטול למשך 5 שניות
export function undoToast(msg, onUndo, ms = 5000) {
  const t = $("toast");
  t.replaceChildren();
  const span = Object.assign(document.createElement("span"), { textContent: msg });
  const btn = Object.assign(document.createElement("button"), { type: "button", className: "toast-undo", textContent: "ביטול" });
  const bar = Object.assign(document.createElement("i"), { className: "toast-bar" });
  bar.style.animationDuration = ms + "ms";
  t.className = "toast has-undo";
  t.append(span, btn, bar);
  clearTimeout(toastT);
  const done = () => { clearTimeout(toastT); t.classList.add("hidden"); t.classList.remove("has-undo"); t.replaceChildren(); };
  btn.addEventListener("click", () => { done(); onUndo(); }, { once: true });
  toastT = setTimeout(done, ms);
}

// הגדרות נפתחות בחלון קופץ מעל המסך הנוכחי
export function openSettings() {
  const m = $("view-settings"), bd = $("set-backdrop");
  renderSettings(); log("view_settings", {});
  m.classList.remove("hidden"); bd.classList.remove("hidden");
  document.querySelectorAll('.nv[data-nav="settings"]').forEach((b) => b.classList.add("on"));
  try { m.animate([{ opacity: 0, transform: "translate(-50%, -46%) scale(.97)" }, { opacity: 1, transform: "translate(-50%, -50%)" }], { duration: 200, easing: "ease-out" }); } catch { /* ignore */ }
  $("set-close").focus();
}
export function closeSettings() {
  $("view-settings").classList.add("hidden"); $("set-backdrop").classList.add("hidden");
  document.querySelectorAll('.nv[data-nav="settings"]').forEach((b) => b.classList.remove("on"));
}

export function showView(v) {
  closeSettings();
  view = v;
  const flow = v === "new";
  document.querySelector("#app-view .stage").classList.toggle("hidden", !flow);
  document.querySelector("#app-view .topbar").classList.toggle("hidden", !flow);
  $("view-history").classList.toggle("hidden", v !== "history");
  $("view-settings").classList.toggle("hidden", v !== "settings");
  $("view-contacts").classList.toggle("hidden", v !== "contacts");
  if (v === "settings") { renderSettings(); log("view_settings", {}); }
  if (v === "contacts") {
    buildContactsUI($("my-contacts"), { key: "all", fresh: () => getContacts(), save: saveContacts, title: "אנשי קשר", saveLabel: "שמירה לכולם" });
    log("view_contacts", {});
  }
  document.querySelectorAll(".nv").forEach((b) => b.classList.toggle("on", b.dataset.nav === v));
  if (v === "history") { renderHistory(); log("view_history", {}); }
  paintBanner();
  window.scrollTo?.(0, 0);
}

const unsent = () => listSpecs().filter(isUnsent);

function paintBadge() {
  const n = unsent().length;
  const b = $("nav-badge");
  b.textContent = String(n);
  b.classList.toggle("hidden", n === 0);
}

function paintBanner() {
  const n = unsent().length;
  const bn = $("banner");
  const show = view === "new" && n > 0 && currentStep() <= 4 && getSettings().remind;
  bn.classList.toggle("hidden", !show);
  if (!show) return;
  bn.replaceChildren(
    Object.assign(document.createElement("span"), { textContent: n === 1 ? "יש אפיון אחד שהושלם ועדיין לא נשלח" : `יש ${n} אפיונים שהושלמו ועדיין לא נשלחו` }),
  );
  const btn = Object.assign(document.createElement("button"), { type: "button", textContent: "הצג" });
  btn.addEventListener("click", () => { hfilter = "completed"; syncFilterChips(); showView("history"); });
  bn.append(btn);
}

const fmt = (ms) => ms ? new Date(ms).toLocaleString("he-IL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

function syncFilterChips() {
  document.querySelectorAll("[data-hf]").forEach((c) => c.classList.toggle("on", c.dataset.hf === hfilter));
}

function renderHistory() {
  const list = listSpecs().filter((s) => hfilter === "all" || s.status === hfilter);
  const box = $("hist-list");
  box.replaceChildren();
  if (!list.length) {
    box.append(Object.assign(document.createElement("div"), { className: "empty", textContent: hfilter === "all" ? "עדיין אין אפיונים. התחל אפיון חדש וזה יופיע כאן." : "אין אפיונים במצב הזה." }));
    return;
  }
  for (const s of list) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "hist"; b.dataset.id = s.id;
    const h1 = document.createElement("div"); h1.className = "h1";
    h1.append(Object.assign(document.createElement("b"), { textContent: s.customer?.name || "ללא שם" }),
      Object.assign(document.createElement("span"), { className: `pill ${s.status}`, textContent: STATUS[s.status] || s.status }));
    const h2 = document.createElement("div"); h2.className = "h2";
    const erp = erpById(s.customer?.erp);
    if (erp) h2.append(makeBadge(erp, true), Object.assign(document.createElement("span"), { textContent: erpLabel(s.customer) }));
    h2.append(Object.assign(document.createElement("span"), { textContent: s.customer?.code ? `קוד ${s.customer.code}` : "ללא קוד" }));
    const names = (s.products || []).map((id) => productById(id)?.name).filter(Boolean).join(", ");
    const h3 = Object.assign(document.createElement("div"), { className: "h3", textContent: `${names || "ללא מוצרים"} · ${fmt(s.updatedMs)}` });
    b.append(h1, h2, h3);
    b.addEventListener("click", () => { if (openSpec(s.id)) showView("new"); });
    const row = document.createElement("div"); row.className = "hist-row";
    const del = Object.assign(document.createElement("button"), { type: "button", className: "hist-del", textContent: "בטל אפיון" });
    del.setAttribute("aria-label", `בטל את האפיון של ${s.customer?.name || "הלקוח"}`);
    del.addEventListener("click", () => {
      cancelSpecDoc(s.id); log("spec_cancelled", { from: "history", name: s.customer?.name }, { hesitation: true });
      renderHistory(); paintBadge(); paintBanner();
      undoToast("האפיון בוטל", () => { restoreSpecDoc(s.id); log("spec_cancel_undone", { from: "history" }); renderHistory(); paintBadge(); paintBanner(); });
    });
    row.append(b, del);
    box.append(row);
  }
}

function renderSettings() {
  const mf = getPref("mailFormat") || "";
  // בטלפון אי אפשר לפתוח מייל עם טבלה, ולכן האפשרות נעולה ומוצג טקסט
  const phone = matchMedia("(pointer: coarse)").matches || innerWidth < 900;
  const mfShown = phone ? "text" : mf;
  document.querySelectorAll("#set-mailfmt button").forEach((b) => {
    const locked = phone && b.dataset.v !== "text";
    b.disabled = locked;
    const on = b.dataset.v === mfShown; b.classList.toggle("on", on); b.setAttribute("aria-checked", on);
  });
  $("set-mailfmt-note").classList.toggle("hidden", !phone);
  if (document.activeElement !== $("set-sig")) $("set-sig").value = getPref("signature") ?? DEFAULT_SIGNATURE;
  const qm = getPref("qmode");
  document.querySelectorAll("#set-qmode button").forEach((b) => { const on = b.dataset.v === qm; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
  const st = getSettings();
  $("set-name").textContent = agentName();
  if (document.activeElement !== $("set-agent")) $("set-agent").value = getSettings().agentName || "";
  $("set-email").textContent = user?.email || "";
  $("set-av").textContent = ((user?.displayName || user?.email || "?").trim()[0] || "?").toUpperCase();
  $("set-remind").checked = st.remind;
  $("set-notif").checked = st.notif && notifGranted();
  const hint = $("set-notif-hint");
  if (!("Notification" in window)) { hint.textContent = "המכשיר או הדפדפן לא תומכים בהתראות. התזכורות יופיעו בתוך האפליקציה."; hint.classList.remove("hidden"); }
  else if (Notification.permission === "denied") { hint.textContent = "ההתראות חסומות בדפדפן. אפשר לאפשר אותן בהגדרות האתר."; hint.classList.remove("hidden"); }
  else hint.classList.add("hidden");
}
const notifGranted = () => "Notification" in window && Notification.permission === "granted";

async function systemNotify(title, body) {
  if (!getSettings().notif || !notifGranted()) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) await reg.showNotification(title, { body, icon: "icons/icon-192.png", dir: "rtl", lang: "he", tag: "si-unsent" });
    else new Notification(title, { body, dir: "rtl", lang: "he" });
  } catch { /* ignore */ }
}

// תזכורת: אפיון שהושלם ולא נשלח
function checkReminders(first = false) {
  const st = getSettings();
  paintBadge(); paintBanner();
  if (!st.remind) return;
  const now = Date.now();
  const due = unsent().filter((s) => now - (s.updatedMs || 0) >= REMIND_AFTER || first);
  if (!due.length) return;
  let last = 0; try { last = Number(sessionStorage.getItem(RKEY) || 0); } catch { /* ignore */ }
  if (now - last < REMIND_EVERY) return;
  try { sessionStorage.setItem(RKEY, String(now)); } catch { /* ignore */ }
  const msg = due.length === 1 ? `האפיון של ${due[0].customer?.name || "הלקוח"} עדיין לא נשלח למנהל` : `${due.length} אפיונים עדיין לא נשלחו למנהל`;
  toast(msg, 6000);
  systemNotify("אפיון בקליק", msg);
  log("unsent_reminder", { count: due.length });
}

export function initViews(u) {
  user = u;
  paintGreeting();
  $("side-email").textContent = u?.email || "";
  $("side-av").textContent = ((u?.displayName || u?.email || "?").trim()[0] || "?").toUpperCase();
  if (!initViews.wired) {
    initViews.wired = true;
    $("set-agent").addEventListener("input", (e) => {
      putSettings({ ...getSettings(), agentName: e.target.value.slice(0, 30) });
      paintGreeting(); $("set-name").textContent = agentName();
    });
    document.querySelectorAll(".nv").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.nav === "admin") return;      // מטופל ב-admin.js
      if (b.dataset.nav === "new") { newSpec(); log("home_new", {}); }   // בית: תמיד הקמת לקוח חדש, גם אם יש אפיון ממתין
      showView(b.dataset.nav);
    }));
    document.querySelectorAll("#set-mailfmt button").forEach((b) => b.addEventListener("click", () => { setPref("mailFormat", b.dataset.v); log("mailfmt_set", { fmt: b.dataset.v || "auto" }); renderSettings(); }));
    $("set-sig-save").addEventListener("click", async () => { await setPref("signature", $("set-sig").value.trim()); log("signature_set", {}); $("set-sig-msg").textContent = "החתימה נשמרה"; });
    $("set-sig-reset").addEventListener("click", async () => { $("set-sig").value = DEFAULT_SIGNATURE; await setPref("signature", DEFAULT_SIGNATURE); $("set-sig-msg").textContent = "חזרה לברירת המחדל"; });
    $("set-sig").addEventListener("input", () => { $("set-sig-msg").textContent = ""; });
    document.querySelectorAll("#set-qmode button").forEach((b) => b.addEventListener("click", () => { setPref("qmode", b.dataset.v); log("qmode_set", { mode: b.dataset.v }); renderSettings(); }));
    $("set-close").addEventListener("click", closeSettings);
    $("set-backdrop").addEventListener("click", closeSettings);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("view-settings").classList.contains("hidden")) closeSettings(); });
    document.querySelectorAll("[data-hf]").forEach((c) => c.addEventListener("click", () => { hfilter = c.dataset.hf; syncFilterChips(); renderHistory(); }));
    $("set-remind").addEventListener("change", (e) => { putSettings({ ...getSettings(), remind: e.target.checked }); log("setting_remind", { on: e.target.checked }); checkReminders(); });
    $("set-notif").addEventListener("change", async (e) => {
      const el = e.target;
      if (!el.checked) { putSettings({ ...getSettings(), notif: false }); return; }
      if (!("Notification" in window)) { el.checked = false; renderSettings(); return; }
      let perm = Notification.permission;
      if (perm === "default") { try { perm = await Notification.requestPermission(); } catch { /* ignore */ } }
      const ok = perm === "granted";
      putSettings({ ...getSettings(), notif: ok });
      el.checked = ok;
      renderSettings();
      toast(ok ? "ההתראות הופעלו" : "ההתראות לא אושרו במכשיר");
    });
    $("set-clear").addEventListener("click", () => {
      if (!window.confirm("למחוק מהמכשיר את הטיוטות וההעדפות? אפיונים שנשמרו בענן יחזרו.")) return;
      try { Object.keys(localStorage).filter((k) => k.startsWith("si_specs_") || k === SKEY).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
      newSpec(); renderSettings(); renderHistory(); paintBadge(); toast("נמחק מהמכשיר");
    });
    onSpecs(() => { paintBadge(); paintBanner(); if (view === "history") renderHistory(); });
  }
  hfilter = "all"; syncFilterChips();
  showView("new");
  clearInterval(timer);
  timer = setInterval(() => checkReminders(), 60000);
  setTimeout(() => checkReminders(true), 1500);
}

export function endViews() { clearInterval(timer); timer = null; user = null; }
export { paintBanner, paintBadge, checkReminders };
