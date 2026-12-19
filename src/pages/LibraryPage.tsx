import { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Cookie,
  Download,
  Layers,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppSettings, LibraryTab, LocalBackupData, VideoRecord, VocabWord } from '../types';
import { getLanguageByCode } from '../data/languages';
import { formatTime } from '../utils/youtube';
import {
  buildBackupPayload,
  getActiveCookiesList,
  getStorageSizeBytes,
  type ConsentStatus,
} from '../utils/storage';

interface LibraryPageProps {
  activeTab: LibraryTab;
  onChangeTab: (tab: LibraryTab) => void;
  history: VideoRecord[];
  savedIds: string[];
  vocab: VocabWord[];
  settings: AppSettings;
  consent: ConsentStatus;
  onResumeVideo: (video: VideoRecord, startAt?: number) => void;
  onToggleSaveVideo: (videoId: string) => void;
  onDeleteHistoryItem: (videoId: string) => void;
  onClearHistory: () => void;
  onDeleteVocab: (id: string) => void;
  onReviewVocab: (id: string, mastered: boolean) => void;
  onToggleVideoTag: (videoId: string, tag: string) => void;
  onUpdateConsent: (status: ConsentStatus) => void;
  onImportBackup: (data: LocalBackupData) => void;
  onClearAllData: () => void;
}

const PRESET_TAGS = ['Tech', 'TED', 'Daily', 'Listening', 'Science', 'Podcast'];

