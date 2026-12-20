import { EdgeScriptMode } from '../types/music';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const ENGLISH_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
];

export const PERSIAN_LETTERS = [
  'آ', 'ا', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'ژ',
  'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ک', 'گ', 'ل', 'م', 'ن',
  'و', 'ه', 'ی', '#',
];

export const PERSIAN_REGEX = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Normalizes Persian, Arabic, and English text for accurate case-insensitive
 * and script-tolerant real-time search matching.
 */
export function normalizeSearchText(input: string): string {
  if (!input) return '';
  let out = input
    .toLowerCase()
    // Arabic Yeh / Alef Maksura -> Persian Yeh
    .replace(/[\u064A\u0649\u0626\u06D2]/g, '\u06CC')
    // Arabic Kaf -> Persian Kaf
    .replace(/[\u0643\u06AA]/g, '\u06A9')
    // Teh Marbuta -> Heh
    .replace(/\u0629/g, '\u0647')
    // Heh with Yeh above -> Heh
    .replace(/\u06C0/g, '\u0647')
    // Hamza / Alef variants -> Alef
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673]/g, '\u0627')
    // Waw with Hamza -> Waw
    .replace(/\u0624/g, '\u0648')
    // Remove Arabic diacritics (tashkeel), tatweel, superscript alef
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    // Replace ZWNJ (half-space) with standard space for forgiving matching
    .replace(/[\u200C\u200D\u200E\u200F]/g, ' ');

  // Convert Persian & Arabic-Indic digits to Latin digits
  for (let i = 0; i < 10; i++) {
    out = out
      .replaceAll(PERSIAN_DIGITS[i], String(i))
      .replaceAll(ARABIC_DIGITS[i], String(i));
  }

  return out.replace(/\s+/g, ' ').trim();
}

export function isRtlText(text: string): boolean {
  return PERSIAN_REGEX.test(text);
}

export function getIndexBucket(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '#';
  const first = trimmed[0];

  if (PERSIAN_REGEX.test(first)) {
    if (first === 'آ') return 'آ';
    if (['أ', 'إ', 'ٱ', 'ا'].includes(first)) return 'ا';
    if (['ي', 'ى', 'ئ', 'ی'].includes(first)) return 'ی';
    if (['ك', 'ک'].includes(first)) return 'ک';
    if (first === 'ة' || first === 'ۀ') return 'ه';
    if (PERSIAN_LETTERS.includes(first)) return first;
    return '#';
  }

  const upper = first.toUpperCase();
  if (upper >= 'A' && upper <= 'Z') {
    return upper;
  }
  return '#';
}

export function getAlphabetForMode(
  mode: EdgeScriptMode,
  availableBuckets: Set<string>,
): string[] {
  const hasPersian = Array.from(availableBuckets).some((b) => PERSIAN_REGEX.test(b));
  const hasEnglish = Array.from(availableBuckets).some((b) => /^[A-Z]$/.test(b));

  if (mode === 'fa') {
    return PERSIAN_LETTERS;
  }
  if (mode === 'en') {
    return ENGLISH_LETTERS;
  }
  // Auto mode combines compactly when both scripts are present
  if (hasPersian && hasEnglish) {
    const activeEn = ENGLISH_LETTERS.filter((l) => l !== '#' && availableBuckets.has(l));
    const activeFa = PERSIAN_LETTERS.filter((l) => l !== '#' && availableBuckets.has(l));
    const merged = [...activeEn, ...activeFa];
    if (availableBuckets.has('#')) merged.push('#');
    return merged.length > 0 ? merged : ENGLISH_LETTERS;
  }
  if (hasPersian) return PERSIAN_LETTERS;
  return ENGLISH_LETTERS;
}

export function compareTracksByTitle(a: string, b: string): number {
  const aRtl = isRtlText(a);
  const bRtl = isRtlText(b);
  if (aRtl !== bRtl) return aRtl ? 1 : -1;
  return a.localeCompare(b, aRtl ? 'fa' : 'en', { sensitivity: 'base', numeric: true });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function triggerHaptic(enabled: boolean, pattern: number | number[] = 10): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Haptic API may be blocked in some browsers
  }
}
