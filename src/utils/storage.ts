import type { AppSettings, LocalBackupData, StudyStats, VideoRecord, VocabWord } from '../types';

const COOKIE_CONSENT = 'subflow_consent';
const COOKIE_THEME = 'subflow_theme';
const COOKIE_LANG = 'subflow_lang';
const COOKIE_LAST_VIDEO = 'subflow_last_video';
const COOKIE_LAST_TIME = 'subflow_last_time';
const COOKIE_STREAK = 'subflow_streak';

const KEY_HISTORY = 'subflow_history_v1';
const KEY_SAVED = 'subflow_saved_v1';
const KEY_VOCAB = 'subflow_vocab_v1';
const KEY_SETTINGS = 'subflow_settings_v1';
const KEY_TRANSLATION_CACHE = 'subflow_tr_cache_v1';
const KEY_STATS = 'subflow_stats_v1';

const MAX_HISTORY = 15;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  targetLang: 'tr',
  displayMode: 'bilingual',
  playerLayout: 'split',
  blurTranslation: false,
  fontSize: 16,
  autoScroll: true,
  playbackRate: 1,
};

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function loadStudyStats(): StudyStats {
  const today = getTodayIso();
  try {
    const raw = localStorage.getItem(KEY_STATS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudyStats>;
      const sameDay = parsed.todayDate === today;
      const isStreakAlive =
        parsed.lastStudyDate === today || parsed.lastStudyDate === getYesterdayIso();
      return {
        streakDays: isStreakAlive ? Number(parsed.streakDays || 0) : 0,
        lastStudyDate: parsed.lastStudyDate || '',
        todayDate: today,
        todayWatchSeconds: sameDay ? Number(parsed.todayWatchSeconds || 0) : 0,
        totalWatchSeconds: Number(parsed.totalWatchSeconds || 0),
      };
    }
  } catch {
    // ignore
  }
  return {
    streakDays: 0,
    lastStudyDate: '',
    todayDate: today,
    todayWatchSeconds: 0,
    totalWatchSeconds: 0,
  };
}

