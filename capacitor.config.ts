import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pikidelivery.customer',
  appName: 'PIKI Clientes',
  webDir: 'dist/public',
  // Web PWA sin OTA. Las apps móviles son Android nativo y usan Google Play.
  // No se configura el plugin ni firma/checksum: su flujo remoto se ha retirado.
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
};

export default config;
