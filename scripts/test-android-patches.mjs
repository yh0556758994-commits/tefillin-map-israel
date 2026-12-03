import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const temp = await mkdtemp(resolve(tmpdir(), 'tefillin-android-patch-'));
const run = (script) => {
  const result = spawnSync(process.execPath, [resolve(root, script)], { cwd: temp, encoding: 'utf8' });
  assert.equal(result.status, 0, `${script} failed\n${result.stdout}\n${result.stderr}`);
};

try {
  await mkdir(resolve(temp, 'android/app/src/main'), { recursive: true });
  await mkdir(resolve(temp, 'android'), { recursive: true });
  await writeFile(resolve(temp, 'android/variables.gradle'), `ext {\n    minSdkVersion = 24\n    compileSdkVersion = 35\n    targetSdkVersion = 35\n}\n`);
  await writeFile(resolve(temp, 'android/app/src/main/AndroidManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="org.tefillinbderech.app">\n    <application android:label="תפילין בדרך">\n        <activity android:name=".MainActivity" android:exported="true">\n            <intent-filter>\n                <action android:name="android.intent.action.MAIN" />\n                <category android:name="android.intent.category.LAUNCHER" />\n            </intent-filter>\n        </activity>\n    </application>\n</manifest>\n`);

  run('patch-android-api.mjs');
  const variables = await readFile(resolve(temp, 'android/variables.gradle'), 'utf8');
  assert.match(variables, /minSdkVersion\s*=\s*24/);
  assert.match(variables, /compileSdkVersion\s*=\s*36/);
  assert.match(variables, /targetSdkVersion\s*=\s*36/);

  run('patch-android-manifest.mjs');
  run('patch-android-manifest.mjs');
  const manifest = await readFile(resolve(temp, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.equal((manifest.match(/android:name="android\.permission\.SCHEDULE_EXACT_ALARM"/g) ?? []).length, 1);
  assert.equal((manifest.match(/android:scheme="org\.tefillinbderech\.app"/g) ?? []).length, 1);
  assert.equal((manifest.match(/<intent-filter>/g) ?? []).length, 2);
  assert.match(manifest, /android:host="login-callback"/);
  assert.match(manifest, /android:launchMode="singleTask"/);
  console.log('Android patch tests passed: SDK levels, exact-alarm permission, deep link, idempotency.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
