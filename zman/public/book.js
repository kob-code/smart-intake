// דף ההזמנה ללקוח: /b/{slug}  ·  צפייה וביטול: /b/{slug}?a={מזהה התור}
import { db, doc, getDoc, getDocs, collection, query, where, writeBatch, updateDoc, deleteDoc } from "./fb.js";
import {
  applyTheme, hoursFromStore, profession, icon, freeSlots, dayStart, addDays, sameDay, hm, fmtDate, fmtTime, dayName, DAYS_SHORT,
  money, validPhone, waLink, rid, esc, icsFor, STATUS,
} from "./data.js";

const MONTHS = ["ינו׳", "פבר׳", "מרץ", "אפר׳", "מאי", "יוני", "יולי", "אוג׳", "ספט׳", "אוק׳", "נוב׳", "דצמ׳"];
const $ = (s) => document.querySelector(s);
const root = $("#root");
const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 2800); };

const params = new URLSearchParams(location.search);
const slug = (location.pathname.match(/\/b\/([^/?#]+)/)?.[1] || params.get("b") || "").toLowerCase();
const apptId = params.get("a");
const preview = params.has("preview");

let biz, bizId, busy = [];
const S = { svc: null, day: null, time: null };
const MINE_KEY = "zman-mine";
const ME_KEY = "zman-me";

function fail(msg) {
  root.innerHTML = `<div class="welcome"><div class="box"><svg class="hourglass" viewBox="0 0 120 120">${glass()}</svg><h2>${esc(msg)}</h2><p class="muted">בדקו את הקישור שקיבלתם מבעל העסק.</p></div></div>`;
}
const glass = () => `<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".5"><path d="M34 16h52M34 104h52M42 16C42 44 56 50 57 60C56 70 42 76 42 104M78 16C78 44 64 50 63 60C64 70 78 76 78 104"/></g>`;

async function init() {
  if (!slug) return fail("לא נמצא עסק בקישור הזה");
  try {
    const s = await getDoc(doc(db, "slugs", slug));
    if (!s.exists()) return fail("לא מצאנו את העסק");
    bizId = s.data().bizId;
    const b = await getDoc(doc(db, "businesses", bizId));
    if (!b.exists()) return fail("לא מצאנו את העסק");
    biz = { id: bizId, ...b.data() };
    biz.hours = hoursFromStore(biz.hours);
  } catch (e) { console.error(e); return fail("אין חיבור כרגע. נסו שוב בעוד רגע."); }
  applyTheme(biz.theme);
  document.title = `קביעת תור · ${biz.name}`;
  if (apptId) return showAppt();
  if (biz.status !== "active" && !preview) return fail("העסק עדיין לא פתוח להזמנות");
  render();
  loadBusy();
}

function hero(sub) {
  const p = profession(biz.profession);
  return `<header class="bk-hero"><div class="inner">
    <div class="prof-ic">${icon(p.icon, 28)}</div>
    <h1>${esc(biz.name)}</h1>
    <p>${esc(sub || biz.about || p.name)}</p>
    ${biz.address ? `<p class="small">📍 ${esc(biz.address)}</p>` : ""}
  </div><div class="deco">${icon(p.icon, 240)}</div></header>`;
}

async function loadBusy() {
  const from = dayStart(new Date()).getTime();
  const to = addDays(new Date(from), (biz.daysAhead || 30) + 1).getTime();
  try {
    const q = query(collection(db, "businesses", bizId, "busy"), where("start", ">=", from), where("start", "<", to));
    busy = (await getDocs(q)).docs.map((d) => d.data());
  } catch (e) { console.error(e); }
  render();
}

function myAppts() {
  try { return JSON.parse(localStorage.getItem(MINE_KEY) || "[]").filter((x) => x.slug === slug && x.start > Date.now()); } catch { return []; }
}

function render() {
  const svcs = (biz.services || []).filter((s) => !s.hidden);
  const mine = myAppts();
  const daysAhead = biz.daysAhead || 30;
  let h = hero();
  h += `<div class="bk-body">`;
  if (preview && biz.status !== "active") h += `<div class="bk-card" style="margin-bottom:14px"><b>תצוגה מקדימה.</b> <span class="muted">הדף ייפתח ללקוחות אחרי אישור המנהל.</span></div>`;
  if (mine.length) {
    h += `<div class="bk-card"><h3>התורים שלי</h3>${mine.map((m) => `<a class="svc" href="?a=${esc(m.id)}" style="text-decoration:none;color:inherit"><span><b>${esc(m.serviceName)}</b><small>${dayName(m.start)} ${fmtDate(m.start)} · ${fmtTime(m.start)}</small></span><span class="price">לצפייה</span></a>`).join("")}</div>`;
  }
  // שלב 1: שירות
  h += `<section class="bk-card"><div class="bk-step"><span class="n">1</span><h2>מה קובעים?</h2></div>`;
  h += svcs.length ? svcs.map((s) => `<button class="svc" data-svc="${esc(s.id)}" aria-pressed="${S.svc?.id === s.id}">
      <span><b>${esc(s.name)}</b><small>${s.duration} דקות</small></span>
      <span class="price">${s.price ? money(s.price) : ""}</span></button>`).join("") : `<p class="muted">עוד לא הוגדרו שירותים.</p>`;
  h += `</section>`;
  // שלב 2: יום ושעה
  if (S.svc) {
    const days = [];
    for (let i = 0; i < daysAhead; i++) {
      const d = addDays(dayStart(new Date()), i);
      const n = freeSlots({ date: d, hours: biz.hours, duration: S.svc.duration, busy, step: biz.slotStep || 15, minNoticeMin: biz.minNotice ?? 60 }).length;
      days.push({ d, n });
    }
    if (!S.day) { const first = days.find((x) => x.n); S.day = first ? first.d : null; }
    h += `<section class="bk-card"><div class="bk-step"><span class="n">2</span><h2>מתי נוח לך?</h2></div>`;
    h += `<div class="days">${days.map(({ d, n }) => `<button class="dchip${sameDay(d, new Date()) ? " today" : ""}" data-day="${d.getTime()}" ${n ? "" : "disabled"} aria-pressed="${S.day && sameDay(S.day, d)}"><small>${sameDay(d, new Date()) ? "היום" : DAYS_SHORT[d.getDay()]}</small><b>${d.getDate()}</b><small>${d.getDate() === 1 || sameDay(d, new Date()) ? MONTHS[d.getMonth()] : ""}&nbsp;</small></button>`).join("")}</div>`;
    if (S.day) {
      const slots = freeSlots({ date: S.day, hours: biz.hours, duration: S.svc.duration, busy, step: biz.slotStep || 15, minNoticeMin: biz.minNotice ?? 60 });
      h += `<p class="muted small" style="margin:12px 0 8px">${dayName(S.day.getTime())} ${fmtDate(S.day.getTime())} · ${slots.length} שעות פנויות</p>`;
      h += `<div class="times">${slots.map((m) => `<button class="time" data-time="${m}" aria-pressed="${S.time === m}">${hm(m)}</button>`).join("")}</div>`;
    } else h += `<p class="muted">אין תורים פנויים בימים הקרובים. כדאי לפנות לעסק ישירות.</p>`;
    h += `</section>`;
  }
  // שלב 3: פרטים
  if (S.svc && S.day && S.time != null) {
    let me = {}; try { me = JSON.parse(localStorage.getItem(ME_KEY) || "{}"); } catch {}
    const start = S.day.getTime() + S.time * 60000;
    h += `<section class="bk-card" id="details"><div class="bk-step"><span class="n">3</span><h2>הפרטים שלך</h2></div>
      <div class="summary"><b>${esc(S.svc.name)}</b><div>${dayName(start)} ${fmtDate(start)} בשעה ${fmtTime(start)} · ${S.svc.duration} דק׳${S.svc.price ? " · " + money(S.svc.price) : ""}</div></div>
      <form id="bkForm" class="stack" style="margin-top:14px" novalidate>
        <label class="f"><span>שם מלא</span><input class="in" name="name" autocomplete="name" required value="${esc(me.name || "")}"></label>
        <label class="f"><span>טלפון נייד</span><input class="in ltr" name="phone" type="tel" inputmode="tel" autocomplete="tel" required value="${esc(me.phone || "")}" placeholder="050-0000000"></label>
        <label class="f"><span>הערה לעסק (לא חובה)</span><input class="in" name="note" maxlength="200"></label>
        <button class="btn block" type="submit">קביעת התור</button>
      </form></section>`;
  }
  h += `<p class="foot">${biz.phone ? `<a href="${waLink(biz.phone, "היי, יש לי שאלה לגבי תור")}">שאלה? כתבו לנו בוואטסאפ</a> · ` : ""}נבנה עם ניהול הזמן</p></div>`;
  root.innerHTML = h;
}

root.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.svc) { S.svc = biz.services.find((s) => s.id === b.dataset.svc); S.day = null; S.time = null; render(); scrollToLast(".bk-card:nth-last-of-type(1)"); }
  else if (b.dataset.day) { S.day = new Date(+b.dataset.day); S.time = null; render(); }
  else if (b.dataset.time) { S.time = +b.dataset.time; render(); document.getElementById("details")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  else if (b.dataset.act === "cancel") cancelAppt();
  else if (b.dataset.act === "ics") downloadIcs();
  else if (b.dataset.act === "copy") { navigator.clipboard?.writeText(location.href); toast("הקישור הועתק"); }
});
function scrollToLast() { const cards = document.querySelectorAll(".bk-card"); cards[cards.length - 1]?.scrollIntoView({ behavior: "smooth", block: "start" }); }

root.addEventListener("submit", async (e) => {
  if (e.target.id !== "bkForm") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const name = String(f.get("name") || "").trim();
  const phone = String(f.get("phone") || "").replace(/[\s-]/g, "");
  if (name.length < 2) return toast("מה השם?");
  if (!validPhone(phone)) return toast("מספר הטלפון לא נראה תקין");
  if (preview && biz.status !== "active") return toast("זו תצוגה מקדימה. ההזמנה תיפתח אחרי האישור.");
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "קובע…";
  const start = S.day.getTime() + S.time * 60000, end = start + S.svc.duration * 60000;
  try {
    // בדיקה אחרונה שהשעה עדיין פנויה
    await loadBusyQuiet();
    if (busy.some((b) => start < b.end && end > b.start)) { toast("מישהו תפס את השעה הזו רגע לפניך. בחרו שעה אחרת."); S.time = null; render(); return; }
    const id = rid(24);
    const appt = {
      clientName: name.slice(0, 60), phone: phone.slice(0, 16), note: String(f.get("note") || "").slice(0, 200),
      serviceId: S.svc.id, serviceName: S.svc.name, duration: S.svc.duration, price: Number(S.svc.price) || 0,
      start, end, status: biz.autoConfirm ? "confirmed" : "pending", source: "online", seen: false, createdAt: Date.now(),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, "businesses", bizId, "appointments", id), appt);
    batch.set(doc(db, "businesses", bizId, "busy", id), { start, end });
    await batch.commit();
    localStorage.setItem(ME_KEY, JSON.stringify({ name, phone }));
    const mine = JSON.parse(localStorage.getItem(MINE_KEY) || "[]").filter((x) => x.start > Date.now());
    mine.push({ id, slug, start, serviceName: S.svc.name });
    localStorage.setItem(MINE_KEY, JSON.stringify(mine));
    history.replaceState(null, "", `/b/${slug}?a=${id}`);
    showDone({ id, ...appt });
  } catch (err) {
    console.error(err);
    toast("לא הצלחנו לקבוע. נסו שוב.");
  } finally { btn.disabled = false; btn.textContent = "קביעת התור"; }
});

async function loadBusyQuiet() {
  const from = dayStart(new Date()).getTime();
  const to = addDays(new Date(from), (biz.daysAhead || 30) + 1).getTime();
  const q = query(collection(db, "businesses", bizId, "busy"), where("start", ">=", from), where("start", "<", to));
  busy = (await getDocs(q)).docs.map((d) => d.data());
}

let current;
function showDone(a) {
  current = a;
  const msg = `היי ${biz.name}, קבעתי תור דרך האתר 🙂\n${a.serviceName}\n${dayName(a.start)} ${fmtDate(a.start)} בשעה ${fmtTime(a.start)}\nשם: ${a.clientName}`;
  root.innerHTML = hero("התור נקלט") + `<div class="bk-body"><div class="bk-card" style="text-align:center">
    <div class="done-ic">${checkSvg()}</div>
    <h2>${a.status === "pending" ? "הבקשה נשלחה!" : "התור נקבע!"}</h2>
    <p class="muted">${a.status === "pending" ? "בעל העסק יאשר את התור ויעדכן אותך בוואטסאפ." : "נתראה בקרוב."}</p>
    <div class="summary" style="text-align:start;margin:14px 0"><b>${esc(a.serviceName)}</b><div>${dayName(a.start)} ${fmtDate(a.start)} בשעה ${fmtTime(a.start)}</div>${biz.address ? `<div class="small muted">📍 ${esc(biz.address)}</div>` : ""}</div>
    <div class="stack">
      ${biz.phone ? `<a class="btn wa block" href="${waLink(biz.phone, msg)}" target="_blank" rel="noopener">${waSvg()} עדכון לעסק בוואטסאפ</a>` : ""}
      <button class="btn ghost block" data-act="ics">הוספה ליומן שלי</button>
      <button class="btn quiet block" data-act="copy">העתקת הקישור לתור (לצפייה או ביטול)</button>
    </div></div></div>`;
  window.scrollTo({ top: 0 });
}

async function showAppt() {
  let a;
  try {
    const s = await getDoc(doc(db, "businesses", bizId, "appointments", apptId));
    if (!s.exists()) return fail("התור לא נמצא");
    a = { id: apptId, ...s.data() };
  } catch (e) { console.error(e); return fail("התור לא נמצא"); }
  current = a;
  const st = STATUS[a.status] || STATUS.confirmed;
  const canCancel = ["pending", "confirmed"].includes(a.status) && a.start > Date.now() + (biz.cancelNotice ?? 0) * 3600000;
  const past = a.start < Date.now();
  root.innerHTML = hero("התור שלך") + `<div class="bk-body"><div class="bk-card">
    <div class="spread"><h2 style="margin:0">${esc(a.serviceName)}</h2><span class="chip" style="background:color-mix(in srgb, ${st.color} 14%, white);color:${st.color}">${st.name}</span></div>
    <p style="font-size:1.2rem;margin:10px 0 4px"><b>${dayName(a.start)} ${fmtDate(a.start)}</b> בשעה <b>${fmtTime(a.start)}</b></p>
    <p class="muted" style="margin:0">${a.duration} דקות${a.price ? " · " + money(a.price) : ""} · על שם ${esc(a.clientName)}</p>
    ${biz.address ? `<p class="small">📍 ${esc(biz.address)}</p>` : ""}
    <div class="stack" style="margin-top:16px">
      ${!past && a.status !== "cancelled" ? `<button class="btn ghost block" data-act="ics">הוספה ליומן שלי</button>` : ""}
      ${biz.phone ? `<a class="btn wa block" href="${waLink(biz.phone, `היי, לגבי התור שלי ב-${fmtDate(a.start)} ב-${fmtTime(a.start)}`)}" target="_blank" rel="noopener">${waSvg()} כתיבה לעסק בוואטסאפ</a>` : ""}
      ${canCancel ? `<button class="btn danger block" data-act="cancel">ביטול התור</button>` : ""}
      ${!canCancel && ["pending", "confirmed"].includes(a.status) && !past ? `<p class="small muted">כבר מאוחר לבטל דרך האתר. אפשר לכתוב לעסק בוואטסאפ.</p>` : ""}
      <a class="btn quiet block" href="/b/${esc(slug)}">קביעת תור נוסף</a>
    </div></div></div>`;
}

async function cancelAppt() {
  const b = root.querySelector('[data-act="cancel"]');
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "בטוח? לחיצה נוספת מבטלת"; return; }
  b.disabled = true;
  try {
    await updateDoc(doc(db, "businesses", bizId, "appointments", current.id), { status: "cancelled", cancelledBy: "client", seen: false });
    await deleteDoc(doc(db, "businesses", bizId, "busy", current.id)).catch(() => {});
    try { localStorage.setItem(MINE_KEY, JSON.stringify(JSON.parse(localStorage.getItem(MINE_KEY) || "[]").filter((x) => x.id !== current.id))); } catch {}
    toast("התור בוטל");
    showAppt();
  } catch (e) { console.error(e); toast("הביטול לא הצליח. כתבו לעסק בוואטסאפ."); b.disabled = false; }
}

function downloadIcs() {
  const blob = new Blob([icsFor(current, biz)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "tor.ics"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const checkSvg = () => `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`;
export const waSvg = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.6.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.4.8 3.2.6a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>`;

init();
