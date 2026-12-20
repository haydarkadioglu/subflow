import { useEffect, useState } from 'react';
import { Home, Library, PlayCircle, Sun, Moon, AudioWaveform, Maximize2, Minimize2 } from 'lucide-react';
import type { PageRoute, ThemeMode } from '../types';

interface NavbarProps {
  route: PageRoute;
  onNavigate: (route: PageRoute) => void;
  hasActiveVideo: boolean;
  savedCount: number;
  vocabCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  cookieAccepted: boolean;
  onOpenCookieSettings: () => void;
}

export function Navbar({
  route,
  onNavigate,
  hasActiveVideo,
  savedCount,
  vocabCount,
  theme,
  onToggleTheme,
  cookieAccepted,
  onOpenCookieSettings,
}: NavbarProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleSiteFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const navBtn = (active: boolean) =>
    `flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer ${
      active
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
    }`;

  return (
    <header
      className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-xl"
      style={{ backgroundColor: 'color-mix(in srgb, var(--bg) 82%, transparent)' }}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
        <button
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 cursor-pointer group"
        >
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm transition-transform group-hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, #6366f1 0%, #818cf8 55%, #38bdf8 100%)',
            }}
          >
            <AudioWaveform className="h-5 w-5" />
          </span>
          <div className="flex flex-col text-left">
            <span className="font-display text-lg font-bold tracking-tight leading-none">
              SubFlow
            </span>
            <span className="text-[11px] text-[var(--text-muted)] leading-tight hidden sm:block">
              Bilingual YouTube Sync
            </span>
          </div>
        </button>

        <nav className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => onNavigate('home')} className={navBtn(route === 'home')}>
            <Home className="h-4 w-4" />
            <span className="hidden sm:inline">Home</span>
          </button>

          {hasActiveVideo && (
            <button onClick={() => onNavigate('player')} className={navBtn(route === 'player')}>
              <PlayCircle className="h-4 w-4" />
              <span className="hidden sm:inline">Player</span>
            </button>
          )}

          <button onClick={() => onNavigate('library')} className={navBtn(route === 'library')}>
            <Library className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
            {(savedCount > 0 || vocabCount > 0) && (
              <span className="ml-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                {savedCount + vocabCount}
              </span>
            )}
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenCookieSettings}
            className="hidden md:flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)] transition-colors cursor-pointer"
            title="Local Cookie & Storage Status"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: cookieAccepted ? 'var(--success)' : 'var(--warning)' }}
            />
            {cookieAccepted ? 'Local Save On' : 'Cookies Off'}
          </button>

          <button
            onClick={toggleSiteFullscreen}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
