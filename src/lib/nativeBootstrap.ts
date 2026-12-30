import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Configures native StatusBar appearance and smoothly hides the Android
 * splash screen after the React application mounts. Safe no-op on web.
 */
export async function initializeNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
  } catch {
    // StatusBar backgroundColor is ignored on Android 15+ edge-to-edge devices
  }

  try {
    await SplashScreen.hide({ fadeOutDuration: 260 });
  } catch {
    // Ignore if splash screen already auto-hid
  }
}

/**
 * Registers Android hardware / gesture back-button handling.
 * Returns a cleanup callback suitable for useEffect.
 */
export function registerAndroidBackButton(onBack: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let removeHandle: (() => Promise<void>) | null = null;

  CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.minimizeApp();
    }
  })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeHandle = () => handle.remove();
      }
    })
    .catch(() => {
      // Ignore listener errors outside native container
    });

  return () => {
    removed = true;
    if (removeHandle) {
      void removeHandle();
    }
  };
}
