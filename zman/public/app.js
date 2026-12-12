// ניהול הזמן - האפליקציה של בעל המקצוע, המנהלים שלו, ומנהל המערכת.
import {
  auth, db, login, logout, onAuthStateChanged, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query,
  where, orderBy, limit, onSnapshot, writeBatch,
} from "./fb.js";
import {
  ADMINS, PROFESSIONS, profession, THEMES, theme, applyTheme, icon, DAYS, DAYS_SHORT, PAY_METHODS, STATUS,
  DEFAULT_HOURS, DEFAULT_TEMPLATES, hoursToStore, hoursFromStore, hm, parseHM, dayStart, addDays, sameDay, fmtDate, fmtDateFull, fmtTime, dayName,
  isoDate, money, normPhone, validPhone, waLink, telLink, fillTemplate, freeSlots, rid, esc,
} from "./data.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = $("#root");
export function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 2800); }

const ORIGIN = location.origin;
const st = {
  user: null, isAdmin: false, bizList: [], biz: null, role: null,
  appts: [], range: null, unsub: null, unseen: [], unsubSeen: null, firstSeen: true,
  selDate: dayStart(new Date()), view: "cal", all: null,
};

// ---------- סמלים קטנים ----------
const I = {
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.6 5.2"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const ic = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const waSvg = (s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.6.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>`;
const hourglass = `<svg class="hourglass" viewBox="0 0 120 120" aria-hidden="true">
  <defs><clipPath id="hgTop"><path d="M42 22C42 44 56 50 57 60L63 60C64 50 78 44 78 22Z"/></clipPath><clipPath id="hgBot"><path d="M57 60C56 70 42 76 42 98L78 98C78 76 64 70 63 60Z"/></clipPath></defs>
  <g clip-path="url(#hgTop)"><rect x="40" y="30" width="40" height="32" fill="var(--sun)"><animate attributeName="y" values="30;60;30" keyTimes="0;.95;1" dur="8s" repeatCount="indefinite"/></rect></g>
  <g clip-path="url(#hgBot)"><rect x="40" y="98" width="40" height="40" fill="var(--sun)"><animate attributeName="y" values="98;70;98" keyTimes="0;.95;1" dur="8s" repeatCount="indefinite"/></rect></g>
  <line x1="60" y1="60" x2="60" y2="96" stroke="var(--sun)" stroke-width="2" stroke-dasharray="3 4"><animate attributeName="stroke-dashoffset" from="14" to="0" dur=".6s" repeatCount="indefinite"/></line>
  <rect x="31" y="12" width="58" height="10" rx="5" fill="var(--accent)"/><rect x="31" y="98" width="58" height="10" rx="5" fill="var(--accent)"/>
  <path d="M42 22C42 44 56 50 57 60C56 70 42 76 42 98M78 22C78 44 64 50 63 60C64 70 78 76 78 98" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
</svg>`;

// ---------- גיליון (חלון תחתון) ----------
function sheet(html, { onClose } = {}) {
  const sc = document.createElement("div");
  sc.className = "scrim";
  sc.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  document.body.appendChild(sc);
  const close = () => { sc.remove(); document.removeEventListener("keydown", esc_); onClose?.(); };
  const esc_ = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", esc_);
  sc.addEventListener("click", (e) => { if (e.target === sc || e.target.closest("[data-close]")) close(); });
  setTimeout(() => $("input,select,textarea,button:not([data-close])", sc)?.focus?.({ preventScroll: true }), 50);
  return { el: $(".sheet", sc), close };
}

// ---------- כניסה ----------
function renderWelcome(err) {
  applyTheme("minimal");
  document.documentElement.style.setProperty("--accent", "#24507A");
  root.innerHTML = `<div class="welcome"><div class="box">
    ${hourglass}
    <h1>ניהול הזמן</h1>
    <p class="lead">יומן תורים לבעלי מקצוע. הלקוחות קובעים לבד דרך קישור בוואטסאפ, ואתם מקבלים יומן מסודר, תזכורות ודוחות.</p>
    <button class="btn gbtn block" id="gbtn"><svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z"/></svg> כניסה עם Google</button>
    ${err ? `<p class="small" style="color:#C24848;margin-top:14px">${esc(err)}</p>` : ""}
    <p class="small muted" style="margin-top:22px">לקוחות לא צריכים להתחבר. הם קובעים תור דרך הקישור של העסק.</p>
  </div></div>`;
  $("#gbtn").onclick = async () => {
    try { await login(); } catch (e) {
      console.error(e);
      renderWelcome(/unauthorized-domain/.test(e.code || "") ? "הכתובת הזו עוד לא מאושרת לכניסה." : "הכניסה לא הצליחה. נסו שוב.");
    }
  };
}

onAuthStateChanged(auth, async (user) => {
  st.user = user;
  cleanup();
  if (!user) return renderWelcome();
  st.isAdmin = ADMINS.includes((user.email || "").toLowerCase());
  try { await loadBizList(); } catch (e) { console.error(e); root.innerHTML = `<div class="welcome"><div class="box"><h2>אין חיבור כרגע</h2><p class="muted">נסו לרענן בעוד רגע.</p></div></div>`; return; }
  route();
});

// לאן להיכנס: העסק האחרון שלך, אחרת מסך הניהול (למנהל), אחרת פתיחת עסק
function route() {
  const last = localStorage.getItem("zman-biz");
  const pick = st.bizList.find((b) => b.id === last) || (!st.isAdmin && st.bizList[0]);
  if (pick) return openBiz(pick.id);
  if (st.isAdmin || st.bizList.length) return exitBiz();
  renderWizard();
}

// יציאה מהעסק (בלי להתנתק מגוגל): חזרה למסך הניהול או לרשימת העסקים
function exitBiz(msg) {
  cleanup();
  st.biz = null; st.role = null;
  localStorage.removeItem("zman-biz");
  applyTheme("minimal");
  if (st.isAdmin) { st.view = "admin"; history.replaceState(null, "", "#admin"); renderShell(); }
  else renderPicker();
  if (msg) toast(msg);
}
function renderPicker() {
  root.innerHTML = `<div class="shell"><header class="topbar"><div class="brand"><span class="mark">${icon("star", 22)}</span><span><b>ניהול הזמן</b><small>${esc(st.user.email)}</small></span></div><button class="icon-btn" id="pOut" aria-label="התנתקות מגוגל">${ic("out")}</button></header>
    <main class="view" style="padding-bottom:40px"><h1>העסקים שלי</h1><div class="list">${st.bizList.map((b) => { const p = profession(b.profession); return `<button class="item" data-b="${b.id}"><span class="av">${icon(p.icon, 20)}</span><span class="grow"><b>${esc(b.name)}</b><small>${esc(p.name)} · ${b._role === "owner" ? "בעלים" : "מנהל/ת"}</small></span></button>`; }).join("")}</div>
    <button class="btn ghost" id="pNew" style="margin-top:16px">${ic("plus", 18)} פתיחת עסק חדש</button></main></div>`;
  $$("[data-b]").forEach((b) => b.onclick = () => openBiz(b.dataset.b));
  $("#pNew").onclick = () => renderWizard();
  $("#pOut").onclick = () => logout();
}

function cleanup() { st.unsubBiz?.(); st.unsubBiz = null; st.unsub?.(); st.unsub = null; st.unsubSeen?.(); st.unsubSeen = null; st.range = null; st.appts = []; st.unseen = []; st.all = null; st.firstSeen = true; }

async function loadBizList() {
  const uid = st.user.uid, email = (st.user.email || "").toLowerCase();
  const owned = await getDocs(query(collection(db, "businesses"), where("ownerUid", "==", uid)));
  const list = owned.docs.map((d) => ({ id: d.id, ...d.data(), _role: "owner" }));
  const mem = await getDocs(query(collection(db, "members"), where("email", "==", email)));
  for (const m of mem.docs) {
    const bid = m.data().bizId;
    if (list.some((b) => b.id === bid)) continue;
    const b = await getDoc(doc(db, "businesses", bid));
    if (b.exists()) list.push({ id: b.id, ...b.data(), _role: m.data().role || "manager" });
  }
  st.bizList = list;
}

async function openBiz(id) {
  cleanup();
  const snap = await getDoc(doc(db, "businesses", id));
  if (!snap.exists()) { st.bizList = st.bizList.filter((b) => b.id !== id); return exitBiz("העסק הזה כבר לא קיים"); }
  st.biz = { id, ...snap.data() };
  st.biz.hours = hoursFromStore(st.biz.hours);
  const known = st.bizList.find((b) => b.id === id);
  st.role = known?._role || (st.isAdmin ? "admin" : "manager");
  if (st.biz.ownerUid === st.user.uid) st.role = "owner";
  if (known) localStorage.setItem("zman-biz", id); else localStorage.removeItem("zman-biz");
  applyTheme(st.biz.theme);
  watchUnseen();
  // מעקב חי אחרי העסק: אישור מנהל מתעדכן מיד, ואם העסק נמחק יוצאים ממנו
  st.unsubBiz = onSnapshot(doc(db, "businesses", id), (d) => {
    if (!st.biz || st.biz.id !== id) return;
    if (!d.exists()) { st.bizList = st.bizList.filter((b) => b.id !== id); return exitBiz("העסק נמחק"); }
    const prev = st.biz.status;
    Object.assign(st.biz, d.data(), { hours: hoursFromStore(d.data().hours) });
    if (d.data().status !== prev) renderShell();
  }, () => {});
  st.view = location.hash.slice(1);
  if (!["cal", "clients", "reports", "settings"].includes(st.view)) st.view = "cal";
  history.replaceState(null, "", "#" + st.view);
  renderShell();
}
const canEditSettings = () => st.role === "owner" || st.isAdmin;

// ---------- מעטפת ----------
function renderShell() {
  const b = st.biz;
  const p = b ? profession(b.profession) : null;
  const tabs = b ? [["cal", "יומן", "cal"], ["clients", "לקוחות", "people"], ["reports", "דוחות", "chart"], ["settings", "הגדרות", "gear"]] : [];
  if (st.isAdmin) tabs.push(["admin", "ניהול", "shield"]);
  root.innerHTML = `<div class="shell">
    <header class="topbar">
      <div class="brand">${b ? `<span class="mark">${icon(p.icon, 22)}</span><span class="grow"><b>${esc(b.name)}</b><small>${esc(p.name)}${st.role === "manager" ? " · מנהל/ת" : st.role === "admin" ? " · צפיית מנהל מערכת" : ""}</small></span>`
        : `<span class="mark">${icon("star", 22)}</span><span><b>ניהול הזמן</b><small>מנהל מערכת</small></span>`}</div>
      ${b && (st.isAdmin || st.bizList.length > 1 || !st.bizList.some((x) => x.id === b.id)) ? `<button class="btn sm quiet" id="exitBiz" aria-label="יציאה מהעסק">${ic("out", 16)} יציאה</button>` : ""}
      ${b ? `<button class="icon-btn" id="shareBtn" aria-label="שיתוף קישור ההזמנה">${ic("share")}</button>
      <button class="icon-btn" id="bellBtn" aria-label="התראות">${ic("bell")}<span class="badge ${st.unseen.length ? "" : "hidden"}" id="bellBadge">${st.unseen.length}</span></button>` : ""}
    </header>
    ${b && b.status !== "active" ? `<div style="background:#FFF4D6;color:#6B4C00;padding:10px 16px;font-size:.9rem;text-align:center">${b.status === "blocked" ? "העסק הושהה על ידי מנהל המערכת." : "ממתין לאישור מנהל המערכת. בינתיים אפשר להגדיר הכול ולראות את דף ההזמנה בתצוגה מקדימה."}</div>` : ""}
    <main class="view" id="view"></main>
    <nav class="tabbar" aria-label="ניווט">${tabs.map(([id, n, i]) => `<button data-tab="${id}" ${st.view === id ? 'aria-current="page"' : ""}>${ic(i)}<span>${n}</span></button>`).join("")}</nav>
  </div>`;
  $$(".tabbar button").forEach((x) => x.onclick = () => (x.dataset.tab === "admin" && st.biz ? exitBiz() : go(x.dataset.tab)));
  $("#shareBtn") && ($("#shareBtn").onclick = shareSheet);
  $("#exitBiz") && ($("#exitBiz").onclick = () => exitBiz());
  $("#bellBtn") && ($("#bellBtn").onclick = bellSheet);
  renderView();
}
function go(v) {
  st.view = v;
  if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
  $$(".tabbar button").forEach((x) => x.dataset.tab === v ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"));
  renderView(); window.scrollTo({ top: 0 });
}
addEventListener("hashchange", () => { const v = location.hash.slice(1); if (st.biz && v && v !== st.view && ["cal", "clients", "reports", "settings", "admin"].includes(v)) go(v); });

function renderView() {
  const v = $("#view"); if (!v) return;
  $(".fab")?.remove();
  if (st.view === "admin" && st.isAdmin) return renderAdmin(v);
  if (!st.biz) return renderAdmin(v);
  if (st.view === "clients") return renderClients(v);
  if (st.view === "reports") return renderReports(v);
  if (st.view === "settings") return renderSettings(v);
  st.view = "cal"; renderCal(v);
}

const bookUrl = (b = st.biz) => `${ORIGIN}/b/${b.slug}`;

// ---------- התראות (תורים חדשים וביטולים) ----------
function watchUnseen() {
  const q = query(collection(db, "businesses", st.biz.id, "appointments"), where("seen", "==", false));
  st.unsubSeen = onSnapshot(q, (s) => {
    st.unseen = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!st.firstSeen) {
      for (const ch of s.docChanges()) if (ch.type === "added" || ch.type === "modified") {
        const a = ch.doc.data(); if (a.seen) continue;
        const t = a.status === "cancelled" ? `ביטול: ${a.clientName}` : `תור חדש: ${a.clientName}`;
        const body = `${a.serviceName} · ${dayName(a.start)} ${fmtDate(a.start)} ${fmtTime(a.start)}`;
        beep(); toast(`${t} · ${body}`);
        if ("Notification" in window && Notification.permission === "granted") {
          navigator.serviceWorker?.ready.then((r) => r.showNotification(t, { body, icon: "/icons/icon-192.png", tag: ch.doc.id, dir: "rtl", lang: "he" })).catch(() => {});
        }
      }
    }
    st.firstSeen = false;
    const bd = $("#bellBadge"); if (bd) { bd.textContent = st.unseen.length; bd.classList.toggle("hidden", !st.unseen.length); }
  }, (e) => console.error(e));
}
function beep() {
  try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .5); o.start(); o.stop(c.currentTime + .5); } catch {}
}
function bellSheet() {
  const items = st.unseen;
  const s = sheet(`<div class="spread"><h2>התראות</h2>${items.length ? `<button class="btn sm quiet" id="allSeen">סימון הכול כנקרא</button>` : ""}</div>
    <div class="list">${items.length ? items.map((a) => `<button class="item" data-id="${a.id}"><span class="av">${a.status === "cancelled" ? "✕" : "＋"}</span><span class="grow"><b>${a.status === "cancelled" ? "ביטול" : a.status === "pending" ? "בקשה לתור" : "תור חדש"}: ${esc(a.clientName)}</b><small>${esc(a.serviceName)} · ${dayName(a.start)} ${fmtDate(a.start)} ${fmtTime(a.start)}</small></span></button>`).join("") : `<p class="muted">אין התראות חדשות. כשלקוח יקבע או יבטל תור, זה יופיע כאן.</p>`}</div>`);
  $$("[data-id]", s.el).forEach((b) => b.onclick = () => { const a = items.find((x) => x.id === b.dataset.id); s.close(); st.selDate = dayStart(new Date(a.start)); if (st.view !== "cal") go("cal"); else renderView(); apptSheet(a); });
  $("#allSeen", s.el) && ($("#allSeen", s.el).onclick = async () => { const bt = writeBatch(db); items.forEach((a) => bt.update(doc(db, "businesses", st.biz.id, "appointments", a.id), { seen: true })); await bt.commit(); s.close(); });
}

