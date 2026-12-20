import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { CookieBanner } from './components/CookieBanner';
import { ImportProgressModal } from './components/ImportProgressModal';
import { HomePage } from './pages/HomePage';
import { PlayerPage } from './pages/PlayerPage';
import { LibraryPage } from './pages/LibraryPage';
import {
  clearAllLocalData,
  getConsentStatus,
  getLastPlaybackFromCookies,
  loadHistory,
  loadSavedIds,
  loadSettings,
  loadStudyStats,
  loadVocab,
  recordStudySeconds,
  saveHistory,
  saveLastPlaybackCookie,
  saveSavedIds,
  saveSettings,
  saveVocab,
  setConsentStatus,
  type ConsentStatus,
} from './utils/storage';
import {
  buildFallbackGuideCues,
  fetchTranscriptFromApi,
  mergeCuesIntoSentences,
  translateCuesBatch,
} from './utils/youtube';
import { fetchMediaMetadata, parseMediaUrl } from './utils/media';
import { buildSampleVideoRecord, SAMPLE_VIDEOS, type SampleVideoDef } from './data/samples';
import { getLanguageByCode } from './data/languages';
import type {
  AppSettings,
  ImportProgressState,
  LibraryTab,
  LocalBackupData,
  PageRoute,
  StudyStats,
  SubtitleCue,
  VideoRecord,
  VocabWord,
} from './types';

