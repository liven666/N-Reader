import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.liven666.nreader',
  appName: 'N-Reader',
  webDir: 'dist',
  // Bridge diagnostics can otherwise include authentication arguments and cookies.
  loggingBehavior: 'none',
  plugins: {
    SystemBars: {
      // Android sizes the WebView using native insets in MainActivity.
      insetsHandling: 'disable',
    },
    CapacitorHttp: {
      enabled: true,
    },
    CapacitorCookies: {
      enabled: true,
    },
  },
};

export default config;
