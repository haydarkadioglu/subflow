interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  name?: { simpleText?: string; runs?: Array<{ text: string }> };
  kind?: string;
}

interface InnerTubePlayerResponse {
  playabilityStatus?: { status?: string; reason?: string };
  videoDetails?: { title?: string; author?: string; lengthSeconds?: string };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

interface ReqLike {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body: string) => void;
}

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

function parseTimedTextXml(xml: string) {
  const cues: Array<{ id: number; start: number; end: number; text: string }> = [];
  let idx = 0;

  // Format 3: <p t="22492" d="7527">...</p> (milliseconds)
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

  // Classic format: <text start="7.47" dur="2.89">...</text> (seconds)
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

const INNERTUBE_CLIENTS = [
  {
    name: 'ANDROID',
    userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
    context: { client: { clientName: 'ANDROID', clientVersion: '20.10.38', hl: 'en', gl: 'US' } },
  },
  {
    name: 'IOS',
    userAgent: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X)',
    context: { client: { clientName: 'IOS', clientVersion: '19.29.1', hl: 'en', gl: 'US' } },
  },
  {
    name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    context: {
      client: { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0', hl: 'en', gl: 'US' },
      thirdParty: { embedUrl: 'https://www.youtube.com/' },
    },
  },
  {
    name: 'MWEB',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    context: { client: { clientName: 'MWEB', clientVersion: '2.20240726.00.00', hl: 'en', gl: 'US' } },
  },
];

function pickTrack(tracks: CaptionTrack[], preferredLang?: string): CaptionTrack {
  return (
    (preferredLang && tracks.find((t) => t.languageCode === preferredLang && t.kind !== 'asr')) ||
    (preferredLang && tracks.find((t) => t.languageCode === preferredLang)) ||
    (preferredLang && tracks.find((t) => t.languageCode.startsWith(preferredLang))) ||
    tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
    tracks.find((t) => t.languageCode.startsWith('en')) ||
    tracks.find((t) => t.kind !== 'asr') ||
    tracks[0]
  );
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const url = new URL(req.url || '/', 'https://localhost');
  const qv = req.query?.v;
  const ql = req.query?.lang;
  const videoId = (Array.isArray(qv) ? qv[0] : qv) || url.searchParams.get('v') || '';
  const preferredLang = (Array.isArray(ql) ? ql[0] : ql) || url.searchParams.get('lang') || undefined;

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid YouTube video ID' }));
    return;
  }

  let bestMeta = { title: '', author: '', duration: 0 };
  const diagnostics: Array<{ client: string; status?: string; tracks: number; cues: number; reason?: string }> = [];

  // Optional: Supadata Transcript API bypasses YouTube datacenter IP blocks on Vercel
  // Set SUPADATA_API_KEY in Vercel Environment Variables to enable for all YouTube links.
  const supadataKey = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.SUPADATA_API_KEY;
  if (supadataKey) {
    try {
      const sdRes = await fetch(
        `https://api.supadata.ai/v1/youtube/transcript?videoId=${encodeURIComponent(videoId)}${
          preferredLang ? `&lang=${encodeURIComponent(preferredLang)}` : ''
        }`,
        { headers: { 'x-api-key': supadataKey } }
      );
      if (sdRes.ok) {
        const sdData = (await sdRes.json()) as {
          lang?: string;
          content?: Array<{ text: string; offset: number; duration: number }>;
        };
        const items = Array.isArray(sdData.content) ? sdData.content : [];
        if (items.length > 0) {
          const cues = items.map((item, idx) => {
            const startSec = Number(((item.offset || 0) / 1000).toFixed(2));
            const endSec = Number((((item.offset || 0) + (item.duration || 3000)) / 1000).toFixed(2));
            return { id: idx, start: startSec, end: endSec, text: decodeHtmlEntities(item.text || '') };
          }).filter((c) => c.text.length > 0);
          if (cues.length > 0) {
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                videoId,
                title: '',
                author: '',
                duration: Math.ceil(cues[cues.length - 1].end),
                language: sdData.lang || preferredLang || 'en',
                availableLanguages: [{ code: sdData.lang || 'en', name: sdData.lang || 'en', isAuto: false }],
                cues,
                source: 'youtube-manual',
                clientUsed: 'SUPADATA',
              })
            );
            return;
          }
        }
      } else {
        diagnostics.push({ client: 'SUPADATA', tracks: 0, cues: 0, reason: `HTTP ${sdRes.status}` });
      }
    } catch (err) {
      diagnostics.push({
        client: 'SUPADATA',
        tracks: 0,
        cues: 0,
        reason: err instanceof Error ? err.message : 'Supadata failed',
      });
    }
  }

  for (const client of INNERTUBE_CLIENTS) {
    try {
      const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': client.userAgent,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        body: JSON.stringify({
          context: client.context,
          videoId,
        }),
      });

      if (!playerRes.ok) {
        diagnostics.push({ client: client.name, tracks: 0, cues: 0, reason: `HTTP ${playerRes.status}` });
        continue;
      }

      const data = (await playerRes.json()) as InnerTubePlayerResponse;
      if (data.videoDetails?.title && !bestMeta.title) {
        bestMeta = {
          title: data.videoDetails.title || '',
          author: data.videoDetails.author || '',
          duration: data.videoDetails.lengthSeconds ? Number(data.videoDetails.lengthSeconds) : 0,
        };
      }

      const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      if (!tracks.length) {
        diagnostics.push({
          client: client.name,
          status: data.playabilityStatus?.status,
          tracks: 0,
          cues: 0,
          reason: data.playabilityStatus?.reason || 'No captionTracks',
        });
        continue;
      }

      const chosen = pickTrack(tracks, preferredLang);
      const captionRes = await fetch(chosen.baseUrl, {
        headers: { 'User-Agent': client.userAgent, 'Accept-Language': 'en-US,en;q=0.9' },
      });
      const xml = await captionRes.text();
      const cues = parseTimedTextXml(xml);

      if (cues.length > 0) {
        const availableLanguages = tracks.map((t) => ({
          code: t.languageCode,
          name: t.name?.simpleText || t.name?.runs?.[0]?.text || t.languageCode,
          isAuto: t.kind === 'asr',
        }));

        res.statusCode = 200;
        res.end(
          JSON.stringify({
            videoId,
            title: bestMeta.title,
            author: bestMeta.author,
            duration: bestMeta.duration,
            language: chosen.languageCode,
            availableLanguages,
            cues,
            source: chosen.kind === 'asr' ? 'youtube-auto' : 'youtube-manual',
            clientUsed: client.name,
          })
        );
        return;
      }

      diagnostics.push({
        client: client.name,
        status: data.playabilityStatus?.status,
        tracks: tracks.length,
        cues: 0,
        reason: `Empty caption XML (status ${captionRes.status}, len ${xml.length})`,
      });
    } catch (err) {
      diagnostics.push({
        client: client.name,
        tracks: 0,
        cues: 0,
        reason: err instanceof Error ? err.message : 'Request failed',
      });
    }
  }

  // Fallback: return empty cues with diagnostics so frontend can degrade gracefully
  res.statusCode = 200;
  res.end(
    JSON.stringify({
      videoId,
      title: bestMeta.title,
      author: bestMeta.author,
      duration: bestMeta.duration,
      language: preferredLang || 'en',
      availableLanguages: [],
      cues: [],
      source: 'none',
      diagnostics,
    })
  );
}
