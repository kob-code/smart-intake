# לני – מורה וירטואלית לאנגלית

אפליקציה נפרדת שמתארחת בתיקייה `/leni/`: https://smart-intake-cfe72.web.app/leni/

- **כניסה ונתונים:** כניסה עם Google, דרך אותו פרויקט Firebase.
  - פרופילים: `leni_users/{uid}/profiles/{pid}`
  - משימות וחוות דעת מהמורה: `leni_users/{uid}/teacher/{pid}`. רק המנהל כותב.
  - הגדרות AI: `config/leni`. תמונת לני: `config/leni_avatar`. רק המנהל כותב.
- **ממשק ניהול** (למנהלים שמוגדרים ב-`config.js` וב-`firestore.rules`):
  - רשימת תלמידים וסטטיסטיקה
  - חוות דעת וציונים
  - משימות ללני: היא בונה עליהן שיעורים ושיחות
- **AI (Gemini):**
  - טקסט: `gemini-flash-latest`
  - תמונה ריאליסטית של לני: `gemini-3.1-flash-image`
  - קול ריאליסטי: `gemini-3.1-flash-tts-preview`

  את כל המודלים אפשר לשנות במסך ההגדרות. אם הקול הריאליסטי לא זמין, לני מדברת בקול של הדפדפן.
- **שיחה קולית:** מסך בסגנון שיחת וידאו. לני מדברת, ואז מקשיבה אוטומטית. זיהוי הדיבור הוא של הדפדפן (Chrome, Edge, Safari).
- **התקנה:** PWA עם `manifest.webmanifest` ו-`sw.js` משלה (scope `/leni/`). ה-Service Worker של אפיון בקליק מדלג על `/leni/`.