// ---------- שיתוף קישור ----------
function shareSheet() {
  const url = bookUrl();
  const msg = `היי! אפשר לקבוע אצלי תור כאן בקלות 👇\n${url}`;
  const qr = window.LeniQRsvg ? window.LeniQRsvg(url, 220) : "";
  const s = sheet(`<h2>קישור לקביעת תור</h2>
    <p class="muted">שולחים ללקוחות בוואטסאפ, שמים בסטטוס או בביו באינסטגרם. הלקוח בוחר שירות ושעה בלי להירשם.</p>
    <div class="card flat" style="text-align:center">${qr ? `<div style="display:inline-block;background:#fff;padding:10px;border-radius:12px">${qr}</div>` : ""}<p class="ltr" style="text-align:center;word-break:break-all;font-weight:600">${esc(url)}</p></div>
    <div class="stack" style="margin-top:14px">
      <a class="btn wa block" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${waSvg()} שליחה בוואטסאפ</a>
      <button class="btn ghost block" id="cp">העתקת הקישור</button>
      <a class="btn quiet block" href="${url}${st.biz.status !== "active" ? "?preview" : ""}" target="_blank" rel="noopener">${ic("eye", 20)} צפייה בדף כמו לקוח</a>
      ${qr ? `<button class="btn quiet block" id="qrdl">הורדת QR להדפסה</button>` : ""}
    </div>`);
  $("#cp", s.el).onclick = () => { navigator.clipboard?.writeText(url); toast("הקישור הועתק"); };
  $("#qrdl", s.el) && ($("#qrdl", s.el).onclick = () => downloadQR(url));
}
function downloadQR(url) {
  const svg = window.LeniQRsvg(url, 900);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = 1000; c.height = 1180;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 50, 50, 900, 900);
    x.fillStyle = "#1D3047"; x.textAlign = "center"; x.direction = "rtl";
    x.font = "bold 64px Heebo, sans-serif"; x.fillText(st.biz.name, 500, 1040);
    x.font = "40px Heebo, sans-serif"; x.fillText("סרקו לקביעת תור", 500, 1110);
    const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = "qr-tor.png"; a.click();
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

// =================== יומן ===================
const PX = 1.6; // פיקסלים לדקה
function ensureRange() {
  const d = st.selDate.getTime();
  if (st.range && d >= st.range[0] + 7 * 864e5 && d < st.range[1] - 7 * 864e5) return;
  st.unsub?.();
  const from = addDays(st.selDate, -21).getTime(), to = addDays(st.selDate, 42).getTime();
  st.range = [from, to];
  const q = query(collection(db, "businesses", st.biz.id, "appointments"), where("start", ">=", from), where("start", "<", to));
  st.unsub = onSnapshot(q, (s) => {
    st.appts = s.docs.map((x) => ({ id: x.id, ...x.data() }));
    if (st.view === "cal") drawCal();
  }, (e) => { console.error(e); toast("אין הרשאה או חיבור ליומן"); });
}

function renderCal(v) {
  v.innerHTML = `<div class="spread" style="margin-bottom:6px">
      <div class="row"><button class="icon-btn" id="prevW" aria-label="שבוע קודם">${ic("right")}</button><button class="btn sm quiet" id="todayB">היום</button><button class="icon-btn" id="nextW" aria-label="שבוע הבא">${ic("left")}</button></div>
      <input type="date" class="in" id="jump" style="width:auto;min-height:38px;padding:4px 10px" aria-label="מעבר לתאריך">
    </div>
    <div class="datestrip" id="strip"></div>
    <div id="todo"></div>
    <div class="dayhead"><h2 id="dayTitle"></h2><span class="muted small" id="daySum"></span></div>
    <div class="timeline" id="tl"></div>`;
  const fab = document.createElement("button");
  fab.className = "fab"; fab.setAttribute("aria-label", "תור חדש"); fab.innerHTML = ic("plus", 28);
  fab.onclick = () => addSheet({ date: st.selDate });
  document.body.appendChild(fab);
  $("#prevW").onclick = () => { st.selDate = addDays(st.selDate, -7); ensureRange(); drawCal(); };
  $("#nextW").onclick = () => { st.selDate = addDays(st.selDate, 7); ensureRange(); drawCal(); };
  $("#todayB").onclick = () => { st.selDate = dayStart(new Date()); ensureRange(); drawCal(); };
  $("#jump").onchange = (e) => { if (e.target.value) { st.selDate = dayStart(new Date(e.target.value + "T00:00")); ensureRange(); drawCal(); } };
  $("#tl").addEventListener("click", onTimelineClick);
  ensureRange(); drawCal();
}

