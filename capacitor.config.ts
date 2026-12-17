import type { CapacitorConfig } from '@capacitor/cli';

// App id is a placeholder until the domain is chosen. It can change freely until the first store upload, never after.
const config: CapacitorConfig = {
  appId: 'app.wavementor.learn',
  appName: 'WaveMentor',
  webDir: 'dist',
  backgroundColor: '#f7f8fb',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    SplashScreen: { launchShowDuration: 600, backgroundColor: '#d23c4b', showSpinner: false },
  },
};

export default config;
