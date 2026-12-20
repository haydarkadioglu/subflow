import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Columns2,
  Eye,
  EyeOff,
  Keyboard,
  LocateFixed,
  Loader2,
  Maximize2,
  Minus,
  MousePointerClick,
  PanelRight,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  RotateCw,
  Search,
  Subtitles,
  Timer,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Dropdown } from '../components/Dropdown';
import type { AppSettings, DisplayMode, PlayerLayoutMode, SubtitleCue, VideoRecord, VocabWord } from '../types';
import { TARGET_LANGUAGES, getLanguageByCode } from '../data/languages';
import { formatTime, parseSubtitleFile, translateCueChunk, translateTextDetailed } from '../utils/youtube';
import { getPlatformLabel } from '../utils/media';
import { SAMPLE_VIDEOS, type SampleVideoDef } from '../data/samples';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  destroy: () => void;
}

interface PlayerPageProps {
  video: VideoRecord;
  settings: AppSettings;
  isSaved: boolean;
  savedVocabWords: VocabWord[];
  isTranslatingLive: boolean;
  translationProgress: number;
  onBack: () => void;
  onTimeUpdate: (videoId: string, time: number, duration: number) => void;
  onToggleSaveVideo: (videoId: string) => void;
  onChangeTargetLang: (lang: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSaveVocabWord: (word: Omit<VocabWord, 'id' | 'createdAt'>) => void;
  onUploadCues: (cues: SubtitleCue[]) => void;
  onPatchCueTranslations?: (videoId: string, updates: Record<number, string>, targetLang: string) => void;
  onSelectSuggested?: (sample: SampleVideoDef) => void;
}

interface WordLookupState {
  cueId: number;
  word: string;
  translation: string;
  loading: boolean;
  failed?: boolean;
  sentence: string;
  sentenceTranslation: string;
  timestamp: number;
}

function loadYouTubeApi(): Promise<void> {
  return new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }
    const existing = document.getElementById('yt-iframe-api-script');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'yt-iframe-api-script';
      script.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(script);
    }
  });
}

