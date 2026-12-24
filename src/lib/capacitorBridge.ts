import { Capacitor } from '@capacitor/core';

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export interface NativeLifecycleHandlers {
  onResume?: () => void;
  onNetworkChange?: (connected: boolean) => void;
  onBackButton?: () => boolean; // return true if handled internally
}

/**
 * Initializes Capacitor native Android plugins safely (no-op in standard web browsers).
 */
export async function initCapacitorBridge(handlers: NativeLifecycleHandlers): Promise<() => void> {
  if (!isNativePlatform()) return () => {};

  const cleanups: Array<() => void> = [];

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#06070A' });
  } catch {
    // Plugin unavailable in current WebView build
  }

  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    // Ignore splash hide errors
  }

  try {
    const { App } = await import('@capacitor/app');
    const stateHandle = await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handlers.onResume?.();
    });
    cleanups.push(() => void stateHandle.remove());

    const backHandle = await App.addListener('backButton', ({ canGoBack }) => {
      const handled = handlers.onBackButton?.() ?? false;
      if (!handled) {
        if (canGoBack) {
          window.history.back();
        } else {
          void App.exitApp();
        }
      }
    });
    cleanups.push(() => void backHandle.remove());
  } catch {
    // App plugin unavailable
  }

  try {
    const { Network } = await import('@capacitor/network');
    const status = await Network.getStatus();
    handlers.onNetworkChange?.(status.connected);
    const netHandle = await Network.addListener('networkStatusChange', (s) => {
      handlers.onNetworkChange?.(s.connected);
    });
    cleanups.push(() => void netHandle.remove());
  } catch {
    // Network plugin unavailable
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    }
  };
}

/**
 * Schedules an immediate Android local notification when running inside Capacitor.
 */
export async function sendNativeNotification(title: string, body: string, id?: number): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: id ?? Math.floor(Date.now() % 2_000_000_000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 100) },
          smallIcon: 'ic_stat_osama',
        },
      ],
    });
  } catch {
    // Ignore local notification errors
  }
}