export function recordStudySeconds(prev: StudyStats, deltaSeconds: number): StudyStats {
  const today = getTodayIso();
  const yesterday = getYesterdayIso();
  const safeDelta = Math.max(0, Math.min(deltaSeconds, 10));

  let streakDays = prev.streakDays;
  if (prev.lastStudyDate === today) {
    streakDays = Math.max(1, prev.streakDays);
  } else if (prev.lastStudyDate === yesterday) {
    streakDays = prev.streakDays + 1;
  } else {
    streakDays = 1;
  }

  const next: StudyStats = {
    streakDays,
    lastStudyDate: today,
    todayDate: today,
    todayWatchSeconds: (prev.todayDate === today ? prev.todayWatchSeconds : 0) + safeDelta,
    totalWatchSeconds: prev.totalWatchSeconds + safeDelta,
  };

  if (canPersist()) {
    setCookie(COOKIE_STREAK, String(next.streakDays), 365);
    try {
      localStorage.setItem(KEY_STATS, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export type ConsentStatus = 'unset' | 'accepted' | 'declined';

export function setCookie(name: string, value: string, days = 365): void {
  const maxAge = days * 24 * 60 * 60;
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

export function getCookie(name: string): string | null {
  const encoded = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encoded)) {
      return decodeURIComponent(trimmed.slice(encoded.length));
    }
  }
  return null;
}

export function deleteCookie(name: string): void {
  document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/; SameSite=Lax`;
}

export function getConsentStatus(): ConsentStatus {
  const val = getCookie(COOKIE_CONSENT);
  if (val === 'accepted' || val === 'declined') return val;
  return 'unset';
}

export function setConsentStatus(status: ConsentStatus): void {
  if (status === 'unset') {
    deleteCookie(COOKIE_CONSENT);
  } else {
    setCookie(COOKIE_CONSENT, status, 365);
  }
}

function canPersist(): boolean {
  return getConsentStatus() === 'accepted';
}

export function loadSettings(): AppSettings {
  const cookieTheme = getCookie(COOKIE_THEME);
  const cookieLang = getCookie(COOKIE_LANG);
  let stored: Partial<AppSettings> = {};
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = {};
  }
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    theme: cookieTheme === 'light' || cookieTheme === 'dark' ? cookieTheme : (stored.theme ?? DEFAULT_SETTINGS.theme),
    targetLang: cookieLang || stored.targetLang || DEFAULT_SETTINGS.targetLang,
  };
}

export function saveSettings(settings: AppSettings): void {
  if (!canPersist()) return;
  setCookie(COOKIE_THEME, settings.theme, 365);
  setCookie(COOKIE_LANG, settings.targetLang, 365);
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadHistory(): VideoRecord[] {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(KEY_SAVED);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: VideoRecord[]): void {
  if (!canPersist()) return;
  const trimmed = history.slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(trimmed));
  } catch {
    // If localStorage is tight, strip translations except most recent 5
    const compact = trimmed.map((v, i) =>
      i < 5 ? v : { ...v, cues: v.cues.slice(0, 60) }
    );
    try {
      localStorage.setItem(KEY_HISTORY, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }
  const latest = trimmed[0];
  if (latest) {
    setCookie(COOKIE_LAST_VIDEO, latest.videoId, 180);
    setCookie(COOKIE_LAST_TIME, String(Math.floor(latest.lastTime || 0)), 180);
  }
}

export function saveSavedIds(ids: string[]): void {
  if (!canPersist()) return;
  try {
    localStorage.setItem(KEY_SAVED, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function saveLastPlaybackCookie(videoId: string, timeSec: number): void {
  if (!canPersist()) return;
  setCookie(COOKIE_LAST_VIDEO, videoId, 180);
  setCookie(COOKIE_LAST_TIME, String(Math.floor(timeSec)), 180);
}

export function getLastPlaybackFromCookies(): { videoId: string | null; lastTime: number } {
  const videoId = getCookie(COOKIE_LAST_VIDEO);
  const lastTime = Number(getCookie(COOKIE_LAST_TIME) || '0');
  return { videoId, lastTime: Number.isFinite(lastTime) ? lastTime : 0 };
}

export function loadVocab(): VocabWord[] {
  try {
    const raw = localStorage.getItem(KEY_VOCAB);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVocab(vocab: VocabWord[]): void {
  if (!canPersist()) return;
  try {
    localStorage.setItem(KEY_VOCAB, JSON.stringify(vocab));
  } catch {
    // ignore
  }
}

export function getCachedTranslation(key: string): string | null {
  try {
    const raw = localStorage.getItem(KEY_TRANSLATION_CACHE);
    if (!raw) return null;
    const cache = JSON.parse(raw) as Record<string, string>;
    return cache[key] ?? null;
  } catch {
    return null;
  }
}

export function setCachedTranslation(key: string, value: string): void {
  if (!canPersist()) return;
  try {
    const raw = localStorage.getItem(KEY_TRANSLATION_CACHE);
    const cache: Record<string, string> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(cache);
    if (keys.length > 600) {
      keys.slice(0, 150).forEach((k) => delete cache[k]);
    }
    cache[key] = value;
    localStorage.setItem(KEY_TRANSLATION_CACHE, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

export function getStorageSizeBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('subflow_')) {
        total += (localStorage.getItem(k)?.length ?? 0) * 2;
      }
    }
  } catch {
    return 0;
  }
  return total + document.cookie.length;
}

export function clearAllLocalData(): void {
  [KEY_HISTORY, KEY_SAVED, KEY_VOCAB, KEY_SETTINGS, KEY_TRANSLATION_CACHE, KEY_STATS].forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
  [COOKIE_THEME, COOKIE_LANG, COOKIE_LAST_VIDEO, COOKIE_LAST_TIME, COOKIE_STREAK].forEach(deleteCookie);
}

export function buildBackupPayload(
  settings: AppSettings,
  history: VideoRecord[],
  savedIds: string[],
  vocab: VocabWord[]
): LocalBackupData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    history,
    savedIds,
    vocab,
  };
}

export function getActiveCookiesList(): Array<{ name: string; value: string }> {
  if (!document.cookie) return [];
  return document.cookie
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const idx = p.indexOf('=');
      if (idx === -1) return { name: p, value: '' };
      return {
        name: decodeURIComponent(p.slice(0, idx)),
        value: decodeURIComponent(p.slice(idx + 1)),
      };
    });
}
