# SubFlow

Learn languages from **YouTube, Vimeo, PeerTube, Internet Archive, Dailymotion, or direct MP4/WebM** videos with Spotify-style synced bilingual subtitles. No account or OAuth required — everything is stored locally in your browser cookies & storage.

## Features

- Real YouTube caption sync (`api/transcript.ts`) + `.SRT` / `.VTT` upload support
- Bilingual transcript with auto-scroll, **hover-to-pause**, loop line, and sync offset (`±0.5s`)
- Click any word to translate and save to Vocabulary (CSV export for Anki)
- Local persistence for last 15 watched videos, saved videos, theme, and resume position

## Run Locally

```bash
npm install
npm run dev
```

## Deploy

Ready for **Vercel** (`vercel.json`) and **Netlify** (`netlify.toml`).
Build command: `npm run build` · Output directory: `dist`
