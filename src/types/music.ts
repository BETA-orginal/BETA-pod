export type RepeatMode = 'off' | 'all' | 'one';

export type VisualizerMode = 'bars' | 'waveform' | 'circular' | 'neon';

export type EqPreset = 'flat' | 'pop' | 'rock' | 'bass' | 'vocal' | 'night' | 'custom';

export type ReverbPreset = 'off' | 'room' | 'hall' | 'lofi';

export type ShellTexture = 'smooth' | 'matte' | 'metallic' | 'glass' | 'carbon';

export type CoverSticker = 'none' | 'bow' | 'heart' | 'star' | 'vinyl';

export type LyricsSize = 'sm' | 'md' | 'lg';

export type LyricsGlow = 'minimal' | 'soft' | 'strong';

export type LyricsAlign = 'center' | 'start';

export type RecorderTemplate = 'modern' | 'cassette' | 'vinyl' | 'minimal';

export type ThemeMode = 'dark' | 'light';

export type AppLanguage = 'en' | 'fa';

export type AccentPreset = 'glacier' | 'silver' | 'titanium' | 'mint' | 'amber' | 'rose';

export type BackgroundStyle =
  | 'obsidian'
  | 'aurora'
  | 'sunset'
  | 'emerald'
  | 'artwork'
  | 'minimal'
  | 'custom';

export type ShellFinish =
  | 'auto'
  | 'silver'
  | 'obsidian'
  | 'graphite'
  | 'midnight'
  | 'rose-gold'
  | 'custom';

export type SensitivityLevel = 'low' | 'medium' | 'high';

export type SortOption = 'title-asc' | 'title-desc' | 'artist-asc' | 'album-asc' | 'recent';

export type EdgeScriptMode = 'auto' | 'en' | 'fa';

export type AudioQuality = 'studio' | 'high' | 'balanced';

export type FontPreset =
  | 'modern'
  | 'vazirmatn'
  | 'rubik'
  | 'space-grotesk'
  | 'sora'
  | 'syne'
  | 'poppins'
  | 'classic'
  | 'cinzel'
  | 'rounded'
  | 'caveat'
  | 'mono'
  | 'persian-serif'
  | 'markazi'
  | 'amiri'
  | 'mirza'
  | 'noto-sans-ar';

export type CoverShape = 'rounded' | 'square' | 'circle' | 'squircle' | 'hexagon' | 'arch';

export type CoverAnimation = 'none' | 'spin' | 'gramophone' | 'pulse' | 'float';

export type LibraryCategory =
  | 'all'
  | 'artists'
  | 'albums'
  | 'genres'
  | 'playlists'
  | 'favorites'
  | 'recent';

export type AppRoute =
  | 'home'
  | 'for-you'
  | 'now-playing'
  | 'music'
  | 'artists'
  | 'albums'
  | 'genres'
  | 'playlists'
  | 'recent'
  | 'favorites'
  | 'settings';

export interface SynthRecipe {
  bpm: number;
  rootMidi: number;
  scaleIntervals: number[];
  chordProgressions: number[][];
  wavePad: OscillatorType;
  waveLead: OscillatorType;
  filterCutoff: number;
  pulseStrength: number;
  sparkleDensity: number;
}

