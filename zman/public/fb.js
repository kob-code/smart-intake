// חיבור ל-Firebase. הערכים אינם סודיים: ההגנה על הנתונים היא בכללי האבטחה (firestore.rules).
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, setPersistence, browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where,
  orderBy, limit, onSnapshot, writeBatch, serverTimestamp, deleteField, documentId,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyBnNkM_mN22zcsXyq_DcqPqEB3kekUfGkk",
  authDomain: "nihul-hazman.firebaseapp.com",
  projectId: "nihul-hazman",
  appId: "1:740128382985:web:935613638f8bd2126ed8d8",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});
getRedirectResult(auth).catch(() => {});

export async function login() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, p); }
  catch (e) {
    const c = e?.code || "";
    if (/popup-blocked|operation-not-supported/.test(c)) return signInWithRedirect(auth, p);
    if (/popup-closed|cancelled-popup/.test(c)) return;
    throw e;
  }
}
export const logout = () => signOut(auth);

export {
  onAuthStateChanged, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where,
  orderBy, limit, onSnapshot, writeBatch, serverTimestamp, deleteField, documentId,
};