const live = (a) => a.status !== "cancelled";
function drawCal() {
  if (!$("#tl")) return;
  const sel = st.selDate, today = dayStart(new Date());
  // רצועת ימים: שבוע של התאריך הנבחר + שבוע אחריו
  const ws = addDays(sel, -sel.getDay());
  let sh = "";
  for (let i = 0; i < 14; i++) {
    const d = addDays(ws, i);
    const n = st.appts.filter((a) => live(a) && a.status !== "block" && sameDay(a.start, d)).length;
    sh += `<button class="dchip${sameDay(d, today) ? " today" : ""}" data-d="${d.getTime()}" aria-pressed="${sameDay(d, sel)}"><small>${DAYS_SHORT[d.getDay()]}</small><b>${d.getDate()}</b><span class="cnt">${"<i></i>".repeat(Math.min(n, 5))}</span></button>`;
  }
  $("#strip").innerHTML = sh;
  $$("#strip .dchip").forEach((b) => b.onclick = () => { st.selDate = new Date(+b.dataset.d); drawCal(); });
  $("#jump").value = isoDate(sel);

  // לטיפול: ממתינים לאישור + תזכורות למחר
  const pend = st.appts.filter((a) => a.status === "pending" && a.start > Date.now()).sort((a, b) => a.start - b.start);
  const tmr = addDays(today, 1);
  const rem = st.appts.filter((a) => a.status === "confirmed" && sameDay(a.start, tmr) && !a.reminderSent).sort((a, b) => a.start - b.start);
  let todo = "";
  if (pend.length) todo += `<div class="card flat" style="margin-bottom:10px;border-color:#E9C46A"><div class="spread"><h3 style="margin:0">ממתינים לאישור (${pend.length})</h3></div><div class="list" style="margin-top:8px">${pend.slice(0, 6).map((a) => apptItem(a)).join("")}</div></div>`;
  if (rem.length) todo += `<div class="card flat" style="margin-bottom:10px"><div class="spread"><h3 style="margin:0">תזכורות למחר (${rem.length})</h3><span class="small muted">לחיצה שולחת בוואטסאפ</span></div><div class="list" style="margin-top:8px">${rem.map((a) => `<div class="item" style="cursor:default"><span class="av">${esc((a.clientName || "?").slice(0, 1))}</span><span class="grow"><b>${esc(a.clientName)}</b><small>${fmtTime(a.start)} · ${esc(a.serviceName)}</small></span><a class="btn sm wa" data-remind="${a.id}" href="${waLink(a.phone, fillTemplate(tpl("reminder"), a, st.biz))}" target="_blank" rel="noopener">${waSvg(16)} תזכורת</a></div>`).join("")}</div></div>`;
  $("#todo").innerHTML = todo;
  $$("#todo [data-open]").forEach((b) => b.onclick = () => apptSheet(st.appts.find((x) => x.id === b.dataset.open)));
  $$("#todo [data-remind]").forEach((b) => b.addEventListener("click", () => updateDoc(doc(db, "businesses", st.biz.id, "appointments", b.dataset.remind), { reminderSent: Date.now() })));

  // כותרת היום
  const dayAppts = st.appts.filter((a) => sameDay(a.start, sel)).sort((a, b) => a.start - b.start);
  const real = dayAppts.filter((a) => live(a) && a.status !== "block");
  $("#dayTitle").textContent = `${sameDay(sel, today) ? "היום, " : sameDay(sel, addDays(today, 1)) ? "מחר, " : ""}יום ${DAYS[sel.getDay()]} ${fmtDate(sel)}`;
  const exp = real.reduce((s, a) => s + (a.price || 0), 0);
  $("#daySum").textContent = real.length ? `${real.length} תורים${exp ? " · צפי " + money(exp) : ""}` : "";

  // ציר זמן
  const h = st.biz.hours?.[sel.getDay()];
  const ranges = h?.open ? h.ranges || [] : [];
  let s0 = ranges.length ? Math.min(...ranges.map((r) => r[0])) : 540, e0 = ranges.length ? Math.max(...ranges.map((r) => r[1])) : 1080;
  for (const a of dayAppts) { const m = (a.start - sel.getTime()) / 6e4; s0 = Math.min(s0, m); e0 = Math.max(e0, m + (a.duration || 30)); }
  s0 = Math.max(0, Math.floor(s0 / 60) * 60 - 0); e0 = Math.min(1440, Math.ceil(e0 / 60) * 60);
  const H = (e0 - s0) * PX;
  const tl = $("#tl");
  tl.style.height = H + "px";
  tl.dataset.s0 = s0;
  let html = "";
  for (let m = s0; m < e0; m += 60) html += `<div class="hr" style="top:${(m - s0) * PX}px">${hm(m)}</div>`;
  // שעות סגורות
  const openSegs = ranges.slice().sort((a, b) => a[0] - b[0]);
  let cur = s0;
  for (const [f, t] of openSegs) { if (f > cur) html += `<div class="closed" style="top:${(cur - s0) * PX}px;height:${(Math.min(f, e0) - cur) * PX}px"></div>`; cur = Math.max(cur, t); }
  if (cur < e0) html += `<div class="closed" style="top:${(cur - s0) * PX}px;height:${(e0 - cur) * PX}px"></div>`;
  // תורים בעמודות כשיש חפיפה
  const vis = dayAppts.filter((a) => a.status !== "cancelled");
  const lanes = []; const laneOf = new Map();
  for (const a of vis) { let l = lanes.findIndex((end) => end <= a.start); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = a.end; laneOf.set(a.id, l); }
  const n = Math.max(1, lanes.length);
  for (const a of vis) {
    const top = ((a.start - sel.getTime()) / 6e4 - s0) * PX, hh = Math.max(26, (a.duration || 30) * PX - 3);
    const c = (STATUS[a.status] || STATUS.confirmed).color;
    const l = laneOf.get(a.id) || 0;
    const pos = n > 1 ? `inset-inline-start:calc(60px + ${l} * (100% - 68px) / ${n});inset-inline-end:auto;width:calc((100% - 68px) / ${n} - 4px);` : "";
    const isNew = !a.seen && a.source === "online";
    html += `<button class="appt${isNew ? " new" : ""}${hh < 44 ? " short" : ""}" data-id="${a.id}" style="--c:${c};top:${top}px;height:${hh}px;${pos}">
      <b>${a.status === "block" ? "🔒 " + esc(a.note || "חסום") : esc(a.clientName)}</b>
      <span>\u2066${fmtTime(a.start)}–${fmtTime(a.end)}\u2069${a.status !== "block" ? " · " + esc(a.serviceName) : ""}${a.paid != null ? " · ✓" + money(a.paid) : ""}</span></button>`;
  }
  if (!ranges.length) html += `<div class="closedmsg">יום סגור לפי שעות הפעילות</div>`;
  if (sameDay(sel, today)) { const nm = (Date.now() - sel.getTime()) / 6e4; if (nm > s0 && nm < e0) html += `<div class="nowline" style="top:${(nm - s0) * PX}px"></div>`; }
  tl.innerHTML = html;
  const cancelled = dayAppts.filter((a) => a.status === "cancelled");
  $("#cancelledList")?.remove();
  if (cancelled.length) tl.insertAdjacentHTML("afterend", `<div id="cancelledList" style="margin-top:12px"><p class="small muted">בוטלו ביום הזה: ${cancelled.map((a) => `<a href="#" data-id="${a.id}">${esc(a.clientName)} ${fmtTime(a.start)}</a>`).join(", ")}</p></div>`);
  $$("#cancelledList a").forEach((x) => x.onclick = (e) => { e.preventDefault(); apptSheet(st.appts.find((a) => a.id === x.dataset.id)); });
  if (!real.length && !dayAppts.length && st.appts.length === 0) {
    $("#todo").insertAdjacentHTML("beforeend", `<div class="card flat" style="margin-bottom:10px"><h3>היומן מוכן</h3><p class="muted" style="margin-top:0">שלחו ללקוחות את קישור ההזמנה, או לחצו על שעה ביומן כדי להוסיף תור בעצמכם.</p><button class="btn sm" id="shareNow">${ic("share", 18)} שיתוף הקישור</button></div>`);
    $("#shareNow").onclick = shareSheet;
  }
}
function apptItem(a) {
  return `<button class="item" data-open="${a.id}"><span class="av">${esc((a.clientName || "?").slice(0, 1))}</span><span class="grow"><b>${esc(a.clientName)}</b><small>${dayName(a.start)} ${fmtDate(a.start)} · ${fmtTime(a.start)} · ${esc(a.serviceName)}</small></span><span class="chip" style="color:${STATUS[a.status].color}">${STATUS[a.status].name}</span></button>`;
}
function onTimelineClick(e) {
  const ap = e.target.closest(".appt");
  if (ap) return apptSheet(st.appts.find((a) => a.id === ap.dataset.id));
  const tl = $("#tl"); const r = tl.getBoundingClientRect();
  const m = +tl.dataset.s0 + Math.floor((e.clientY - r.top) / PX / 15) * 15;
  addSheet({ date: st.selDate, minute: m });
}
const tpl = (k) => (st.biz.templates && st.biz.templates[k]) || DEFAULT_TEMPLATES[k];
const apptRef = (id) => doc(db, "businesses", st.biz.id, "appointments", id);
const busyRef = (id) => doc(db, "businesses", st.biz.id, "busy", id);

