import { AppLanguage, Playlist, Track } from '../types/music';

interface StarterTranslation {
  en: { title: string; artist: string; album: string };
  fa: { title: string; artist: string; album: string };
}

const STARTER_TRANSLATIONS: Record<string, StarterTranslation> = {
  'st-1': {
    en: { title: 'Glass Horizon', artist: 'Soren Vance', album: 'Monolith Sessions' },
    fa: { title: 'افق شیشه‌ای', artist: 'سورن ونس', album: 'جلسات مونولیت' },
  },
  'st-2': {
    en: { title: 'Tehran Nights', artist: 'Arash Kaviani', album: 'Rain on Glass' },
    fa: { title: 'شب‌های تهران', artist: 'آرش کاویانی', album: 'باران بر شیشه' },
  },
  'st-3': {
    en: { title: 'Brushed Titanium', artist: 'Elena Lindqvist', album: 'Material Silence' },
    fa: { title: 'تیتانیوم برس‌خورده', artist: 'النا لیندکوئیست', album: 'سکوت ماده' },
  },
  'st-4': {
    en: { title: 'Velvet Rain', artist: 'Maren Solberg', album: 'After the Glass' },
    fa: { title: 'باران مخملی', artist: 'مارن سولبرگ', album: 'پشت شیشه' },
  },
  'st-5': {
    en: { title: 'Nordic Echo', artist: 'Kieran Hale', album: 'Fjord Frequencies' },
    fa: { title: 'پژواک شمال', artist: 'کیران هیل', album: 'فرکانس‌های فیورد' },
  },
  'st-6': {
    en: { title: 'Desert Mirage', artist: 'Negar Radmehr', album: 'Moon on Dunes' },
    fa: { title: 'سراب کویر', artist: 'نگار رادمهر', album: 'ماه بر شن‌ها' },
  },
  'st-7': {
    en: { title: 'Silver Pulse', artist: 'Soren Vance', album: 'Monolith Sessions' },
    fa: { title: 'نبض نقره‌ای', artist: 'سورن ونس', album: 'جلسات مونولیت' },
  },
  'st-8': {
    en: { title: 'Morning Melody', artist: 'Arash Kaviani', album: 'Rain on Glass' },
    fa: { title: 'آوای صبح', artist: 'آرش کاویانی', album: 'باران بر شیشه' },
  },
  'st-9': {
    en: { title: 'Quiet Meridian', artist: 'Elena Lindqvist', album: 'Material Silence' },
    fa: { title: 'نصف‌النهار آرام', artist: 'النا لیندکوئیست', album: 'سکوت ماده' },
  },
  'st-10': {
    en: { title: 'Northern Breeze', artist: 'Pedram Nouri', album: 'Silver Horizon' },
    fa: { title: 'نسیم شمال', artist: 'پدرام نوری', album: 'افق نقره‌ای' },
  },
  'st-11': {
    en: { title: 'Drift Study 04', artist: 'Kieran Hale', album: 'Fjord Frequencies' },
    fa: { title: 'اتود آرام ۰۴', artist: 'کیران هیل', album: 'فرکانس‌های فیورد' },
  },
  'st-12': {
    en: { title: 'Crystal Dusk', artist: 'Maren Solberg', album: 'After the Glass' },
    fa: { title: 'غروب بلورین', artist: 'مارن سولبرگ', album: 'پشت شیشه' },
  },
};

const PLAYLIST_TRANSLATIONS: Record<string, { en: { name: string; description: string }; fa: { name: string; description: string } }> = {
  'pl-midnight': {
    en: { name: 'Midnight Glass', description: 'Deep ambient and late-night reflective tones.' },
    fa: { name: 'شیشه نیمه‌شب', description: 'آواهای عمیق امبینت برای شب‌های آرام.' },
  },
  'pl-persian': {
    en: { name: 'Calm Nights', description: 'Atmospheric ambient and electronic cuts.' },
    fa: { name: 'شب‌های آرام', description: 'مجموعه‌ای از آثار امبینت و الکترونیک فارسی.' },
  },
  'pl-focus': {
    en: { name: 'Studio Focus', description: 'Minimal pulses for deep creative work.' },
    fa: { name: 'تمرکز استودیو', description: 'ریتم‌های مینیمال برای تمرکز و کار خلاقانه.' },
  },
};

const DEFAULT_PERSIAN_GENRES: Record<string, string> = {
  Ambient: 'امبینت',
  'Persian Ambient': 'امبینت فارسی',
  Electronic: 'الکترونیک',
  'Lo-Fi': 'لوفای',
  'Persian Electronic': 'الکترونیک فارسی',
  'Classical Fusion': 'تلفیقی کلاسیک',
  Minimal: 'مینیمال',
  Local: 'محلی',
};

/**
 * Ensures starter track metadata matches the selected app language so
 * English mode contains zero Persian characters and Persian mode feels native.
 */
export function localizeStarterTrack(
  track: Track,
  language: AppLanguage,
  hasOverride?: { title?: string; artist?: string; album?: string; genre?: string },
): Track {
  const tr = STARTER_TRANSLATIONS[track.id];
  if (!tr) return track;
  const target = tr[language];
  return {
    ...track,
    title: hasOverride?.title ? track.title : target.title,
    artist: hasOverride?.artist ? track.artist : target.artist,
    album: hasOverride?.album ? track.album : target.album,
    genre:
      hasOverride?.genre
        ? track.genre
        : language === 'fa'
          ? DEFAULT_PERSIAN_GENRES[track.genre] ?? track.genre
          : track.genre,
  };
}

export function localizePlaylist(playlist: Playlist, language: AppLanguage): Playlist {
  const tr = PLAYLIST_TRANSLATIONS[playlist.id];
  if (!tr) return playlist;
  // Only replace if the playlist still holds one of the default names
  const isDefaultName =
    playlist.name === tr.en.name || playlist.name === tr.fa.name;
  const isDefaultDesc =
    !playlist.description ||
    playlist.description === tr.en.description ||
    playlist.description === tr.fa.description;
  return {
    ...playlist,
    name: isDefaultName ? tr[language].name : playlist.name,
    description: isDefaultDesc ? tr[language].description : playlist.description,
  };
}

/**
 * Utility to ensure default starter labels on imported tracks stay localized.
 */
export function localizeLocalPlaceholder(value: string, language: AppLanguage): string {
  if (language === 'fa') {
    if (value === 'Local Artist') return 'خواننده محلی';
    if (value === 'Imported Library') return 'کتابخانه دستگاه';
    if (value === 'Local') return 'محلی';
  }
  return value;
}