const INITIAL_PROGRESS: ImportProgressState = {
  active: false,
  videoId: '',
  title: '',
  thumbnail: '',
  targetLang: 'tr',
  percent: 0,
  stepIndex: 0,
  stepLabel: '',
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function App() {
  const [consent, setConsent] = useState<ConsentStatus>(() => getConsentStatus());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<VideoRecord[]>(() => loadHistory());
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [vocab, setVocab] = useState<VocabWord[]>(() => loadVocab());
  const [studyStats, setStudyStats] = useState<StudyStats>(() => loadStudyStats());

  const [route, setRoute] = useState<PageRoute>('home');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('history');
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);
  const [importState, setImportState] = useState<ImportProgressState>(INITIAL_PROGRESS);
  const [isTranslatingLive, setIsTranslatingLive] = useState(false);
  const [liveTranslationPct, setLiveTranslationPct] = useState(0);
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(display-mode: standalone)').matches;
  });

  const cancelRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  // Capture Chrome/Edge PWA install prompt & hide button once installed
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsAppInstalled(true);
      setInstallPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setIsAppInstalled(true);
    }
    setInstallPromptEvent(null);
  };

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Scroll to top cleanly when switching pages
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [route]);

  // Persist settings whenever they change (if consent accepted)
  useEffect(() => {
    if (consent === 'accepted') {
      saveSettings(settings);
    }
  }, [settings, consent]);

  // Resolve last watched video from cookies + history for "Continue Watching"
  const lastVideo = useMemo<VideoRecord | null>(() => {
    if (history.length === 0) return null;
    const { videoId, lastTime } = getLastPlaybackFromCookies();
    if (videoId) {
      const found = history.find((v) => v.videoId === videoId);
      if (found) {
        return { ...found, lastTime: Math.max(found.lastTime || 0, lastTime || 0) };
      }
    }
    return history[0];
  }, [history]);

  const upsertHistory = useCallback(
    (record: VideoRecord) => {
      setHistory((prev) => {
        const filtered = prev.filter((v) => v.videoId !== record.videoId);
        const next = [{ ...record, lastWatchedAt: Date.now() }, ...filtered].slice(0, 15);
        if (consent === 'accepted') {
          saveHistory(next);
        }
        return next;
      });
    },
    [consent]
  );

  const handleAcceptCookies = () => {
    setConsentStatus('accepted');
    setConsent('accepted');
    saveSettings(settings);
    saveHistory(history);
    saveSavedIds(savedIds);
    saveVocab(vocab);
    if (activeVideo) {
      saveLastPlaybackCookie(activeVideo.videoId, activeVideo.lastTime || 0);
    }
  };

  const handleDeclineCookies = () => {
    setConsentStatus('declined');
    setConsent('declined');
  };

  const handleUpdateConsent = (status: ConsentStatus) => {
    if (status === 'accepted') handleAcceptCookies();
    else handleDeclineCookies();
  };

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleTheme = () => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' };
      if (consent === 'accepted') saveSettings(next);
      return next;
    });
  };

  const handleToggleSaveVideo = useCallback(
    (videoId: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(videoId);
        const next = exists ? prev.filter((id) => id !== videoId) : [videoId, ...prev];
        if (consent === 'accepted') saveSavedIds(next);
        return next;
      });
    },
    [consent]
  );

  const handleTimeUpdate = useCallback(
    (videoId: string, time: number, duration: number) => {
      if (consent === 'accepted') {
        saveLastPlaybackCookie(videoId, time);
        setStudyStats((prev) => recordStudySeconds(prev, 2));
      }
      setActiveVideo((prev) =>
        prev && prev.videoId === videoId
          ? { ...prev, lastTime: time, duration: duration > 0 ? duration : prev.duration }
          : prev
      );
      setHistory((prev) => {
        const idx = prev.findIndex((v) => v.videoId === videoId);
        if (idx === -1) return prev;
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          lastTime: time,
          duration: duration > 0 ? duration : next[idx].duration,
          lastWatchedAt: Date.now(),
        };
        if (consent === 'accepted') saveHistory(next);
        return next;
      });
    },
    [consent]
  );

  const handleDeleteHistoryItem = (videoId: string) => {
    setHistory((prev) => {
      const next = prev.filter((v) => v.videoId !== videoId);
      if (consent === 'accepted') saveHistory(next);
      return next;
    });
    if (activeVideo?.videoId === videoId) {
      setActiveVideo(null);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    if (consent === 'accepted') saveHistory([]);
  };

  const handleSaveVocabWord = (word: Omit<VocabWord, 'id' | 'createdAt'>) => {
    const id = `${word.videoId}_${word.word.toLowerCase()}_${Math.floor(word.timestamp)}`;
    setVocab((prev) => {
      if (prev.some((w) => w.id === id)) return prev;
      const next: VocabWord[] = [{ ...word, id, createdAt: Date.now() }, ...prev];
      if (consent === 'accepted') saveVocab(next);
      return next;
    });
  };

  const handleDeleteVocab = (id: string) => {
    setVocab((prev) => {
      const next = prev.filter((w) => w.id !== id);
      if (consent === 'accepted') saveVocab(next);
      return next;
    });
  };

  const handleReviewVocab = (id: string, mastered: boolean) => {
    setVocab((prev) => {
      const next = prev.map((w) =>
        w.id === id ? { ...w, mastered, reviewCount: (w.reviewCount || 0) + 1 } : w
      );
      if (consent === 'accepted') saveVocab(next);
      return next;
    });
  };

  const handleToggleVideoTag = (videoId: string, tag: string) => {
    setHistory((prev) => {
      const next = prev.map((v) => {
        if (v.videoId !== videoId) return v;
        const currentTags = v.tags || [];
        const tags = currentTags.includes(tag)
          ? currentTags.filter((t) => t !== tag)
          : [...currentTags, tag];
        return { ...v, tags };
      });
      if (consent === 'accepted') saveHistory(next);
      return next;
    });
  };

  const handleImportBackup = (data: LocalBackupData) => {
    if (data.settings) setSettings(data.settings);
    setHistory(data.history.slice(0, 15));
    setSavedIds(data.savedIds || []);
    setVocab(data.vocab || []);
    if (consent === 'accepted') {
      saveSettings(data.settings || settings);
      saveHistory(data.history.slice(0, 15));
      saveSavedIds(data.savedIds || []);
      saveVocab(data.vocab || []);
    }
  };

  const handleClearAllData = () => {
    clearAllLocalData();
    setHistory([]);
    setSavedIds([]);
    setVocab([]);
    setActiveVideo(null);
    setRoute('home');
  };

  const handleCancelImport = () => {
    cancelRef.current.cancelled = true;
    setImportState(INITIAL_PROGRESS);
  };

  // Load curated sample video — prefer REAL millisecond-synced YouTube captions from /api/transcript!
  const handleLoadSample = async (sample: SampleVideoDef, targetLang: string) => {
    cancelRef.current = { cancelled: false };
    const signal = cancelRef.current;

    setImportState({
      active: true,
      videoId: sample.videoId,
      title: sample.title,
      thumbnail: sample.thumbnail,
      targetLang,
      percent: 18,
      stepIndex: 0,
      stepLabel: 'Parsing YouTube link...',
    });
    await sleep(160);
    if (signal.cancelled) return;

    setImportState((p) => ({
      ...p,
      percent: 42,
      stepIndex: 2,
      stepLabel: 'Fetching real synced YouTube captions...',
    }));

    const existing = history.find((h) => h.videoId === sample.videoId);
    // 1. Prefer bundled static real YouTube captions (/demos/<id>.json) so demos work 100% on Vercel
    let liveRes: Awaited<ReturnType<typeof fetchTranscriptFromApi>> = {
      videoId: sample.videoId,
      cues: [],
      source: 'none',
    };
    try {
      const staticRes = await fetch(`/demos/${sample.videoId}.json`);
      if (staticRes.ok) {
        const staticData = await staticRes.json();
        if (Array.isArray(staticData?.cues) && staticData.cues.length > 0) {
          liveRes = staticData;
        }
      }
    } catch {
      // ignore and fall back to /api/transcript
    }
    if (!liveRes.cues.length) {
      liveRes = await fetchTranscriptFromApi(sample.videoId);
    }
    if (signal.cancelled) return;

    let record: VideoRecord;
    if (liveRes.cues.length > 0) {
      const mergedCues = mergeCuesIntoSentences(liveRes.cues);
      setImportState((p) => ({
        ...p,
        percent: 58,
        stepIndex: 3,
        stepLabel: `Translating first ${Math.min(mergedCues.length, 45)} of ${mergedCues.length} sentences to ${getLanguageByCode(targetLang).name}...`,
      }));
      const translatedCues = await translateCuesBatch(
        mergedCues,
        liveRes.language || sample.sourceLang,
        targetLang,
        (done, total) => {
          setImportState((p) => ({
            ...p,
            percent: 58 + (done / Math.max(1, total)) * 38,
          }));
        },
        signal,
        45
      );
      if (signal.cancelled) return;

      record = {
        videoId: sample.videoId,
        platform: 'youtube',
        sourceUrl: `https://www.youtube.com/embed/${sample.videoId}`,
        title: liveRes.title || sample.title,
        channel: liveRes.author || sample.channel,
        thumbnail: sample.thumbnail,
        duration: liveRes.duration || sample.duration,
        sourceLang: liveRes.language || sample.sourceLang,
        targetLang,
        cues: translatedCues,
        lastTime: existing?.transcriptSource !== 'sample' ? existing?.lastTime || 0 : 0,
        lastWatchedAt: Date.now(),
        saved: savedIds.includes(sample.videoId),
        transcriptSource:
          liveRes.source === 'youtube-manual' ? 'youtube-manual' : 'youtube-auto',
      };
    } else {
      // Offline / API fallback
      record = buildSampleVideoRecord(sample, targetLang);
      if (existing) {
        record.lastTime = existing.lastTime;
      }
      const needsTranslation = record.cues.some((c) => !c.translation);
      if (needsTranslation) {
        setImportState((p) => ({
          ...p,
          percent: 62,
          stepIndex: 3,
          stepLabel: `Translating lines to ${getLanguageByCode(targetLang).name}...`,
        }));
        record.cues = await translateCuesBatch(
          record.cues,
          record.sourceLang,
          targetLang,
          (done, total) => {
            setImportState((p) => ({
              ...p,
              percent: 62 + (done / Math.max(1, total)) * 34,
            }));
          },
          signal
        );
        if (signal.cancelled) return;
      }
    }

    setImportState((p) => ({
      ...p,
      percent: 100,
      stepIndex: 4,
      stepLabel: 'Ready!',
    }));
    await sleep(180);
    if (signal.cancelled) return;

    setSettings((prev) => ({ ...prev, targetLang }));
    setActiveVideo(record);
    upsertHistory(record);
    setImportState(INITIAL_PROGRESS);
    setRoute('player');
  };

  // Import YouTube or open-source video URL (Vimeo, PeerTube, Archive.org, Dailymotion, Direct MP4/WebM)
  const handleImportUrl = async (url: string, targetLang: string) => {
    const parsed = parseMediaUrl(url);
    if (!parsed) return;

    const videoId = parsed.id;

    // If it matches a YouTube sample video, use the instant curated transcript
    if (parsed.platform === 'youtube') {
      const matchedSample = SAMPLE_VIDEOS.find((s) => s.videoId === videoId);
      if (matchedSample) {
        await handleLoadSample(matchedSample, targetLang);
        return;
      }
    }

    cancelRef.current = { cancelled: false };
    const signal = cancelRef.current;

    setImportState({
      active: true,
      videoId,
      title: `Connecting to ${parsed.label}...`,
      thumbnail:
        parsed.platform === 'youtube'
          ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
          : '',
      targetLang,
      percent: 12,
      stepIndex: 0,
      stepLabel: `Parsing ${parsed.label} link...`,
    });

    await sleep(180);
    if (signal.cancelled) return;

    setImportState((p) => ({
      ...p,
      percent: 28,
      stepIndex: 1,
      stepLabel: 'Fetching video title & thumbnail...',
    }));

    const meta = await fetchMediaMetadata(parsed);
    if (signal.cancelled) return;

    setImportState((p) => ({
      ...p,
      title: meta.title,
      thumbnail: meta.thumbnail,
      percent: 48,
      stepIndex: 2,
      stepLabel:
        parsed.platform === 'youtube'
          ? 'Extracting YouTube subtitles & timestamps...'
          : 'Preparing open-source video player...',
    }));

    let cues: SubtitleCue[] = [];
    let sourceLang = 'en';
    let duration = meta.duration || 0;
    let title = meta.title;
    let author = meta.author;
    let transcriptSource: VideoRecord['transcriptSource'] = 'fallback';

    if (parsed.platform === 'youtube') {
      const transcriptRes = await fetchTranscriptFromApi(videoId);
      if (signal.cancelled) return;

      cues = transcriptRes.cues;
      sourceLang = transcriptRes.language || 'en';
      duration = transcriptRes.duration || duration;
      title = transcriptRes.title || title;
      author = transcriptRes.author || author;
      transcriptSource =
        transcriptRes.source === 'youtube-manual'
          ? 'youtube-manual'
          : transcriptRes.source === 'youtube-auto'
          ? 'youtube-auto'
          : 'fallback';
    }

    if (!cues.length) {
      cues =
        parsed.platform === 'youtube'
          ? buildFallbackGuideCues(title)
          : [
              {
                id: 0,
                start: 0,
                end: 6,
                text: `${parsed.label} video loaded and ready to play.`,
                translation: 'Upload a .SRT or .VTT subtitle file below to sync bilingual captions.',
              },
              {
                id: 1,
                start: 6.5,
                end: 13,
                text: 'Click SRT / VTT below the video player to import subtitles in any language.',
                translation: 'Once uploaded, every line will translate and highlight automatically.',
              },
            ];
      sourceLang = 'en';
    } else {
      cues = mergeCuesIntoSentences(cues);
      setImportState((p) => ({
        ...p,
        percent: 62,
        stepIndex: 3,
        stepLabel: `Translating first ${Math.min(cues.length, 45)} of ${cues.length} sentences to ${getLanguageByCode(targetLang).name}...`,
      }));
      cues = await translateCuesBatch(
        cues,
        sourceLang,
        targetLang,
        (done, total) => {
          setImportState((p) => ({
            ...p,
            percent: 62 + (done / Math.max(1, total)) * 34,
          }));
        },
        signal,
        45
      );
      if (signal.cancelled) return;
    }

    setImportState((p) => ({
      ...p,
      percent: 100,
      stepIndex: 4,
      stepLabel: 'Opening synced player...',
    }));
    await sleep(200);
    if (signal.cancelled) return;

    const record: VideoRecord = {
      videoId,
      platform: parsed.platform,
      sourceUrl: parsed.embedUrl || parsed.directUrl || parsed.originalUrl,
      title,
      channel: author,
      thumbnail: meta.thumbnail,
      duration: duration || (cues[cues.length - 1]?.end ?? 0),
      sourceLang,
      targetLang,
      cues,
      lastTime: 0,
      lastWatchedAt: Date.now(),
      saved: savedIds.includes(videoId),
      transcriptSource,
    };

    setSettings((prev) => ({ ...prev, targetLang }));
    setActiveVideo(record);
    upsertHistory(record);
    setImportState(INITIAL_PROGRESS);
    setRoute('player');
  };

  // Live re-translate inside Player when user changes target language
  const handleChangePlayerTargetLang = async (newLang: string) => {
    setSettings((prev) => ({ ...prev, targetLang: newLang }));
    if (!activeVideo) return;

    // Only use preloaded sample translations when the video is actually using sample cues
    if (activeVideo.transcriptSource === 'sample') {
      const sample = SAMPLE_VIDEOS.find((s) => s.videoId === activeVideo.videoId);
      if (sample && sample.cues[0]?.translations[newLang]) {
        const updated: VideoRecord = {
          ...activeVideo,
          targetLang: newLang,
          cues: activeVideo.cues.map((c, idx) => ({
            ...c,
            translation: sample.cues[idx]?.translations[newLang] ?? c.translation,
          })),
        };
        setActiveVideo(updated);
        upsertHistory(updated);
        return;
      }
    }

    // Otherwise live-translate via MyMemory API
    setIsTranslatingLive(true);
    setLiveTranslationPct(5);
    const clearedCues = activeVideo.cues.map((c) => ({ ...c, translation: undefined }));
    setActiveVideo((prev) => (prev ? { ...prev, targetLang: newLang, cues: clearedCues } : prev));

    const translatedCues = await translateCuesBatch(
      clearedCues,
      activeVideo.sourceLang,
      newLang,
      (done, total, partial) => {
        setLiveTranslationPct((done / Math.max(1, total)) * 100);
        setActiveVideo((prev) =>
          prev && prev.videoId === activeVideo.videoId
            ? { ...prev, targetLang: newLang, cues: partial }
            : prev
        );
      }
    );

    const updated: VideoRecord = {
      ...activeVideo,
      targetLang: newLang,
      cues: translatedCues,
    };
    setActiveVideo(updated);
    upsertHistory(updated);
    setIsTranslatingLive(false);
    setLiveTranslationPct(100);
  };

  const handleUploadCues = async (cues: SubtitleCue[]) => {
    if (!activeVideo) return;
    const merged = mergeCuesIntoSentences(cues);
    setIsTranslatingLive(true);
    setLiveTranslationPct(8);
    const baseVideo: VideoRecord = {
      ...activeVideo,
      cues: merged,
      transcriptSource: 'uploaded',
    };
    setActiveVideo(baseVideo);

    const translated = await translateCuesBatch(
      merged,
      baseVideo.sourceLang,
      settings.targetLang,
      (done, total, partial) => {
        setLiveTranslationPct((done / Math.max(1, total)) * 100);
        setActiveVideo((prev) =>
          prev && prev.videoId === baseVideo.videoId ? { ...prev, cues: partial } : prev
        );
      },
      undefined,
      45
    );

    const updated = { ...baseVideo, cues: translated };
    setActiveVideo(updated);
    upsertHistory(updated);
    setIsTranslatingLive(false);
  };

  const handlePatchCueTranslations = useCallback(
    (videoId: string, updates: Record<number, string>, targetLang: string) => {
      setActiveVideo((prev) => {
        if (!prev || prev.videoId !== videoId || prev.targetLang !== targetLang) return prev;
        let changed = false;
        const nextCues = prev.cues.map((c) => {
          const tr = updates[c.id];
          if (tr && c.translation !== tr) {
            changed = true;
            return { ...c, translation: tr };
          }
          return c;
        });
        if (!changed) return prev;
        return { ...prev, cues: nextCues };
      });
      setHistory((prev) => {
        const idx = prev.findIndex((v) => v.videoId === videoId);
        if (idx === -1) return prev;
        const current = prev[idx];
        if (current.targetLang !== targetLang) return prev;
        let changed = false;
        const nextCues = current.cues.map((c) => {
          const tr = updates[c.id];
          if (tr && c.translation !== tr) {
            changed = true;
            return { ...c, translation: tr };
          }
          return c;
        });
        if (!changed) return prev;
        const next = [...prev];
        next[idx] = { ...current, cues: nextCues };
        if (consent === 'accepted') saveHistory(next);
        return next;
      });
    },
    [consent]
  );

  const handleResumeVideo = (video: VideoRecord, startAt?: number) => {
    const resumeRecord = startAt !== undefined ? { ...video, lastTime: startAt } : video;
    setActiveVideo(resumeRecord);
    setSettings((prev) => ({ ...prev, targetLang: video.targetLang || prev.targetLang }));
    setRoute('player');
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <Navbar
        route={route}
        onNavigate={setRoute}
        hasActiveVideo={Boolean(activeVideo)}
        savedCount={savedIds.length}
        vocabCount={vocab.length}
        theme={settings.theme}
        onToggleTheme={handleToggleTheme}
        cookieAccepted={consent === 'accepted'}
        onOpenCookieSettings={() => {
          setLibraryTab('cookies');
          setRoute('library');
        }}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            targetLang={settings.targetLang}
            onChangeTargetLang={(lang) => handleUpdateSettings({ targetLang: lang })}
            onImportUrl={handleImportUrl}
            onLoadSample={handleLoadSample}
            lastVideo={lastVideo}
            onResumeVideo={(v) => handleResumeVideo(v)}
            historyCount={history.length}
            vocabCount={vocab.length}
            studyStats={studyStats}
            canInstallApp={!isAppInstalled && Boolean(installPromptEvent)}
            onInstallApp={handleInstallApp}
            onOpenLibrary={() => {
              setLibraryTab('history');
              setRoute('library');
            }}
          />
        )}

        {route === 'player' && activeVideo && (
          <PlayerPage
            video={activeVideo}
            settings={settings}
            isSaved={savedIds.includes(activeVideo.videoId)}
            savedVocabWords={vocab}
            isTranslatingLive={isTranslatingLive}
            translationProgress={liveTranslationPct}
            onBack={() => setRoute('home')}
            onTimeUpdate={handleTimeUpdate}
            onToggleSaveVideo={handleToggleSaveVideo}
            onChangeTargetLang={handleChangePlayerTargetLang}
            onUpdateSettings={handleUpdateSettings}
            onSaveVocabWord={handleSaveVocabWord}
            onUploadCues={handleUploadCues}
            onPatchCueTranslations={handlePatchCueTranslations}
            onSelectSuggested={(sample) => handleLoadSample(sample, settings.targetLang)}
          />
        )}

        {route === 'library' && (
          <LibraryPage
            activeTab={libraryTab}
            onChangeTab={setLibraryTab}
            history={history}
            savedIds={savedIds}
            vocab={vocab}
            settings={settings}
            consent={consent}
            onResumeVideo={handleResumeVideo}
            onToggleSaveVideo={handleToggleSaveVideo}
            onDeleteHistoryItem={handleDeleteHistoryItem}
            onClearHistory={handleClearHistory}
            onDeleteVocab={handleDeleteVocab}
            onReviewVocab={handleReviewVocab}
            onToggleVideoTag={handleToggleVideoTag}
            onUpdateConsent={handleUpdateConsent}
            onImportBackup={handleImportBackup}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      <ImportProgressModal state={importState} onCancel={handleCancelImport} />

      {consent === 'unset' && (
        <CookieBanner onAccept={handleAcceptCookies} onDecline={handleDeclineCookies} />
      )}
    </div>
  );
}

export default App;
