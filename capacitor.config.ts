import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fit.healthfitness',
  appName: 'FIT',
  webDir: 'dist',
  server: {
    // Enforce HTTPS origin inside the Android WebView (no cleartext traffic).
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: true,
      launchFadeOutDuration: 260,
      backgroundColor: '#FFFFFF',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      // Dark icons for FIT's crisp white header background
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
      overlaysWebView: false,
    },
    Camera: {
      // Keeps photos strictly in-app cache unless the user saves externally
      saveToGallery: false,
    },
  },
};

export default config;