// ---------- פרטי תור ----------
function apptSheet(a) {
  if (!a) return;
  if (!a.seen && st.role !== "admin") updateDoc(apptRef(a.id), { seen: true }).catch(() => {});
  if (a.status === "block") {
    const s = sheet(`<h2>🔒 זמן חסום</h2><p>${dayName(a.start)} ${fmtDate(a.start)} · \u2066${fmtTime(a.start)}–${fmtTime(a.end)}\u2069</p>${a.note ? `<p class="muted">${esc(a.note)}</p>` : ""}
      <button class="btn danger block" id="unblock">${ic("trash", 18)} שחרור הזמן</button>`);
    $("#unblock", s.el).onclick = async () => { const bt = writeBatch(db); bt.delete(apptRef(a.id)); bt.delete(busyRef(a.id)); await bt.commit(); s.close(); toast("הזמן שוחרר"); };
    return;
  }
  const S = STATUS[a.status] || STATUS.confirmed;
  const past = a.end < Date.now();
  const msgs = {
    confirm: waLink(a.phone, fillTemplate(tpl("confirm"), a, st.biz)),
    reminder: waLink(a.phone, fillTemplate(tpl("reminder"), a, st.biz)),
    cancel: waLink(a.phone, fillTemplate(tpl("cancel"), a, st.biz)),
    thanks: waLink(a.phone, fillTemplate(tpl("thanks"), a, st.biz)),
  };
  const s = sheet(`
    <div class="spread"><h2 style="margin:0">${esc(a.clientName)}</h2><span class="chip" style="color:${S.color};background:color-mix(in srgb, ${S.color} 12%, white)">${S.name}</span></div>
    <p style="margin:6px 0 0;font-size:1.08rem"><b>${dayName(a.start)} ${fmtDate(a.start)}</b> · \u2066${fmtTime(a.start)}–${fmtTime(a.end)}\u2069</p>
    <p class="muted" style="margin:2px 0 12px">${esc(a.serviceName)} · ${a.duration} דק׳${a.price ? " · " + money(a.price) : ""}${a.source === "online" ? " · נקבע דרך הקישור" : ""}${a.cancelledBy === "client" ? " · הלקוח ביטל" : ""}</p>
    ${a.note ? `<div class="summary" style="margin-bottom:12px">${esc(a.note)}</div>` : ""}
    <div class="row" style="margin-bottom:14px">
      <a class="btn wa sm" href="${waLink(a.phone, "")}" target="_blank" rel="noopener">${waSvg(16)} צ׳אט</a>
      <a class="btn ghost sm" href="${telLink(a.phone)}">${ic("phone", 16)} חיוג</a>
      <span class="muted small ltr grow" style="text-align:left">${esc(a.phone)}</span>
    </div>
    <div class="stack" id="acts">
      ${a.status === "pending" ? `<a class="btn wa block" data-st="confirmed" data-msg="${msgs.confirm}">אישור התור ושליחה בוואטסאפ</a><a class="btn danger block" data-st="cancelled" data-msg="${msgs.cancel}">דחייה והודעה ללקוח</a>` : ""}
      ${a.status === "confirmed" && !past ? `<a class="btn wa block" href="${msgs.reminder}" target="_blank" rel="noopener" data-rem>${waSvg(18)} שליחת תזכורת${a.reminderSent ? " (נשלחה)" : ""}</a>` : ""}
      ${["confirmed", "pending"].includes(a.status) ? `<div class="grid2"><button class="btn quiet" data-st="done">הגיע ✓</button><button class="btn quiet" data-st="noshow">לא הגיע</button></div>` : ""}
      ${a.status === "done" ? `<a class="btn ghost block" href="${msgs.thanks}" target="_blank" rel="noopener">${waSvg(18)} הודעת תודה</a>` : ""}
    </div>
    <div class="card flat" style="margin-top:14px">
      <h3>תשלום <span class="muted small">(לא חובה, בשביל הדוחות)</span></h3>
      <div class="grid2"><label class="f"><span>סכום</span><input class="in" id="payAmt" type="number" inputmode="decimal" min="0" value="${a.paid ?? a.price ?? ""}"></label>
      <label class="f"><span>אמצעי</span><select class="in" id="payM">${PAY_METHODS.map((m) => `<option ${a.payMethod === m ? "selected" : ""}>${m}</option>`).join("")}</select></label></div>
      <div class="row" style="margin-top:10px"><button class="btn sm" id="paySave">${a.paid != null ? "עדכון תשלום" : "רישום תשלום"}</button>${a.paid != null ? `<span class="small" style="color:#2E8B62;font-weight:600">שולם ${money(a.paid)} ב${esc(a.payMethod || "")}</span><button class="btn sm ghost" id="payDel">מחיקה</button>` : ""}</div>
    </div>
    <details style="margin-top:14px"><summary class="muted" style="cursor:pointer;font-weight:600">שינוי מועד או ביטול</summary>
      <div class="stack" style="margin-top:10px">
        <div class="grid2"><label class="f"><span>תאריך</span><input class="in" type="date" id="mvD" value="${isoDate(a.start)}"></label><label class="f"><span>שעה</span><input class="in" type="time" step="300" id="mvT" value="${fmtTime(a.start)}"></label></div>
        <label class="f"><span>משך (דקות)</span><input class="in" type="number" id="mvDur" value="${a.duration}" min="5" step="5"></label>
        <label class="f"><span>הערה</span><input class="in" id="mvNote" value="${esc(a.note || "")}"></label>
        <button class="btn ghost block" id="mvSave">שמירת שינויים</button>
        ${a.status !== "cancelled" ? `<button class="btn danger block" data-st="cancelled" data-msg="${msgs.cancel}">ביטול התור</button>` : ""}
      </div></details>`);

  $$("[data-st]", s.el).forEach((b) => b.onclick = async (e) => {
    e.preventDefault();
    const ns = b.dataset.st;
    if (ns === "cancelled" && b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "בטוח? לחיצה נוספת מבטלת"; return; }
    const w = b.dataset.msg ? window.open(b.dataset.msg, "_blank", "noopener") : null;
    try {
      const bt = writeBatch(db);
      bt.update(apptRef(a.id), { status: ns, seen: true, ...(ns === "cancelled" ? { cancelledBy: "business" } : {}) });
      if (ns === "cancelled") bt.delete(busyRef(a.id));
      await bt.commit();
      toast(STATUS[ns].name);
      s.close();
    } catch (err) { console.error(err); toast("השמירה לא הצליחה"); w?.close?.(); }
  });
  $("[data-rem]", s.el)?.addEventListener("click", () => updateDoc(apptRef(a.id), { reminderSent: Date.now() }));
  $("#paySave", s.el).onclick = async () => {
    const v = parseFloat($("#payAmt", s.el).value);
    if (isNaN(v) || v < 0) return toast("מה הסכום?");
    await updateDoc(apptRef(a.id), { paid: v, payMethod: $("#payM", s.el).value, paidAt: Date.now(), ...(a.status === "confirmed" || a.status === "pending" ? { status: "done" } : {}) });
    toast("התשלום נרשם"); s.close();
  };
  $("#payDel", s.el) && ($("#payDel", s.el).onclick = async () => { await updateDoc(apptRef(a.id), { paid: null, payMethod: null }); toast("התשלום נמחק"); s.close(); });
  $("#mvSave", s.el).onclick = async () => {
    const d = $("#mvD", s.el).value, t = $("#mvT", s.el).value, dur = parseInt($("#mvDur", s.el).value) || a.duration;
    if (!d || !t) return toast("חסר תאריך או שעה");
    const start = new Date(`${d}T${t}`).getTime(), end = start + dur * 6e4;
    const clash = st.appts.find((x) => x.id !== a.id && live(x) && start < x.end && end > x.start);
    if (clash && !s.el.dataset.ok) { s.el.dataset.ok = 1; toast(`חופף ל${clash.status === "block" ? "זמן חסום" : clash.clientName}. לחיצה נוספת תשמור בכל זאת`); return; }
    const bt = writeBatch(db);
    bt.update(apptRef(a.id), { start, end, duration: dur, note: $("#mvNote", s.el).value.slice(0, 200), reminderSent: null });
    if (a.status !== "cancelled") bt.set(busyRef(a.id), { start, end });
    await bt.commit();
    s.close(); toast("נשמר");
    if (start !== a.start && a.status !== "cancelled") {
      const na = { ...a, start, end };
      sheet(`<h2>המועד עודכן</h2><p class="muted">לעדכן את ${esc(a.clientName)}?</p><a class="btn wa block" href="${waLink(a.phone, fillTemplate(tpl("confirm"), na, st.biz))}" target="_blank" rel="noopener" data-close>${waSvg()} שליחת המועד החדש בוואטסאפ</a><button class="btn ghost block" style="margin-top:8px" data-close>לא עכשיו</button>`);
    }
  };
}

// ---------- תור חדש / חסימה ----------
function addSheet({ date, minute, client } = {}) {
  const svcs = st.biz.services || [];
  const m0 = minute ?? (() => { const n = new Date(); return sameDay(n, date) ? Math.ceil((n.getHours() * 60 + n.getMinutes()) / 15) * 15 : (st.biz.hours?.[date.getDay()]?.ranges?.[0]?.[0] ?? 540); })();
  const known = clientIndex(st.appts);
  const s = sheet(`<h2>הוספה ליומן</h2>
    <div class="pills" style="margin-bottom:14px"><button class="pill" data-k="appt" aria-pressed="true">תור</button><button class="pill" data-k="block" aria-pressed="false">חסימת זמן</button></div>
    <form id="addF" class="stack" novalidate>
      <div data-only="appt" class="stack">
        <label class="f"><span>שירות</span><select class="in" name="svc">${svcs.map((x) => `<option value="${x.id}">${esc(x.name)} · ${x.duration} דק׳${x.price ? " · " + money(x.price) : ""}</option>`).join("")}</select></label>
        <label class="f"><span>שם הלקוח</span><input class="in" name="name" list="knownClients" autocomplete="off" value="${esc(client?.name || "")}"></label>
        <datalist id="knownClients">${known.map((c) => `<option value="${esc(c.name)}">${esc(c.phone)}</option>`).join("")}</datalist>
        <label class="f"><span>טלפון</span><input class="in ltr" name="phone" type="tel" inputmode="tel" value="${esc(client?.phone || "")}"></label>
      </div>
      <div class="grid2"><label class="f"><span>תאריך</span><input class="in" type="date" name="d" value="${isoDate(date)}"></label><label class="f"><span>שעה</span><input class="in" type="time" step="300" name="t" value="${hm(Math.min(m0, 1435))}"></label></div>
      <div data-only="appt"><label class="f"><span>משך (דקות)</span><input class="in" type="number" name="dur" min="5" step="5" value="${svcs[0]?.duration || 30}"></label></div>
      <div data-only="block" class="hidden"><label class="f"><span>עד שעה</span><input class="in" type="time" step="300" name="t2" value="${hm(Math.min(m0 + 60, 1439))}"></label></div>
      <label class="f"><span>הערה</span><input class="in" name="note" maxlength="200" placeholder=""></label>
      <label class="row" data-only="appt"><input type="checkbox" name="wa" checked style="width:20px;height:20px"> שליחת אישור ללקוח בוואטסאפ</label>
      <button class="btn block" type="submit">שמירה ביומן</button>
    </form>`);
  let kind = "appt";
  const f = $("#addF", s.el);
  $$(".pill", s.el).forEach((p) => p.onclick = () => { kind = p.dataset.k; $$(".pill", s.el).forEach((x) => x.setAttribute("aria-pressed", x === p)); $$("[data-only]", s.el).forEach((x) => x.classList.toggle("hidden", x.dataset.only !== kind)); });
  f.svc.onchange = () => { const x = svcs.find((y) => y.id === f.svc.value); if (x) f.dur.value = x.duration; };
  f.name.oninput = () => { const c = known.find((k) => k.name === f.name.value); if (c && !f.phone.value) f.phone.value = c.phone; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const start = new Date(`${f.d.value}T${f.t.value}`).getTime();
    if (isNaN(start)) return toast("חסר תאריך או שעה");
    const id = rid(24);
    let a;
    if (kind === "block") {
      const end = new Date(`${f.d.value}T${f.t2.value}`).getTime();
      if (!(end > start)) return toast("שעת הסיום צריכה להיות אחרי שעת ההתחלה");
      a = { clientName: "", phone: "", serviceId: "", serviceName: "", duration: Math.round((end - start) / 6e4), price: 0, start, end, status: "block", source: "manual", seen: true, createdAt: Date.now(), note: f.note.value.slice(0, 200) };
    } else {
      const x = svcs.find((y) => y.id === f.svc.value) || { id: "", name: "תור", price: 0 };
      const name = f.name.value.trim(), phone = f.phone.value.replace(/[\s-]/g, "");
      if (!name) return toast("מה שם הלקוח?");
      if (phone && !validPhone(phone)) return toast("הטלפון לא נראה תקין");
      const dur = parseInt(f.dur.value) || x.duration || 30;
      a = { clientName: name.slice(0, 60), phone, serviceId: x.id, serviceName: x.name, duration: dur, price: Number(x.price) || 0, start, end: start + dur * 6e4, status: "confirmed", source: "manual", seen: true, createdAt: Date.now(), note: f.note.value.slice(0, 200) };
    }
    const clash = st.appts.find((x) => live(x) && a.start < x.end && a.end > x.start);
    if (clash && !f.dataset.ok) { f.dataset.ok = 1; toast(`חופף ל${clash.status === "block" ? "זמן חסום" : clash.clientName}. לחיצה נוספת תשמור בכל זאת`); return; }
    const wantWa = kind === "appt" && f.wa.checked && a.phone;
    const w = wantWa ? window.open(waLink(a.phone, fillTemplate(tpl("confirm"), { id, ...a }, st.biz)), "_blank", "noopener") : null;
    try {
      const bt = writeBatch(db);
      bt.set(apptRef(id), a); bt.set(busyRef(id), { start: a.start, end: a.end });
      await bt.commit();
      st.selDate = dayStart(new Date(a.start)); ensureRange();
      s.close(); toast(kind === "block" ? "הזמן נחסם" : "התור נשמר");
      if (st.view === "cal") drawCal(); else go("cal");
    } catch (err) { console.error(err); toast("השמירה לא הצליחה"); w?.close?.(); }
  };
}

