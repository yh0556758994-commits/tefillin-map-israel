import { readFile, writeFile } from 'node:fs/promises';

const file = 'app/build.gradle';
const required = ['ANDROID_KEYSTORE_PATH', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing environment variable: ${name}`);
}
let gradle = await readFile(file, 'utf8');
if (!gradle.includes('signingConfigs {')) {
  const start = gradle.indexOf('{', gradle.indexOf('android'));
  if (start < 0) throw new Error('Could not locate android block in app/build.gradle');
  let depth = 0;
  let androidEnd = -1;
  for (let i = start; i < gradle.length; i++) {
    if (gradle[i] === '{') depth++;
    else if (gradle[i] === '}' && --depth === 0) { androidEnd = i; break; }
  }
  if (androidEnd < 0) throw new Error('Could not find end of android block in app/build.gradle');
  const signing = `\n    signingConfigs {\n        release {\n            storeFile file(System.getenv('ANDROID_KEYSTORE_PATH'))\n            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')\n            keyAlias System.getenv('ANDROID_KEY_ALIAS')\n            keyPassword System.getenv('ANDROID_KEY_PASSWORD')\n        }\n    }\n`;
  gradle = gradle.slice(0, androidEnd) + signing + gradle.slice(androidEnd);
}
if (/buildTypes\s*\{\s*release\s*\{/.test(gradle) && !/release\s*\{[^}]*signingConfig\s+signingConfigs\.release/s.test(gradle)) {
  gradle = gradle.replace(/(buildTypes\s*\{\s*release\s*\{)/, '$1\n            signingConfig signingConfigs.release');
}
if (!/signingConfig\s+signingConfigs\.release/.test(gradle)) {
  throw new Error('Could not attach release signing configuration to buildTypes.release');
}
await writeFile(file, gradle);
console.log('Release signing configured. Keystore credentials were read from environment only.');
