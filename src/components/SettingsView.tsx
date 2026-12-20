import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  FolderSearch,
  ImagePlus,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  AccentPreset,
  AppSettings,
  AudioQuality,
  BACKGROUND_PRESETS,
  COVER_ANIMATIONS,
  COVER_SHAPES,
  COVER_STICKERS,
  CustomTheme,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  EdgeScriptMode,
  EqPreset,
  FONT_PRESETS,
  LyricsAlign,
  LyricsGlow,
  LyricsSize,
  REVERB_PRESETS,
  RepeatMode,
  SHELL_FINISHES,
  SHELL_TEXTURES,
  SensitivityLevel,
  SortOption,
  VISUALIZER_MODES,
  VisualizerMode,
} from '../types/music';
import { CustomThemeBuilder } from './CustomThemeBuilder';
import { CoverStickerBadge } from './PinkBow';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  customThemes: CustomTheme[];
  localTrackCount: number;
  totalTrackCount: number;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onSaveCustomTheme: (theme: CustomTheme) => void;
  onApplyCustomTheme: (themeId: string) => void;
  onDeleteCustomTheme: (themeId: string) => void;
  onClearActiveCustomTheme: () => void;
  onImportClick: () => void;
  onScanFolder: () => void;
  onRescanLibrary: () => void;
  onClearLocalTracks: () => void;
  visualizerMode: VisualizerMode;
  onChangeVisualizerMode: (mode: VisualizerMode) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] ${
        checked
          ? 'bg-[var(--gp-accent)] border-[var(--gp-accent)]'
          : 'bg-[var(--gp-surface-subtle)] border-[var(--gp-border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function SegmentedChoice<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (val: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)]">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
            value === opt.id
              ? 'bg-[var(--gp-accent)] text-[#081018]'
              : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsView({
  settings,
  customThemes,
  localTrackCount,
  totalTrackCount,
  onUpdate,
  onSaveCustomTheme,
  onApplyCustomTheme,
  onDeleteCustomTheme,
  onClearActiveCustomTheme,
  onImportClick,
  onScanFolder,
  onRescanLibrary,
  onClearLocalTracks,
  visualizerMode,
  onChangeVisualizerMode,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedTelegram, setCopiedTelegram] = useState(false);
  const isFa = settings.language === 'fa';
  const activeSticker =
    settings.coverSticker !== 'none'
      ? settings.coverSticker
      : settings.showPinkBow
        ? 'bow'
        : 'none';

  const handleCopyTelegram = () => {
    try {
      void navigator.clipboard?.writeText('@BETA_PLAYLIST');
    } catch {
      // Clipboard API unavailable
    }
    setCopiedTelegram(true);
    window.setTimeout(() => setCopiedTelegram(false), 1800);
  };

  const handleBackgroundFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1440;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        onUpdate({
          customBackground: dataUrl,
          backgroundStyle: 'custom',
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col gap-5 animate-gp-in pb-4">
      <div>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--gp-text)]">
          {isFa ? 'تنظیمات' : 'Settings'}
        </h2>
        <p className="text-xs text-[var(--gp-text-secondary)] mt-0.5">
          {isFa
            ? 'ظاهر، زبان، پخش، کتابخانه محلی و حس لمسی برنامه را شخصی‌سازی کنید.'
            : 'Customize language, appearance, playback engine, local library, and touch feel.'}
        </p>
      </div>

      {/* Language Selector */}
      <section className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
            {isFa ? 'زبان برنامه' : 'Language'}
          </h3>
          <p className="text-xs text-[var(--gp-text-muted)] mt-0.5">
            {isFa
              ? 'زبان نمایش منوها، دکمه‌ها و پیام‌های برنامه را انتخاب کنید.'
              : 'Choose the display language for menus, controls, and notices.'}
          </p>
        </div>
        <SegmentedChoice<'en' | 'fa'>
          value={settings.language}
          options={[
            { id: 'en', label: 'English' },
            { id: 'fa', label: isFa ? 'فارسی' : 'Persian' },
          ]}
          onChange={(v) => onUpdate({ language: v })}
        />
      </section>

      {/* Background & Wallpaper */}
      <section className="glass-panel rounded-3xl p-5 space-y-5">
        <input
          ref={bgInputRef}
          type="file"
          accept="image/*"
          onChange={handleBackgroundFileChange}
          className="hidden"
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
              {isFa ? 'پس‌زمینه و تصویر زمینه' : 'Background & Wallpaper'}
            </h3>
            <p className="text-xs text-[var(--gp-text-muted)] mt-0.5">
              {isFa
                ? 'سبک محیطی، کاور آلبوم یا عکس دلخواه خود را انتخاب کنید.'
                : 'Choose an ambient style, dynamic album art, or your own photo.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-3.5 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <ImagePlus size={14} />
              {isFa ? 'آپلود عکس' : 'Upload Photo'}
            </button>
            {settings.customBackground && (
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    customBackground: undefined,
                    backgroundStyle:
                      settings.backgroundStyle === 'custom'
                        ? 'obsidian'
                        : settings.backgroundStyle,
                  })
                }
                aria-label={isFa ? 'حذف پس‌زمینه دلخواه' : 'Remove custom background'}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-rose-400 transition-colors"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {BACKGROUND_PRESETS.map((preset) => {
            const active = settings.backgroundStyle === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdate({ backgroundStyle: preset.id })}
                className={`group overflow-hidden rounded-2xl border text-left transition-all duration-150 ${
                  active
                    ? 'border-[var(--gp-accent)] ring-1 ring-inset ring-[var(--gp-accent)]/40'
                    : 'border-[var(--gp-border)] hover:border-[var(--gp-border-strong)]'
                }`}
              >
                <div
                  className="h-14 w-full transition-transform duration-200 group-hover:scale-[1.03]"
                  style={{ background: preset.preview }}
                />
                <div className="px-3 py-2 bg-[var(--gp-surface-subtle)] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate text-[var(--gp-text)]">
                    {isFa ? preset.faLabel : preset.label}
                  </span>
                </div>
              </button>
            );
          })}

          {settings.customBackground && (
            <button
              type="button"
              onClick={() => onUpdate({ backgroundStyle: 'custom' })}
              className={`group overflow-hidden rounded-2xl border text-left transition-all duration-150 ${
                settings.backgroundStyle === 'custom'
                  ? 'border-[var(--gp-accent)] ring-1 ring-inset ring-[var(--gp-accent)]/40'
                  : 'border-[var(--gp-border)] hover:border-[var(--gp-border-strong)]'
              }`}
            >
              <div
                className="h-14 w-full bg-cover bg-center"
                style={{ backgroundImage: `url(${settings.customBackground})` }}
              />
              <div className="px-3 py-2 bg-[var(--gp-surface-subtle)]">
                <span className="text-xs font-semibold truncate text-[var(--gp-text)]">
                  {isFa ? 'عکس دلخواه' : 'Custom Photo'}
                </span>
              </div>
            </button>
          )}
        </div>

        {(settings.backgroundStyle === 'custom' ||
          settings.backgroundStyle === 'artwork') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--gp-border)]">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[var(--gp-text)]">
                  {isFa ? 'تاری پس‌زمینه' : 'Background Blur'}
                </span>
                <span className="font-mono-num text-xs text-[var(--gp-text-muted)]">
                  {settings.backgroundBlur}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={1}
                value={settings.backgroundBlur}
                onChange={(e) => onUpdate({ backgroundBlur: Number(e.target.value) })}
                aria-label={isFa ? 'تاری پس‌زمینه' : 'Background blur'}
                className="gp-range w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[var(--gp-text)]">
                  {isFa ? 'تیرگی پس‌زمینه' : 'Background Dim'}
                </span>
                <span className="font-mono-num text-xs text-[var(--gp-text-muted)]">
                  {settings.backgroundDim}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={1}
                value={settings.backgroundDim}
                onChange={(e) => onUpdate({ backgroundDim: Number(e.target.value) })}
                aria-label={isFa ? 'تیرگی پس‌زمینه' : 'Background dim darkness'}
                className="gp-range w-full"
              />
            </div>
          </div>
        )}
      </section>

      {/* Custom Theme Creator */}
      <CustomThemeBuilder
        language={settings.language}
        themes={customThemes}
        activeThemeId={settings.activeCustomThemeId}
        onSaveTheme={onSaveCustomTheme}
        onApplyTheme={onApplyCustomTheme}
        onDeleteTheme={onDeleteCustomTheme}
        onClearActiveTheme={onClearActiveCustomTheme}
      />

      {/* Appearance */}
      <section className="glass-panel rounded-3xl p-5 space-y-5">
        <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
          {isFa ? 'ظاهر و بدنه پلیر' : 'Appearance & Player Finish'}
        </h3>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">{isFa ? 'تم برنامه' : 'Theme'}</p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'تغییر بین شیشه تیره ابسیدین و روشن یخی'
                : 'Switch between obsidian glass and frosted daylight'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)]">
            <button
              type="button"
              onClick={() => onUpdate({ theme: 'dark' })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-[var(--gp-accent)] text-[#081018]'
                  : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
              }`}
            >
              <Moon size={14} /> {isFa ? 'تیره' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ theme: 'light' })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                settings.theme === 'light'
                  ? 'bg-[var(--gp-accent)] text-[#081018]'
                  : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
              }`}
            >
              <Sun size={14} /> {isFa ? 'روشن' : 'Light'}
            </button>
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-[var(--gp-text)]">
                {isFa ? 'رنگ آیپاد (Now Playing)' : 'iPod Shell Color (Now Playing)'}
              </p>
              <p className="text-xs text-[var(--gp-text-muted)]">
                {isFa
                  ? 'فقط بدنه آیپاد و چرخ لمسی در بخش در حال پخش را تغییر می‌دهد'
                  : 'Only changes the iPod body & Click Wheel inside Now Playing'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gp-text)] cursor-pointer hover:bg-[var(--gp-surface-hover)] transition-colors shrink-0">
              <input
                type="color"
                value={settings.customShellColor || '#1e3a5f'}
                onChange={(e) =>
                  onUpdate({
                    shellFinish: 'custom',
                    customShellColor: e.target.value,
                  })
                }
                aria-label="Pick custom iPod shell color"
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span>{isFa ? 'رنگ دلخواه' : 'Custom Color'}</span>
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {SHELL_FINISHES.map((finish) => {
              const active = settings.shellFinish === finish.id;
              return (
                <button
                  key={finish.id}
                  type="button"
                  onClick={() => onUpdate({ shellFinish: finish.id })}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 ${
                    active
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)]'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full shrink-0 ring-1 ring-white/30"
                    style={{ background: finish.swatch }}
                  />
                  <span className="text-xs font-semibold truncate text-[var(--gp-text)]">
                    {isFa ? finish.faLabel : finish.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Shell Material Texture */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'بافت بدنه آیپاد' : 'Shell Material Texture'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'جنس سطح بدنه پخش‌کننده را بین صاف، مات، متالیک، شیشه‌ای یا کربن تغییر دهید'
                : 'Pick the chassis surface finish: smooth, matte, metallic, glass, or carbon'}
            </p>
          </div>
          <SegmentedChoice
            value={settings.shellTexture}
            onChange={(val) => onUpdate({ shellTexture: val })}
            options={SHELL_TEXTURES.map((t) => ({
              id: t.id,
              label: isFa ? t.faLabel : t.label,
            }))}
          />
        </div>

        {/* Glowing Click Wheel Ring */}
        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'نور دور چرخ لمسی' : 'Glowing Wheel Ring'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'حاشیه نورانی هماهنگ با رنگ تم اطراف چرخ آیپاد'
                : 'Accent-tinted luminous halo around the Click Wheel'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'نور دور چرخ لمسی' : 'Glowing click wheel ring'}
            checked={settings.wheelGlow}
            onChange={(v) => onUpdate({ wheelGlow: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'صفحه نمایش آیپاد' : 'iPod Display Screen'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'صفحه داخلی آیپاد را بین حالت تیره و سفید تغییر دهید'
                : 'Switch the iPod screen itself between classic dark and white LCD'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)]">
            <button
              type="button"
              onClick={() => onUpdate({ screenTheme: 'dark' })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                settings.screenTheme !== 'light'
                  ? 'bg-[var(--gp-accent)] text-[#081018]'
                  : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
              }`}
            >
              <Moon size={14} /> {isFa ? 'دارک مود' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ screenTheme: 'light' })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                settings.screenTheme === 'light'
                  ? 'bg-[var(--gp-accent)] text-[#081018]'
                  : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
              }`}
            >
              <Sun size={14} /> {isFa ? 'سفید' : 'White'}
            </button>
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'رنگ تاکیدی (Accent)' : 'Accent Color'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(Object.keys(ACCENT_COLORS) as AccentPreset[]).map((key) => {
              const item = ACCENT_COLORS[key];
              const active = settings.accentColor === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdate({ accentColor: key })}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 ${
                    active
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)]'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full shrink-0 ring-1 ring-white/30"
                    style={{ backgroundColor: item.swatch }}
                  />
                  <span className="text-xs font-semibold truncate text-[var(--gp-text)]">
                    {isFa ? item.faLabel : item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'فونت برنامه' : 'App Font'}
            </p>
            <span className="text-[11px] text-[var(--gp-text-muted)] font-mono-num">
              {isFa ? `${FONT_PRESETS.length} فونت` : `${FONT_PRESETS.length} fonts`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FONT_PRESETS.map((font) => {
              const active = settings.fontFamily === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => onUpdate({ fontFamily: font.id })}
                  className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 ${
                    active
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)]'
                  }`}
                >
                  <span className="text-[11px] font-semibold text-[var(--gp-text-secondary)] truncate w-full">
                    {isFa ? font.faLabel : font.label}
                  </span>
                  <span
                    dir={isFa ? 'rtl' : 'ltr'}
                    className="text-sm font-semibold text-[var(--gp-text)] truncate w-full"
                    style={{ fontFamily: font.previewFont }}
                  >
                    {isFa ? font.sample : font.enSample}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'شکل کاور (در حال پخش)' : 'Now Playing Cover Shape'}
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {COVER_SHAPES.map((shape) => {
              const active = settings.coverShape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => onUpdate({ coverShape: shape.id })}
                  className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? shape.faLabel : shape.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'انیمیشن کاور' : 'Cover Animation'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {COVER_ANIMATIONS.map((anim) => {
              const active = settings.coverAnimation === anim.id;
              return (
                <button
                  key={anim.id}
                  type="button"
                  onClick={() => onUpdate({ coverAnimation: anim.id })}
                  className={`flex flex-col items-center gap-0.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  <span>{isFa ? anim.faLabel : anim.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-[var(--gp-text)]">
                {isFa ? 'شدت تاری شیشه' : 'Glass Blur Intensity'}
              </span>
              <span className="font-mono-num text-xs text-[var(--gp-text-muted)]">
                {settings.glassBlur}px
              </span>
            </div>
            <input
              type="range"
              min={6}
              max={34}
              step={1}
              value={settings.glassBlur}
              onChange={(e) => onUpdate({ glassBlur: Number(e.target.value) })}
              aria-label={isFa ? 'شدت تاری شیشه' : 'Glass blur intensity'}
              className="gp-range w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-[var(--gp-text)]">
                {isFa ? 'شفافیت شیشه مات' : 'Glass Frost Opacity'}
              </span>
              <span className="font-mono-num text-xs text-[var(--gp-text-muted)]">
                {settings.glassOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={settings.glassOpacity}
              onChange={(e) => onUpdate({ glassOpacity: Number(e.target.value) })}
              aria-label={isFa ? 'شفافیت پنل شیشه‌ای' : 'Glass panel frost opacity'}
              className="gp-range w-full"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'انیمیشن‌های رابط کاربری' : 'Interface Animations'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'انتقال‌های نرم و تعاملات ظریف' : 'Smooth transitions & micro-interactions'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'فعال‌سازی انیمیشن‌ها' : 'Enable interface animations'}
            checked={settings.animationsEnabled}
            onChange={(v) => onUpdate({ animationsEnabled: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'چرخش کاور آلبوم' : 'Rotate Album Artwork'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'چرخش آرام وینیل هنگام پخش آهنگ' : 'Gentle vinyl rotation while playing'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'چرخش کاور هنگام پخش' : 'Rotate album artwork while playing'}
            checked={
              settings.coverAnimation === 'spin' ||
              settings.coverAnimation === 'gramophone'
            }
            onChange={(v) =>
              onUpdate({
                rotateArtwork: v,
                coverAnimation: v
                  ? settings.coverAnimation === 'none' ||
                    settings.coverAnimation === 'pulse' ||
                    settings.coverAnimation === 'float'
                    ? 'spin'
                    : settings.coverAnimation
                  : 'none',
              })
            }
          />
        </div>

        {/* Cover Sticker / Ornament Picker */}
        <div className="space-y-3 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex items-center gap-3">
            {activeSticker !== 'none' && (
              <CoverStickerBadge sticker={activeSticker} size="sm" className="rotate-[10deg] shrink-0" />
            )}
            <div>
              <p className="text-sm font-medium text-[var(--gp-text)]">
                {isFa ? 'استیکر گوشه کاور' : 'Cover Corner Sticker'}
              </p>
              <p className="text-xs text-[var(--gp-text-muted)]">
                {isFa
                  ? 'پاپیون، قلب، ستاره یا برچسب وینیل روی گوشه کاور آلبوم'
                  : 'Pin a bow, heart, star, or vinyl tag to album artwork corners'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COVER_STICKERS.map((st) => {
              const selected = activeSticker === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    onUpdate({
                      coverSticker: st.id,
                      showPinkBow: st.id === 'bow',
                    })
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all ${
                    selected
                      ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                      : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {st.id !== 'none' && (
                    <CoverStickerBadge sticker={st.id} size="sm" className="scale-[0.72] -mx-1" />
                  )}
                  {isFa ? st.faLabel : st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visualizer Style */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'مدل ویژوالایزر صدا' : 'Audio Visualizer Style'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'شکل امواج صدا در پخش‌کننده و رکوردر ویدیو'
                : 'Choose the visual style for the player and video recorder'}
            </p>
          </div>
          <SegmentedChoice
            value={visualizerMode}
            onChange={onChangeVisualizerMode}
            options={VISUALIZER_MODES.map((vz) => ({
              id: vz.id,
              label: isFa ? vz.faLabel : vz.label,
            }))}
          />
        </div>

        {/* Lyrics Styling */}
        <div className="space-y-3 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'شخصی‌سازی متن آهنگ' : 'Lyrics Appearance'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'اندازه، ترازبندی، شدت تار شدن خطوط کناری و درخشش خط فعال'
                : 'Customize size, alignment, blur depth, and active line glow'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--gp-text-secondary)]">
                {isFa ? 'اندازه متن' : 'Text Size'}
              </p>
              <SegmentedChoice<LyricsSize>
                value={settings.lyricsSize}
                onChange={(v) => onUpdate({ lyricsSize: v })}
                options={[
                  { id: 'sm', label: isFa ? 'کوچک' : 'Small' },
                  { id: 'md', label: isFa ? 'متوسط' : 'Medium' },
                  { id: 'lg', label: isFa ? 'بزرگ' : 'Large' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--gp-text-secondary)]">
                {isFa ? 'ترازبندی' : 'Alignment'}
              </p>
              <SegmentedChoice<LyricsAlign>
                value={settings.lyricsAlign}
                onChange={(v) => onUpdate({ lyricsAlign: v })}
                options={[
                  { id: 'center', label: isFa ? 'وسط‌چین' : 'Center' },
                  { id: 'start', label: isFa ? 'شروع خط' : 'Side' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--gp-text-secondary)]">
                {isFa ? 'درخشش خط فعال' : 'Active Line Glow'}
              </p>
              <SegmentedChoice<LyricsGlow>
                value={settings.lyricsGlow}
                onChange={(v) => onUpdate({ lyricsGlow: v })}
                options={[
                  { id: 'minimal', label: isFa ? 'ملایم' : 'Minimal' },
                  { id: 'soft', label: isFa ? 'نرم' : 'Soft' },
                  { id: 'strong', label: isFa ? 'قوی' : 'Strong' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'تار شدن خطوط غیرفعال' : 'Inactive Line Blur'}
                </span>
                <span className="font-mono-num text-[var(--gp-accent)] font-semibold" dir="ltr">
                  {settings.lyricsBlur} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={settings.lyricsBlur}
                onChange={(e) => onUpdate({ lyricsBlur: Number(e.target.value) })}
                aria-label={isFa ? 'شدت تار شدن متن' : 'Inactive lyrics blur'}
                className="gp-range w-full"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Playback */}
      <section className="glass-panel rounded-3xl p-5 space-y-5">
        <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
          {isFa ? 'پخش صدا' : 'Playback'}
        </h3>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'پخش تصادفی پیش‌فرض' : 'Default Shuffle'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'پخش جلسات جدید به صورت تصادفی' : 'Shuffle new playback sessions automatically'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'پخش تصادفی پیش‌فرض' : 'Default shuffle'}
            checked={settings.defaultShuffle}
            onChange={(v) => onUpdate({ defaultShuffle: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'حالت تکرار پیش‌فرض' : 'Default Repeat Mode'}
          </p>
          <SegmentedChoice<RepeatMode>
            value={settings.defaultRepeat}
            options={[
              { id: 'off', label: isFa ? 'خاموش' : 'Off' },
              { id: 'all', label: isFa ? 'همه' : 'All' },
              { id: 'one', label: isFa ? 'تکی' : 'One' },
            ]}
            onChange={(v) => onUpdate({ defaultRepeat: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'کیفیت صدا' : 'Audio Quality'}
          </p>
          <SegmentedChoice<AudioQuality>
            value={settings.audioQuality}
            options={[
              { id: 'studio', label: isFa ? 'استودیو' : 'Studio' },
              { id: 'high', label: isFa ? 'بالا' : 'High' },
              { id: 'balanced', label: isFa ? 'متعادل' : 'Balanced' },
            ]}
            onChange={(v) => onUpdate({ audioQuality: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'پخش بدون وقفه' : 'Gapless Playback'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'کاهش سکوت بین آهنگ‌های صف پخش' : 'Minimize silence between queued tracks'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'پخش بدون وقفه' : 'Gapless playback'}
            checked={settings.gaplessPlayback}
            onChange={(v) => onUpdate({ gaplessPlayback: v })}
          />
        </div>

        {/* Playback Speed & Pitch */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--gp-text)]">
              {isFa ? 'سرعت پخش' : 'Playback Speed'}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[var(--gp-accent)]">
              {settings.playbackSpeed.toFixed(2)}×
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={settings.playbackSpeed}
            onChange={(e) => onUpdate({ playbackSpeed: Number(e.target.value) })}
            aria-label={isFa ? 'سرعت پخش' : 'Playback speed'}
            className="gp-range w-full"
          />
          <div className="flex flex-wrap gap-1.5">
            {[0.75, 0.85, 1.0, 1.25, 1.5, 2.0].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onUpdate({ playbackSpeed: rate })}
                className={`rounded-lg px-2.5 py-1 text-xs font-mono-num font-semibold transition-colors ${
                  Math.abs(settings.playbackSpeed - rate) < 0.01
                    ? 'bg-[var(--gp-accent)] text-[#081018]'
                    : 'border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'تغییر گام صدا با سرعت' : 'Speed Changes Pitch'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'افکت نوار وینیل هنگام تغییر سرعت پخش'
                : 'Slowed+Reverb / Nightcore tape pitch effect when speed changes'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'اتصال گام به سرعت پخش' : 'Link pitch to playback speed'}
            checked={!settings.preservePitch}
            onChange={(v) => onUpdate({ preservePitch: !v })}
          />
        </div>

        {/* Bass Booster */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--gp-text)]">
              {isFa ? 'تقویت بیس' : 'Bass Booster'}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[var(--gp-accent)]">
              {settings.bassBoostDb > 0 ? `+${settings.bassBoostDb} dB` : isFa ? 'خاموش' : 'Off'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={settings.bassBoostDb}
            onChange={(e) => onUpdate({ bassBoostDb: Number(e.target.value) })}
            aria-label={isFa ? 'تقویت بیس' : 'Bass booster'}
            className="gp-range w-full"
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              { db: 0, label: isFa ? 'خاموش' : 'Off' },
              { db: 6, label: isFa ? 'ملایم (+6 dB)' : 'Soft (+6 dB)' },
              { db: 12, label: isFa ? 'عمیق (+12 dB)' : 'Deep (+12 dB)' },
              { db: 18, label: isFa ? 'قوی (+18 dB)' : 'Heavy (+18 dB)' },
              { db: 24, label: isFa ? 'حداکثر (+24 dB)' : 'Max (+24 dB)' },
            ].map((item) => (
              <button
                key={item.db}
                type="button"
                onClick={() => onUpdate({ bassBoostDb: item.db })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  settings.bassBoostDb === item.db
                    ? 'bg-[var(--gp-accent)] text-[#081018]'
                    : 'border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* 5-Band Equalizer */}
        <div className="space-y-3 pt-3 border-t border-[var(--gp-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-[var(--gp-text)]">
                {isFa ? 'اکولایزر ۵ بانده' : '5-Band Equalizer'}
              </p>
              <p className="text-xs text-[var(--gp-text-muted)]">
                {isFa
                  ? 'تنظیم دقیق فرکانس‌ها یا انتخاب از پریست‌های آماده'
                  : 'Shape frequencies with presets or fine-tune each band'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ eqPreset: 'flat', eqBands: [0, 0, 0, 0, 0] })}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] transition-colors"
            >
              <RotateCcw size={11} /> {isFa ? 'ریست' : 'Reset'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as EqPreset[]).map((presetKey) => {
              const item = EQ_PRESETS[presetKey];
              const active = settings.eqPreset === presetKey;
              return (
                <button
                  key={presetKey}
                  type="button"
                  onClick={() => {
                    if (presetKey === 'custom') {
                      onUpdate({ eqPreset: 'custom' });
                    } else {
                      onUpdate({ eqPreset: presetKey, eqBands: [...item.bands] as [number, number, number, number, number] });
                    }
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? item.faLabel : item.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-5 gap-2 pt-1" dir="ltr">
            {EQ_BAND_LABELS.map((freqLabel, idx) => {
              const val = settings.eqBands[idx] ?? 0;
              return (
                <div
                  key={freqLabel}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] py-2.5 px-1"
                >
                  <span className="font-mono-num text-[10px] font-semibold text-[var(--gp-accent)]">
                    {val > 0 ? `+${val}` : val}dB
                  </span>
                  <div className="h-24 flex items-center justify-center">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={val}
                      onChange={(e) => {
                        const next = [...settings.eqBands] as [number, number, number, number, number];
                        next[idx] = Number(e.target.value);
                        onUpdate({ eqPreset: 'custom', eqBands: next });
                      }}
                      aria-label={`EQ ${freqLabel}`}
                      className="gp-range w-20 -rotate-90"
                    />
                  </div>
                  <span className="font-mono-num text-[9.5px] text-[var(--gp-text-muted)]">
                    {freqLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Space & Reverb Effects */}
        <div className="space-y-3 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'افکت فضا و ریورب' : 'Space & Reverb'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'حالت اتاق، سالن یا Lo-Fi (عالی برای ترکیب با تغییر سرعت Slowed + Reverb)'
                : 'Add room, hall, or vintage Lo-Fi warmth (great with slowed speed)'}
            </p>
          </div>
          <SegmentedChoice
            value={settings.reverbPreset}
            onChange={(v) => onUpdate({ reverbPreset: v })}
            options={REVERB_PRESETS.map((r) => ({
              id: r.id,
              label: isFa ? r.faLabel : r.label,
            }))}
          />
          {settings.reverbPreset !== 'off' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'شدت ریورب' : 'Reverb Mix'}
                </span>
                <span className="font-mono-num text-[var(--gp-accent)] font-semibold" dir="ltr">
                  {settings.reverbMix}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.reverbMix}
                onChange={(e) => onUpdate({ reverbMix: Number(e.target.value) })}
                aria-label={isFa ? 'شدت ریورب' : 'Reverb mix'}
                className="gp-range w-full"
              />
            </div>
          )}
        </div>
      </section>

      {/* Interaction (Click Wheel & Niagara Edge Scroll) */}
      <section className="glass-panel rounded-3xl p-5 space-y-5">
        <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
          {isFa ? 'تعامل و لمس' : 'Interaction'}
        </h3>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'لرزش لمسی (Haptic)' : 'Haptic Feedback'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'لرزش ظریف در دستگاه‌های پشتیبانی‌شده' : 'Subtle vibration on supported touch devices'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'لرزش لمسی' : 'Haptic feedback'}
            checked={settings.hapticFeedback}
            onChange={(v) => onUpdate({ hapticFeedback: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'صدای تیک چرخ لمسی' : 'Click Wheel Acoustic Tick'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'صدای کلیک مکانیکی کلاسیک هنگام چرخش' : 'Classic subtle mechanical click while rotating'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'صدای تیک چرخ لمسی' : 'Click wheel acoustic tick'}
            checked={settings.clickWheelSound}
            onChange={(v) => onUpdate({ clickWheelSound: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'حساسیت چرخ لمسی' : 'Click Wheel Sensitivity'}
          </p>
          <SegmentedChoice<SensitivityLevel>
            value={settings.clickWheelSensitivity}
            options={[
              { id: 'low', label: isFa ? 'کم' : 'Low' },
              { id: 'medium', label: isFa ? 'متوسط' : 'Medium' },
              { id: 'high', label: isFa ? 'زیاد' : 'High' },
            ]}
            onChange={(v) => onUpdate({ clickWheelSensitivity: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'حساسیت اسکرول کناری' : 'Edge Scroll Sensitivity'}
          </p>
          <SegmentedChoice<SensitivityLevel>
            value={settings.edgeScrollSensitivity}
            options={[
              { id: 'low', label: isFa ? 'کم' : 'Low' },
              { id: 'medium', label: isFa ? 'متوسط' : 'Medium' },
              { id: 'high', label: isFa ? 'زیاد' : 'High' },
            ]}
            onChange={(v) => onUpdate({ edgeScrollSensitivity: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--gp-border)]">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'الفبای نوار کناری' : 'Alphabetical Index Script'}
          </p>
          <SegmentedChoice<EdgeScriptMode>
            value={settings.edgeAlphabetMode}
            options={[
              { id: 'auto', label: isFa ? 'خودکار' : 'Auto' },
              { id: 'en', label: isFa ? 'انگلیسی A–Z' : 'English A–Z' },
              { id: 'fa', label: isFa ? 'فارسی آ–ی' : 'Persian' },
            ]}
            onChange={(v) => onUpdate({ edgeAlphabetMode: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--gp-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'نمایش نوار الفبای کناری' : 'Show Right-Edge Scroller'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa ? 'پرش سریع الفبایی در لیست کتابخانه' : 'Alphabetical quick-jump rail in library lists'}
            </p>
          </div>
          <ToggleSwitch
            label={isFa ? 'نمایش نوار الفبای کناری' : 'Show right-edge scroller'}
            checked={settings.showEdgeIndex}
            onChange={(v) => onUpdate({ showEdgeIndex: v })}
          />
        </div>
      </section>

      {/* Library */}
      <section className="glass-panel rounded-3xl p-5 space-y-5">
        <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
          {isFa ? 'کتابخانه' : 'Library'}
        </h3>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-[var(--gp-text)]">
            {isFa ? 'مرتب‌سازی پیش‌فرض' : 'Default Sort Order'}
          </p>
          <SegmentedChoice<SortOption>
            value={settings.sortBy}
            options={[
              { id: 'title-asc', label: isFa ? 'عنوان صعودی' : 'Title A–Z' },
              { id: 'title-desc', label: isFa ? 'عنوان نزولی' : 'Title Z–A' },
              { id: 'artist-asc', label: isFa ? 'خواننده' : 'Artist' },
              { id: 'album-asc', label: isFa ? 'آلبوم' : 'Album' },
              { id: 'recent', label: isFa ? 'جدیدترین' : 'Newest' },
            ]}
            onChange={(v) => onUpdate({ sortBy: v })}
          />
        </div>

        <div className="pt-3 border-t border-[var(--gp-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--gp-text)]">
              {isFa ? 'فهرست حافظه محلی' : 'Local Storage Index'}
            </p>
            <p className="text-xs text-[var(--gp-text-muted)] font-mono-num">
              {isFa
                ? `${totalTrackCount} آهنگ کل · ${localTrackCount} وارد شده از دستگاه`
                : `${totalTrackCount} total tracks · ${localTrackCount} imported locally`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onScanFolder}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-3.5 text-xs font-semibold text-[#081018] whitespace-nowrap shrink-0"
            >
              <FolderSearch size={14} /> {isFa ? 'اسکن کامل پوشه' : 'Scan Full Folder'}
            </button>
            <button
              type="button"
              onClick={onImportClick}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3.5 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] whitespace-nowrap shrink-0"
            >
              <Upload size={14} /> {isFa ? 'افزودن فایل' : 'Import Audio'}
            </button>
            <button
              type="button"
              onClick={onRescanLibrary}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3.5 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] whitespace-nowrap shrink-0"
            >
              <RefreshCw size={14} /> {isFa ? 'بروزرسانی' : 'Rescan'}
            </button>
            {localTrackCount > 0 && (
              <button
                type="button"
                onClick={onClearLocalTracks}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
              >
                <Trash2 size={14} /> {isFa ? 'پاک کردن فایل‌های واردشده' : 'Clear Imported'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
              {isFa ? 'پشتیبان‌گیری و بازیابی' : 'Backup & Restore'}
            </h3>
            <p className="text-xs text-[var(--gp-text-muted)] mt-0.5">
              {isFa
                ? 'تمامی تنظیمات، تم‌های سفارشی، پلی‌لیست‌ها و علاقه‌مندی‌ها را در یک فایل ذخیره یا بازیابی کنید.'
                : 'Export or restore all settings, custom themes, playlists, and favorites in one JSON file.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-3.5 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Download size={14} /> {isFa ? 'دانلود بکاپ' : 'Export Backup'}
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3.5 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] whitespace-nowrap shrink-0"
            >
              <FileUp size={14} /> {isFa ? 'بازیابی از فایل' : 'Import Backup'}
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onImportBackup(file);
              }}
            />
          </div>
        </div>
      </section>

      {/* About & Telegram Channel */}
      <section className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/app-icon.png"
              alt="BETA POD icon"
              className="h-14 w-14 rounded-2xl shadow-lg shrink-0"
              draggable={false}
            />
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
                {isFa ? 'درباره بتا پاد' : 'About BETA POD'}
              </h3>
              <p dir={isFa ? 'rtl' : 'ltr'} className="text-sm font-medium text-[var(--gp-accent)] mt-0.5">
                {isFa ? 'ساخته شده توسط BETA' : 'Made by BETA'}
              </p>
              <p dir={isFa ? 'rtl' : 'ltr'} className="text-xs text-[var(--gp-text-muted)] mt-0.5">
                {isFa
                  ? 'تمامی حقوق این اپلیکیشن متعلق به BETA است و انتشار یا استفاده‌ی متن‌باز مجاز نیست.'
                  : 'All rights to this application belong to BETA. Redistribution or open-source use is not permitted.'}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <PWAInstallButton compact language={settings.language} />
            <span className="text-[11px] font-mono-num text-[var(--gp-text-muted)]">
              {isFa
                ? `© ${new Date().getFullYear()} BETA · تمامی حقوق محفوظ است`
                : `© ${new Date().getFullYear()} BETA · All Rights Reserved`}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--gp-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gp-accent-soft)] text-[var(--gp-accent)] shrink-0">
              <Send size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--gp-text)] truncate">
                {isFa ? 'کانال تلگرام' : 'Telegram Channel'}
              </p>
              <p className="font-mono-num text-xs text-[var(--gp-accent)] truncate">
                @BETA_PLAYLIST
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyTelegram}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
            >
              {copiedTelegram ? (
                <>
                  <Check size={13} className="text-[var(--gp-accent)]" />
                  {isFa ? 'کپی شد' : 'Copied'}
                </>
              ) : (
                <>
                  <Copy size={13} />
                  {isFa ? 'کپی' : 'Copy'}
                </>
              )}
            </button>
            <a
              href="https://t.me/BETA_PLAYLIST"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-3.5 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <ExternalLink size={13} />
              {isFa ? 'باز کردن تلگرام' : 'Open Telegram'}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
