import { useState } from 'react';
import { CheckCircle2, Download, Smartphone, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide ? (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      data-testid="pwa-install-guide"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#11161F] border border-[#2A3548] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="AurumDesk"
              className="h-11 w-11 rounded-xl border border-[#2A3548] shrink-0"
            />
            <div>
              <h3 id="pwa-guide-title" className="text-sm font-semibold text-[#E6EDF3]">
                {t('pwa.guideTitle')}
              </h3>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">{t('pwa.guideSubtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label={t('pwa.close')}
            className="p-1 text-[#94A3B8] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-[#CBD5E1] leading-relaxed list-decimal ps-5">
          {isIOS ? (
            <>
              <li>{t('pwa.iosStep1')}</li>
              <li>{t('pwa.iosStep2')}</li>
              <li>{t('pwa.iosStep3')}</li>
            </>
          ) : (
            <>
              <li>{t('pwa.androidStep1')}</li>
              <li>{t('pwa.androidStep2')}</li>
              <li>{t('pwa.androidStep3')}</li>
            </>
          )}
        </ol>

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="w-full py-2.5 rounded-lg bg-[#D4A843] text-[#0B0E14] text-xs font-semibold hover:bg-[#E1B95A] transition-colors"
        >
          {t('pwa.gotIt')}
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    return (
      <>
        <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="AurumDesk Android App"
              className="h-12 w-12 rounded-xl border border-[#2A3548] shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('pwa.cardTitle')}</h2>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
                {isInstalled ? t('pwa.installedDesc') : t('pwa.cardDesc')}
              </p>
            </div>
          </div>

          {isInstalled ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981]/12 border border-[#10B981]/35 text-xs font-medium text-[#10B981] whitespace-nowrap shrink-0">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{t('pwa.installed')}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleTrigger}
              data-testid="pwa-install-card-btn"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4A843] text-[#0B0E14] text-xs font-semibold hover:bg-[#E1B95A] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{isInstallable ? t('pwa.installNow') : t('pwa.howToInstall')}</span>
            </button>
          )}
        </section>
        {guideModal}
      </>
    );
  }

  // Hide header/sidebar button when already running in standalone mode
  if (isInstalled) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={handleTrigger}
          data-testid="pwa-install-sidebar-btn"
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#D4A843]/12 hover:bg-[#D4A843]/20 border border-[#D4A843]/35 text-xs font-medium text-[#F2CF7E] transition-colors whitespace-nowrap"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#D4A843] shrink-0" aria-hidden="true" />
          <span className="truncate">{isInstallable ? t('pwa.installApp') : t('pwa.getAndroidApp')}</span>
        </button>
        {guideModal}
      </>
    );
  }

  // Header button only renders when Chromium fires beforeinstallprompt (keeps header clean!)
  if (!isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={install}
      data-testid="pwa-install-header-btn"
      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#0B0E14] hover:bg-[#E1B95A] transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{t('pwa.install')}</span>
    </button>
  );
}
