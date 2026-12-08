export const ADMOB_APP_ID_ANDROID = 'ca-app-pub-3940256099942544~3347511713';
export const BANNER_AD_UNIT_ID_ANDROID = 'ca-app-pub-3940256099942544/6300978111';
export const INTERSTITIAL_AD_UNIT_ID_ANDROID = 'ca-app-pub-3940256099942544/1033173712';
export const IS_TESTING_MODE = true;

export function isNativeAdsAvailable(): boolean {
  return typeof window !== 'undefined' && (
    !!window.AdMob ||
    !!window.Capacitor?.Plugins?.AdMob
  );
}

export async function initAdMobSDK(): Promise<void> {
  try {
    if (window.AdMob?.initialize) {
      await window.AdMob.initialize({ appId: ADMOB_APP_ID_ANDROID });
    } else if (window.Capacitor?.Plugins?.AdMob?.initialize) {
      await window.Capacitor.Plugins.AdMob.initialize({ appId: ADMOB_APP_ID_ANDROID });
    }
  } catch (err) {
    console.warn('AdMob SDK initialization note:', err);
  }
}
