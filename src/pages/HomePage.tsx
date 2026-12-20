import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ClipboardPaste,
  Clock,
  Download,
  Flame,
  Globe2,
  Play,
  PlaySquare,
  ShieldCheck,
  Sparkles,
  Subtitles,
} from 'lucide-react';
import { Dropdown } from '../components/Dropdown';
import { TARGET_LANGUAGES, getLanguageByCode } from '../data/languages';
import { SAMPLE_VIDEOS, type SampleVideoDef } from '../data/samples';
import type { StudyStats, VideoRecord } from '../types';
import { formatTime } from '../utils/youtube';
import { parseMediaUrl, SUPPORTED_SOURCES } from '../utils/media';

interface HomePageProps {
  targetLang: string;
  onChangeTargetLang: (lang: string) => void;
  onImportUrl: (url: string, targetLang: string) => void;
  onLoadSample: (sample: SampleVideoDef, targetLang: string) => void;
  lastVideo: VideoRecord | null;
  onResumeVideo: (video: VideoRecord) => void;
  historyCount: number;
  vocabCount: number;
  studyStats: StudyStats;
  onOpenLibrary: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
}

export function HomePage({
  targetLang,
  onChangeTargetLang,
  onImportUrl,
  onLoadSample,
  lastVideo,
  onResumeVideo,
  historyCount,
  vocabCount,
  studyStats,
  onOpenLibrary,
  canInstallApp,
  onInstallApp,
}: HomePageProps) {
  const [urlInput, setUrlInput] = useState('');
  const [inputError, setInputError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMediaUrl(urlInput);
    if (!parsed) {
      setInputError(
        'Please paste a supported video link (YouTube, Vimeo, PeerTube, Archive.org, Dailymotion, or direct .mp4/.webm URL).'
      );
      return;
    }
    setInputError('');
    onImportUrl(urlInput, targetLang);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text.trim());
        setInputError('');
      }
    } catch {
      setInputError('Clipboard access denied. Paste the link manually with Ctrl+V.');
    }
  };

  const resumePercent =
    lastVideo && lastVideo.duration > 0
      ? Math.min(100, Math.round((lastVideo.lastTime / lastVideo.duration) * 100))
      : 0;

  const minutesToday = Math.floor(studyStats.todayWatchSeconds / 60);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-32 pt-10 sm:px-6 sm:pt-16">
      {/* Hero Section with subtle ambient glow */}
      <section className="hero-ambient mx-auto max-w-3xl text-center">
        <div className="relative z-10 inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/85 glass-card px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Spotify-style synced dual subtitles · No login required</span>
        </div>

        <h1 className="relative z-10 font-display mt-6 text-4xl font-extrabold tracking-tight text-[var(--text)] sm:text-5xl lg:text-6xl leading-[1.08]">
          Learn any language from{' '}
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: 'linear-gradient(135deg, #6366f1 0%, #818cf8 45%, #38bdf8 100%)',
            }}
          >
            any video
          </span>
          , line by line.
        </h1>

        <p className="relative z-10 mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
          Paste a YouTube, Vimeo, PeerTube, Internet Archive, Dailymotion, or direct MP4 link to
          watch with synced bilingual subtitles. Click any sentence to seek or save words locally.
        </p>

        {/* Daily Streak & Local Study Stats */}
        {(studyStats.streakDays > 0 || vocabCount > 0 || historyCount > 0) && (
          <div className="relative z-10 mt-6 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]/80 glass-card px-4 py-2 text-xs text-[var(--text-secondary)] shadow-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
              <Flame className="h-3.5 w-3.5" />
              {Math.max(1, studyStats.streakDays)}-day streak
            </span>
            <span className="text-[var(--border-strong)]">·</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              {minutesToday} min watched today
            </span>
            <span className="text-[var(--border-strong)]">·</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Bookmark className="h-3.5 w-3.5 text-[var(--success)]" />
              {vocabCount} {vocabCount === 1 ? 'word' : 'words'} saved
            </span>
          </div>
        )}

        {/* Main Video URL Input Box */}
        <form onSubmit={handleSubmit} className="relative z-10 mt-8">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2.5 shadow-xl shadow-black/5 sm:flex-row sm:items-center focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)] transition-all">
            <div className="flex flex-1 items-center gap-2.5 px-2.5">
              <PlaySquare className="h-5 w-5 shrink-0 text-rose-500" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (inputError) setInputError('');
                }}
                placeholder="Paste YouTube, Vimeo, PeerTube, Archive.org, or .mp4 link..."
                className="w-full bg-transparent py-2.5 text-sm sm:text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
                aria-label="YouTube URL"
              />
              <button
                type="button"
                onClick={handlePaste}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Paste from clipboard"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </button>
            </div>

            <div className="flex items-center gap-2 sm:border-l sm:border-[var(--border)] sm:pl-2.5">
              <Dropdown
                value={targetLang}
                onChange={onChangeTargetLang}
                ariaLabel="Translation language"
                size="lg"
                options={TARGET_LANGUAGES.map((lang) => ({
                  value: lang.code,
                  label: `${lang.flag} ${lang.name}`,
                }))}
              />

              <button
                type="submit"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold leading-none text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-sm"
              >
                <span>Import</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {inputError && (
            <p className="mt-2.5 text-xs font-medium text-rose-500 text-left px-2">
              {inputError}
            </p>
          )}

          {/* Supported Sources Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text-secondary)]">Supported:</span>
            {SUPPORTED_SOURCES.map((src) => (
              <span
                key={src.id}
                title={src.hint}
                className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1 font-medium text-[var(--text-secondary)]"
              >
                {src.name}
              </span>
            ))}
          </div>

          {/* Standalone PWA Install Button — automatically hidden once installed */}
          {canInstallApp && onInstallApp && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={onInstallApp}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-all cursor-pointer shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                Install as App
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Continue Watching Banner */}
      {lastVideo && (
        <section className="mx-auto mt-10 max-w-3xl">
          <button
            onClick={() => onResumeVideo(lastVideo)}
            className="group flex w-full flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 text-left transition-all hover:border-[var(--accent)] hover:shadow-lg sm:flex-row sm:items-center cursor-pointer"
          >
            <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl sm:w-40">
              <img
                src={lastVideo.thumbnail}
                alt={lastVideo.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-md">
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                </span>
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
                <div
                  className="h-full bg-[var(--accent)]"
                  style={{ width: `${resumePercent}%` }}
                />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
                <Clock className="h-3.5 w-3.5" />
                <span>Continue where you left off</span>
                <span className="text-[var(--text-muted)]">· {formatTime(lastVideo.lastTime)}</span>
              </div>
              <h3 className="mt-1 truncate text-base font-semibold text-[var(--text)]">
                {lastVideo.title}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {lastVideo.channel} · {getLanguageByCode(lastVideo.sourceLang).name} →{' '}
                {getLanguageByCode(lastVideo.targetLang).flag}{' '}
                {getLanguageByCode(lastVideo.targetLang).name}
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] sm:pr-2">
              Resume
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>

          {(historyCount > 1 || vocabCount > 0) && (
            <div className="mt-2.5 flex justify-end">
              <button
                onClick={onOpenLibrary}
                className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                View {historyCount} recent {historyCount === 1 ? 'video' : 'videos'} &amp; {vocabCount} saved {vocabCount === 1 ? 'word' : 'words'} in Library →
              </button>
            </div>
          )}
        </section>
      )}

      {/* Curated Sample Videos */}
      <section className="mt-16">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              Try an instant demo video
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Pre-synced transcripts ready to play immediately in{' '}
              {getLanguageByCode(targetLang).flag} {getLanguageByCode(targetLang).name}.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {SAMPLE_VIDEOS.map((sample) => (
            <button
              key={sample.videoId}
              onClick={() => onLoadSample(sample, targetLang)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-left transition-all hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-xl cursor-pointer"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-[var(--bg-soft)]">
                <img
                  src={sample.thumbnail}
                  alt={sample.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
                  {formatTime(sample.duration)}
                </span>
                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-[var(--accent)]/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                  <Play className="h-3 w-3 fill-current" /> Instant Sync
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <span className="text-xs font-medium text-[var(--accent)]">{sample.channel}</span>
                <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text)]">
                  {sample.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {sample.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mt-20 grid gap-5 sm:grid-cols-3">
        {[
          {
            icon: Subtitles,
            title: 'Spotify-Style Synced Lyrics',
            desc: 'The currently spoken line lights up and smoothly scrolls into view—original sentence on top, your target language right underneath.',
          },
          {
            icon: Bookmark,
            title: 'Click-to-Save Vocabulary',
            desc: 'Tap any word in the transcript to translate it in context and save it with its exact video timestamp. Export to CSV anytime.',
          },
          {
            icon: ShieldCheck,
            title: '100% Local & Private',
            desc: 'Zero OAuth, zero servers storing your profile. Your last 15 videos, resume positions, and saved words live in your local browser cookies.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text)]">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">{desc}</p>
          </div>
        ))}
      </section>

      <footer className="mt-16 flex flex-col items-center justify-between gap-2 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row">
        <div className="flex items-center gap-2">
          <Globe2 className="h-3.5 w-3.5" />
          <span>SubFlow — Built for calm, distraction-free language learning.</span>
        </div>
        <span>
          Developed by{' '}
          <a
            href="https://notiral.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            Notiral Studio
          </a>
        </span>
      </footer>
    </div>
  );
}
