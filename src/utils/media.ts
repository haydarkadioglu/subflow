import type { VideoPlatform } from '../types';
import { extractYouTubeVideoId, fetchYouTubeOEmbed } from './youtube';

export interface ParsedMedia {
  platform: VideoPlatform;
  id: string;
  originalUrl: string;
  embedUrl?: string;
  directUrl?: string;
  label: string;
}

export const SUPPORTED_SOURCES: Array<{ id: VideoPlatform; name: string; hint: string }> = [
  { id: 'youtube', name: 'YouTube', hint: 'Auto captions + sync' },
  { id: 'vimeo', name: 'Vimeo', hint: 'Live player sync' },
  { id: 'peertube', name: 'PeerTube', hint: 'Open-source fediverse' },
  { id: 'archive', name: 'Archive.org', hint: 'Public domain library' },
  { id: 'dailymotion', name: 'Dailymotion', hint: 'Embed player' },
  { id: 'direct', name: 'MP4 / WebM', hint: 'Direct HTML5 sync' },
];

export function getPlatformLabel(platform?: VideoPlatform): string {
  switch (platform) {
    case 'vimeo':
      return 'Vimeo';
    case 'peertube':
      return 'PeerTube';
    case 'archive':
      return 'Internet Archive';
    case 'dailymotion':
      return 'Dailymotion';
    case 'direct':
      return 'Direct Video';
    case 'youtube':
    default:
      return 'YouTube';
  }
}

export function parseMediaUrl(input: string): ParsedMedia | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. YouTube
  const ytId = extractYouTubeVideoId(trimmed);
  if (ytId) {
    return {
      platform: 'youtube',
      id: ytId,
      originalUrl: trimmed.startsWith('http') ? trimmed : `https://www.youtube.com/watch?v=${ytId}`,
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
      label: 'YouTube',
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const path = url.pathname;

  // 2. Direct HTML5 video (.mp4, .webm, .ogv, .ogg)
  if (/\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(url.pathname + url.search)) {
    const cleanName = path.split('/').filter(Boolean).pop() || 'direct-video';
    const hash = Math.abs(
      Array.from(url.href).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 0)
    ).toString(36);
    return {
      platform: 'direct',
      id: `direct_${hash}`,
      originalUrl: url.href,
      directUrl: url.href,
      label: cleanName.replace(/\.(mp4|webm|ogv|ogg)$/i, '').replace(/[-_]+/g, ' '),
    };
  }

  // 3. Vimeo (vimeo.com/123456789 or player.vimeo.com/video/123456789)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/(?:video\/)?(\d{6,12})/);
    if (match?.[1]) {
      const id = match[1];
      return {
        platform: 'vimeo',
        id: `vimeo_${id}`,
        originalUrl: `https://vimeo.com/${id}`,
        embedUrl: `https://player.vimeo.com/video/${id}?api=1`,
        label: 'Vimeo',
      };
    }
  }

  // 4. Dailymotion (dailymotion.com/video/x8abc or dai.ly/x8abc)
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const match =
      host === 'dai.ly'
        ? path.match(/^\/([a-zA-Z0-9]+)/)
        : path.match(/\/video\/([a-zA-Z0-9]+)/);
    if (match?.[1]) {
      const id = match[1];
      return {
        platform: 'dailymotion',
        id: `dm_${id}`,
        originalUrl: `https://www.dailymotion.com/video/${id}`,
        embedUrl: `https://www.dailymotion.com/embed/video/${id}`,
        label: 'Dailymotion',
      };
    }
  }

  // 5. Internet Archive (archive.org/details/<identifier>)
  if (host === 'archive.org' || host.endsWith('.archive.org')) {
    const match = path.match(/\/(?:details|embed)\/([^/?#]+)/);
    if (match?.[1]) {
      const id = match[1];
      return {
        platform: 'archive',
        id: `archive_${id}`,
        originalUrl: `https://archive.org/details/${id}`,
        embedUrl: `https://archive.org/embed/${id}`,
        label: 'Internet Archive',
      };
    }
  }

  // 6. PeerTube instances (/w/<id> or /videos/watch/<id>)
  const ptMatch = path.match(/\/(?:w|videos\/watch|videos\/embed)\/([a-zA-Z0-9-]{8,64})/);
  if (ptMatch?.[1]) {
    const id = ptMatch[1];
    return {
      platform: 'peertube',
      id: `pt_${host}_${id}`,
      originalUrl: url.href,
      embedUrl: `${url.origin}/videos/embed/${id}`,
      label: `PeerTube (${host})`,
    };
  }

  return null;
}

export async function fetchMediaMetadata(parsed: ParsedMedia): Promise<{
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
}> {
  if (parsed.platform === 'youtube') {
    const yt = await fetchYouTubeOEmbed(parsed.id);
    return { ...yt, duration: 0 };
  }

  const genericThumb =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e2438"/><stop offset="100%" stop-color="#312e81"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><text x="240" y="128" fill="#e2e8f0" font-family="Inter,sans-serif" font-size="22" font-weight="700" text-anchor="middle">${parsed.label}</text><text x="240" y="160" fill="#94a3b8" font-family="Inter,sans-serif" font-size="14" text-anchor="middle">SubFlow Open Player</text></svg>`
    );

  if (parsed.platform === 'vimeo') {
    try {
      const res = await fetch(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(parsed.originalUrl)}`
      );
      if (res.ok) {
        const data = await res.json();
        return {
          title: data.title || `Vimeo Video`,
          author: data.author_name || 'Vimeo Creator',
          thumbnail: data.thumbnail_url || genericThumb,
          duration: Number(data.duration) || 0,
        };
      }
    } catch {
      // fall through
    }
  }

  if (parsed.platform === 'dailymotion') {
    try {
      const res = await fetch(
        `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(parsed.originalUrl)}`
      );
      if (res.ok) {
        const data = await res.json();
        return {
          title: data.title || 'Dailymotion Video',
          author: data.author_name || 'Dailymotion Creator',
          thumbnail: data.thumbnail_url || genericThumb,
          duration: 0,
        };
      }
    } catch {
      // fall through
    }
  }

  if (parsed.platform === 'archive') {
    const slug = parsed.id.replace(/^archive_/, '').replace(/[-_]+/g, ' ');
    return {
      title: slug.charAt(0).toUpperCase() + slug.slice(1),
      author: 'Internet Archive',
      thumbnail: `https://archive.org/services/img/${encodeURIComponent(parsed.id.replace(/^archive_/, ''))}`,
      duration: 0,
    };
  }

  if (parsed.platform === 'direct') {
    return {
      title: parsed.label.charAt(0).toUpperCase() + parsed.label.slice(1),
      author: 'Direct Video Stream',
      thumbnail: genericThumb,
      duration: 0,
    };
  }

  return {
    title: `${parsed.label} Video`,
    author: parsed.label,
    thumbnail: genericThumb,
    duration: 0,
  };
}
