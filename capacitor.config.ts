import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pikidelivery.customer',
  appName: 'PIKI Clientes',
  webDir: 'dist/public',
  plugins: {
    CapacitorUpdater: {
      appId: 'com.pikidelivery.customer',
      autoUpdate: 'atBackground',
      defaultChannel: 'production',
      version: '0.2.24',
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      appReadyTimeout: 10000,
    },
  },
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
};

export default config;
