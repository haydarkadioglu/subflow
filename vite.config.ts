import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTimedTextXml(xml: string): Array<{ id: number; start: number; end: number; text: string }> {
  const cues: Array<{ id: number; start: number; end: number; text: string }> = [];
  let idx = 0;

  // Format 3: <p t="22492" d="7527">...</p> (timestamps in milliseconds)
  const pRegex = /<p\s+t="(\d+)"(?:\s+d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(xml)) !== null) {
    const startMs = parseInt(m[1], 10);
    const durMs = m[2] ? parseInt(m[2], 10) : 3000;
    const text = decodeHtmlEntities(m[3]);
    if (text && !Number.isNaN(startMs)) {
      cues.push({
        id: idx++,
        start: Number((startMs / 1000).toFixed(2)),
        end: Number(((startMs + durMs) / 1000).toFixed(2)),
        text,
      });
    }
  }

  if (cues.length > 0) return cues;

  // Classic format: <text start="7.47" dur="2.89">...</text> (timestamps in seconds)
  const tRegex = /<text start="([^"]+)" dur="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g;
  while ((m = tRegex.exec(xml)) !== null) {
    const start = parseFloat(m[1]);
    const dur = parseFloat(m[2]);
    const text = decodeHtmlEntities(m[3]);
    if (text && !Number.isNaN(start)) {
      cues.push({
        id: idx++,
        start: Number(start.toFixed(2)),
        end: Number((start + (Number.isNaN(dur) ? 3 : dur)).toFixed(2)),
        text,
      });
    }
  }

  return cues;
}

async function fetchYouTubeTranscript(videoId: string, preferredLang?: string) {
  const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
    },
    body: JSON.stringify({
      context: { client: { clientName: 'ANDROID', clientVersion: '20.10.38' } },
      videoId,
    }),
  });

  if (!playerRes.ok) {
    throw new Error(`YouTube InnerTube responded with status ${playerRes.status}`);
  }

  const data = (await playerRes.json()) as {
    videoDetails?: { title?: string; author?: string; lengthSeconds?: string };
    captions?: {
      playerCaptionsTracklistRenderer?: {
        captionTracks?: Array<{
          baseUrl: string;
          languageCode: string;
          name?: { simpleText?: string; runs?: Array<{ text: string }> };
          kind?: string;
        }>;
      };
    };
  };

  const title = data.videoDetails?.title || '';
  const author = data.videoDetails?.author || '';
  const duration = data.videoDetails?.lengthSeconds ? Number(data.videoDetails.lengthSeconds) : 0;
  const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

  if (!tracks.length) {
    return {
      videoId,
      title,
      author,
      duration,
      language: preferredLang || 'en',
      availableLanguages: [],
      cues: [],
      source: 'none',
    };
  }

  const availableLanguages = tracks.map((t) => ({
    code: t.languageCode,
    name: t.name?.simpleText || t.name?.runs?.[0]?.text || t.languageCode,
    isAuto: t.kind === 'asr',
  }));

  const chosen =
    (preferredLang && tracks.find((t) => t.languageCode === preferredLang && t.kind !== 'asr')) ||
    (preferredLang && tracks.find((t) => t.languageCode === preferredLang)) ||
    (preferredLang && tracks.find((t) => t.languageCode.startsWith(preferredLang))) ||
    tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
    tracks.find((t) => t.languageCode.startsWith('en')) ||
    tracks.find((t) => t.kind !== 'asr') ||
    tracks[0];

  const captionRes = await fetch(chosen.baseUrl, {
    headers: {
      'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
    },
  });
  const xml = await captionRes.text();
  const cues = parseTimedTextXml(xml);

  return {
    videoId,
    title,
    author,
    duration,
    language: chosen.languageCode,
    availableLanguages,
    cues,
    source: chosen.kind === 'asr' ? 'youtube-auto' : 'youtube-manual',
  };
}

function youtubeTranscriptMiddleware(): Plugin {
  return {
    name: 'youtube-transcript-api',
    configureServer(server) {
      server.middlewares.use('/api/transcript', async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost');
          const videoId = url.searchParams.get('v') || '';
          const lang = url.searchParams.get('lang') || undefined;
          if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid YouTube video ID' }));
            return;
          }
          const data = await fetchYouTubeTranscript(videoId, lang);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Failed to fetch transcript',
              cues: [],
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), youtubeTranscriptMiddleware()],
});
