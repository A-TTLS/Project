import type { CapacitorConfig } from '@capacitor/cli';

// Android app build of CalorieSnap (Capacitor).
// `pnpm android` builds the web app into dist/ and copies it into android/.
const config: CapacitorConfig = {
  appId: 'com.attls.caloriesnap',
  appName: 'CalorieSnap',
  webDir: 'dist',
};

export default config;
