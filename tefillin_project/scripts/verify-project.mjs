import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const required = [
  'index.html', 'scripts/patch-android-api.mjs', 'scripts/patch-android-manifest.mjs', 'scripts/test-android-patches.mjs', 'scripts/configure-android-signing.mjs', 'capacitor.config.ts', 'src/App.tsx', 'src/style.css',
  'src/lib/supabase.ts', 'supabase/schema.sql', 'public/manifest.webmanifest',
  'public/icon.svg', '.env.example', 'BUILD_STATUS_HE.md', '.github/workflows/android-build.yml', 'src/components/ReminderPanel.tsx', 'src/components/TefillinGuide.tsx', 'public/guide/step-prepare.svg', 'public/guide/step-yad.svg', 'public/guide/step-wrap.svg', 'public/guide/step-rosh.svg', 'public/guide/step-fingers.svg'
];
const failures = [];
for (const file of required) {
  try { await access(resolve(root, file)); }
  catch { failures.push(`חסר קובץ נדרש: ${file}`); }
}

const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const tsconfig = JSON.parse(await readFile(resolve(root, 'tsconfig.app.json'), 'utf8'));
const manifest = JSON.parse(await readFile(resolve(root, 'public/manifest.webmanifest'), 'utf8'));
const app = await readFile(resolve(root, 'src/App.tsx'), 'utf8');
const reminders = await readFile(resolve(root, 'src/components/ReminderPanel.tsx'), 'utf8');
const guide = await readFile(resolve(root, 'src/components/TefillinGuide.tsx'), 'utf8');
const sql = await readFile(resolve(root, 'supabase/schema.sql'), 'utf8');
const capacitor = await readFile(resolve(root, 'capacitor.config.ts'), 'utf8');

if (packageJson.version !== '0.8.0') failures.push('גרסת package.json אינה 0.8.0');
if (!packageJson.dependencies?.['@capacitor/local-notifications']?.startsWith('^8.3.1')) failures.push('תוסף ההתראות חייב להיות בגרסה 8.3.1 ומעלה בסדרת 8');
if (!packageJson.dependencies?.['@capacitor/android']) failures.push('חסרה תלות Capacitor Android');
if (!packageJson.dependencies?.['@capacitor/app']?.startsWith('^8.')) failures.push('חסרה תלות Capacitor App בגרסה 8 לקישורי התחברות עמוקים');
if (!packageJson.scripts?.['android:apk']) failures.push('חסרה פקודת android:apk');
if (!packageJson.scripts?.['android:patch']?.includes('patch-android-api')) failures.push('פקודת android:patch אינה מיישרת Android SDK API 36');
for (const name of ['@capacitor/core','@capacitor/android','@capacitor/geolocation','@capacitor/local-notifications','@capacitor/app']) {
  if (!packageJson.dependencies?.[name]?.startsWith('^8.')) failures.push(`${name} חייב להיות בגרסת Capacitor 8`);
}
if (!packageJson.devDependencies?.['@capacitor/cli']?.startsWith('^8.')) failures.push('Capacitor CLI חייב להיות בגרסה 8');
if (!packageJson.scripts?.verify) failures.push('חסרה פקודת verify');
if (!packageJson.scripts?.['android:apk']?.includes('android:patch') || !packageJson.scripts?.['android:patch']?.includes('patch-android-manifest')) failures.push('פקודת APK אינה מפעילה את תיקוני Android הנדרשים');
const workflow = await readFile(resolve(root, '.github/workflows/android-build.yml'), 'utf8');
if (!workflow.includes('assembleDebug') || !workflow.includes('upload-artifact')) failures.push('תהליך בניית APK בענן אינו שלם');
if (!workflow.includes('if: always()')) failures.push('העלאת ה-APK לא תתבצע אם שלב AAB אופציונלי נכשל');
if (!workflow.includes('apksigner') || !workflow.includes('test -s "$APK"') || !workflow.includes('APK=\"android/app/build/outputs/apk/debug/app-debug.apk\"')) failures.push('חסרה בדיקת קיום וחתימת APK לפני העלאת ה-artifact');

