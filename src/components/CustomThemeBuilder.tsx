import { useState } from 'react';
import { Check, Palette, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { AppLanguage, CustomTheme, ThemeMode } from '../types/music';

interface CustomThemeBuilderProps {
  language: AppLanguage;
  themes: CustomTheme[];
  activeThemeId?: string | null;
  onSaveTheme: (theme: CustomTheme) => void;
  onApplyTheme: (themeId: string) => void;
  onDeleteTheme: (themeId: string) => void;
  onClearActiveTheme: () => void;
}

const DEFAULT_DRAFT = {
  name: '',
  mode: 'dark' as ThemeMode,
  bgColor: '#0c111d',
  accentColor: '#7dd3fc',
  textColor: '#f5f7fb',
  glassColor: '#dbeafe',
  shellColor: '#1b2230',
  wheelColor: '#2e384b',
  glassBlur: 22,
  glassOpacity: 45,
};

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-3 py-2 cursor-pointer hover:bg-[var(--gp-surface-hover)] transition-colors">
      <div className="min-w-0">
        <p className="text-xs font-medium text-[var(--gp-text)] truncate">{label}</p>
        <p className="font-mono-num text-[10.5px] text-[var(--gp-text-muted)] uppercase">
          {value}
        </p>
      </div>
      <span
        className="relative h-7 w-7 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/25"
        style={{ backgroundColor: value }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label={label}
        />
      </span>
    </label>
  );
}

