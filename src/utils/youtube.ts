import type { SubtitleCue } from '../types';
import { getCachedTranslation, setCachedTranslation } from './storage';

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const pathParts = url.pathname.split('/').filter(Boolean);
      const markerIdx = pathParts.findIndex((p) =>
        ['embed', 'shorts', 'live', 'v'].includes(p)
      );
      if (markerIdx !== -1 && pathParts[markerIdx + 1]) {
        const candidate = pathParts[markerIdx + 1];
        return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
      }
    }
  } catch {
    const fallbackMatch = trimmed.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/);
    return fallbackMatch?.[1] ?? null;
  }

  return null;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export async function fetchYouTubeOEmbed(videoId: string): Promise<{
  title: string;
  author: string;
  thumbnail: string;
}> {
  const fallback = {
    title: `YouTube Video (${videoId})`,
    author: 'YouTube Creator',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`
    );
    if (!res.ok) return fallback;
    const data = await res.json();
    return {
      title: data.title || fallback.title,
      author: data.author_name || fallback.author,
      thumbnail: data.thumbnail_url || fallback.thumbnail,
    };
  } catch {
    return fallback;
  }
}

export interface TranscriptApiResponse {
  videoId: string;
  title?: string;
  author?: string;
  duration?: number;
  language?: string;
  availableLanguages?: Array<{ code: string; name: string; isAuto: boolean }>;
  cues: SubtitleCue[];
  source: 'youtube-manual' | 'youtube-auto' | 'none';
  error?: string;
}

export async function fetchTranscriptFromApi(
  videoId: string,
  preferredLang?: string
): Promise<TranscriptApiResponse> {
  try {
    const params = new URLSearchParams({ v: videoId });
    if (preferredLang) params.set('lang', preferredLang);
    const res = await fetch(`/api/transcript?${params.toString()}`);
    if (!res.ok) {
      return { videoId, cues: [], source: 'none', error: `Transcript service returned ${res.status}` };
    }
    const data = (await res.json()) as TranscriptApiResponse;
    return {
      ...data,
      cues: Array.isArray(data.cues) ? data.cues : [],
      source: data.source || 'none',
    };
  } catch {
    return { videoId, cues: [], source: 'none', error: 'Transcript endpoint unavailable' };
  }
}

export interface TranslationResult {
  text: string;
  ok: boolean;
  provider?: 'cache' | 'google' | 'mymemory' | 'same';
}

export async function translateTextDetailed(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<TranslationResult> {
  const clean = text.trim();
  if (!clean) return { text: '', ok: true, provider: 'same' };
  const src = sourceLang.split('-')[0].toLowerCase() || 'en';
  const tgt = targetLang.split('-')[0].toLowerCase() || 'tr';
  if (src === tgt) return { text: clean, ok: true, provider: 'same' };

  const cacheKey = `${src}|${tgt}|${clean.toLowerCase()}`;
  const cached = getCachedTranslation(cacheKey);
  if (cached && cached.toLowerCase() !== clean.toLowerCase()) {
    return { text: cached, ok: true, provider: 'cache' };
  }

  // Provider 1: Google Translate public gtx endpoint (fast, accurate, no key needed)
  try {
    const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      src
    )}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(clean)}`;
    const gRes = await fetch(gUrl);
    if (gRes.ok) {
      const gData = await gRes.json();
      if (Array.isArray(gData?.[0])) {
        const joined = gData[0]
          .map((part: unknown) => (Array.isArray(part) ? String(part[0] ?? '') : ''))
          .join('')
          .trim();
        if (joined) {
          setCachedTranslation(cacheKey, joined);
          return { text: joined, ok: true, provider: 'google' };
        }
      }
    }
  } catch {
    // fall through to MyMemory
  }

  // Provider 2: MyMemory fallback
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      clean
    )}&langpair=${encodeURIComponent(`${src}|${tgt}`)}`;
    const res = await fetch(url);
    if (!res.ok) return { text: clean, ok: false };
    const data = await res.json();
    const translated: string = data?.responseData?.translatedText || '';
    if (
      translated &&
      !translated.toUpperCase().includes('MYMEMORY WARNING') &&
      !translated.toUpperCase().includes('QUERY LENGTH LIMIT')
    ) {
      setCachedTranslation(cacheKey, translated);
      return { text: translated, ok: true, provider: 'mymemory' };
    }
    return { text: clean, ok: false };
  } catch {
    return { text: clean, ok: false };
  }
}

export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string> {
  const result = await translateTextDetailed(text, sourceLang, targetLang);
  return result.text;
}

/**
 * Merge fragmented subtitle cues into natural, complete sentences so translations
 * have full context and trailing words aren't cut onto the next line.
 */
export function mergeCuesIntoSentences(rawCues: SubtitleCue[]): SubtitleCue[] {
  if (!rawCues || rawCues.length === 0) return [];

  const merged: SubtitleCue[] = [];
  let buffer: SubtitleCue | null = null;

  const endsSentence = (text: string) => /[.?!…]["')\]»”’]*\s*$/.test(text.trim());

  const pushBuffer = () => {
    if (!buffer) return;
    merged.push({
      id: merged.length,
      start: Number(buffer.start.toFixed(2)),
      end: Number(buffer.end.toFixed(2)),
      text: buffer.text.replace(/\s+/g, ' ').trim(),
      translation: buffer.translation,
    });
    buffer = null;
  };

  for (const cue of rawCues) {
    const cleanText = cue.text.replace(/\s+/g, ' ').trim();
    if (!cleanText) continue;

    // Skip duplicate consecutive auto-caption fragments
    if (buffer && buffer.text.toLowerCase().endsWith(cleanText.toLowerCase())) {
      buffer.end = Math.max(buffer.end, cue.end);
      continue;
    }

    if (!buffer) {
      buffer = { ...cue, text: cleanText };
      if (endsSentence(cleanText)) {
        pushBuffer();
      }
      continue;
    }

    const gap = cue.start - buffer.end;
    const combinedLen = buffer.text.length + 1 + cleanText.length;
    const combinedDur = cue.end - buffer.start;

    const shouldMerge =
      !endsSentence(buffer.text) &&
      gap <= 1.8 &&
      combinedLen <= 145 &&
      combinedDur <= 9.5;

    if (shouldMerge) {
      buffer.text = `${buffer.text} ${cleanText}`;
      buffer.end = Math.max(buffer.end, cue.end);
      buffer.translation = undefined;
      if (endsSentence(buffer.text)) {
        pushBuffer();
      }
    } else {
      pushBuffer();
      buffer = { ...cue, text: cleanText };
      if (endsSentence(cleanText)) {
        pushBuffer();
      }
    }
  }

  pushBuffer();
  return merged;
}

/**
 * Translate a small group of cues in a single HTTP request (client-side directly
 * from the user's browser) using a safe delimiter, falling back to per-cue calls.
 */
export async function translateCueChunk(
  cues: SubtitleCue[],
  sourceLang: string,
  targetLang: string
): Promise<string[]> {
  if (cues.length === 0) return [];
  const src = sourceLang.split('-')[0].toLowerCase() || 'en';
  const tgt = targetLang.split('-')[0].toLowerCase() || 'tr';
  if (src === tgt) return cues.map((c) => c.text);

  // Check cache per cue first so we only request uncached ones
  const results: Array<string | null> = cues.map((c) => {
    const clean = c.text.trim();
    if (!clean) return '';
    const cacheKey = `${src}|${tgt}|${clean.toLowerCase()}`;
    const cached = getCachedTranslation(cacheKey);
    return cached && cached.toLowerCase() !== clean.toLowerCase() ? cached : null;
  });

  const missingIndices = results
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);

  if (missingIndices.length === 0) {
    return results.map((v) => v || '');
  }

  // Batch translate missing cues together separated by newline delimiter
  const combined = missingIndices.map((i) => cues[i].text.trim().replace(/\n+/g, ' ')).join('\n');
  let batchSuccess = false;

  try {
    const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      src
    )}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(combined)}`;
    const gRes = await fetch(gUrl);
    if (gRes.ok) {
      const gData = await gRes.json();
      if (Array.isArray(gData?.[0])) {
        const joined = gData[0]
          .map((part: unknown) => (Array.isArray(part) ? String(part[0] ?? '') : ''))
          .join('');
        const lines = joined.split(/\r?\n/).map((l: string) => l.trim());
        if (lines.length === missingIndices.length) {
          missingIndices.forEach((cueIdx, pos) => {
            const tr = lines[pos];
            const clean = cues[cueIdx].text.trim();
            results[cueIdx] = tr || clean;
            if (tr && tr.toLowerCase() !== clean.toLowerCase()) {
              setCachedTranslation(`${src}|${tgt}|${clean.toLowerCase()}`, tr);
            }
          });
          batchSuccess = true;
        }
      }
    }
  } catch {
    // fall back to individual translations
  }

  if (!batchSuccess) {
    await Promise.all(
      missingIndices.map(async (cueIdx) => {
        results[cueIdx] = await translateText(cues[cueIdx].text, src, tgt);
      })
    );
  }

  return results.map((v, i) => v || cues[i].text);
}

