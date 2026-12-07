import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.canteen.stockmanagement',
  appName: 'Canteen Stock Management',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
