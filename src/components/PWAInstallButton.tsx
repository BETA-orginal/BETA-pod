import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppLanguage } from '../types/music';

interface PWAInstallButtonProps {
  compact?: boolean;
  language?: AppLanguage;
}

export function PWAInstallButton({ compact = false, language = 'en' }: PWAInstallButtonProps) {
  const isFa = language === 'fa';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--gp-accent)] font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[34px] px-3 text-xs' : 'min-h-[40px] px-4 text-xs'
        }`}
      >
        <Download size={compact ? 13 : 14} />
        {isFa ? 'نصب برنامه' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[34px] px-3 text-xs' : 'min-h-[40px] px-4 text-xs'
          }`}
        >
          <Share size={compact ? 13 : 14} className="text-[var(--gp-accent)]" />
          {isFa ? 'نصب روی iOS' : 'Install on iOS'}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isFa ? 'نصب بتا پاد روی iOS' : 'Install BETA POD on iOS'}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-gp-in"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="glass-device w-full max-w-sm rounded-3xl p-5 flex flex-col gap-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              dir={isFa ? 'rtl' : 'ltr'}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/app-icon.png"
                    alt="BETA POD"
                    className="h-10 w-10 rounded-xl shadow-md shrink-0"
                  />
                  <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
                    {isFa ? 'نصب بتا پاد' : 'Install BETA POD'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={isFa ? 'بستن' : 'Close'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-[var(--gp-text)]"
                >
                  <X size={16} />
                </button>
              </div>
              <p dir={isFa ? 'rtl' : 'ltr'} className="text-xs leading-relaxed text-[var(--gp-text-secondary)]">
                {isFa ? (
                  <>
                    ۱. در مرورگر Safari دکمه‌ی <strong>Share</strong> را بزنید.
                    <br />
                    ۲. گزینه‌ی <strong>Add to Home Screen</strong> را انتخاب کنید تا آیکون برنامه روی صفحه‌ی اصلی قرار بگیرد.
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari.
                    <br />
                    2. Select <strong>Add to Home Screen</strong> to add the app icon to your home screen.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[40px] w-full rounded-xl bg-[var(--gp-accent)] text-xs font-semibold text-[#081018]"
              >
                {isFa ? 'بستن' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