// =================== לקוחות ===================
function clientIndex(appts) {
  const m = new Map();
  for (const a of appts) {
    if (a.status === "block" || !a.clientName) continue;
    const k = normPhone(a.phone) || "n:" + a.clientName;
    const c = m.get(k) || { key: k, name: a.clientName, phone: a.phone, visits: 0, noshow: 0, cancelled: 0, paid: 0, last: 0, next: 0, list: [] };
    c.list.push(a);
    if (a.createdAt >= (c._t || 0)) { c.name = a.clientName; c._t = a.createdAt; if (a.phone) c.phone = a.phone; }
    if (a.status === "done") { c.visits++; c.last = Math.max(c.last, a.start); }
    if (a.status === "noshow") c.noshow++;
    if (a.status === "cancelled") c.cancelled++;
    if (a.paid != null) c.paid += Number(a.paid) || 0;
    if (["confirmed", "pending"].includes(a.status) && a.start > Date.now() && (!c.next || a.start < c.next)) c.next = a.start;
    m.set(k, c);
  }
  return [...m.values()].sort((a, b) => (b.next || b.last || 0) - (a.next || a.last || 0));
}
async function loadAll() {
  if (st.all) return st.all;
  const s = await getDocs(query(collection(db, "businesses", st.biz.id, "appointments"), orderBy("start", "desc"), limit(4000)));
  st.all = s.docs.map((d) => ({ id: d.id, ...d.data() }));
  setTimeout(() => { st.all = null; }, 60000);
  return st.all;
}
async function renderClients(v) {
  v.innerHTML = `<h1>לקוחות</h1><input class="in" id="cq" placeholder="חיפוש לפי שם או טלפון" style="margin-bottom:12px"><div id="cl" class="list"><p class="muted">טוען…</p></div>`;
  let list;
  try { list = clientIndex(await loadAll()); } catch (e) { console.error(e); $("#cl").innerHTML = `<p class="muted">לא הצלחנו לטעון.</p>`; return; }
  const draw = () => {
    const q = $("#cq").value.trim();
    const f = list.filter((c) => !q || c.name.includes(q) || (c.phone || "").includes(q.replace(/\D/g, "") || "~"));
    $("#cl").innerHTML = f.length ? f.map((c, i) => `<button class="item" data-i="${list.indexOf(c)}"><span class="av">${esc(c.name.slice(0, 1))}</span><span class="grow"><b>${esc(c.name)}</b><small>${c.visits} ביקורים${c.paid ? " · " + money(c.paid) : ""}${c.next ? " · תור הבא " + fmtDate(c.next) : c.last ? " · אחרון " + fmtDate(c.last) : ""}${c.noshow ? ` · ${c.noshow} לא הגיע` : ""}</small></span></button>`).join("")
      : `<p class="muted">${list.length ? "לא נמצא." : "עוד אין לקוחות. הם יופיעו כאן אחרי התור הראשון."}</p>`;
    $$("#cl [data-i]").forEach((b) => b.onclick = () => clientSheet(list[+b.dataset.i]));
  };
  $("#cq").oninput = draw; draw();
}
async function clientSheet(c) {
  let notes = "";
  const ref = doc(db, "businesses", st.biz.id, "clients", c.key.replace(/\//g, "_"));
  try { const s = await getDoc(ref); notes = s.exists() ? s.data().notes || "" : ""; } catch {}
  const sorted = c.list.slice().sort((a, b) => b.start - a.start);
  const s = sheet(`<div class="spread"><h2 style="margin:0">${esc(c.name)}</h2><span class="muted ltr">${esc(c.phone || "")}</span></div>
    <div class="row wrap" style="margin:12px 0">
      ${c.phone ? `<a class="btn wa sm" href="${waLink(c.phone, "")}" target="_blank" rel="noopener">${waSvg(16)} וואטסאפ</a><a class="btn ghost sm" href="${telLink(c.phone)}">${ic("phone", 16)} חיוג</a>` : ""}
      <button class="btn sm" id="newFor">${ic("plus", 16)} תור חדש</button>
    </div>
    <div class="kpis" style="margin-bottom:12px"><div class="kpi"><small>ביקורים</small><b>${c.visits}</b></div><div class="kpi"><small>שולם סה״כ</small><b>${money(c.paid)}</b></div><div class="kpi"><small>לא הגיע</small><b>${c.noshow}</b></div><div class="kpi"><small>ביטולים</small><b>${c.cancelled}</b></div></div>
    <label class="f"><span>הערות על הלקוח (רק לך)</span><textarea class="in" id="cNotes" placeholder="למשל: מעדיף מספר 2 בצדדים, רגישה לחומר מסוים">${esc(notes)}</textarea></label>
    <button class="btn sm ghost" id="cSave" style="margin-top:8px">שמירת הערות</button>
    <h3 style="margin-top:18px">היסטוריה</h3>
    <div class="list">${sorted.map((a) => `<button class="item" data-id="${a.id}"><span class="dot" style="background:${STATUS[a.status].color}"></span><span class="grow"><b>${esc(a.serviceName)}</b><small>${fmtDateFull(a.start)} ${fmtTime(a.start)} · ${STATUS[a.status].name}${a.paid != null ? " · " + money(a.paid) : ""}</small></span></button>`).join("")}</div>`);
  $("#cSave", s.el).onclick = async () => { await setDoc(ref, { name: c.name, phone: c.phone || "", notes: $("#cNotes", s.el).value.slice(0, 2000) }, { merge: true }); toast("נשמר"); };
  $("#newFor", s.el).onclick = () => { s.close(); addSheet({ date: dayStart(new Date()), client: c }); };
  $$("[data-id]", s.el).forEach((b) => b.onclick = () => { s.close(); apptSheet(c.list.find((a) => a.id === b.dataset.id)); });
}

// =================== דוחות ===================
const REP = { preset: "month", from: null, to: null };
function presetRange(p) {
  const n = new Date(), t0 = dayStart(n);
  if (p === "week") { const s = addDays(t0, -t0.getDay()); return [s, addDays(s, 7)]; }
  if (p === "lastmonth") return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 1)];
  if (p === "year") return [new Date(n.getFullYear(), 0, 1), new Date(n.getFullYear() + 1, 0, 1)];
  if (p === "custom" && REP.from) return [REP.from, REP.to];
  return [new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 1)];
}
async function renderReports(v) {
  const [from, to] = presetRange(REP.preset);
  v.innerHTML = `<h1>דוחות</h1>
    <div class="pills" style="margin-bottom:10px">${[["week", "השבוע"], ["month", "החודש"], ["lastmonth", "חודש קודם"], ["year", "השנה"], ["custom", "טווח אחר"]].map(([k, n]) => `<button class="pill" data-p="${k}" aria-pressed="${REP.preset === k}">${n}</button>`).join("")}</div>
    <div class="row wrap ${REP.preset === "custom" ? "" : "hidden"}" id="customR" style="margin-bottom:12px"><input class="in" type="date" id="rf" value="${isoDate(from)}" style="width:auto"> עד <input class="in" type="date" id="rt" value="${isoDate(addDays(to, -1))}" style="width:auto"> <button class="btn sm" id="rgo">הצגה</button></div>
    <div id="rep"><p class="muted">טוען…</p></div>`;
  $$("[data-p]", v).forEach((b) => b.onclick = () => { REP.preset = b.dataset.p; renderReports(v); });
  $("#rgo") && ($("#rgo").onclick = () => { REP.from = dayStart(new Date($("#rf").value + "T00:00")); REP.to = addDays(dayStart(new Date($("#rt").value + "T00:00")), 1); renderReports(v); });
  let list;
  try {
    const s = await getDocs(query(collection(db, "businesses", st.biz.id, "appointments"), where("start", ">=", from.getTime()), where("start", "<", to.getTime())));
    list = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => a.status !== "block").sort((a, b) => a.start - b.start);
  } catch (e) { console.error(e); $("#rep").innerHTML = `<p class="muted">לא הצלחנו לטעון.</p>`; return; }
  const done = list.filter((a) => a.status === "done");
  const paidL = list.filter((a) => a.paid != null);
  const income = paidL.reduce((s, a) => s + (Number(a.paid) || 0), 0);
  const lost = list.filter((a) => a.status === "noshow" || a.status === "cancelled").length;
  const unpaid = done.filter((a) => a.paid == null).length;
  const upcoming = list.filter((a) => ["confirmed", "pending"].includes(a.status) && a.start > Date.now());
  const group = (arr, key, val) => { const m = {}; arr.forEach((a) => { const k = key(a); m[k] = (m[k] || 0) + val(a); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const bars = (rows, fmt) => { const mx = Math.max(1, ...rows.map((r) => r[1])); return rows.length ? `<div class="bars">${rows.map(([k, n]) => `<div class="bar"><span>${esc(k)}</span><span class="track"><span class="fill" style="width:${(n / mx) * 100}%;display:block"></span></span><span class="v">${fmt(n)}</span></div>`).join("")}</div>` : `<p class="muted small">אין נתונים בטווח הזה.</p>`; };
  const clients = new Set(list.map((a) => normPhone(a.phone) || a.clientName)).size;
  $("#rep").innerHTML = `
    <p class="muted small">${fmtDateFull(from)} – ${fmtDateFull(addDays(to, -1))}</p>
    <div class="kpis">
      <div class="kpi"><small>הכנסות שנרשמו</small><b>${money(income)}</b></div>
      <div class="kpi"><small>תורים שבוצעו</small><b>${done.length}</b></div>
      <div class="kpi"><small>לקוחות</small><b>${clients}</b></div>
      <div class="kpi"><small>ביטולים ולא הגיעו</small><b>${list.length ? Math.round(lost / list.length * 100) : 0}%</b></div>
    </div>
    ${unpaid ? `<p class="small" style="margin-top:10px">ל-${unpaid} תורים שבוצעו לא נרשם תשלום. <span class="muted">אפשר לרשום מתוך התור ביומן.</span></p>` : ""}
    ${upcoming.length ? `<p class="small muted">עוד ${upcoming.length} תורים עתידיים בטווח, צפי ${money(upcoming.reduce((s, a) => s + (a.price || 0), 0))}.</p>` : ""}
    <div class="section-title"><h3>הכנסות לפי שירות</h3></div>${bars(group(paidL, (a) => a.serviceName || "אחר", (a) => Number(a.paid) || 0), money)}
    <div class="section-title"><h3>לפי אמצעי תשלום</h3></div>${bars(group(paidL, (a) => a.payMethod || "לא צוין", (a) => Number(a.paid) || 0), money)}
    <div class="section-title"><h3>תורים לפי יום בשבוע</h3></div>${bars(group(list.filter(live), (a) => DAYS[new Date(a.start).getDay()], () => 1), (n) => n)}
    <div class="section-title"><h3>כל התורים (${list.length})</h3><button class="btn sm ghost" id="csv">ייצוא לאקסל</button></div>
    <div class="tablewrap card flat" style="padding:0"><table class="t"><thead><tr><th>תאריך</th><th>שעה</th><th>לקוח</th><th>שירות</th><th>סטטוס</th><th>שולם</th></tr></thead><tbody>
      ${list.map((a) => `<tr data-id="${a.id}" style="cursor:pointer"><td>${fmtDate(a.start)}</td><td>${fmtTime(a.start)}</td><td>${esc(a.clientName)}</td><td>${esc(a.serviceName)}</td><td><span class="dot" style="background:${STATUS[a.status].color}"></span> ${STATUS[a.status].name}</td><td>${a.paid != null ? money(a.paid) : "—"}</td></tr>`).join("")}
    </tbody></table></div>`;
  $$("#rep tr[data-id]").forEach((r) => r.onclick = () => apptSheet(list.find((a) => a.id === r.dataset.id)));
  $("#csv").onclick = () => {
    const rows = [["תאריך", "שעה", "לקוח", "טלפון", "שירות", "סטטוס", "מחיר", "שולם", "אמצעי תשלום", "הערה"]];
    list.forEach((a) => rows.push([fmtDateFull(a.start), fmtTime(a.start), a.clientName, a.phone, a.serviceName, STATUS[a.status].name, a.price || "", a.paid ?? "", a.payMethod || "", a.note || ""]));
    const csv = "﻿" + rows.map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const el = document.createElement("a"); el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el.download = `tor-report-${isoDate(from)}.csv`; el.click();
  };
}

// =================== הגדרות ===================
function hoursEditor(hours) {
  return DAYS.map((d, i) => {
    const h = hours?.[i] || { open: false, ranges: [] };
    const rs = h.ranges?.length ? h.ranges : [[540, 1080]];
    return `<div class="hours-row" data-day="${i}">
      <b>${d}</b>
      <label class="switch"><input type="checkbox" data-open ${h.open ? "checked" : ""} aria-label="פתוח ביום ${d}"><i></i></label>
      <div class="times ${h.open ? "" : "hidden"}">${rs.map((r, j) => `<span class="row" data-r><input class="in" type="time" step="900" value="${hm(r[0])}"> – <input class="in" type="time" step="900" value="${hm(r[1])}">${j ? `<button class="icon-btn" data-delr aria-label="הסרת טווח">${ic("x", 16)}</button>` : ""}</span>`).join("")}<button class="btn sm quiet" data-addr>+ הפסקה</button></div>
    </div>`;
  }).join("");
}
function bindHours(el) {
  el.addEventListener("change", (e) => { if (e.target.matches("[data-open]")) e.target.closest(".hours-row").querySelector(".times").classList.toggle("hidden", !e.target.checked); });
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-addr]")) { e.preventDefault(); const t = e.target.closest(".times"); const last = [...t.querySelectorAll("[data-r]")].pop(); const end = last.querySelectorAll("input")[1].value; t.querySelector("[data-addr]").insertAdjacentHTML("beforebegin", `<span class="row" data-r><input class="in" type="time" step="900" value="${end}"> – <input class="in" type="time" step="900" value="${hm(Math.min(parseHM(end) + 120, 1439))}"><button class="icon-btn" data-delr aria-label="הסרת טווח">${ic("x", 16)}</button></span>`); }
    if (e.target.closest("[data-delr]")) { e.preventDefault(); e.target.closest("[data-r]").remove(); }
  });
}
function readHours(el) {
  const out = {};
  $$(".hours-row", el).forEach((r) => {
    const i = r.dataset.day;
    const ranges = $$("[data-r]", r).map((x) => { const [a, b] = $$("input", x); return [parseHM(a.value), parseHM(b.value)]; }).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
    out[i] = { open: $("[data-open]", r).checked && ranges.length > 0, ranges };
  });
  return out;
}
function servicesEditor(svcs) {
  return `<div class="svc-row small muted"><span>שירות</span><span>דקות</span><span>מחיר ₪</span><span></span></div>` +
    svcs.map((s) => svcRow(s)).join("") + `<button class="btn sm quiet" data-addsvc style="margin-top:8px">+ שירות</button>`;
}
const svcRow = (s = {}) => `<div class="svc-row" data-svc="${esc(s.id || rid(8))}" style="margin-top:6px"><input class="in" value="${esc(s.name || "")}" placeholder="שם השירות" aria-label="שם השירות"><input class="in" type="number" min="5" step="5" value="${s.duration || 30}" aria-label="משך בדקות"><input class="in" type="number" min="0" value="${s.price ?? ""}" aria-label="מחיר"><button class="icon-btn" data-delsvc aria-label="מחיקת שירות">${ic("trash", 18)}</button></div>`;
function bindServices(el) {
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-addsvc]")) { e.preventDefault(); e.target.closest("[data-addsvc]").insertAdjacentHTML("beforebegin", svcRow()); }
    if (e.target.closest("[data-delsvc]")) { e.preventDefault(); e.target.closest(".svc-row").remove(); }
  });
}
const readServices = (el) => $$(".svc-row[data-svc]", el).map((r) => { const [n, d, p] = $$("input", r); return { id: r.dataset.svc, name: n.value.trim().slice(0, 60), duration: Math.max(5, parseInt(d.value) || 30), price: Math.max(0, parseFloat(p.value) || 0) }; }).filter((s) => s.name);

