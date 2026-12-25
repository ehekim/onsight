import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.vizor.camera',
  appName: 'OnSight',
  webDir: 'dist',
  backgroundColor: '#F4F1EA',
  android: {
    backgroundColor: '#F4F1EA',
    allowMixedContent: false,
  },
};

export default config;
