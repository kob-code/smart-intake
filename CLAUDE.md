# אפיון בקליק (smart-intake)

כלי PWA לסוכני מכירות של SPS (Smart Printing Solutions) להפקת אפיון התקנה, עם יומן אירועים נסתר למנהל בלבד. הניהול נפתח רק בשלוש לחיצות על "בס"ד" (ורק למנהל). "היסוסים" נקראים בממשק "נקודות חשובות".
אתר חי: https://smart-intake-cfe72.web.app · פרויקט Firebase: smart-intake-cfe72

## כללי עבודה (מהמשתמש, קובי)
- עברית, RTL. תשובות קצרות וענייניות.
- כל שינוי עולה לפרודקשיין בעצמו: `git push` ל-main מפעיל GitHub Actions (`.github/workflows/deploy.yml`) שמעלה Hosting וכללי Firestore. בלי ZIP ובלי Cloud Shell.
- אחרי שינוי בקבצים שה-Service Worker שומר: להעלות את מספר הגרסה ב-`sw.js` (`si-vNN`).
- לא לצייר לוגואים של צד שלישי. ללוגואי מוצרי SPS יש סימנים משלנו ב-`icons/logos`, ול-ERP ב-`icons/erp`.
- לוגו SPS בכל דף (שמאל למעלה) ו"בס"ד" קטן (ימין).

## מבנה
- `catalog.js` מוצרים (PRODUCTS), ERP (ERPS, עם `base` כמו Priority Zoom→Priority, קו מערכות/קוד בינה→ONE, `dbs` ל-SAP, `other`), סימנים.
- `questions.js` מנוע השאלות: `screenFor`, תשובות משותפות (חיבור/שרת/SH), `pruneAnswers`, `needsSH`.
- `qui.js` רינדור שאלות. `flow.js` שלבי האפיון 1-7, ביטול והתחלה מחדש (soft cancel + undo 5 שניות).
- `specs.js` שמירה מקומית + Firestore (`specs`), סיכום, מייל למנהל, תבנית שליחה (`config/sendTemplate`).
- `views.js` היסטוריה, הגדרות (שם הסוכן), תזכורות. `admin.js` יומן, אפיונים ותבניות שליחה (למנהל בלבד).
- `firestore.rules`: `events` רק מנהל קורא; `specs` בעלים/מנהל, בלי מחיקה; `config` כולם קוראים, רק מנהל כותב.

## כללים עסקיים שנקבעו
- Priority Zoom: כמו Priority בלי קבצי SH, בלי בחירת מסך לברקוד ובלי כפתור/שינוי סטטוס; יש מדבקות ספקים ב-SMADAR.
- DocCycle: אפשר לבחור גם QR וגם סבב חתימות. קוד לקוח אינו חובה. SAP דורש SQL או HANA.
- מייל: שליחת קבצי SH שייכת למנהל המיישמים. המתאמת תמיד מכותבת למייל של הכל יחד (היא מעבירה לכולם), ופרטי תיאום רק אם ביקשו תיאום. חיוב ואמצעי תשלום למנהל ה-API.

## בדיקות
`tests/` (Playwright בפייתון עם stub ל-Firebase ב-`stubs.py`). נתיבים בתוך הקבצים מצביעים לסביבה הישנה, יש להתאים `ROOT` ו-`SP`.

## פתוח
שאלת המשך לפוליגונים, פרטי SMTP ב-WInsert, שאלת חיבור ב-DocRelay, ניסוח "מודול או WInsert", אייקון PWA חדש, התראות Push כשהאפליקציה סגורה (דורש FCM).
