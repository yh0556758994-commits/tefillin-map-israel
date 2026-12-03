import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const variablesPath = resolve(process.cwd(), 'android/variables.gradle');
let variables;
try {
  variables = await readFile(variablesPath, 'utf8');
} catch {
  console.error('variables.gradle לא נמצא. יש להריץ תחילה npx cap add android או npx cap sync android.');
  process.exit(1);
}

const expected = {
  minSdkVersion: 24,
  compileSdkVersion: 36,
  targetSdkVersion: 36,
};

for (const [name, value] of Object.entries(expected)) {
  const pattern = new RegExp(`(\\b${name}\\s*=\\s*)\\d+`);
  if (!pattern.test(variables)) {
    console.error(`לא נמצא משתנה ${name} ב-android/variables.gradle. לא ניתן להבטיח בנייה עם Capacitor 8.`);
    process.exit(1);
  }
  variables = variables.replace(pattern, `$1${value}`);
}

await writeFile(variablesPath, variables, 'utf8');
for (const [name, value] of Object.entries(expected)) {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*${value}\\b`);
  if (!pattern.test(variables)) throw new Error(`Android configuration verification failed: ${name}`);
}
console.log('Android SDK levels verified: minSdk 24, compileSdk 36, targetSdk 36.');
