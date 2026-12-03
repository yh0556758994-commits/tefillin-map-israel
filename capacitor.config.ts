import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.tefillinbderech.app',
  appName: 'תפילין בדרך',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
