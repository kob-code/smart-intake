import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  browserLocalPersistence,
  setPersistence,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { initFlow, startFlow, resetFlow } from "./flow.js";
import { initEvents, endEvents, log, watchErrors } from "./events.js";
import { setupAdmin, teardownAdmin } from "./admin.js";
import { initSpecs, endSpecs } from "./specs.js";
import { initViews, endViews, toast, undoToast, paintBanner, showView } from "./views.js";

const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const signinBtn = $("signin");
const msg = $("msg");

function say(text, kind = "") {
  msg.textContent = text;
  msg.className = kind;
}

/* ---------- Firebase Auth ---------- */
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "he";
setPersistence(auth, browserLocalPersistence).catch(() => {});

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const AUTH_ERRORS = {
  "auth/popup-closed-by-user": "החלון נסגר לפני שהכניסה הסתיימה. אפשר לנסות שוב.",
  "auth/cancelled-popup-request": "",
  "auth/network-request-failed": "אין חיבור לאינטרנט. בדוק את הרשת ונסה שוב.",
  "auth/unauthorized-domain": "הכתובת של האתר עדיין לא אושרה ב-Firebase. צריך להוסיף אותה לדומיינים המורשים.",
  "auth/operation-not-allowed": "כניסה עם Google עדיין לא הופעלה בפרויקט Firebase.",
};

signinBtn.addEventListener("click", async () => {
  signinBtn.disabled = true;
  say("");
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err.code === "auth/popup-blocked") {
      // דפדפן שחוסם חלונות קופצים: עוברים לכניסה בהפניה
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch (e2) {
        err = e2;
      }
    }
    const text = AUTH_ERRORS[err.code];
    say(text !== undefined ? text : "הכניסה נכשלה. נסה שוב.", text === "" ? "" : "error");
    console.error("sign-in error:", err.code, err.message);
  } finally {
    signinBtn.disabled = false;
  }
});

watchErrors();
initFlow({ toast, undoToast, onStep: () => paintBanner() });
$("signout").addEventListener("click", () => { log("signout", {}); signOut(auth); });

getRedirectResult(auth).catch((err) => {
  say(AUTH_ERRORS[err.code] ?? "הכניסה נכשלה. נסה שוב.", "error");
  console.error("redirect error:", err.code, err.message);
});

onAuthStateChanged(auth, (user) => {
  if (user) {
    initEvents(app, user);
    log("session_start", {});
    setupAdmin(user);
    initSpecs(app, user);
    loginView.classList.add("hidden");
    appView.classList.remove("hidden");
    startFlow();
    initViews(user);
  } else {
    endViews();
    endSpecs();
    resetFlow();
    teardownAdmin();
    endEvents();
    appView.classList.add("hidden");
    loginView.classList.remove("hidden");   // מוצג רק אחרי ש-Firebase אישר שאין משתמש מחובר
  }
});

/* ---------- התקנה כאפליקציה (רק אם עוד לא מותקנת) ---------- */
const LS_INSTALLED = "si_installed";
const LS_DISMISSED = "si_install_dismissed";
const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

const androidBox = $("install-android");
const iosBox = $("install-ios");
let deferredPrompt = null;

function hideInstallUi() {
  androidBox.classList.add("hidden");
  iosBox.classList.add("hidden");
}

function dismiss() {
  safeSet(LS_DISMISSED, "1");
  hideInstallUi();
}

async function alreadyInstalled() {
  if (isStandalone || safeGet(LS_INSTALLED) === "1") return true;
  // בדיקה בכרום לאנדרואיד: האם האפליקציה כבר מותקנת על המכשיר
  if (typeof navigator.getInstalledRelatedApps === "function") {
    try {
      const apps = await navigator.getInstalledRelatedApps();
      if (apps.length > 0) return true;
    } catch { /* ignore */ }
  }
  return false;
}

(async () => {
  if (await alreadyInstalled()) return;
  if (safeGet(LS_DISMISSED) === "1") return;

  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isIOS) {
    // ב-iOS אין בקשת התקנה אוטומטית ואי אפשר לזהות התקנה מתוך Safari
    iosBox.classList.remove("hidden");
    return;
  }

  // אנדרואיד/מחשב: הדפדפן שולח את האירוע רק כשהאפליקציה לא מותקנת
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    androidBox.classList.remove("hidden");
  });
})();

$("install-btn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (outcome === "accepted") safeSet(LS_INSTALLED, "1");
  hideInstallUi();
});
$("install-later").addEventListener("click", dismiss);
$("install-ios-later").addEventListener("click", dismiss);

window.addEventListener("appinstalled", () => {
  safeSet(LS_INSTALLED, "1");
  hideInstallUi();
});

/* ---------- Service worker (נדרש להתקנה) ---------- */
const hadController = !!navigator.serviceWorker?.controller;
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw failed", e));
    // כשגרסה חדשה משתלטת: טעינה אחת מחדש כדי לא להישאר עם דף ישן
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded || !hadController) return;
      reloaded = true; location.reload();
    });
  });
}
