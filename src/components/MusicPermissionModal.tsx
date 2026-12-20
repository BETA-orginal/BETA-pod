import { AlertCircle, FolderSearch, Loader2, Music2, ShieldCheck } from 'lucide-react';
import { AppLanguage } from '../types/music';

export interface MusicScanProgress {
  active: boolean;
  phase: 'walking' | 'importing';
  foldersScanned: number;
  filesFound: number;
  imported: number;
  totalToImport: number;
}

interface MusicPermissionModalProps {
  open: boolean;
  language: AppLanguage;
  scanProgress: MusicScanProgress;
  permissionDenied?: boolean;
  onScanAllMusic: () => void;
  onAllowFiles: () => void;
  onCancelScan?: () => void;
  onDismiss: () => void;
}

/**
 * First-launch frosted-glass permission sheet prompting the user to grant
 * full folder/storage access so BETA POD can recursively scan all music on the phone.
 */
export function MusicPermissionModal({
  open,
  language,
  scanProgress,
  permissionDenied = false,
  onScanAllMusic,
  onAllowFiles,
  onCancelScan,
  onDismiss,
}: MusicPermissionModalProps) {
  if (!open) return null;

  const isFa = language === 'fa';
  const dir = isFa ? 'rtl' : 'ltr';
  const isScanning = scanProgress.active;
  const pct =
    scanProgress.phase === 'importing' && scanProgress.totalToImport > 0
      ? Math.round((scanProgress.imported / scanProgress.totalToImport) * 100)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="beta-pod-perm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-gp-in"
    >
      <div className="glass-device relative overflow-hidden w-full max-w-sm rounded-[28px] p-6 flex flex-col items-center text-center gap-5 shadow-2xl">
        {/* Diagonal glass reflection sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(120deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 45%, rgba(255,255,255,0) 45.4%)',
          }}
        />

        <img
          src="/app-icon.png"
          alt="BETA POD"
          className="relative z-10 h-20 w-20 rounded-2xl shadow-xl shrink-0"
          draggable={false}
        />

        <div className="relative z-10 space-y-2.5 w-full">
          <p className="font-display text-[11px] font-semibold tracking-[0.2em] text-[var(--gp-accent)]">
            BETA POD
          </p>
          <h2
            id="beta-pod-perm-title"
            className="font-display text-xl font-semibold text-[var(--gp-text)]"
          >
            {isScanning
              ? isFa
                ? 'در حال اسکن موزیک‌های دستگاه...'
                : 'Scanning Device Music...'
              : isFa
                ? 'دسترسی کامل به موزیک‌ها'
                : 'Allow Full Music Access'}
          </h2>
          <p dir={dir} className="text-[13px] leading-relaxed text-[var(--gp-text-secondary)]">
            {isScanning
              ? isFa
                ? 'در حال جستجو و افزودن تمام آهنگ‌های پیدا شده به پلیر هستیم، لطفاً چند لحظه صبر کنید.'
                : 'Finding and adding all discovered songs to your player. Please wait a moment.'
              : isFa
                ? 'برای پیدا کردن و پخش تمام آهنگ‌های گوشی، یک‌بار پوشه اصلی حافظه یا Music را انتخاب کنید تا همه زیرپوشه‌ها به‌صورت خودکار اسکن و اضافه شوند.'
                : 'Select your main storage or Music folder once so all subfolders are automatically scanned and added to the player.'}
          </p>

          {!isScanning && permissionDenied && (
            <div
              dir={dir}
              role="alert"
              className={`mt-2 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-200 ${
                isFa ? 'text-right' : 'text-left'
              }`}
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-300" />
              <span>
                {isFa
                  ? 'در صورت اسکن نکردن خودکار باید به صورت دستی وارد کنید'
                  : 'If automatic scanning is denied, you will need to import songs manually.'}
              </span>
            </div>
          )}

          {!isScanning && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)] px-3 py-1.5 text-[11px] text-[var(--gp-text-muted)]">
              <ShieldCheck size={13} className="text-[var(--gp-accent)] shrink-0" />
              <span>
                {isFa ? 'کاملاً خصوصی · روی دستگاه شما می‌ماند' : '100% private · stays on your device'}
              </span>
            </div>
          )}

          {isScanning && (
            <div
              dir={dir}
              className={`mt-2 w-full rounded-2xl border border-[var(--gp-border)] bg-[var(--gp-surface)] p-3.5 space-y-2.5 ${
                isFa ? 'text-right' : 'text-left'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium text-[var(--gp-text)]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-[var(--gp-accent)]" />
                  {scanProgress.phase === 'walking'
                    ? isFa
                      ? 'در حال اسکن پوشه‌ها...'
                      : 'Scanning folders...'
                    : isFa
                      ? 'در حال افزودن موزیک‌ها...'
                      : 'Importing tracks...'}
                </span>
                {pct !== null && <span className="font-mono-num text-[var(--gp-accent)]">{pct}%</span>}
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--gp-surface-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--gp-accent)] transition-all duration-200"
                  style={{ width: pct !== null ? `${Math.max(6, pct)}%` : '45%' }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--gp-text-muted)] font-mono-num">
                <span>
                  {isFa ? `پوشه‌ها: ${scanProgress.foldersScanned}` : `Folders: ${scanProgress.foldersScanned}`}
                </span>
                <span>
                  {scanProgress.phase === 'walking'
                    ? isFa
                      ? `آهنگ‌های پیدا شده: ${scanProgress.filesFound}`
                      : `Found: ${scanProgress.filesFound}`
                    : `${scanProgress.imported} / ${scanProgress.totalToImport}`}
                </span>
              </div>

              {onCancelScan && (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="w-full min-h-[36px] rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-xs font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] transition-colors"
                >
                  {isFa ? 'توقف و رفتن به پلیر' : 'Stop & Go to Player'}
                </button>
              )}
            </div>
          )}
        </div>

        {!isScanning && (
          <div className="relative z-10 w-full flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={onScanAllMusic}
              dir={dir}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--gp-accent)] px-4 text-sm font-semibold text-[#081018] hover:opacity-90 transition-opacity"
            >
              <FolderSearch size={17} />
              {isFa ? 'دسترسی و اسکن کامل موزیک‌ها' : 'Grant Access & Scan All Music'}
            </button>

            <button
              type="button"
              onClick={onAllowFiles}
              dir={dir}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold transition-colors ${
                permissionDenied
                  ? 'border border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                  : 'border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
              }`}
            >
              <Music2 size={15} className={permissionDenied ? 'text-amber-300' : 'text-[var(--gp-accent)]'} />
              {isFa ? 'انتخاب دستی فایل‌های صوتی' : 'Import Audio Files Manually'}
            </button>

            <button
              type="button"
              onClick={onDismiss}
              dir={dir}
              className="min-h-[40px] w-full rounded-xl text-xs font-medium text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] transition-colors"
            >
              {isFa ? 'فعلاً نه' : 'Not Now'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