export interface TrackOverride {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  artwork?: string;
  artworkRemoved?: boolean;
  hasCustomCover?: boolean;
  hasVideoCover?: boolean;
  lyrics?: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: number;
  year?: number;
  artwork?: string;
  artworkGradient?: [string, string, string];
  hasVideoCover?: boolean;
  videoUrl?: string; // runtime-only object URL hydrated from IndexedDB
  lyrics?: string;
  sourceType: 'synth' | 'local';
  synthRecipe?: SynthRecipe;
  fileName?: string;
  fileFormat?: string;
  fileSize?: number;
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CustomTheme {
  id: string;
  name: string;
  mode: ThemeMode;
  bgColor: string;
  accentColor: string;
  textColor: string;
  glassColor: string;
  shellColor: string;
  wheelColor: string;
  glassBlur: number;
  glassOpacity: number;
  createdAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentPreset;
  activeCustomThemeId?: string | null;
  backgroundStyle: BackgroundStyle;
  customBackground?: string;
  backgroundBlur: number; // 0..48 px
  backgroundDim: number; // 0..85 %
  glassBlur: number; // 6..34 px
  glassOpacity: number; // 0..100 %
  shellFinish: ShellFinish;
  customShellColor?: string;
  shellTexture: ShellTexture;
  wheelGlow: boolean;
  screenTheme: ThemeMode;
  fontFamily: FontPreset;
  coverShape: CoverShape;
  coverAnimation: CoverAnimation;
  showPinkBow: boolean;
  coverSticker: CoverSticker;
  lyricsSize: LyricsSize;
  lyricsBlur: number; // 0..8 px
  lyricsGlow: LyricsGlow;
  lyricsAlign: LyricsAlign;
  animationsEnabled: boolean;
  rotateArtwork: boolean;
  defaultShuffle: boolean;
  defaultRepeat: RepeatMode;
  playbackSpeed: number; // 0.5..2.0
  preservePitch: boolean;
  bassBoostDb: number; // 0..24 dB
  eqPreset: EqPreset;
  eqBands: [number, number, number, number, number]; // -12..+12 dB
  reverbPreset: ReverbPreset;
  reverbMix: number; // 0..100 %
  audioQuality: AudioQuality;
  gaplessPlayback: boolean;
  sortBy: SortOption;
  hapticFeedback: boolean;
  clickWheelSound: boolean;
  clickWheelSensitivity: SensitivityLevel;
  edgeScrollSensitivity: SensitivityLevel;
  edgeAlphabetMode: EdgeScriptMode;
  showEdgeIndex: boolean;
  language: AppLanguage;
}

export interface PlaybackSnapshot {
  currentTrackId: string | null;
  queueIds: string[];
  currentTime: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  visualizerMode: VisualizerMode;
}

export const ACCENT_COLORS: Record<AccentPreset, { label: string; faLabel: string; dark: string; light: string; swatch: string }> = {
  glacier: { label: 'Glacier Blue', faLabel: 'آبی یخی', dark: '#83BFFF', light: '#2B7DE9', swatch: '#83BFFF' },
  silver: { label: 'Liquid Silver', faLabel: 'نقره‌ای مایع', dark: '#D1D9E6', light: '#475569', swatch: '#CBD5E1' },
  titanium: { label: 'Warm Titanium', faLabel: 'تیتانیوم گرم', dark: '#DFC5A4', light: '#9A6D38', swatch: '#D4B896' },
  mint: { label: 'Frost Mint', faLabel: 'نعنایی یخی', dark: '#7CDCC8', light: '#0F766E', swatch: '#7DD3C0' },
  amber: { label: 'Soft Amber', faLabel: 'کهربایی نرم', dark: '#F2C57C', light: '#B45309', swatch: '#F2C57C' },
  rose: { label: 'Dusty Rose', faLabel: 'رز دودی', dark: '#EFA9BB', light: '#BE185D', swatch: '#EFA9BB' },
};

export const BACKGROUND_PRESETS: Array<{
  id: BackgroundStyle;
  label: string;
  faLabel: string;
  preview: string;
}> = [
  {
    id: 'obsidian',
    label: 'Obsidian Mist',
    faLabel: 'مه ابسیدین',
    preview: 'radial-gradient(circle at 20% 20%, rgba(131,191,255,0.45), transparent 55%), linear-gradient(145deg, #0b0e15, #171b24)',
  },
  {
    id: 'aurora',
    label: 'Arctic Aurora',
    faLabel: 'شفق قطبی',
    preview: 'radial-gradient(circle at 20% 15%, rgba(96,165,250,0.6), transparent 50%), radial-gradient(circle at 80% 80%, rgba(99,102,241,0.5), transparent 55%), linear-gradient(155deg, #07101f, #11182c)',
  },
  {
    id: 'sunset',
    label: 'Dusk Amber',
    faLabel: 'غروب کهربایی',
    preview: 'radial-gradient(circle at 25% 20%, rgba(244,162,97,0.52), transparent 50%), radial-gradient(circle at 80% 75%, rgba(181,101,118,0.42), transparent 55%), linear-gradient(155deg, #161114, #1e1820)',
  },
  {
    id: 'emerald',
    label: 'Deep Fjord',
    faLabel: 'فیورد زمردی',
    preview: 'radial-gradient(circle at 20% 20%, rgba(56,189,165,0.48), transparent 52%), radial-gradient(circle at 80% 80%, rgba(56,130,175,0.38), transparent 55%), linear-gradient(155deg, #071314, #0f1f24)',
  },
  {
    id: 'artwork',
    label: 'Album Art',
    faLabel: 'کاور آلبوم',
    preview: 'linear-gradient(135deg, #273b59, #15171d 55%, #83bfff)',
  },
  {
    id: 'minimal',
    label: 'Pure Matte',
    faLabel: 'مات خالص',
    preview: 'linear-gradient(145deg, #0d0f14, #171a22)',
  },
];

export const SHELL_FINISHES: Array<{
  id: ShellFinish;
  label: string;
  faLabel: string;
  swatch: string;
}> = [
  { id: 'auto', label: 'Auto', faLabel: 'خودکار', swatch: 'linear-gradient(135deg, #e5e8ee 50%, #151820 50%)' },
  { id: 'silver', label: 'Silver Glass', faLabel: 'شیشه نقره‌ای', swatch: 'linear-gradient(145deg, #f3f5f9, #cbd1dc)' },
  { id: 'obsidian', label: 'Obsidian Black', faLabel: 'مشکی ابسیدین', swatch: 'linear-gradient(145deg, #252932, #090b0f)' },
  { id: 'graphite', label: 'Graphite', faLabel: 'گرافیتی', swatch: 'linear-gradient(145deg, #525967, #272b34)' },
  { id: 'midnight', label: 'Midnight Blue', faLabel: 'آبی نیمه‌شب', swatch: 'linear-gradient(145deg, #2e4b73, #0f1c2e)' },
  { id: 'rose-gold', label: 'Rose Gold', faLabel: 'رز گلد', swatch: 'linear-gradient(145deg, #e4b7ad, #a6716a)' },
];

export const FONT_PRESETS: Array<{
  id: FontPreset;
  label: string;
  faLabel: string;
  sample: string;
  enSample: string;
  previewFont: string;
}> = [
  { id: 'modern', label: 'Modern (Outfit)', faLabel: 'مدرن (Outfit)', sample: 'بتا پاد · موزیک', enSample: 'BETA POD · Music', previewFont: '"Outfit", "Vazirmatn", sans-serif' },
  { id: 'vazirmatn', label: 'Vazirmatn', faLabel: 'وزیرمتن', sample: 'بتا پاد · فارسی تمیز', enSample: 'BETA POD · Clean', previewFont: '"Vazirmatn", "Outfit", sans-serif' },
  { id: 'rubik', label: 'Rubik', faLabel: 'روبیک', sample: 'بتا پاد · مدرن و گرد', enSample: 'BETA POD · Rubik', previewFont: '"Rubik", "Vazirmatn", sans-serif' },
  { id: 'space-grotesk', label: 'Space Grotesk', faLabel: 'اسپیس گروتسک', sample: 'بتا پاد · فضایی', enSample: 'BETA POD · Space', previewFont: '"Space Grotesk", "Vazirmatn", sans-serif' },
  { id: 'sora', label: 'Sora', faLabel: 'سورا', sample: 'بتا پاد · شیک', enSample: 'BETA POD · Sora', previewFont: '"Sora", "Vazirmatn", sans-serif' },
  { id: 'syne', label: 'Syne Display', faLabel: 'ساین تیتر', sample: 'بتا پاد · خاص', enSample: 'BETA POD · Syne', previewFont: '"Syne", "Lalezar", sans-serif' },
  { id: 'poppins', label: 'Poppins', faLabel: 'پاپینز', sample: 'بتا پاد · نرم و مدرن', enSample: 'BETA POD · Poppins', previewFont: '"Poppins", "Vazirmatn", sans-serif' },
  { id: 'classic', label: 'Classic Serif', faLabel: 'کلاسیک سریف', sample: 'بتا پاد · کلاسیک', enSample: 'BETA POD · Classic', previewFont: '"Playfair Display", "Noto Naskh Arabic", serif' },
  { id: 'cinzel', label: 'Cinzel Luxury', faLabel: 'سینزل لوکس', sample: 'بتا پاد · اشرافی', enSample: 'BETA POD · Luxury', previewFont: '"Cinzel", "Amiri", serif' },
  { id: 'rounded', label: 'Rounded (Nunito)', faLabel: 'گرد (Nunito)', sample: 'بتا پاد · نرم', enSample: 'BETA POD · Rounded', previewFont: '"Nunito", "Vazirmatn", sans-serif' },
  { id: 'caveat', label: 'Handwritten (Caveat)', faLabel: 'دست‌نویس', sample: 'بتا پاد · دست‌خط', enSample: 'BETA POD · Script', previewFont: '"Caveat", "Mirza", cursive' },
  { id: 'mono', label: 'Mono Tech', faLabel: 'مونو تکنیکال', sample: 'بتا پاد · 03:24', enSample: 'BETA POD · 03:24', previewFont: '"JetBrains Mono", "Vazirmatn", monospace' },
  { id: 'persian-serif', label: 'Lalezar Display', faLabel: 'لاله‌زار', sample: 'بتا پاد · تیتر ضخیم', enSample: 'BETA POD · Bold', previewFont: '"Lalezar", "Noto Naskh Arabic", serif' },
  { id: 'markazi', label: 'Markazi Text', faLabel: 'مرکزی تکست', sample: 'بتا پاد · ادبی', enSample: 'BETA POD · Editorial', previewFont: '"Markazi Text", "Playfair Display", serif' },
  { id: 'amiri', label: 'Amiri Classic', faLabel: 'امیری کلاسیک', sample: 'بتا پاد · اصیل', enSample: 'BETA POD · Amiri', previewFont: '"Amiri", "Playfair Display", serif' },
  { id: 'mirza', label: 'Mirza', faLabel: 'میرزا', sample: 'بتا پاد · هنری', enSample: 'BETA POD · Mirza', previewFont: '"Mirza", "Outfit", cursive' },
  { id: 'noto-sans-ar', label: 'Noto Sans Arabic', faLabel: 'نوتو سنس', sample: 'بتا پاد · خوانا', enSample: 'BETA POD · Crisp', previewFont: '"Noto Sans Arabic", "Outfit", sans-serif' },
];

export const COVER_SHAPES: Array<{
  id: CoverShape;
  label: string;
  faLabel: string;
}> = [
  { id: 'rounded', label: 'Rounded', faLabel: 'گرد' },
  { id: 'square', label: 'Square', faLabel: 'مربع' },
  { id: 'circle', label: 'Circle', faLabel: 'دایره' },
  { id: 'squircle', label: 'Squircle', faLabel: 'اسکوارکل' },
  { id: 'arch', label: 'Arch', faLabel: 'قوس' },
  { id: 'hexagon', label: 'Hexagon', faLabel: 'شش‌ضلعی' },
];

export const COVER_ANIMATIONS: Array<{
  id: CoverAnimation;
  label: string;
  faLabel: string;
}> = [
  { id: 'none', label: 'Static', faLabel: 'ثابت' },
  { id: 'spin', label: 'Spin', faLabel: 'چرخش' },
  { id: 'gramophone', label: 'Gramophone', faLabel: 'گرامافون' },
  { id: 'pulse', label: 'Pulse', faLabel: 'پالس' },
  { id: 'float', label: 'Float', faLabel: 'شناور' },
];

export const EQ_BAND_FREQS = [60, 230, 910, 3600, 14000] as const;

export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export const EQ_PRESETS: Record<
  EqPreset,
  { label: string; faLabel: string; bands: [number, number, number, number, number] }
> = {
  flat: { label: 'Flat', faLabel: 'فلت', bands: [0, 0, 0, 0, 0] },
  pop: { label: 'Pop', faLabel: 'پاپ', bands: [3, 1, -1, 2, 4] },
  rock: { label: 'Rock', faLabel: 'راک', bands: [5, 2, -2, 3, 5] },
  bass: { label: 'Heavy Bass', faLabel: 'بیس سنگین', bands: [8, 5, 0, -1, 1] },
  vocal: { label: 'Vocal', faLabel: 'وکال', bands: [-2, 0, 5, 4, 1] },
  night: { label: 'Night', faLabel: 'شبانه', bands: [4, 2, 1, -2, -3] },
  custom: { label: 'Custom', faLabel: 'دلخواه', bands: [0, 0, 0, 0, 0] },
};

export const REVERB_PRESETS: Array<{ id: ReverbPreset; label: string; faLabel: string }> = [
  { id: 'off', label: 'Off', faLabel: 'خاموش' },
  { id: 'room', label: 'Room', faLabel: 'اتاق' },
  { id: 'hall', label: 'Hall', faLabel: 'سالن' },
  { id: 'lofi', label: 'Lo-Fi', faLabel: 'لو-فای' },
];

export const SHELL_TEXTURES: Array<{ id: ShellTexture; label: string; faLabel: string }> = [
  { id: 'smooth', label: 'Smooth', faLabel: 'صاف' },
  { id: 'matte', label: 'Matte', faLabel: 'مات' },
  { id: 'metallic', label: 'Metallic', faLabel: 'متالیک' },
  { id: 'glass', label: 'Glass', faLabel: 'شیشه‌ای' },
  { id: 'carbon', label: 'Carbon', faLabel: 'کربن' },
];

export const COVER_STICKERS: Array<{ id: CoverSticker; label: string; faLabel: string }> = [
  { id: 'none', label: 'None', faLabel: 'خاموش' },
  { id: 'bow', label: 'Pink Bow', faLabel: 'پاپیون' },
  { id: 'heart', label: 'Heart', faLabel: 'قلب' },
  { id: 'star', label: 'Star', faLabel: 'ستاره' },
  { id: 'vinyl', label: 'Vinyl Tag', faLabel: 'برچسب وینیل' },
];

export const VISUALIZER_MODES: Array<{ id: VisualizerMode; label: string; faLabel: string }> = [
  { id: 'bars', label: 'Bars', faLabel: 'میله‌ای' },
  { id: 'waveform', label: 'Wave', faLabel: 'موج نرم' },
  { id: 'circular', label: 'Radial', faLabel: 'دایره‌ای' },
  { id: 'neon', label: 'Neon', faLabel: 'نئون' },
];

export const RECORDER_TEMPLATES: Array<{ id: RecorderTemplate; label: string; faLabel: string }> = [
  { id: 'modern', label: 'Modern', faLabel: 'مدرن' },
  { id: 'cassette', label: 'Cassette', faLabel: 'کاست' },
  { id: 'vinyl', label: 'Vinyl', faLabel: 'وینیل' },
  { id: 'minimal', label: 'Minimal', faLabel: 'مینیمال' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentColor: 'glacier',
  backgroundStyle: 'obsidian',
  backgroundBlur: 24,
  backgroundDim: 48,
  glassBlur: 22,
  glassOpacity: 50,
  shellFinish: 'auto',
  customShellColor: '#1e3a5f',
  shellTexture: 'smooth',
  wheelGlow: false,
  screenTheme: 'dark',
  fontFamily: 'modern',
  coverShape: 'rounded',
  coverAnimation: 'gramophone',
  showPinkBow: false,
  coverSticker: 'none',
  lyricsSize: 'md',
  lyricsBlur: 2,
  lyricsGlow: 'soft',
  lyricsAlign: 'center',
  animationsEnabled: true,
  rotateArtwork: true,
  defaultShuffle: false,
  defaultRepeat: 'all',
  playbackSpeed: 1,
  preservePitch: true,
  bassBoostDb: 0,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0],
  reverbPreset: 'off',
  reverbMix: 35,
  audioQuality: 'studio',
  gaplessPlayback: true,
  sortBy: 'title-asc',
  hapticFeedback: true,
  clickWheelSound: true,
  clickWheelSensitivity: 'medium',
  edgeScrollSensitivity: 'medium',
  edgeAlphabetMode: 'auto',
  showEdgeIndex: true,
  language: 'fa',
};
