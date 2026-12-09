# לני – מורה וירטואלית לאנגלית

אפליקציה נפרדת שמתארחת בתיקייה `/leni/` של אותו אתר: https://smart-intake-cfe72.web.app/leni/

- כניסה עם Google, דרך אותו פרויקט Firebase. הנתונים נשמרים באוסף נפרד, `leni_users/{uid}/profiles`.
- AI: Gemini. את המפתח מכניס המנהל באתר, במסך "הגדרות", והוא נשמר ב-`config/leni`.
- הקראה וזיהוי דיבור: מנגנוני הדפדפן (Chrome, Edge, Safari).
- ה-Service Worker של אפיון בקליק מדלג על `/leni/`.
