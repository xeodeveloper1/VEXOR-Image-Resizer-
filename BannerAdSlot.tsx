import React, { useEffect, useState } from 'react';
import { BANNER_AD_UNIT_ID_ANDROID, IS_TESTING_MODE, isNativeAdsAvailable } from '../services/adService';
import { Sparkles, ShieldCheck } from 'lucide-react';

interface BannerAdSlotProps {
  className?: string;
}

export const BannerAdSlot: React.FC<BannerAdSlotProps> = ({ className = '' }) => {
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const loadBanner = async () => {
      if (isNativeAdsAvailable()) {
        try {
          // Native AdMob bridge integration
          const bridge = window.AdMob || window.Capacitor?.Plugins?.AdMob;
          if (bridge?.showBanner) {
            await bridge.showBanner({
              adId: BANNER_AD_UNIT_ID_ANDROID,
              position: 'BOTTOM_CENTER',
              size: 'BANNER',
              margin: 0,
              testing: IS_TESTING_MODE
            });
            setIsLoaded(true);
            return;
          }
        } catch (err) {
          console.warn('Native banner ad load fallback:', err);
        }
      }
      // Web preview simulated test banner display
      setIsLoaded(true);
    };

    loadBanner();
  }, []);

  return (
    <div className={`w-full bg-slate-950/90 border-t border-slate-800 py-2 px-3 flex items-center justify-between text-[11px] text-slate-400 select-none shrink-0 shadow-inner ${className}`}>
      <div className="flex items-center space-x-2 truncate">
        <span className="bg-amber-500/20 text-amber-400 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5" /> TEST BANNER AD
        </span>
        <span className="truncate text-slate-300 font-mono text-[10px]">
          ID: {BANNER_AD_UNIT_ID_ANDROID}
        </span>
      </div>
      <div className="flex items-center space-x-1.5 text-[10px] text-emerald-400 shrink-0 font-medium">
        <ShieldCheck className="w-3 h-3" />
        <span>{isLoaded ? 'Active (Non-Intrusive)' : 'Loading...'}</span>
      </div>
    </div>
  );
};