function themeGrid(sel) {
  return `<div class="theme-grid">${Object.entries(THEMES).map(([k, t]) => `<button class="tcard" data-theme="${k}" aria-pressed="${sel === k}">
    <span class="sw" style="background:${t.hero};color:${t.heroInk}"><b style="font-family:'${t.display}'">${esc(t.name)}</b><span class="fakebtn" style="background:${t.accent};color:${t.on}">קביעת תור</span></span>
    <span class="nm" style="background:${t.bg};color:${t.ink}">${esc(t.name)}</span></button>`).join("")}</div>`;
}
function loadAllThemeFonts() {
  if (document.getElementById("all-fonts")) return;
  const l = document.createElement("link"); l.id = "all-fonts"; l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?" + [...new Set(Object.values(THEMES).map((t) => t.display))].map((f) => "family=" + f.replace(/ /g, "+")).join("&") + "&display=swap";
  document.head.appendChild(l);
}

function renderSettings(v) {
  const b = st.biz, edit = canEditSettings();
  loadAllThemeFonts();
  const T = b.templates || {};
  v.innerHTML = `<h1>הגדרות</h1><div class="stack">
    <section class="card"><h2>קישור לקביעת תור</h2><p class="ltr muted" style="word-break:break-all">${esc(bookUrl())}</p><div class="row wrap"><button class="btn sm" id="sShare">${ic("share", 16)} שיתוף ו-QR</button><a class="btn sm ghost" target="_blank" rel="noopener" href="${bookUrl()}${b.status !== "active" ? "?preview" : ""}">צפייה בדף</a></div></section>
    ${edit ? `
    <section class="card"><h2>פרטי העסק</h2><form id="fBiz" class="stack">
      <label class="f"><span>שם העסק</span><input class="in" name="name" value="${esc(b.name)}" required maxlength="50"></label>
      <label class="f"><span>שורת תיאור בדף ההזמנה</span><input class="in" name="about" value="${esc(b.about || "")}" maxlength="90" placeholder="למשל: תספורות גברים ועיצוב זקן ברמת גן"></label>
      <div class="grid2"><label class="f"><span>טלפון העסק (וואטסאפ)</span><input class="in ltr" name="phone" type="tel" value="${esc(b.phone || "")}"></label>
      <label class="f"><span>מקצוע</span><select class="in" name="profession">${PROFESSIONS.map((p) => `<option value="${p.id}" ${b.profession === p.id ? "selected" : ""}>${p.name}</option>`).join("")}</select></label></div>
      <label class="f"><span>כתובת</span><input class="in" name="address" value="${esc(b.address || "")}" maxlength="120"></label>
      <label class="f"><span>כתובת הדף (אותיות באנגלית, ספרות ומקף)</span><input class="in ltr" name="slug" value="${esc(b.slug)}" pattern="[a-z0-9-]{3,30}"></label>
      <button class="btn">שמירה</button></form></section>
    <section class="card"><h2>עיצוב</h2><p class="muted" style="margin-top:0">העיצוב חל על דף ההזמנה של הלקוחות ועל האפליקציה שלך.</p><div id="thG">${themeGrid(b.theme)}</div></section>
    <section class="card"><h2>שעות פעילות</h2><form id="fHours">${hoursEditor(b.hours)}<button class="btn" style="margin-top:12px">שמירת שעות</button></form></section>
    <section class="card"><h2>שירותים ומחירים</h2><form id="fSvc">${servicesEditor(b.services || [])}<div><button class="btn" style="margin-top:12px">שמירת שירותים</button></div></form></section>
    <section class="card"><h2>כללי הזמנה</h2><form id="fRules" class="stack">
      <label class="row spread"><span><b>אישור אוטומטי</b><br><small class="muted">כבוי: כל תור מחכה לאישור שלך</small></span><span class="switch"><input type="checkbox" name="autoConfirm" ${b.autoConfirm ? "checked" : ""}><i></i></span></label>
      <div class="grid2">
        <label class="f"><span>הזמנה לפחות (שעות מראש)</span><input class="in" type="number" min="0" step="0.5" name="minNotice" value="${(b.minNotice ?? 60) / 60}"></label>
        <label class="f"><span>כמה ימים קדימה פתוח</span><input class="in" type="number" min="1" max="120" name="daysAhead" value="${b.daysAhead || 30}"></label>
        <label class="f"><span>מרווח בין שעות (דקות)</span><select class="in" name="slotStep">${[10, 15, 20, 30, 60].map((n) => `<option ${(b.slotStep || 15) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="f"><span>ביטול עצמי עד (שעות לפני)</span><input class="in" type="number" min="0" name="cancelNotice" value="${b.cancelNotice ?? 3}"></label>
      </div><button class="btn">שמירה</button></form></section>
    <section class="card"><h2>הודעות וואטסאפ</h2><p class="muted small" style="margin-top:0">אפשר להשתמש ב: {שם} {עסק} {שירות} {יום} {תאריך} {שעה} {כתובת} {קישור} (לצפייה וביטול) {הזמנה} (קביעת תור)</p>
      <form id="fTpl" class="stack">${[["confirm", "אישור תור"], ["reminder", "תזכורת"], ["cancel", "ביטול"], ["thanks", "תודה אחרי ביקור"]].map(([k, n]) => `<label class="f"><span>${n}</span><textarea class="in" name="${k}" rows="4">${esc(T[k] || DEFAULT_TEMPLATES[k])}</textarea></label>`).join("")}
      <div class="row wrap"><button class="btn">שמירת הודעות</button><button class="btn ghost" type="button" id="tplReset">חזרה לברירת המחדל</button></div></form></section>
    <section class="card"><h2>מנהלים וצוות</h2><p class="muted" style="margin-top:0">מי שתוסיף כאן ייכנס עם חשבון Google שלו ויראה את היומן, הלקוחות והדוחות של העסק, כדי לעקוב ולעזור.</p>
      <div id="mem" class="list"><p class="muted small">טוען…</p></div>
      <form id="fMem" class="row" style="margin-top:10px"><input class="in ltr grow" type="email" name="email" placeholder="email@gmail.com" required><button class="btn">הוספה</button></form></section>` : `<section class="card"><p class="muted">רק בעל העסק יכול לשנות הגדרות.</p></section>`}
    <section class="card"><h2>התראות</h2><p class="muted" style="margin-top:0">כשהאפליקציה פתוחה (גם ברקע), תקבל התראה וצליל על כל תור חדש או ביטול.</p><button class="btn ghost" id="notifBtn">${"Notification" in window && Notification.permission === "granted" ? "ההתראות פעילות ✓" : "הפעלת התראות"}</button>
      <div id="installBox" class="hidden" style="margin-top:12px"><button class="btn" id="installBtn">התקנת האפליקציה בטלפון</button></div></section>
    <section class="card"><h2>חשבון</h2><p class="muted" style="margin-top:0">${esc(st.user.email)}</p>
      ${st.bizList.length > 1 || st.isAdmin ? `<label class="f"><span>מעבר לעסק אחר</span><select class="in" id="bizSw">${st.bizList.map((x) => `<option value="${x.id}" ${x.id === b.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}${!st.bizList.some((x) => x.id === b.id) ? `<option selected>${esc(b.name)} (צפיית מנהל)</option>` : ""}</select></label>` : ""}
      <div class="row wrap" style="margin-top:10px">${st.isAdmin || st.bizList.length > 1 ? `<button class="btn quiet" id="leaveB">יציאה מהעסק</button>` : ""}<button class="btn ghost" id="logoutB">${ic("out", 18)} התנתקות מגוגל</button>${st.isAdmin || !st.bizList.some((x) => x._role === "owner") ? `<button class="btn quiet" id="newBiz">פתיחת עסק חדש</button>` : ""}</div></section>
  </div>`;
  $("#sShare").onclick = shareSheet;
  $("#logoutB").onclick = () => { localStorage.removeItem("zman-biz"); logout(); };
  $("#leaveB") && ($("#leaveB").onclick = () => exitBiz());
  $("#newBiz") && ($("#newBiz").onclick = () => renderWizard());
  $("#bizSw") && ($("#bizSw").onchange = (e) => openBiz(e.target.value));
  $("#notifBtn").onclick = async () => { if (!("Notification" in window)) return toast("הדפדפן הזה לא תומך בהתראות"); const p = await Notification.requestPermission(); toast(p === "granted" ? "ההתראות הופעלו" : "ההתראות לא אושרו בדפדפן"); renderSettings(v); };
  if (window.__installEvt) { $("#installBox").classList.remove("hidden"); $("#installBtn").onclick = () => { window.__installEvt.prompt(); window.__installEvt = null; }; }
  if (!edit) return;
  const save = async (data, msg = "נשמר") => {
    try { await updateDoc(doc(db, "businesses", b.id), data); Object.assign(st.biz, data); toast(msg); return true; }
    catch (e) { console.error(e); toast("השמירה לא הצליחה"); return false; }
  };
  $("#fBiz").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const slug = f.slug.value.trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(slug)) return toast("כתובת הדף: 3-30 אותיות באנגלית, ספרות או מקף");
    if (f.phone.value && !validPhone(f.phone.value)) return toast("הטלפון לא נראה תקין");
    const data = { name: f.name.value.trim().slice(0, 50), about: f.about.value.trim(), phone: f.phone.value.replace(/[\s-]/g, ""), address: f.address.value.trim(), profession: f.profession.value };
    if (slug !== b.slug) {
      const ex = await getDoc(doc(db, "slugs", slug));
      if (ex.exists()) return toast("הכתובת הזו תפוסה. נסו אחרת.");
      const old = b.slug;
      try {
        const bt = writeBatch(db);
        bt.set(doc(db, "slugs", slug), { bizId: b.id, ownerUid: b.ownerUid });
        bt.update(doc(db, "businesses", b.id), { ...data, slug });
        await bt.commit();
        await deleteDoc(doc(db, "slugs", old)).catch(() => {});
        Object.assign(st.biz, data, { slug }); toast("נשמר. הקישור החדש פעיל");
      } catch (err) { console.error(err); toast("השמירה לא הצליחה"); }
    } else await save(data);
    renderShell();
  };
  $("#thG").onclick = async (e) => {
    const t = e.target.closest("[data-theme]"); if (!t) return;
    $$("#thG [data-theme]").forEach((x) => x.setAttribute("aria-pressed", x === t));
    applyTheme(t.dataset.theme);
    await save({ theme: t.dataset.theme }, `העיצוב "${theme(t.dataset.theme).name}" נשמר`);
  };
  bindHours($("#fHours"));
  $("#fHours").onsubmit = async (e) => { e.preventDefault(); const h = readHours(e.target); if (await save({ hours: hoursToStore(h) }, "השעות נשמרו")) st.biz.hours = h; };
  bindServices($("#fSvc"));
  $("#fSvc").onsubmit = (e) => { e.preventDefault(); const s = readServices(e.target); if (!s.length) return toast("צריך לפחות שירות אחד"); save({ services: s }, "השירותים נשמרו"); };
  $("#fRules").onsubmit = (e) => { e.preventDefault(); const f = e.target; save({ autoConfirm: f.autoConfirm.checked, minNotice: Math.round(parseFloat(f.minNotice.value || 0) * 60), daysAhead: Math.min(120, Math.max(1, parseInt(f.daysAhead.value) || 30)), slotStep: parseInt(f.slotStep.value) || 15, cancelNotice: Math.max(0, parseFloat(f.cancelNotice.value) || 0) }); };
  $("#fTpl").onsubmit = (e) => { e.preventDefault(); const f = e.target; save({ templates: { confirm: f.confirm.value, reminder: f.reminder.value, cancel: f.cancel.value, thanks: f.thanks.value } }, "ההודעות נשמרו"); };
  $("#tplReset").onclick = () => { const f = $("#fTpl"); for (const k in DEFAULT_TEMPLATES) f[k].value = DEFAULT_TEMPLATES[k]; };
  loadMembers();
  $("#fMem").onsubmit = async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast("כתובת המייל לא תקינה");
    try { await setDoc(doc(db, "members", `${b.id}_${email}`), { bizId: b.id, email, role: "manager", bizName: b.name, addedAt: Date.now() }); e.target.reset(); toast("נוסף. שלחו לו את הכתובת " + ORIGIN); loadMembers(); }
    catch (err) { console.error(err); toast("ההוספה לא הצליחה"); }
  };
}
async function loadMembers() {
  const el = $("#mem"); if (!el) return;
  try {
    const s = await getDocs(query(collection(db, "members"), where("bizId", "==", st.biz.id)));
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    el.innerHTML = list.map((m) => `<div class="item" style="cursor:default"><span class="av">${esc(m.email.slice(0, 1).toUpperCase())}</span><span class="grow"><b class="ltr" style="text-align:right">${esc(m.email)}</b><small>${m.role === "owner" ? "בעל העסק" : "מנהל/ת"}</small></span>${m.role !== "owner" ? `<button class="icon-btn" data-rm="${esc(m.id)}" aria-label="הסרה">${ic("trash", 18)}</button>` : ""}</div>`).join("") || `<p class="muted small">אין עדיין.</p>`;
    $$("[data-rm]", el).forEach((b) => b.onclick = async () => { await deleteDoc(doc(db, "members", b.dataset.rm)); toast("הוסר"); loadMembers(); });
  } catch (e) { console.error(e); el.innerHTML = `<p class="muted small">לא הצלחנו לטעון.</p>`; }
}

