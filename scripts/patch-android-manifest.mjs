import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const manifestPath = resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');
let manifest;
try {
  manifest = await readFile(manifestPath, 'utf8');
} catch {
  console.error('AndroidManifest.xml לא נמצא. יש להריץ תחילה npx cap add android או npx cap sync android.');
  process.exit(1);
}

const permission = 'android.permission.SCHEDULE_EXACT_ALARM';
if (!manifest.includes(`android:name="${permission}"`)) {
  const manifestOpenTag = /<manifest\b[^>]*>/;
  if (!manifestOpenTag.test(manifest)) {
    console.error('לא נמצא תג manifest תקין ב-AndroidManifest.xml.');
    process.exit(1);
  }
  manifest = manifest.replace(manifestOpenTag, match => `${match}\n    <uses-permission android:name="${permission}" />`);
}

const activityMatch = manifest.match(/<activity(?=\s|>)[^>]*>/);
if (!activityMatch || activityMatch.index === undefined) {
  console.error('לא נמצא תג activity ב-AndroidManifest.xml; לא ניתן לרשום קישור התחברות לאפליקציה.');
  process.exit(1);
}
let activityTag = activityMatch[0];
if (/android:launchMode="[^"]*"/.test(activityTag)) {
  activityTag = activityTag.replace(/android:launchMode="[^"]*"/, 'android:launchMode="singleTask"');
} else {
  activityTag = activityTag.replace(/>$/, ' android:launchMode="singleTask">');
}
manifest = manifest.slice(0, activityMatch.index) + activityTag + manifest.slice(activityMatch.index + activityMatch[0].length);

const scheme = 'org.tefillinbderech.app';
const host = 'login-callback';
if (!manifest.includes(`android:scheme="${scheme}"`) || !manifest.includes(`android:host="${host}"`)) {
  const activityStart = manifest.indexOf(activityTag);
  const activityEnd = manifest.indexOf('</activity>', activityStart);
  if (activityEnd < 0) {
    console.error('לא נמצא תג סגירה activity; לא ניתן להוסיף intent-filter.');
    process.exit(1);
  }
  const intentFilter = `\n            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data android:scheme="${scheme}" android:host="${host}" />\n            </intent-filter>\n        `;
  manifest = manifest.slice(0, activityEnd) + intentFilter + manifest.slice(activityEnd);
}

await writeFile(manifestPath, manifest, 'utf8');
if (!manifest.includes(`android:name="${permission}"`) || !manifest.includes(`android:scheme="${scheme}"`) || !manifest.includes(`android:host="${host}"`) || !manifest.includes('android:launchMode="singleTask"')) {
  throw new Error('AndroidManifest verification failed: permission, deep link, or singleTask launch mode is missing.');
}
console.log('AndroidManifest verified: exact-alarm permission and Supabase deep-link callback are registered.');