export function CustomThemeBuilder({
  language,
  themes,
  activeThemeId,
  onSaveTheme,
  onApplyTheme,
  onDeleteTheme,
  onClearActiveTheme,
}: CustomThemeBuilderProps) {
  const isFa = language === 'fa';
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(DEFAULT_DRAFT);

  const openNew = () => {
    setEditingId(null);
    setDraft(DEFAULT_DRAFT);
    setBuilderOpen(true);
  };

  const openEdit = (theme: CustomTheme) => {
    setEditingId(theme.id);
    setDraft({
      name: theme.name,
      mode: theme.mode,
      bgColor: theme.bgColor,
      accentColor: theme.accentColor,
      textColor: theme.textColor,
      glassColor: theme.glassColor,
      shellColor: theme.shellColor,
      wheelColor: theme.wheelColor,
      glassBlur: theme.glassBlur,
      glassOpacity: theme.glassOpacity,
    });
    setBuilderOpen(true);
  };

  const handleModeSwitch = (mode: ThemeMode) => {
    setDraft((prev) => ({
      ...prev,
      mode,
      bgColor: mode === 'light' ? '#eef2f7' : '#0c111d',
      textColor: mode === 'light' ? '#0f172a' : '#f5f7fb',
      glassColor: '#ffffff',
      shellColor: mode === 'light' ? '#e5e9f0' : '#1b2230',
      wheelColor: mode === 'light' ? '#f3f6fa' : '#2e384b',
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const theme: CustomTheme = {
      id: editingId ?? `theme-${Date.now()}`,
      name:
        draft.name.trim() ||
        (isFa ? `تم من ${themes.length + 1}` : `My Theme ${themes.length + 1}`),
      mode: draft.mode,
      bgColor: draft.bgColor,
      accentColor: draft.accentColor,
      textColor: draft.textColor,
      glassColor: draft.glassColor,
      shellColor: draft.shellColor,
      wheelColor: draft.wheelColor,
      glassBlur: draft.glassBlur,
      glassOpacity: draft.glassOpacity,
      createdAt: Date.now(),
    };
    onSaveTheme(theme);
    setBuilderOpen(false);
    setEditingId(null);
  };

  const previewGlassAlpha =
    draft.mode === 'dark'
      ? 0.04 + (draft.glassOpacity / 100) * 0.22
      : 0.35 + (draft.glassOpacity / 100) * 0.55;

  return (
    <section className="glass-panel rounded-3xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--gp-text)] flex items-center gap-2">
            <Palette size={17} className="text-[var(--gp-accent)]" />
            {isFa ? 'ساخت تم اختصاصی' : 'Custom Theme Creator'}
          </h3>
          <p className="text-xs text-[var(--gp-text-muted)] mt-0.5">
            {isFa
              ? 'تم‌های دلخواه خود را بسازید، ذخیره کنید و بین آن‌ها جابه‌جا شوید.'
              : 'Build, save, and switch between your own personalized themes.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeThemeId && (
            <button
              type="button"
              onClick={onClearActiveTheme}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 text-xs font-semibold text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw size={13} />
              {isFa ? 'پیش‌فرض' : 'Default'}
            </button>
          )}
          <button
            type="button"
            onClick={() => (builderOpen ? setBuilderOpen(false) : openNew())}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-3.5 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            {builderOpen ? <X size={14} /> : <Plus size={14} />}
            {builderOpen
              ? isFa
                ? 'بستن'
                : 'Close'
              : isFa
                ? 'ساخت تم'
                : 'Create Theme'}
          </button>
        </div>
      </div>

      {/* Saved User Themes */}
      {themes.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {themes.map((t) => {
            const active = t.id === activeThemeId;
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition-all duration-150 ${
                  active
                    ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)]'
                    : 'border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyTheme(t.id)}
                  className={`flex min-w-0 flex-1 items-center gap-3 ${isFa ? 'text-right' : 'text-left'}`}
                >
                  <div className="flex -space-x-1.5 shrink-0">
                    <span
                      className="h-5 w-5 rounded-full ring-1 ring-white/30"
                      style={{ backgroundColor: t.bgColor }}
                    />
                    <span
                      className="h-5 w-5 rounded-full ring-1 ring-white/30"
                      style={{ backgroundColor: t.shellColor }}
                    />
                    <span
                      className="h-5 w-5 rounded-full ring-1 ring-white/30"
                      style={{ backgroundColor: t.accentColor }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="text-xs font-semibold truncate text-[var(--gp-text)]">
                      {t.name}
                    </p>
                    <p className="text-[10.5px] text-[var(--gp-text-muted)]">
                      {t.mode === 'dark'
                        ? isFa
                          ? 'تاریک'
                          : 'Dark'
                        : isFa
                          ? 'روشن'
                          : 'Light'}{' '}
                      · {t.glassBlur}px {isFa ? 'تاری' : 'blur'}
                    </p>
                  </div>
                  {active && <Check size={15} className="text-[var(--gp-accent)] shrink-0" />}
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
                  >
                    {isFa ? 'ویرایش' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTheme(t.id)}
                    aria-label={isFa ? `حذف ${t.name}` : `Delete ${t.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Theme Creator Form */}
      {builderOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-subtle)] p-4 space-y-4 animate-gp-in"
        >
          {/* Live Mini Theme Preview */}
          <div
            className="rounded-2xl p-4 flex items-center justify-between gap-4 border border-white/10 overflow-hidden"
            style={{ backgroundColor: draft.bgColor }}
          >
            <div
              className="flex-1 min-w-0 rounded-xl p-3 border border-white/15"
              style={{
                backgroundColor: `color-mix(in srgb, ${draft.glassColor} ${Math.round(previewGlassAlpha * 100)}%, transparent)`,
                backdropFilter: `blur(${draft.glassBlur}px)`,
                color: draft.textColor,
              }}
            >
              <p dir="auto" className="font-display text-sm font-semibold truncate">
                {draft.name.trim() || (isFa ? 'پیش‌نمایش تم' : 'Preview Theme')}
              </p>
              <p className="text-[11px] opacity-70 truncate mt-0.5">
                {isFa ? 'روح کلاسیک. صدای آینده.' : 'Classic Soul. Future Sound.'}
              </p>
              <span
                className="inline-block mt-2 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                style={{
                  backgroundColor: draft.accentColor,
                  color: '#081018',
                }}
              >
                {isFa ? 'پخش' : 'Play'}
              </span>
            </div>

            {/* Miniature classic iPod preview */}
            <div
              className="w-16 h-24 shrink-0 rounded-xl p-1.5 flex flex-col items-center justify-between border border-white/20 shadow-lg"
              style={{ backgroundColor: draft.shellColor }}
            >
              <div className="w-full h-9 rounded bg-black/75 border border-white/15" />
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center border border-white/15"
                style={{ backgroundColor: draft.wheelColor }}
              >
                <div
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: draft.shellColor }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              dir="auto"
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={
                isFa
                  ? 'نام تم (مثلاً شب آبی)...'
                  : 'Theme name (e.g. Midnight Mint)...'
              }
              className="min-w-[180px] flex-1 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-bg-secondary)] px-3.5 py-2 text-sm text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)] focus:border-[var(--gp-accent)] focus:outline-none"
            />
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--gp-surface)] border border-[var(--gp-border)]">
              <button
                type="button"
                onClick={() => handleModeSwitch('dark')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  draft.mode === 'dark'
                    ? 'bg-[var(--gp-accent)] text-[#081018]'
                    : 'text-[var(--gp-text-secondary)]'
                }`}
              >
                {isFa ? 'تاریک' : 'Dark'}
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('light')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  draft.mode === 'light'
                    ? 'bg-[var(--gp-accent)] text-[#081018]'
                    : 'text-[var(--gp-text-secondary)]'
                }`}
              >
                {isFa ? 'روشن' : 'Light'}
              </button>
            </div>
          </div>

          {/* 6 Color Pickers */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <ColorField
              label={isFa ? 'پس‌زمینه' : 'Background'}
              value={draft.bgColor}
              onChange={(bgColor) => setDraft((p) => ({ ...p, bgColor }))}
            />
            <ColorField
              label={isFa ? 'رنگ تأکید' : 'Accent'}
              value={draft.accentColor}
              onChange={(accentColor) => setDraft((p) => ({ ...p, accentColor }))}
            />
            <ColorField
              label={isFa ? 'متن' : 'Text'}
              value={draft.textColor}
              onChange={(textColor) => setDraft((p) => ({ ...p, textColor }))}
            />
            <ColorField
              label={isFa ? 'رنگ شیشه' : 'Glass Tint'}
              value={draft.glassColor}
              onChange={(glassColor) => setDraft((p) => ({ ...p, glassColor }))}
            />
            <ColorField
              label={isFa ? 'بدنه آیپاد' : 'Pod Shell'}
              value={draft.shellColor}
              onChange={(shellColor) => setDraft((p) => ({ ...p, shellColor }))}
            />
            <ColorField
              label={isFa ? 'کلیک‌ویل' : 'Click Wheel'}
              value={draft.wheelColor}
              onChange={(wheelColor) => setDraft((p) => ({ ...p, wheelColor }))}
            />
          </div>

          {/* Glass Blur & Opacity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--gp-text)]">{isFa ? 'تاری شیشه' : 'Glass Blur'}</span>
                <span className="font-mono-num text-[var(--gp-text-muted)]">{draft.glassBlur}px</span>
              </div>
              <input
                type="range"
                min={6}
                max={34}
                value={draft.glassBlur}
                onChange={(e) => setDraft((p) => ({ ...p, glassBlur: Number(e.target.value) }))}
                className="gp-range w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--gp-text)]">{isFa ? 'شفافیت شیشه' : 'Glass Opacity'}</span>
                <span className="font-mono-num text-[var(--gp-text-muted)]">{draft.glassOpacity}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={draft.glassOpacity}
                onChange={(e) => setDraft((p) => ({ ...p, glassOpacity: Number(e.target.value) }))}
                className="gp-range w-full"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="min-h-[38px] rounded-xl border border-[var(--gp-border)] px-4 text-xs font-semibold text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="min-h-[38px] rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018] hover:opacity-90"
            >
              {editingId
                ? isFa
                  ? 'ذخیره تغییرات'
                  : 'Save Changes'
                : isFa
                  ? 'ذخیره و اعمال تم'
                  : 'Save & Apply Theme'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
