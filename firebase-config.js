// ההגדרות של אפליקציית האינטרנט ב-Firebase.
// הערכים האלה אינם סודיים. ההגנה על הנתונים נעשית בכללי האבטחה של Firestore.
export const firebaseConfig = {
  apiKey: "AIzaSyDzifLN2-RbNokUYzme-pnhE3PUtJHj4fw",
  authDomain: "smart-intake-cfe72.firebaseapp.com",
  projectId: "smart-intake-cfe72",
  storageBucket: "smart-intake-cfe72.firebasestorage.app",
  messagingSenderId: "828101794043",
  appId: "1:828101794043:web:7147e8fd6307082865385e",
};

// מי רשאי לראות את ממשק המנהל ואת יומן האירועים. הבדיקה כאן רק מסתירה את הכפתור;
// ההגנה האמיתית היא בכללי האבטחה של Firestore (קובץ firestore.rules).
export const adminEmails = ["kobi6855@gmail.com"];