export function PlayerPage({
  video,
  settings,
  isSaved,
  savedVocabWords,
  isTranslatingLive,
  translationProgress,
  onBack,
  onTimeUpdate,
  onToggleSaveVideo,
  onChangeTargetLang,
  onUpdateSettings,
  onSaveVocabWord,
  onUploadCues,
  onPatchCueTranslations,
  onSelectSuggested,
}: PlayerPageProps) {
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const playerFrameRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  const cueRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastSavedTickRef = useRef<number>(0);
  const pausedByHoverRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(false);
  const bgTranslatingRef = useRef<boolean>(false);
  const activeCueIndexRef = useRef<number>(0);
  const platform = video.platform || 'youtube';
  const isYouTube = platform === 'youtube';
  const isDirectVideo = platform === 'direct';
  const isGenericEmbed = !isYouTube && !isDirectVideo;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hoverPauseEnabled, setHoverPauseEnabled] = useState(true);
  const [isPausedByHover, setIsPausedByHover] = useState(false);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(false);
  const [currentTime, setCurrentTime] = useState(video.lastTime || 0);
  const [duration, setDuration] = useState(video.duration || 0);
  const [loopActiveCue, setLoopActiveCue] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [wordLookup, setWordLookup] = useState<WordLookupState | null>(null);
  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideControlsTimerRef = useRef<number | null>(null);

  const layoutMode: PlayerLayoutMode = settings.playerLayout || 'split';
  const isSideFull = layoutMode === 'side-full';
  const isOverlayMode = layoutMode === 'overlay';
  const useFloatingControls = isSideFull || isOverlayMode;

  const revealControls = () => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
    }
    if (isPlayingRef.current) {
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
    }
  };

  useEffect(() => {
    if (!isPlaying) {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
    } else if (useFloatingControls) {
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2200);
    }
    return () => {
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
    };
  }, [isPlaying, useFloatingControls]);

  const cycleLayoutMode = () => {
    const order: PlayerLayoutMode[] = ['split', 'side-full', 'overlay'];
    const next = order[(order.indexOf(layoutMode) + 1) % order.length];
    onUpdateSettings({ playerLayout: next });
  };

  isPlayingRef.current = isPlaying;

  // Reset hover/suggestion state when switching videos
  useEffect(() => {
    setDismissedSuggestions(false);
    setIsEnded(false);
    pausedByHoverRef.current = false;
    setIsPausedByHover(false);
  }, [video.videoId]);

  const suggestedVideos = useMemo(
    () => SAMPLE_VIDEOS.filter((s) => s.videoId !== video.videoId).slice(0, 2),
    [video.videoId]
  );

  const showUpNext =
    !dismissedSuggestions &&
    suggestedVideos.length > 0 &&
    (isEnded || (duration > 30 && currentTime >= duration - 15));
  const [syncOffset, setSyncOffset] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`subflow_offset_${video.videoId}`);
      const parsed = saved ? parseFloat(saved) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  });

  // Reload saved sync offset when switching videos
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`subflow_offset_${video.videoId}`);
      const parsed = saved ? parseFloat(saved) : 0;
      setSyncOffset(Number.isFinite(parsed) ? parsed : 0);
    } catch {
      setSyncOffset(0);
    }
  }, [video.videoId]);

  const updateSyncOffset = (next: number) => {
    const rounded = Number(next.toFixed(1));
    setSyncOffset(rounded);
    try {
      localStorage.setItem(`subflow_offset_${video.videoId}`, String(rounded));
    } catch {
      // ignore
    }
  };

  const savedWordSet = useMemo(
    () => new Set(savedVocabWords.map((w) => w.word.toLowerCase())),
    [savedVocabWords]
  );

  // Determine active cue index using exact cue bounds and user sync offset
  const effectiveTime = currentTime - syncOffset;
  const activeCueIndex = useMemo(() => {
    if (!video.cues.length) return -1;
    if (effectiveTime < video.cues[0].start) return -1;
    for (let i = 0; i < video.cues.length; i++) {
      const cue = video.cues[i];
      const nextCue = video.cues[i + 1];
      const maxEnd = nextCue ? Math.min(cue.end + 0.25, nextCue.start) : cue.end + 2;
      if (effectiveTime >= cue.start && effectiveTime < maxEnd) {
        return i;
      }
    }
    return effectiveTime >= video.cues[video.cues.length - 1].start
      ? video.cues.length - 1
      : -1;
  }, [video.cues, effectiveTime]);

  const activeCue = activeCueIndex >= 0 ? video.cues[activeCueIndex] : null;
  activeCueIndexRef.current = activeCueIndex >= 0 ? activeCueIndex : 0;

  // Rolling background translator (runs directly from the user's browser — no API key limit!)
  // Prioritizes sentences near the current playback position, then finishes the entire video.
  const untranslatedCount = useMemo(
    () => video.cues.filter((c) => !c.translation).length,
    [video.cues]
  );

  useEffect(() => {
    if (!onPatchCueTranslations || isTranslatingLive || untranslatedCount === 0) return;
    if (video.sourceLang.split('-')[0].toLowerCase() === settings.targetLang.split('-')[0].toLowerCase()) return;
    if (bgTranslatingRef.current) return;

    let cancelled = false;
    bgTranslatingRef.current = true;

    const runBatch = async () => {
      try {
        const cues = video.cues;
        const anchor = activeCueIndexRef.current;

        // 1. Find untranslated cues starting from current playback position onward
        let batch: SubtitleCue[] = [];
        for (let i = anchor; i < cues.length && batch.length < 10; i++) {
          if (!cues[i].translation) batch.push(cues[i]);
        }
        // 2. Otherwise wrap around to finish any earlier untranslated cues
        if (batch.length === 0) {
          for (let i = 0; i < Math.min(anchor, cues.length) && batch.length < 10; i++) {
            if (!cues[i].translation) batch.push(cues[i]);
          }
        }
        if (batch.length === 0 || cancelled) return;

        const translations = await translateCueChunk(batch, video.sourceLang, settings.targetLang);
        if (cancelled) return;

        const updates: Record<number, string> = {};
        batch.forEach((cue, idx) => {
          if (translations[idx]) updates[cue.id] = translations[idx];
        });

        onPatchCueTranslations(video.videoId, updates, settings.targetLang);
      } finally {
        bgTranslatingRef.current = false;
      }
    };

    const timer = window.setTimeout(runBatch, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      bgTranslatingRef.current = false;
    };
  }, [
    video.videoId,
    video.sourceLang,
    video.cues,
    settings.targetLang,
    isTranslatingLive,
    untranslatedCount,
    onPatchCueTranslations,
  ]);

  // Keep a ref to latest activeCue & loopActiveCue for interval polling
  const activeCueRef = useRef(activeCue);
  const loopRef = useRef(loopActiveCue);
  activeCueRef.current = activeCue;
  loopRef.current = loopActiveCue;

  // Initialize YouTube IFrame Player only for YouTube videos
  useEffect(() => {
    setCurrentTime(video.lastTime || 0);
    setDuration(video.duration || 0);
    setIsPlaying(false);

    if (!isYouTube) return;

    let mounted = true;
    loadYouTubeApi().then(() => {
      if (!mounted || !playerContainerRef.current || !window.YT) return;

      // Clean mount node
      playerContainerRef.current.innerHTML = '';
      const mountDiv = document.createElement('div');
      playerContainerRef.current.appendChild(mountDiv);

      const player = new window.YT.Player(mountDiv, {
        videoId: video.videoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          cc_load_policy: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          rel: 0,
          modestbranding: 1,
          start: Math.floor(video.lastTime || 0),
          playsinline: 1,
        },
        events: {
          onReady: (e) => {
            if (!mounted) return;
            const d = e.target.getDuration?.() || video.duration || 0;
            if (d > 0) setDuration(d);
            e.target.setPlaybackRate?.(settings.playbackRate);
            setIsMuted(Boolean(e.target.isMuted?.()));
          },
          onStateChange: (e) => {
            if (!mounted) return;
            const playing = e.data === (window.YT?.PlayerState?.PLAYING ?? 1);
            const ended = e.data === (window.YT?.PlayerState?.ENDED ?? 0);
            setIsPlaying(playing);
            setIsEnded(ended);
            if (playing) {
              setIsEnded(false);
            }
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      mounted = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
    // Re-init only when videoId or platform changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.videoId, isYouTube]);

  // Update playback rate when changed
  useEffect(() => {
    if (isDirectVideo && htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = settings.playbackRate;
      return;
    }
    try {
      playerRef.current?.setPlaybackRate?.(settings.playbackRate);
    } catch {
      // ignore
    }
  }, [settings.playbackRate, isDirectVideo]);

  // Time sync polling for YouTube & companion timer for open-source iframe embeds
  useEffect(() => {
    if (isDirectVideo) return; // HTML5 <video> uses native onTimeUpdate

    const timer = window.setInterval(() => {
      if (isYouTube) {
        const p = playerRef.current;
        if (!p || typeof p.getCurrentTime !== 'function') return;
        try {
          const t = p.getCurrentTime();
          const d = p.getDuration?.() || duration;
          if (Number.isFinite(t)) {
            setCurrentTime(t);
            if (d > 0 && d !== duration) setDuration(d);

            if (loopRef.current && activeCueRef.current) {
              if (t >= activeCueRef.current.end - 0.1) {
                p.seekTo(activeCueRef.current.start, true);
              }
            }

            if (Date.now() - lastSavedTickRef.current > 2000 && t > 0) {
              lastSavedTickRef.current = Date.now();
              onTimeUpdate(video.videoId, t, d);
            }
          }
        } catch {
          // player not ready
        }
      } else if (isPlaying) {
        setCurrentTime((prev) => {
          const next = prev + 0.18 * settings.playbackRate;
          if (loopRef.current && activeCueRef.current && next >= activeCueRef.current.end) {
            return activeCueRef.current.start;
          }
          if (Date.now() - lastSavedTickRef.current > 2000) {
            lastSavedTickRef.current = Date.now();
            onTimeUpdate(video.videoId, next, duration);
          }
          return next;
        });
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [video.videoId, duration, onTimeUpdate, isYouTube, isDirectVideo, isPlaying, settings.playbackRate]);

  // Spotify-style auto-scroll inside the transcript container ONLY
  // Keeps the active line in the 2nd visible slot (~1 line above, 2 lines below)
  useEffect(() => {
    if (!settings.autoScroll || activeCueIndex < 0 || searchQuery.trim()) return;
    const container = transcriptContainerRef.current;
    const cue = video.cues[activeCueIndex];
    if (!container || !cue) return;
    const el = cueRefs.current.get(cue.id);
    if (!el) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (elRect.top - containerRect.top) -
      container.clientHeight * 0.25;

    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [activeCueIndex, settings.autoScroll, searchQuery, video.cues]);

  const seekTo = (cueStartTime: number) => {
    const clamped = Math.max(0, cueStartTime + syncOffset);
    setCurrentTime(clamped);
    if (isDirectVideo && htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = clamped;
    } else if (isYouTube) {
      try {
        playerRef.current?.seekTo(clamped, true);
      } catch {
        // ignore
      }
    }
    onTimeUpdate(video.videoId, clamped, duration);
  };

  const togglePlay = () => {
    pausedByHoverRef.current = false;
    setIsPausedByHover(false);
    if (isDirectVideo && htmlVideoRef.current) {
      if (isPlaying) htmlVideoRef.current.pause();
      else htmlVideoRef.current.play().catch(() => {});
      return;
    }
    if (isGenericEmbed) {
      setIsPlaying((p) => !p);
      return;
    }
    try {
      if (isPlaying) playerRef.current?.pauseVideo();
      else playerRef.current?.playVideo();
    } catch {
      // ignore
    }
  };

  const toggleMute = () => {
    if (isDirectVideo && htmlVideoRef.current) {
      htmlVideoRef.current.muted = !htmlVideoRef.current.muted;
      setIsMuted(htmlVideoRef.current.muted);
      return;
    }
    if (isYouTube && playerRef.current) {
      try {
        if (isMuted) {
          playerRef.current.unMute?.();
          setIsMuted(false);
        } else {
          playerRef.current.mute?.();
          setIsMuted(true);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleFullscreen = () => {
    const el = playerFrameRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleTranscriptMouseEnter = () => {
    if (!hoverPauseEnabled || !isPlayingRef.current) return;
    pausedByHoverRef.current = true;
    setIsPausedByHover(true);
    if (isDirectVideo && htmlVideoRef.current) {
      htmlVideoRef.current.pause();
    } else if (isYouTube) {
      try {
        playerRef.current?.pauseVideo();
      } catch {
        // ignore
      }
    } else if (isGenericEmbed) {
      setIsPlaying(false);
    }
  };

  const handleTranscriptMouseLeave = () => {
    if (!pausedByHoverRef.current) return;
    pausedByHoverRef.current = false;
    setIsPausedByHover(false);
    if (isDirectVideo && htmlVideoRef.current) {
      htmlVideoRef.current.play().catch(() => {});
    } else if (isYouTube) {
      try {
        playerRef.current?.playVideo();
      } catch {
        // ignore
      }
    } else if (isGenericEmbed) {
      setIsPlaying(true);
    }
  };

  const handleWordClick = async (e: React.MouseEvent, rawWord: string, cue: SubtitleCue) => {
    e.stopPropagation();
    const cleaned = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
    if (!cleaned) return;

    setWordLookup({
      cueId: cue.id,
      word: cleaned,
      translation: '',
      loading: true,
      sentence: cue.text,
      sentenceTranslation: cue.translation || '',
      timestamp: cue.start,
    });

    const result = await translateTextDetailed(cleaned, video.sourceLang, settings.targetLang);
    setWordLookup((prev) =>
      prev && prev.word === cleaned && prev.cueId === cue.id
        ? { ...prev, translation: result.text, loading: false, failed: !result.ok }
        : prev
    );
  };

  const handleSaveWord = () => {
    if (!wordLookup) return;
    onSaveVocabWord({
      word: wordLookup.word,
      translation: wordLookup.translation || wordLookup.word,
      sentence: wordLookup.sentence,
      sentenceTranslation: wordLookup.sentenceTranslation,
      videoId: video.videoId,
      videoTitle: video.title,
      timestamp: wordLookup.timestamp,
      sourceLang: video.sourceLang,
      targetLang: settings.targetLang,
    });
    setJustSavedWord(wordLookup.word.toLowerCase());
    window.setTimeout(() => setJustSavedWord(null), 1600);
  };

  // Keyboard shortcuts: Space (play/pause), ← / → (prev/next cue), R (replay cue), H (blur/reveal translation)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (video.cues.length > 0) {
          const prevIdx = Math.max(0, (activeCueIndex === -1 ? 0 : activeCueIndex) - 1);
          seekTo(video.cues[prevIdx].start);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (video.cues.length > 0) {
          const nextIdx = Math.min(video.cues.length - 1, activeCueIndex + 1);
          seekTo(video.cues[nextIdx].start);
        }
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (activeCueRef.current) {
          seekTo(activeCueRef.current.start);
        }
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        onUpdateSettings({ blurTranslation: !settings.blurTranslation });
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        cycleLayoutMode();
      } else if (e.key === 'Escape' && isSideFull) {
        e.preventDefault();
        onUpdateSettings({ playerLayout: 'split' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCueIndex, video.cues, settings.blurTranslation, layoutMode, isPlaying, isDirectVideo, isYouTube, isGenericEmbed, syncOffset]);

  const handleSubtitleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseSubtitleFile(String(reader.result || ''));
      if (parsed.length > 0) {
        onUploadCues(parsed);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredCues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return video.cues;
    return video.cues.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        (c.translation && c.translation.toLowerCase().includes(q))
    );
  }, [video.cues, searchQuery]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const sourceLang = getLanguageByCode(video.sourceLang);
  const targetLang = getLanguageByCode(settings.targetLang);

  return (
    <div
      className={
        isSideFull
          ? 'fixed inset-0 z-50 flex flex-col bg-[#07090e] p-2.5 sm:p-3'
          : 'mx-auto max-w-[1680px] px-3 py-2.5 sm:px-4 lg:py-3'
      }
    >
      {/* Compact top bar with Layout Mode Switcher */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={isSideFull ? () => onUpdateSettings({ playerLayout: 'split' }) : onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {isSideFull ? <X className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            {isSideFull ? 'Exit Full' : 'Back to Home'}
          </button>

          {/* 3-Mode Layout Switcher */}
          <div
            className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5 text-[11px] font-medium"
            title="Switch viewing mode (M)"
          >
            <button
              type="button"
              onClick={() => onUpdateSettings({ playerLayout: 'split' })}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                layoutMode === 'split'
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
              title="Split view (video + transcript)"
            >
              <Columns2 className="h-3 w-3" />
              <span className="hidden sm:inline">Split</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ playerLayout: 'side-full' })}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                layoutMode === 'side-full'
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
              title="Fullscreen video + sidebar transcript"
            >
              <PanelRight className="h-3 w-3" />
              <span className="hidden sm:inline">Side Full</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ playerLayout: 'overlay' })}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                layoutMode === 'overlay'
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
              }`}
              title="Cinema video with centered dual-subtitle overlay"
            >
              <Subtitles className="h-3 w-3" />
              <span className="hidden sm:inline">Overlay</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <span className="rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-2.5 py-0.5 font-medium text-[var(--accent)]">
            {getPlatformLabel(platform)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-0.5">
            {sourceLang.flag} {sourceLang.name} → {targetLang.flag} {targetLang.name}
          </span>
          <span className="hidden md:inline rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-0.5 capitalize">
            {video.transcriptSource.replace('-', ' ')}
          </span>
        </div>
      </div>

      {/* Main View — Adapts between Split, Side Full, and Overlay Cinema modes */}
      <div
        className={
          isSideFull
            ? 'flex flex-1 min-h-0 flex-col gap-3 lg:flex-row'
            : isOverlayMode
            ? 'mx-auto max-w-[1280px] space-y-2.5'
            : 'grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-start'
        }
      >
        {/* LEFT COLUMN — Video Player + Compact Controls */}
        <div
          className={
            isSideFull
              ? 'flex flex-1 min-w-0 min-h-0 flex-col gap-2.5'
              : isOverlayMode
              ? 'space-y-2.5'
              : 'lg:col-span-8 lg:sticky lg:top-[76px] space-y-2.5'
          }
        >
          <div
            ref={playerFrameRef}
            onMouseMove={useFloatingControls ? revealControls : undefined}
            onMouseLeave={
              useFloatingControls && isPlaying ? () => setControlsVisible(false) : undefined
            }
            className={`overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-black shadow-2xl ${
              isSideFull ? 'flex-1 min-h-0 flex items-center justify-center' : ''
            }`}
          >
            <div
              className={`relative w-full overflow-hidden bg-black ${
                isSideFull ? 'h-full' : 'aspect-video'
              }`}
            >
              {isYouTube && (
                <>
                  {/* Crop top YouTube title bar & bottom share/more-videos/logo bar out of view */}
                  <div
                    ref={playerContainerRef}
                    className="absolute inset-x-0 -top-[68px] h-[calc(100%+136px)] w-full pointer-events-none [&>iframe]:h-full [&>iframe]:w-full"
                  />
                  {/* Custom click overlay replaces YouTube native controls */}
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="absolute inset-0 z-10 flex items-center justify-center bg-transparent transition-colors cursor-pointer group"
                  >
                    {!isPlaying && !isPausedByHover && !showUpNext && (
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm border border-white/20 shadow-xl transition-transform group-hover:scale-105">
                        <Play className="h-6 w-6 fill-current ml-0.5" />
                      </span>
                    )}
                  </button>
                </>
              )}
              {isDirectVideo && (
                <video
                  ref={htmlVideoRef}
                  src={video.sourceUrl}
                  playsInline
                  onClick={togglePlay}
                  className="h-full w-full bg-black cursor-pointer"
                  onPlay={() => {
                    setIsPlaying(true);
                    setIsEnded(false);
                  }}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => {
                    setIsPlaying(false);
                    setIsEnded(true);
                  }}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    if (Number.isFinite(el.duration) && el.duration > 0) {
                      setDuration(el.duration);
                    }
                    if (video.lastTime > 0 && video.lastTime < el.duration) {
                      el.currentTime = video.lastTime;
                    }
                    el.playbackRate = settings.playbackRate;
                    setIsMuted(el.muted);
                  }}
                  onTimeUpdate={(e) => {
                    const el = e.currentTarget;
                    const t = el.currentTime;
                    setCurrentTime(t);
                    if (loopRef.current && activeCueRef.current && t >= activeCueRef.current.end) {
                      el.currentTime = activeCueRef.current.start;
                    }
                    if (Date.now() - lastSavedTickRef.current > 2000 && t > 0) {
                      lastSavedTickRef.current = Date.now();
                      onTimeUpdate(video.videoId, t, el.duration || duration);
                    }
                  }}
                />
              )}
              {isGenericEmbed && video.sourceUrl && (
                <iframe
                  src={video.sourceUrl}
                  title={video.title}
                  className="h-full w-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              )}

              {/* Centered YouTube-Style Bilingual Subtitle Overlay (Overlay mode) */}
              {isOverlayMode && activeCue && !showUpNext && (
                <div
                  className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4 transition-all duration-250 ${
                    controlsVisible ? 'bottom-20 sm:bottom-24' : 'bottom-4 sm:bottom-6'
                  }`}
                >
                  <div className="cue-card pointer-events-auto max-w-3xl rounded-2xl border border-white/15 bg-black/78 px-4 py-2.5 text-center shadow-2xl backdrop-blur-md sm:px-6 sm:py-3">
                    {settings.displayMode !== 'translation' && (
                      <p
                        className="font-semibold leading-snug text-white"
                        style={{ fontSize: `${Math.min(24, settings.fontSize + 2)}px` }}
                      >
                        {activeCue.text.split(/(\s+)/).map((token, idx) => {
                          if (/^\s+$/.test(token)) return <span key={idx}>{token}</span>;
                          return (
                            <span
                              key={idx}
                              onClick={(e) => handleWordClick(e, token, activeCue)}
                              className="cursor-pointer rounded px-0.5 hover:bg-indigo-500/40 hover:text-indigo-100 transition-colors"
                            >
                              {token}
                            </span>
                          );
                        })}
                      </p>
                    )}
                    {settings.displayMode !== 'original' && activeCue.translation && (
                      <p
                        className={`mt-1 leading-snug text-indigo-200 ${
                          settings.blurTranslation ? 'translation-blurred' : ''
                        }`}
                        style={{
                          fontSize: `${Math.max(13, settings.displayMode === 'translation' ? settings.fontSize + 2 : settings.fontSize)}px`,
                        }}
                      >
                        {activeCue.translation}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Auto-hiding Floating Inside-Video Controls (Side Full & Overlay modes) */}
              {useFloatingControls && !showUpNext && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute inset-x-0 bottom-0 z-25 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-3 pt-10 transition-opacity duration-250 ${
                    controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {/* Scrub Bar */}
                  <div className="mb-2.5 flex items-center gap-2.5">
                    <span className="text-[11px] font-medium text-white/85 tabular-nums">
                      {formatTime(currentTime)}
                    </span>
                    <div
                      className="h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-white/25 hover:h-2 transition-all"
                      onClick={(e) => {
                        if (duration <= 0) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = (e.clientX - rect.left) / rect.width;
                        seekTo(ratio * duration);
                        revealControls();
                      }}
                    >
                      <div
                        className="h-full rounded-full bg-indigo-400 transition-all duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-white/85 tabular-nums">
                      {formatTime(duration)}
                    </span>
                  </div>

                  {/* Control Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-white">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => seekTo(currentTime - 5)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                        title="Back 5s"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={togglePlay}
                        className="flex h-8 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-semibold hover:bg-indigo-400 transition-colors cursor-pointer"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                        {isPlaying ? 'Pause' : 'Play'}
                      </button>
                      <button
                        onClick={() => seekTo(currentTime + 5)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                        title="Forward 5s"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      {!isGenericEmbed && (
                        <button
                          onClick={toggleMute}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                          title={isMuted ? 'Unmute' : 'Mute'}
                        >
                          {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      <span className="ml-2 hidden sm:inline max-w-[260px] truncate text-xs font-medium text-white/80">
                        {video.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isOverlayMode && (
                        <button
                          onClick={() => onUpdateSettings({ blurTranslation: !settings.blurTranslation })}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                            settings.blurTranslation
                              ? 'bg-indigo-500 text-white'
                              : 'bg-white/10 text-white/90 hover:bg-white/20'
                          }`}
                          title="Blur / Reveal translation (H)"
                        >
                          {settings.blurTranslation ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => setLoopActiveCue((v) => !v)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          loopActiveCue
                            ? 'bg-indigo-500 text-white'
                            : 'bg-white/10 text-white/90 hover:bg-white/20'
                        }`}
                        title="Loop current line"
                      >
                        <Repeat className="h-3 w-3" />
                        <span className="hidden sm:inline">Loop</span>
                      </button>
                      <Dropdown
                        value={settings.playbackRate}
                        onChange={(rate) => onUpdateSettings({ playbackRate: rate })}
                        ariaLabel="Playback speed"
                        size="sm"
                        options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({
                          value: r,
                          label: `${r}x`,
                        }))}
                      />
                      <button
                        onClick={() => onToggleSaveVideo(video.videoId)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          isSaved
                            ? 'bg-indigo-500 text-white'
                            : 'bg-white/10 text-white/90 hover:bg-white/20'
                        }`}
                        title={isSaved ? 'Saved' : 'Save video'}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        onClick={handleFullscreen}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                        title="Toggle fullscreen (keeps subtitles visible)"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* End-of-video Up Next / Recommended Overlay */}
              {showUpNext && onSelectSuggested && (
                <div className="absolute inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/65 to-black/30 p-4 sm:p-5 backdrop-blur-[2px]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                      {isEnded ? 'Up Next' : 'Recommended Next'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDismissedSuggestions(true);
                      }}
                      className="rounded-lg bg-white/10 p-1 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
                      aria-label="Dismiss recommendations"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {suggestedVideos.map((sample) => (
                      <button
                        key={sample.videoId}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSuggested(sample);
                        }}
                        className="group flex items-center gap-3 rounded-xl border border-white/15 bg-black/50 p-2 text-left transition-all hover:border-indigo-400 hover:bg-black/75 cursor-pointer"
                      >
                        <img
                          src={sample.thumbnail}
                          alt={sample.title}
                          className="h-12 w-20 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs font-semibold text-white group-hover:text-indigo-200 leading-snug">
                            {sample.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-white/60">{sample.channel}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Compact Video Info + Progress + Controls (shown below video in Split mode) */}
          {!useFloatingControls && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="font-display truncate text-sm font-bold text-[var(--text)] sm:text-base">
                  {video.title}
                </h1>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {video.channel} · {video.cues.length} lines
                </p>
              </div>
              <button
                onClick={() => onToggleSaveVideo(video.videoId)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                  isSaved
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
                }`}
              >
                <Bookmark className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} />
                {isSaved ? 'Saved' : 'Save'}
              </button>
            </div>

            {/* Playback progress bar */}
            <div className="mt-2.5 flex items-center gap-2.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                {formatTime(currentTime)}
              </span>
              <div
                className="h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-[var(--bg-soft)]"
                onClick={(e) => {
                  if (duration <= 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = (e.clientX - rect.left) / rect.width;
                  seekTo(ratio * duration);
                }}
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                {formatTime(duration)}
              </span>
            </div>

            {/* Compact Control Bar */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => seekTo(currentTime - 5)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                  title="Back 5 seconds"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={togglePlay}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  onClick={() => seekTo(currentTime + 5)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                  title="Forward 5 seconds"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                {!isGenericEmbed && (
                  <button
                    onClick={toggleMute}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setLoopActiveCue((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    loopActiveCue
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                  }`}
                  title="Repeat current subtitle line"
                >
                  <Repeat className="h-3 w-3" />
                  Loop
                </button>

                <Dropdown
                  value={settings.playbackRate}
                  onChange={(rate) => onUpdateSettings({ playbackRate: rate })}
                  ariaLabel="Playback speed"
                  size="sm"
                  options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({
                    value: r,
                    label: `${r}x`,
                  }))}
                />

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                  title="Import .SRT or .VTT subtitle file"
                >
                  <Upload className="h-3 w-3" />
                  SRT
                </button>
                <button
                  onClick={() => setShowShortcuts((v) => !v)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    showShortcuts
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                  }`}
                  title="Keyboard shortcuts (Space, ←, →, R, H)"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={handleFullscreen}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                  title="Toggle fullscreen"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".srt,.vtt"
                  className="hidden"
                  onChange={handleSubtitleUpload}
                />
              </div>
            </div>

            {showShortcuts && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)]/70 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                <span><kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">Space</kbd> Play/Pause</span>
                <span><kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">←</kbd> / <kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">→</kbd> Prev/Next line</span>
                <span><kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">R</kbd> Replay line</span>
                <span><kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">H</kbd> Blur/Reveal translation</span>
                <span><kbd className="rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)]">M</kbd> Switch layout mode</span>
              </div>
            )}
          </div>
          )}

          {/* Inline Word Lookup Popover in Overlay Mode */}
          {isOverlayMode && wordLookup && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 animate-fade-up">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[var(--text)]">{wordLookup.word}</span>
                  <span className="text-xs text-[var(--text-muted)]">→</span>
                  {wordLookup.loading ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Translating...
                    </span>
                  ) : wordLookup.failed ? (
                    <span className="text-xs font-medium text-[var(--warning)]">
                      Translation unavailable
                    </span>
                  ) : (
                    <span className="text-sm font-semibold text-[var(--accent)]">
                      {wordLookup.translation}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={handleSaveWord}
                  disabled={wordLookup.loading}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {justSavedWord === wordLookup.word.toLowerCase() ||
                  savedWordSet.has(wordLookup.word.toLowerCase()) ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" /> Save Word
                    </>
                  )}
                </button>
                <button
                  onClick={() => setWordLookup(null)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN — Synced Bilingual Transcript (hidden in Overlay mode, full-height in Side Full mode) */}
        {!isOverlayMode && (
        <div
          onMouseEnter={handleTranscriptMouseEnter}
          onMouseLeave={handleTranscriptMouseLeave}
          className={
            isSideFull
              ? 'flex w-full lg:w-[370px] xl:w-[400px] shrink-0 min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 glass-card'
              : 'lg:col-span-4 flex flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]'
          }
        >
          {/* Transcript Header */}
          <div className="border-b border-[var(--border)] p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--text)]">Synced Transcript</h2>
                {isPausedByHover && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                    Paused on hover
                  </span>
                )}
                {isTranslatingLive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Translating {Math.round(translationProgress)}%
                  </span>
                )}
                {!isTranslatingLive && untranslatedCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)] tabular-nums">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    {video.cues.length - untranslatedCount}/{video.cues.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Dropdown
                  value={settings.targetLang}
                  onChange={onChangeTargetLang}
                  ariaLabel="Target subtitle language"
                  size="sm"
                  options={TARGET_LANGUAGES.map((l) => ({
                    value: l.code,
                    label: `${l.flag} ${l.name}`,
                  }))}
                />

                <button
                  onClick={() => onUpdateSettings({ blurTranslation: !settings.blurTranslation })}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    settings.blurTranslation
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-muted)]'
                  }`}
                  title={
                    settings.blurTranslation
                      ? 'Blur translation ON — hover a line or press H to reveal'
                      : 'Blur translation for listening practice (H)'
                  }
                >
                  {settings.blurTranslation ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  onClick={() => setHoverPauseEnabled((v) => !v)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    hoverPauseEnabled
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-muted)]'
                  }`}
                  title={hoverPauseEnabled ? 'Auto-pause on hover ON' : 'Auto-pause on hover OFF'}
                >
                  <MousePointerClick className="h-3.5 w-3.5" />
                </button>

                <button
                  onClick={() => onUpdateSettings({ autoScroll: !settings.autoScroll })}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    settings.autoScroll
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--text-muted)]'
                  }`}
                  title={settings.autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isTranslatingLive && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
                <div
                  className="h-full progress-shimmer transition-all duration-200"
                  style={{ width: `${Math.max(5, translationProgress)}%` }}
                />
              </div>
            )}

            {/* Search + Display Mode + Font Size */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[140px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lines..."
                  className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] pl-8 pr-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] p-0.5 text-[11px] font-medium">
                {(['bilingual', 'original', 'translation'] as DisplayMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onUpdateSettings({ displayMode: mode })}
                    className={`rounded-md px-2 py-1 capitalize transition-colors cursor-pointer ${
                      settings.displayMode === mode
                        ? 'bg-[var(--bg-elevated)] text-[var(--text)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {mode === 'bilingual' ? 'Both' : mode === 'original' ? 'Orig' : 'Trans'}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-soft)]">
                <button
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.max(13, settings.fontSize - 1) })
                  }
                  className="px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title="Decrease font size"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="px-1 text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                  {settings.fontSize}
                </span>
                <button
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.min(22, settings.fontSize + 1) })
                  }
                  className="px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title="Increase font size"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Subtitle Sync Offset + Click-a-word hint strip */}
          <div className="border-b border-[var(--border)] bg-[var(--bg-soft)]/60 px-3.5 py-1.5 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Sync:</span>
              <button
                onClick={() => updateSyncOffset(syncOffset - 0.5)}
                className="inline-flex h-5 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 text-[10px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer leading-none"
                title="Show subtitles 0.5s earlier"
              >
                -0.5s
              </button>
              <button
                onClick={() => updateSyncOffset(0)}
                className={`inline-flex h-5 min-w-[40px] items-center justify-center rounded px-1.5 text-[10px] font-semibold tabular-nums cursor-pointer leading-none ${
                  syncOffset !== 0
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
                title="Reset sync offset to 0.0s"
              >
                {syncOffset > 0 ? `+${syncOffset.toFixed(1)}s` : `${syncOffset.toFixed(1)}s`}
              </button>
              <button
                onClick={() => updateSyncOffset(syncOffset + 0.5)}
                className="inline-flex h-5 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 text-[10px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer leading-none"
                title="Delay subtitles by 0.5s (if subtitles run ahead)"
              >
                +0.5s
              </button>
            </div>
            {savedVocabWords.length > 0 ? (
              <span className="text-[var(--accent)] font-medium">
                {savedVocabWords.length} saved
              </span>
            ) : (
              <span className="hidden sm:inline">Click any word to translate</span>
            )}
          </div>

          {/* Word Lookup Popover Banner (sticky inside panel when active) */}
          {wordLookup && (
            <div className="border-b border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 flex items-center justify-between gap-3 animate-fade-up">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-[var(--text)]">{wordLookup.word}</span>
                  <span className="text-xs text-[var(--text-muted)]">→</span>
                  {wordLookup.loading ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Translating...
                    </span>
                  ) : wordLookup.failed ? (
                    <span className="text-xs font-medium text-[var(--warning)]">
                      Translation unavailable (rate-limited)
                    </span>
                  ) : (
                    <span className="text-sm font-semibold text-[var(--accent)]">
                      {wordLookup.translation}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                  At {formatTime(wordLookup.timestamp)} · “{wordLookup.sentence}”
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={handleSaveWord}
                  disabled={wordLookup.loading}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {justSavedWord === wordLookup.word.toLowerCase() ||
                  savedWordSet.has(wordLookup.word.toLowerCase()) ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" /> Save Word
                    </>
                  )}
                </button>
                <button
                  onClick={() => setWordLookup(null)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)] cursor-pointer"
                  aria-label="Close word lookup"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Spotify-style Lyrics List */}
          <div
            ref={transcriptContainerRef}
            className={`custom-scroll overflow-y-auto px-3 py-3 space-y-2 ${
              isSideFull ? 'flex-1 min-h-0' : 'h-[370px] sm:h-[390px]'
            }`}
          >
            {filteredCues.map((cue) => {
              const isActive = activeCue?.id === cue.id;
              const words = cue.text.split(/(\s+)/);

              return (
                <div
                  key={cue.id}
                  ref={(el) => {
                    if (el) cueRefs.current.set(cue.id, el);
                    else cueRefs.current.delete(cue.id);
                  }}
                  onClick={() => seekTo(cue.start)}
                  className={`cue-card group relative cursor-pointer rounded-xl border-l-[3px] px-4 py-3 transition-all duration-200 ${
                    isActive
                      ? 'cue-active-glow border-l-[var(--active-line-border)] bg-[var(--active-line-bg)] opacity-100'
                      : 'border-l-transparent hover:bg-[var(--bg-soft)] opacity-60 hover:opacity-95'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium tabular-nums">
                    <span className={isActive ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'}>
                      {formatTime(cue.start)}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                        Playing
                      </span>
                    )}
                  </div>

                  {/* Line 1: Original Language */}
                  {settings.displayMode !== 'translation' && (
                    <p
                      className={`leading-relaxed transition-colors ${
                        isActive ? 'font-semibold text-[var(--text)]' : 'font-medium text-[var(--text)]'
                      }`}
                      style={{ fontSize: `${settings.fontSize}px` }}
                    >
                      {words.map((token, idx) => {
                        if (/^\s+$/.test(token)) return <span key={idx}>{token}</span>;
                        const clean = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
                        const isVocabSaved = clean && savedWordSet.has(clean);
                        return (
                          <span
                            key={idx}
                            onClick={(e) => handleWordClick(e, token, cue)}
                            className={`word-chip ${
                              isVocabSaved
                                ? 'underline decoration-[var(--accent)] decoration-2 underline-offset-2'
                                : ''
                            }`}
                          >
                            {token}
                          </span>
                        );
                      })}
                    </p>
                  )}

                  {/* Line 2: Translation Language directly underneath */}
                  {settings.displayMode !== 'original' && (
                    <p
                      className={`mt-1.5 leading-relaxed ${
                        settings.blurTranslation ? 'translation-blurred' : ''
                      } ${
                        settings.displayMode === 'translation'
                          ? 'text-[var(--text)] font-medium'
                          : isActive
                          ? 'text-[var(--text-secondary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                      style={{
                        fontSize: `${Math.max(12, settings.displayMode === 'translation' ? settings.fontSize : settings.fontSize - 2)}px`,
                      }}
                    >
                      {cue.translation ? (
                        cue.translation
                      ) : (
                        <span className="italic opacity-60">Translating...</span>
                      )}
                    </p>
                  )}
                </div>
              );
            })}

            {filteredCues.length === 0 && (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                No subtitle lines match “{searchQuery}”.
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