// =================== אשף פתיחת עסק ===================
const HEB = { "א": "a", "ב": "b", "ג": "g", "ד": "d", "ה": "h", "ו": "v", "ז": "z", "ח": "h", "ט": "t", "י": "y", "כ": "k", "ך": "h", "ל": "l", "מ": "m", "ם": "m", "נ": "n", "ן": "n", "ס": "s", "ע": "a", "פ": "p", "ף": "f", "צ": "tz", "ץ": "tz", "ק": "k", "ר": "r", "ש": "sh", "ת": "t" };
const toSlug = (s) => String(s).toLowerCase().split("").map((c) => HEB[c] ?? c).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 26) || "biz";

function renderWizard() {
  cleanup();
  applyTheme("minimal");
  const W = { step: 0, prof: null, theme: null, name: "", about: "", phone: "", address: "", slug: "", hours: JSON.parse(JSON.stringify(DEFAULT_HOURS)), services: null };
  const steps = ["מקצוע", "עיצוב", "פרטים", "שעות", "שירותים"];
  root.innerHTML = `<div class="shell"><header class="topbar"><div class="brand"><span class="mark">${icon("star", 22)}</span><span><b>ניהול הזמן</b><small>פתיחת עסק חדש</small></span></div><button class="icon-btn" id="wOut" aria-label="יציאה">${ic("out")}</button></header><main class="view"><div class="wizard" id="wz"></div></main></div>`;
  $("#wOut").onclick = () => (st.bizList.length || st.isAdmin ? route() : logout());
  const el = $("#wz");
  const draw = () => {
    let h = `<div class="steps">${steps.map((_, i) => `<i class="${i <= W.step ? "on" : ""}"></i>`).join("")}</div>`;
    if (W.step === 0) {
      h += `<h1>במה את/ה עוסק/ת?</h1><p class="muted">לפי המקצוע נציע עיצוב ושירותים מוכנים. הכול ניתן לשינוי אחר כך.</p>
        <div class="prof-grid">${PROFESSIONS.map((p) => `<button class="prof" data-prof="${p.id}" aria-pressed="${W.prof === p.id}">${icon(p.icon, 34)}<span>${p.name}</span></button>`).join("")}</div>`;
    } else if (W.step === 1) {
      loadAllThemeFonts();
      h += `<h1>איך העסק ייראה?</h1><p class="muted">זה העיצוב שהלקוחות יראו בדף קביעת התור.</p>${themeGrid(W.theme)}`;
    } else if (W.step === 2) {
      h += `<h1>פרטי העסק</h1><form id="wf" class="stack card" novalidate>
        <label class="f"><span>שם העסק</span><input class="in" name="name" value="${esc(W.name)}" maxlength="50" placeholder="למשל: הברבר של יוסי"></label>
        <label class="f"><span>טלפון לוואטסאפ של העסק</span><input class="in ltr" name="phone" type="tel" value="${esc(W.phone)}" placeholder="050-0000000"></label>
        <label class="f"><span>כתובת (לא חובה)</span><input class="in" name="address" value="${esc(W.address)}"></label>
        <label class="f"><span>שורת תיאור (לא חובה)</span><input class="in" name="about" value="${esc(W.about)}" maxlength="90"></label>
        <label class="f"><span>כתובת הדף שלך</span><div class="row ltr" style="direction:ltr"><span class="muted small">${esc(location.host)}/b/</span><input class="in grow" name="slug" value="${esc(W.slug)}" placeholder="yossi-barber"></div></label>
      </form>`;
    } else if (W.step === 3) {
      h += `<h1>מתי עובדים?</h1><p class="muted">רק בשעות האלה הלקוחות יוכלו לקבוע.</p><form id="wh" class="card">${hoursEditor(W.hours)}</form>`;
    } else {
      if (!W.services) W.services = profession(W.prof).services.map(([name, duration, price]) => ({ id: rid(8), name, duration, price }));
      h += `<h1>שירותים ומחירים</h1><p class="muted">הכנו רשימה לפי המקצוע. אפשר לערוך, למחוק ולהוסיף.</p><form id="ws" class="card">${servicesEditor(W.services)}</form>`;
    }
    h += `<div class="row" style="margin-top:20px"><button class="btn" id="wNext">${W.step === 4 ? "פתיחת העסק" : "המשך"}</button>${W.step ? `<button class="btn ghost" id="wBack">חזרה</button>` : ""}</div>`;
    el.innerHTML = h;
    $$("[data-prof]", el).forEach((b) => b.onclick = () => { W.prof = b.dataset.prof; W.theme = profession(W.prof).theme; W.services = null; applyTheme(W.theme); W.step = 1; draw(); });
    $$("[data-theme]", el).forEach((b) => b.onclick = () => { W.theme = b.dataset.theme; applyTheme(W.theme); $$("[data-theme]", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    if ($("#wh")) bindHours($("#wh"));
    if ($("#ws")) bindServices($("#ws"));
    const nm = $("#wf")?.name; if (nm) nm.oninput = () => { if (!W._slugTouched) $("#wf").slug.value = toSlug(nm.value); };
    if ($("#wf")) $("#wf").slug.oninput = () => (W._slugTouched = true);
    $("#wBack") && ($("#wBack").onclick = () => { collect(); W.step--; draw(); });
    $("#wNext").onclick = next;
    window.scrollTo({ top: 0 });
  };
  const collect = () => {
    const f = $("#wf"); if (f) Object.assign(W, { name: f.name.value.trim(), phone: f.phone.value.replace(/[\s-]/g, ""), address: f.address.value.trim(), about: f.about.value.trim(), slug: f.slug.value.trim().toLowerCase() });
    if ($("#wh")) W.hours = readHours($("#wh"));
    if ($("#ws")) W.services = readServices($("#ws"));
  };
  const next = async () => {
    collect();
    if (W.step === 0 && !W.prof) return toast("בחרו מקצוע");
    if (W.step === 1 && !W.theme) return toast("בחרו עיצוב");
    if (W.step === 2) {
      if (W.name.length < 2) return toast("מה שם העסק?");
      if (!validPhone(W.phone)) return toast("צריך טלפון תקין לוואטסאפ");
      if (!W.slug) W.slug = toSlug(W.name);
      if (!/^[a-z0-9-]{3,30}$/.test(W.slug)) return toast("כתובת הדף: 3-30 אותיות באנגלית, ספרות או מקף");
      try { if ((await getDoc(doc(db, "slugs", W.slug))).exists()) return toast("הכתובת הזו תפוסה. נסו אחרת."); } catch {}
    }
    if (W.step === 3 && !Object.values(W.hours).some((d) => d.open)) return toast("צריך לפחות יום עבודה אחד");
    if (W.step === 4) { if (!W.services.length) return toast("צריך לפחות שירות אחד"); return create(); }
    W.step++; draw();
  };
  const create = async () => {
    const btn = $("#wNext"); btn.disabled = true; btn.textContent = "פותח…";
    const id = rid(20), email = (st.user.email || "").toLowerCase();
    const biz = {
      name: W.name, about: W.about, phone: W.phone, address: W.address, slug: W.slug, profession: W.prof, theme: W.theme,
      hours: hoursToStore(W.hours), services: W.services, slotStep: 15, minNotice: 60, daysAhead: 30, cancelNotice: 3, autoConfirm: true,
      templates: {}, status: st.isAdmin ? "active" : "pending", ownerUid: st.user.uid, createdAt: Date.now(),
    };
    try {
      const bt = writeBatch(db);
      bt.set(doc(db, "businesses", id), biz);
      bt.set(doc(db, "slugs", W.slug), { bizId: id, ownerUid: st.user.uid });
      bt.set(doc(db, "members", `${id}_${email}`), { bizId: id, email, role: "owner", bizName: W.name, ownerName: st.user.displayName || "", addedAt: Date.now() });
      await bt.commit();
      await loadBizList();
      await openBiz(id);
      shareSheet();
    } catch (e) { console.error(e); toast("הפתיחה לא הצליחה. נסו שוב."); btn.disabled = false; btn.textContent = "פתיחת העסק"; }
  };
  draw();
}

// מחיקת עסק לצמיתות (מנהל מערכת בלבד): העסק, הכתובת, המנהלים, התורים והלקוחות שלו
function deleteBizSheet(b, onDone) {
  const s = sheet(`<h2>מחיקת "${esc(b.name)}"</h2>
    <p>העסק יימחק לצמיתות, כולל כל התורים, הלקוחות, התשלומים והמנהלים שלו. קישור ההזמנה <span class="ltr">/b/${esc(b.slug)}</span> יפסיק לעבוד. <b>אי אפשר לבטל את זה.</b></p>
    <label class="f"><span>כדי לאשר, הקלידו את שם העסק</span><input class="in" id="delName" autocomplete="off" placeholder="${esc(b.name)}"></label>
    <div class="row wrap" style="margin-top:14px"><button class="btn danger" id="delGo" disabled>${ic("trash", 18)} מחיקה לצמיתות</button><button class="btn ghost" data-close>ביטול</button></div>`);
  const inp = $("#delName", s.el), go = $("#delGo", s.el);
  inp.oninput = () => { go.disabled = inp.value.trim() !== b.name.trim(); };
  go.onclick = async () => {
    go.disabled = true; go.textContent = "מוחק…";
    try {
      const refs = [];
      for (const sub of ["appointments", "busy", "clients"]) (await getDocs(collection(db, "businesses", b.id, sub))).docs.forEach((d) => refs.push(d.ref));
      (await getDocs(query(collection(db, "members"), where("bizId", "==", b.id)))).docs.forEach((d) => refs.push(d.ref));
      if (b.slug) { const sl = await getDoc(doc(db, "slugs", b.slug)); if (sl.exists() && sl.data().bizId === b.id) refs.push(sl.ref); }
      for (let i = 0; i < refs.length; i += 400) { const bt = writeBatch(db); refs.slice(i, i + 400).forEach((r) => bt.delete(r)); await bt.commit(); }
      await deleteDoc(doc(db, "businesses", b.id));
      st.bizList = st.bizList.filter((x) => x.id !== b.id);
      if (st.biz?.id === b.id) { st.unsub?.(); st.unsubSeen?.(); st.biz = null; }
      if (localStorage.getItem("zman-biz") === b.id) localStorage.removeItem("zman-biz");
      s.close(); toast(`"${b.name}" נמחק`); onDone?.();
      if (!st.biz) renderShell();
    } catch (e) { console.error(e); toast("המחיקה לא הצליחה"); go.disabled = false; go.textContent = "מחיקה לצמיתות"; }
  };
}

// =================== מנהל מערכת ===================
async function renderAdmin(v) {
  v.innerHTML = `<h1>ניהול המערכת</h1><div id="adm"><p class="muted">טוען…</p></div>`;
  let biz, owners = {};
  try {
    biz = (await getDocs(query(collection(db, "businesses"), orderBy("createdAt", "desc"), limit(500)))).docs.map((d) => ({ id: d.id, ...d.data() }));
    (await getDocs(query(collection(db, "members"), where("role", "==", "owner")))).docs.forEach((d) => { owners[d.data().bizId] = d.data(); });
  } catch (e) { console.error(e); $("#adm").innerHTML = `<p class="muted">אין הרשאה או חיבור.</p>`; return; }
  const pend = biz.filter((b) => b.status === "pending");
  const draw = (filter = "all") => {
    const list = filter === "all" ? biz : biz.filter((b) => b.status === filter);
    $("#adm").innerHTML = `
      <div class="kpis"><div class="kpi"><small>עסקים</small><b>${biz.length}</b></div><div class="kpi"><small>פעילים</small><b>${biz.filter((b) => b.status === "active").length}</b></div><div class="kpi"><small>ממתינים לאישור</small><b>${pend.length}</b></div><div class="kpi"><small>מקצועות</small><b>${new Set(biz.map((b) => b.profession)).size}</b></div></div>
      <div class="pills" style="margin:16px 0 10px">${[["all", "הכול"], ["pending", "ממתינים"], ["active", "פעילים"], ["blocked", "מושהים"]].map(([k, n]) => `<button class="pill" data-f="${k}" aria-pressed="${filter === k}">${n}</button>`).join("")}</div>
      <div class="list">${list.map((b) => { const p = profession(b.profession), t = theme(b.theme), o = owners[b.id] || {}; return `<div class="item" style="cursor:default;flex-wrap:wrap">
        <span class="av" style="background:${t.hero};color:${t.heroInk}">${icon(p.icon, 20)}</span>
        <span class="grow"><b>${esc(b.name)}</b><small>${esc(p.name)} · ${esc(o.email || "")} · ${b.createdAt ? fmtDateFull(b.createdAt) : ""} · <span style="color:${b.status === "active" ? "#2E8B62" : b.status === "pending" ? "#C98A12" : "#C24848"}">${b.status === "active" ? "פעיל" : b.status === "pending" ? "ממתין" : "מושהה"}</span></small></span>
        <span class="row wrap" style="flex-basis:100%;padding-inline-start:52px">
          ${b.status !== "active" ? `<button class="btn sm" data-ok="${b.id}">אישור</button>` : `<button class="btn sm danger" data-block="${b.id}">השהיה</button>`}
          <button class="btn sm quiet" data-enter="${b.id}">כניסה</button>
          <button class="btn sm danger" data-del="${b.id}">${ic("trash", 16)} מחיקה</button>
          <a class="btn sm ghost" href="/b/${esc(b.slug)}?preview" target="_blank" rel="noopener">הדף</a>
        </span></div>`; }).join("") || `<p class="muted">אין עסקים כאן.</p>`}</div>
      <div style="margin-top:20px">${st.bizList.length ? `<h3>העסקים שלי</h3><div class="row wrap" style="margin-bottom:12px">${st.bizList.map((x) => `<button class="btn sm quiet" data-mine="${x.id}">${esc(x.name)}</button>`).join("")}</div>` : ""}<button class="btn ghost" id="admNew">פתיחת עסק משלי</button> <button class="btn ghost" id="admOut">${ic("out", 18)} התנתקות מגוגל</button></div>`;
    $$("[data-f]").forEach((x) => x.onclick = () => draw(x.dataset.f));
    $$("[data-ok]").forEach((x) => x.onclick = async () => { await updateDoc(doc(db, "businesses", x.dataset.ok), { status: "active", approvedAt: Date.now() }); biz.find((b) => b.id === x.dataset.ok).status = "active"; toast("העסק אושר ופתוח להזמנות"); draw(filter); });
    $$("[data-block]").forEach((x) => x.onclick = async () => { if (x.dataset.sure !== "1") { x.dataset.sure = "1"; x.textContent = "בטוח?"; return; } await updateDoc(doc(db, "businesses", x.dataset.block), { status: "blocked" }); biz.find((b) => b.id === x.dataset.block).status = "blocked"; toast("העסק הושהה"); draw(filter); });
    $$("[data-enter]").forEach((x) => x.onclick = () => openBiz(x.dataset.enter));
    $$("[data-del]").forEach((x) => x.onclick = () => deleteBizSheet(biz.find((b) => b.id === x.dataset.del), () => { biz = biz.filter((b) => b.id !== x.dataset.del); draw(filter); }));
    $("#admNew") && ($("#admNew").onclick = () => renderWizard());
    $$("[data-mine]").forEach((x) => x.onclick = () => openBiz(x.dataset.mine));
    $("#admOut").onclick = () => logout();
  };
  draw(pend.length ? "pending" : "all");
}

addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installEvt = e; });
