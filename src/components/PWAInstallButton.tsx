import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { AppSettings } from '../types';
import { tr } from '../utils/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallButtonProps {
  languageMode: AppSettings['languageMode'];
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ languageMode }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const t = (kh: string, en: string) => tr(languageMode, kh, en);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (isInstalled) {
    return null;
  }

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 backdrop-blur-md border border-amber-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition whitespace-nowrap shrink-0 cursor-pointer"
        title={t('ដំឡើងកម្មវិធីលើទូរស័ព្ទ', 'Install App to Home Screen')}
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{t('ដំឡើងកម្មវិធី', 'Install App')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 backdrop-blur-md border border-amber-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition whitespace-nowrap shrink-0 cursor-pointer"
          title={t('ដំឡើងលើអេក្រង់ទូរស័ព្ទ', 'Add to Home Screen')}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">{t('ដាក់លើអេក្រង់', 'Add Icon')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/65 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl glass-panel p-5 text-slate-900 dark:text-slate-200">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt={t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
                    className="w-12 h-12 rounded-xl object-cover ring-1 ring-amber-400/40 shrink-0"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('ដាក់និមិត្តសញ្ញាលើអេក្រង់ទូរស័ព្ទ', 'Add App Icon to Home Screen')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
                  aria-label={t('បិទ', 'Close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-300 glass-subpanel rounded-xl p-3.5">
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    {t('ចុចប៊ូតុង Share', 'Tap the Share button')}{' '}
                    <Share className="inline w-3.5 h-3.5 text-amber-600 dark:text-amber-400 mx-0.5" />{' '}
                    {t('នៅខាងក្រោម Safari។', 'in the Safari toolbar.')}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    {t(
                      'រំកិលចុះក្រោម រួចចុច "Add to Home Screen"។',
                      'Scroll down and tap "Add to Home Screen".'
                    )}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black py-2 text-xs font-bold shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] transition cursor-pointer"
              >
                {t('យល់ព្រម', 'Got it')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