export function LibraryPage({
  activeTab,
  onChangeTab,
  history,
  savedIds,
  vocab,
  settings,
  consent,
  onResumeVideo,
  onToggleSaveVideo,
  onDeleteHistoryItem,
  onClearHistory,
  onDeleteVocab,
  onReviewVocab,
  onToggleVideoTag,
  onUpdateConsent,
  onImportBackup,
  onClearAllData,
}: LibraryPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [vocabView, setVocabView] = useState<'list' | 'flashcards'>('list');
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const savedVideos = useMemo(
    () => history.filter((v) => savedIds.includes(v.videoId)),
    [history, savedIds]
  );

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (v) => v.title.toLowerCase().includes(q) || v.channel.toLowerCase().includes(q)
    );
  }, [history, searchQuery]);

  const filteredSaved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedVideos.filter((v) => {
      const matchesTag = selectedTag === 'All' || (v.tags || []).includes(selectedTag);
      const matchesQuery =
        !q || v.title.toLowerCase().includes(q) || v.channel.toLowerCase().includes(q);
      return matchesTag && matchesQuery;
    });
  }, [savedVideos, searchQuery, selectedTag]);

  const masteredCount = useMemo(() => vocab.filter((w) => w.mastered).length, [vocab]);
  const currentCard = vocab.length > 0 ? vocab[cardIndex % vocab.length] : null;

  const filteredVocab = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vocab;
    return vocab.filter(
      (w) =>
        w.word.toLowerCase().includes(q) ||
        w.translation.toLowerCase().includes(q) ||
        w.sentence.toLowerCase().includes(q) ||
        w.videoTitle.toLowerCase().includes(q)
    );
  }, [vocab, searchQuery]);

  const cookies = activeTab === 'cookies' ? getActiveCookiesList() : [];
  const storageKB = (getStorageSizeBytes() / 1024).toFixed(1);

  const handleExportJson = () => {
    const payload = buildBackupPayload(settings, history, savedIds, vocab);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup exported as JSON.');
  };

  const handleExportVocabCsv = () => {
    const header = 'Word,Translation,Sentence,Sentence Translation,Video,Timestamp\n';
    const esc = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
    const rows = vocab
      .map((w) =>
        [
          esc(w.word),
          esc(w.translation),
          esc(w.sentence),
          esc(w.sentenceTranslation),
          esc(w.videoTitle),
          esc(formatTime(w.timestamp)),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subflow-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LocalBackupData;
        if (!parsed || !Array.isArray(parsed.history) || !Array.isArray(parsed.vocab)) {
          setBackupMessage('Invalid backup file format.');
          return;
        }
        onImportBackup(parsed);
        setBackupMessage('Backup restored successfully!');
      } catch {
        setBackupMessage('Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tabClass = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
      active
        ? 'bg-[var(--accent)] text-white shadow-sm'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
    }`;

  const renderVideoCard = (video: VideoRecord) => {
    const isSaved = savedIds.includes(video.videoId);
    const progressPct =
      video.duration > 0 ? Math.min(100, Math.round((video.lastTime / video.duration) * 100)) : 0;

    return (
      <div
        key={video.videoId}
        className="group flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 transition-all hover:border-[var(--border-strong)] sm:flex-row sm:items-center"
      >
        <button
          onClick={() => onResumeVideo(video)}
          className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl sm:w-40 cursor-pointer"
        >
          <img src={video.thumbnail} alt={video.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-white">
              <Play className="h-4 w-4 fill-current ml-0.5" />
            </span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
            <div className="h-full bg-[var(--accent)]" style={{ width: `${progressPct}%` }} />
          </div>
        </button>

        <div className="min-w-0 flex-1">
          <button
            onClick={() => onResumeVideo(video)}
            className="text-left cursor-pointer"
          >
            <h3 className="truncate text-sm font-semibold text-[var(--text)] hover:text-[var(--accent)] transition-colors">
              {video.title}
            </h3>
          </button>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {video.channel} · {getLanguageByCode(video.sourceLang).name} →{' '}
            {getLanguageByCode(video.targetLang).flag} {getLanguageByCode(video.targetLang).name}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              {formatTime(video.lastTime)} / {formatTime(video.duration || 0)}
            </span>
            <span className="rounded-md bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-medium">
              {video.cues.length} lines
            </span>
          </div>
          {activeTab === 'saved' && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Tag className="h-3 w-3 text-[var(--text-muted)]" />
              {PRESET_TAGS.map((tag) => {
                const active = (video.tags || []).includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onToggleVideoTag(video.videoId, tag)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-white'
                        : 'border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-center">
          <button
            onClick={() => onToggleSaveVideo(video.videoId)}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              isSaved
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-soft)]'
            }`}
            title={isSaved ? 'Remove bookmark' : 'Save video'}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
          <button
            onClick={() => onResumeVideo(video)}
            className="rounded-xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
          >
            Resume
          </button>
          <button
            onClick={() => onDeleteHistoryItem(video.videoId)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 transition-colors cursor-pointer"
            title="Remove from history"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text)] sm:text-3xl">
            Library &amp; Local Storage
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage your last 15 watched videos, saved videos, vocabulary, and browser cookies.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5">
          <button onClick={() => onChangeTab('history')} className={tabClass(activeTab === 'history')}>
            <Clock className="h-4 w-4" />
            <span>History ({history.length})</span>
          </button>
          <button onClick={() => onChangeTab('saved')} className={tabClass(activeTab === 'saved')}>
            <Bookmark className="h-4 w-4" />
            <span>Saved ({savedVideos.length})</span>
          </button>
          <button onClick={() => onChangeTab('vocab')} className={tabClass(activeTab === 'vocab')}>
            <BookOpen className="h-4 w-4" />
            <span>Vocabulary ({vocab.length})</span>
          </button>
          <button onClick={() => onChangeTab('cookies')} className={tabClass(activeTab === 'cookies')}>
            <Cookie className="h-4 w-4" />
            <span>Cookies &amp; Data</span>
          </button>
        </div>

        {activeTab !== 'cookies' && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* HISTORY TAB */}
      {activeTab === 'history' && (
        <div className="mt-6 space-y-3">
          {filteredHistory.length > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
                <span>Showing {filteredHistory.length} of max 15 recently watched videos</span>
                <button
                  onClick={onClearHistory}
                  className="text-rose-500 hover:underline cursor-pointer"
                >
                  Clear history
                </button>
              </div>
              {filteredHistory.map(renderVideoCard)}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] p-12 text-center">
              <Clock className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <h3 className="mt-3 text-sm font-semibold text-[var(--text)]">No videos watched yet</h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Import a YouTube link or try a demo video from the Home page.
              </p>
            </div>
          )}
        </div>
      )}

      {/* SAVED TAB */}
      {activeTab === 'saved' && (
        <div className="mt-6 space-y-4">
          {savedVideos.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...PRESET_TAGS].map((tag) => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    selectedTag === tag
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {filteredSaved.length > 0 ? (
            <div className="space-y-3">{filteredSaved.map(renderVideoCard)}</div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] p-12 text-center">
              <Bookmark className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <h3 className="mt-3 text-sm font-semibold text-[var(--text)]">
                {savedVideos.length > 0 ? `No saved videos tagged "${selectedTag}"` : 'No saved videos'}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {savedVideos.length > 0
                  ? 'Select another tag or click a tag pill on a saved video.'
                  : 'Click the bookmark icon on any video in the Player or History to keep it here.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* VOCAB TAB */}
      {activeTab === 'vocab' && (
        <div className="mt-6">
          {vocab.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1 text-xs font-medium">
                  <button
                    onClick={() => setVocabView('list')}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      vocabView === 'list'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    Word List
                  </button>
                  <button
                    onClick={() => {
                      setVocabView('flashcards');
                      setCardFlipped(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      vocabView === 'flashcards'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Flashcards
                  </button>
                </div>
                <span className="text-xs text-[var(--text-muted)]">
                  {masteredCount}/{vocab.length} mastered
                </span>
              </div>

              <button
                onClick={handleExportVocabCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV (Anki)
              </button>
            </div>
          )}

          {vocab.length > 0 && vocabView === 'flashcards' && currentCard ? (
            <div className="mx-auto max-w-xl py-2">
              <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Card {(cardIndex % vocab.length) + 1} of {vocab.length}
                </span>
                <span className="tabular-nums">
                  {Math.round((masteredCount / Math.max(1, vocab.length)) * 100)}% mastered
                </span>
              </div>
              <div className="mb-5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
                <div
                  className="h-full rounded-full bg-[var(--success)] transition-all duration-300"
                  style={{ width: `${(masteredCount / Math.max(1, vocab.length)) * 100}%` }}
                />
              </div>

              <div
                className="flashcard-scene cursor-pointer"
                onClick={() => setCardFlipped((f) => !f)}
              >
                <div className={`flashcard-inner min-h-[260px] ${cardFlipped ? 'is-flipped' : ''}`}>
                  {/* Front */}
                  <div className="flashcard-face absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-8 text-center shadow-xl">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
                      <Sparkles className="h-3 w-3" /> Tap card to reveal translation
                    </span>
                    <h3 className="font-display mt-5 text-3xl font-extrabold text-[var(--text)]">
                      {currentCard.word}
                    </h3>
                    <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                      “{currentCard.sentence}”
                    </p>
                  </div>

                  {/* Back */}
                  <div className="flashcard-face flashcard-back absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-[var(--accent)]/50 bg-[var(--bg-elevated)] p-8 text-center shadow-xl">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                      Translation
                    </span>
                    <h3 className="font-display mt-3 text-3xl font-extrabold text-[var(--accent)]">
                      {currentCard.translation}
                    </h3>
                    {currentCard.sentenceTranslation && (
                      <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                        {currentCard.sentenceTranslation}
                      </p>
                    )}
                    <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                      {currentCard.videoTitle} · {formatTime(currentCard.timestamp)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    onReviewVocab(currentCard.id, false);
                    setCardFlipped(false);
                    setCardIndex((i) => i + 1);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 text-sm font-semibold text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Review Again
                </button>
                <button
                  onClick={() => {
                    onReviewVocab(currentCard.id, true);
                    setCardFlipped(false);
                    setCardIndex((i) => i + 1);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--success)] px-5 text-sm font-semibold text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  I Know It
                </button>
              </div>
            </div>
          ) : filteredVocab.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredVocab.map((w) => {
                const parentVideo = history.find((v) => v.videoId === w.videoId);
                return (
                  <div
                    key={w.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-base font-bold text-[var(--text)]">{w.word}</span>
                          <span className="text-[var(--text-muted)]">→</span>
                          <span className="text-sm font-semibold text-[var(--accent)]">
                            {w.translation}
                          </span>
                          {w.mastered && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                              Mastered
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => onDeleteVocab(w.id)}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500 transition-colors cursor-pointer"
                          title="Delete word"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        “{w.sentence}”
                      </p>
                      {w.sentenceTranslation && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                          {w.sentenceTranslation}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                      <span className="truncate pr-2">{w.videoTitle}</span>
                      {parentVideo ? (
                        <button
                          onClick={() => onResumeVideo(parentVideo, w.timestamp)}
                          className="shrink-0 font-semibold text-[var(--accent)] hover:underline cursor-pointer tabular-nums"
                        >
                          Jump to {formatTime(w.timestamp)} →
                        </button>
                      ) : (
                        <span className="shrink-0 tabular-nums">{formatTime(w.timestamp)}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] p-12 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <h3 className="mt-3 text-sm font-semibold text-[var(--text)]">No saved words yet</h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                While watching a video, click any word in the original subtitle line to translate and save it.
              </p>
            </div>
          )}
        </div>
      )}

      {/* COOKIES & DATA TAB */}
      {activeTab === 'cookies' && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text)]">Cookie Consent</h3>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor:
                    consent === 'accepted' ? 'rgba(52,211,153,0.12)' : 'rgba(251,191,36,0.12)',
                  color: consent === 'accepted' ? 'var(--success)' : 'var(--warning)',
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {consent === 'accepted' ? 'Accepted' : consent === 'declined' ? 'Session Only' : 'Not Set'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              When accepted, SubFlow saves your theme, target language, and resume timestamp in
              local cookies, and stores your last 15 videos, saved videos, and vocabulary in your
              browser’s localStorage.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => onUpdateConsent('accepted')}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
              >
                Enable Local Persistence
              </button>
              <button
                onClick={() => onUpdateConsent('declined')}
                className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-soft)] transition-colors cursor-pointer"
              >
                Session Only
              </button>
            </div>

            <div className="mt-6 border-t border-[var(--border)] pt-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Local storage used</span>
                <span className="font-semibold text-[var(--text)]">{storageKB} KB</span>
              </div>
              <h4 className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Active SubFlow Cookies ({cookies.length})
              </h4>
              {cookies.length > 0 ? (
                <div className="mt-2 space-y-1.5">
                  {cookies.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-center justify-between rounded-lg bg-[var(--bg-soft)] px-3 py-1.5 text-xs font-mono"
                    >
                      <span className="text-[var(--accent)]">{c.name}</span>
                      <span className="truncate pl-3 text-[var(--text-secondary)]">{c.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-muted)]">No cookies stored yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <h3 className="text-base font-semibold text-[var(--text)]">Backup &amp; Reset</h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Export your complete history, saved videos, vocabulary, and preferences as a single
              JSON file so you can move them between browsers or devices anytime.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-soft)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export Backup (.json)
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-soft)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" /> Import Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>

            {backupMessage && (
              <p className="mt-3 text-xs font-medium text-[var(--success)]">{backupMessage}</p>
            )}

            <div className="mt-8 border-t border-[var(--border)] pt-4">
              <h4 className="text-sm font-semibold text-rose-500">Danger Zone</h4>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Permanently delete all local history, saved videos, vocabulary words, and cached
                translations from this browser.
              </p>
              <button
                onClick={onClearAllData}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear All Local Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
