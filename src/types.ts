export type PageRoute = 'home' | 'player' | 'library';

export type LibraryTab = 'history' | 'saved' | 'vocab' | 'cookies';

export type DisplayMode = 'bilingual' | 'original' | 'translation';

export type ThemeMode = 'dark' | 'light';

export type VideoPlatform = 'youtube' | 'vimeo' | 'dailymotion' | 'archive' | 'peertube' | 'direct';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

export interface SubtitleCue {
  id: number;
  start: number;
  end: number;
  text: string;
  translation?: string;
}

export interface VideoRecord {
  videoId: string;
  platform?: VideoPlatform;
  sourceUrl?: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration: number;
  sourceLang: string;
  targetLang: string;
  cues: SubtitleCue[];
  lastTime: number;
  lastWatchedAt: number;
  saved: boolean;
  transcriptSource: 'sample' | 'youtube-manual' | 'youtube-auto' | 'uploaded' | 'fallback';
}

export interface VocabWord {
  id: string;
  word: string;
  translation: string;
  sentence: string;
  sentenceTranslation: string;
  videoId: string;
  videoTitle: string;
  timestamp: number;
  sourceLang: string;
  targetLang: string;
  createdAt: number;
}

export interface ImportProgressState {
  active: boolean;
  videoId: string;
  title: string;
  thumbnail: string;
  targetLang: string;
  percent: number;
  stepIndex: number;
  stepLabel: string;
  error?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  targetLang: string;
  displayMode: DisplayMode;
  fontSize: number; // 14 - 22
  autoScroll: boolean;
  playbackRate: number;
}

export interface LocalBackupData {
  version: number;
  exportedAt: string;
  settings: AppSettings;
  history: VideoRecord[];
  savedIds: string[];
  vocab: VocabWord[];
}