if (!workflow.includes('patch-android-manifest')) failures.push('תהליך הבנייה אינו מוסיף הרשאת התראות מדויקות');
if (!workflow.includes('node-version: 22') || !workflow.includes('android-36') || !workflow.includes('36.0.0') || !workflow.includes('patch-android-api')) failures.push('תהליך הבנייה אינו מוגדר ל-Node 22 ו-Android API 36');
if (!workflow.includes('bundleRelease') || !workflow.includes('ANDROID_KEYSTORE_BASE64')) failures.push('תהליך הבנייה אינו כולל הכנה אופציונלית ל-AAB חתום');
if (tsconfig.compilerOptions?.strict !== true) failures.push('TypeScript strict אינו פעיל');
if (!manifest.name || !manifest.start_url) failures.push('Web manifest אינו שלם');
if (!reminders.includes('repeats: true') || !reminders.includes('at: nextOccurrence(time)')) failures.push('תזכורת יומית חייבת להשתמש בשעה שנבחרה וב-repeats');
if (reminders.includes("every: 'day'")) failures.push('נמצא שילוב לא תקין של at ו-every בתזכורת');
if (!reminders.includes('isExactNotification: exactAlarmGranted')) failures.push('חסר מעבר מפורש לתזמון לא מדויק כשאין הרשאת שעון מדויק');
if (!guide.includes('function readSavedNusach()')) failures.push('בחירת נוסח במדריך אינה מוגנת מערך localStorage לא תקין');
for (const marker of ['moderateStation', 'updateReport', 'user_roles', 'station_reports', 'ReminderPanel', 'TefillinGuide', 'tileerror', 'appUrlOpen', 'exchangeCodeForSession', 'login-callback']) {
  if (!app.includes(marker)) failures.push(`לא נמצא מימוש/חיבור צפוי ב-App.tsx: ${marker}`);
}
for (const marker of ['enable row level security', 'has_staff_role', 'stations_set_updated_at', "status = 'approved'"]) {
  if (!sql.toLowerCase().includes(marker.toLowerCase())) failures.push(`לא נמצא כלל אבטחה/נתונים בסכמה: ${marker}`);
}
if (!capacitor.includes("appId: 'org.tefillinbderech.app'")) failures.push('מזהה Android חסר או השתנה');
if (!app.includes('Capacitor.isNativePlatform() ? nativeRedirect : (import.meta.env.VITE_AUTH_REDIRECT_URL || window.location.origin)')) failures.push('כתובת החזרה ב-Android חייבת להישאר deep link גם כאשר הוגדרה כתובת web ב-CI');
const supabaseClient = await readFile(resolve(root, 'src/lib/supabase.ts'), 'utf8');
if (!supabaseClient.includes("flowType: 'pkce'") || !supabaseClient.includes('detectSessionInUrl: !Capacitor.isNativePlatform()')) failures.push('הגדרת Supabase PKCE אינה מותאמת לדפדפן ולאפליקציה native');

if (failures.length) {
  console.error('בדיקת הפרויקט נכשלה:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log('בדיקת מבנה הפרויקט עברה.');
console.log(`גרסה: ${packageJson.version}`);
console.log('נבדקו תזכורת יומית חוזרת, שימוש תקין ב-at/repeats, fallback להרשאת שעון מדויק ושמירת נוסח מוגנת.');
console.log(`קבצים נדרשים: ${required.length}/${required.length}`);
console.log('נבדקו Capacitor 8, Android API 36, manifest, Supabase PKCE/deep links, TypeScript, מסכי ניהול, תזכורות, מדריך ונתיבי מפה.');
console.log('הבדיקה אינה מחליפה npm build, בדיקת Supabase או בדיקת התקנה במכשיר.');
