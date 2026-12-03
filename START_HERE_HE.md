# תפילין בדרך – מדריך העלאה והפעלה ראשונה (גרסה 0.8.0)

## מה יש בחבילה
- אפליקציית React + Vite + Capacitor.
- מפה, חיפוש/סינון עמדות, שליחת עמדות לאישור, דיווח על עמדה, אזור ניהול, מדריך הנחת תפילין ותזכורות.
- סכמת Supabase עם Row Level Security.
- GitHub Actions שבונה APK בלחיצה אחת ומעלה אותו כקובץ Artifact.
- אפשרות אופציונלית לבנות AAB חתום ל-Google Play, לאחר הגדרת מפתח חתימה.

## שלב 1 – יצירת מאגר GitHub (פעם אחת)
1. פתח GitHub והתחבר.
2. לחץ New repository, תן שם `tefillin-map-israel`, בחר Private ולחץ Create repository.
3. חלץ את קובץ ה-ZIP למחשב. חשוב: מעלים את **תוכן התיקייה**, לא את קובץ ה-ZIP עצמו.
4. הדרך הפשוטה: התקן GitHub Desktop, בחר Add an Existing Repository אם תיקיית הפרויקט מאותחלת, או Create a New Repository מתוך תיקיית `tefillin-map-israel`, ואז Publish repository.
5. לחלופין באתר GitHub: Add file → Upload files והעלה את כל הקבצים והתיקיות שבתוך התיקייה, תוך שמירה על המבנה.
6. ודא שבשורש המאגר רואים `package.json`, `src`, `public`, `supabase` ו-`.github/workflows/android-build.yml`.

## שלב 2 – בניית APK ראשונה (כפתור אחד)
1. במאגר GitHub פתח Actions. אם GitHub מבקש, אשר Enable workflows.
2. בחר `Build Tefillin B'Derech (APK + optional Play AAB)` בצד שמאל.
3. לחץ Run workflow.
4. בהפעלה הראשונה השאר את `Also build a signed Google Play AAB` כבוי ולחץ Run workflow.
5. המתן לסיום הריצה. פתח את הריצה והורד את ה-Artifact בשם `tefillin-baderech-android-...`.
6. חלץ את ה-ZIP שהורדת. `app-debug.apk` הוא קובץ ההתקנה; `app-debug.apk.sha256` הוא קובץ אימות.

אם הריצה נכשלת: פתח את השלב האדום והעתק את הודעת השגיאה האחרונה לכאן. אין צורך לנחש או להעלות גרסה חדשה לפני בדיקת השגיאה.

## שלב 3 – התקנה ובדיקה בטלפון
1. העבר את `app-debug.apk` לטלפון Android, פתח אותו ואשר התקנה ממקור זה אם תתבקש.
2. בדוק פתיחה, מפה, חיפוש, מיקום, מדריך ותזכורת.
3. APK debug מיועד להתקנה ולבדיקות, לא לפרסום בחנות.

## שלב 4 – חיבור מאגר אמיתי (נדרש לפני השקה לציבור)
בלי Supabase האפליקציה מציגה עמדות דוגמה להמחשה בלבד. אין להתייחס אליהן כעמדות מאומתות.
1. צור פרויקט Supabase.
2. ב-Supabase SQL Editor הרץ את `supabase/schema.sql`.
3. ב-Supabase Authentication → URL Configuration הוסף Redirect URL: `org.tefillinbderech.app://login-callback`.
4. ב-GitHub: Settings → Secrets and variables → Actions. הוסף Repository secrets: `VITE_SUPABASE_URL` (Project URL) ו-`VITE_SUPABASE_ANON_KEY` (Publishable/anon key בלבד, לעולם לא Service Role).
5. אם יש כתובת אתר ציבורית, הוסף Repository variable בשם `VITE_AUTH_REDIRECT_URL` עם כתובת האתר.
6. הפעל שוב את אותו workflow כדי שההגדרות ייכללו בבנייה.
7. צור משתמש מנהל ראשון ב-Supabase Auth, קח את ה-UUID שלו והרץ ב-SQL Editor: `insert into public.user_roles(user_id, role) values ('UUID-של-המנהל', 'admin');`

## שלב 5 – AAB לחנות (רק אחרי בדיקות)
1. צור Android upload keystore ושמור גיבוי מאובטח. אל תשלח אותו או את סיסמאותיו בצ'אט ואל תכניס אותם לקוד.
2. הגדר GitHub Repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
3. הפעל את אותו workflow וסמן `Also build a signed Google Play AAB`.
4. הורד את ה-AAB מה-Artifacts. העלאה לחנות Google Play ובדיקות Play Console נעשות בנפרד, באישור שלך.

## מה אוטומטי ומה דורש אותך
אוטומטי אחרי הלחיצה: התקנת Node/Java/Android SDK, התקנת תלויות, בדיקות מבנה, TypeScript/Vite build, יצירת פרויקט Android, סנכרון Capacitor, תיקוני Android, בניית APK, אימות חתימה והעלאת Artifact.
נדרשת ממך הגדרה חד-פעמית: יצירת מאגר GitHub והעלאת הקבצים. Supabase ומפתח חתימה נדרשים רק לשירותים/שלבים הרלוונטיים.
לא מובטח עד שנבדק: חיבור Supabase אמיתי, מפה ומיקום במכשיר, התראות במכשיר אמיתי והתקנה במכשירים שונים. כרגע אין בפרויקט מאגר ארצי מאומת של עמדות תפילין.

## פרטיות ואבטחה
- אין להכניס `service_role` key או סיסמאות לקוד.
- אל תשתף keystore או סיסמאות חתימה.
- בדוק ועדכן את מדיניות הפרטיות לפני פרסום.
- נתוני הדוגמה אינם נתוני מיקום מאומתים.