export async function translateCuesBatch(
  cues: SubtitleCue[],
  sourceLang: string,
  targetLang: string,
  onProgress?: (done: number, total: number, partialCues: SubtitleCue[]) => void,
  signal?: { cancelled: boolean },
  maxInitial = 45
): Promise<SubtitleCue[]> {
  const src = sourceLang.split('-')[0].toLowerCase() || 'en';
  const tgt = targetLang.split('-')[0].toLowerCase() || 'tr';
  if (src === tgt) {
    return cues.map((c) => ({ ...c, translation: c.text }));
  }

  const out: SubtitleCue[] = cues.map((c) => ({ ...c }));
  const total = out.length;
  const limit = Math.min(total, maxInitial);
  const chunkSize = 10;

  for (let i = 0; i < limit; i += chunkSize) {
    if (signal?.cancelled) break;
    const end = Math.min(limit, i + chunkSize);
    const slice = out.slice(i, end);
    const translations = await translateCueChunk(slice, src, tgt);
    for (let k = 0; k < slice.length; k++) {
      out[i + k] = { ...out[i + k], translation: translations[k] };
    }
    onProgress?.(end, limit, [...out]);
  }
  return out;
}

export function parseSubtitleFile(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const blocks = normalized.replace(/^WEBVTT[^\n]*\n+/i, '').split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let id = 0;

  const parseTimestamp = (ts: string): number => {
    const clean = ts.trim().replace(',', '.');
    const parts = clean.split(':').map(Number);
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  };

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;

    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIdx].split('-->');
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw.split(' ')[0]);
    const text = lines
      .slice(timeLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (text && Number.isFinite(start) && Number.isFinite(end)) {
      cues.push({ id: id++, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), text });
    }
  }

  return cues;
}

export function buildFallbackGuideCues(title: string): SubtitleCue[] {
  return [
    {
      id: 0,
      start: 0,
      end: 6,
      text: `YouTube blocked automatic caption fetching from this server for "${title}".`,
      translation: 'YouTube blocks datacenter IPs (like Vercel/AWS) with a bot check.',
    },
    {
      id: 1,
      start: 6.5,
      end: 13,
      text: 'Upload any .SRT or .VTT subtitle file using the SRT button below the video.',
      translation: 'Once uploaded, every line syncs and translates automatically.',
    },
    {
      id: 2,
      start: 13.5,
      end: 20,
      text: 'To auto-fetch all YouTube links on Vercel, add a SUPADATA_API_KEY environment variable.',
      translation: 'Or try any of the 3 curated demo videos on the Home page (real synced captions included).',
    },
  ];
}
