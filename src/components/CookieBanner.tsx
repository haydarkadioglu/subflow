import { Cookie, ShieldCheck } from 'lucide-react';

interface CookieBannerProps {
  onAccept: () => void;
  onDecline: () => void;
}

export function CookieBanner({ onAccept, onDecline }: CookieBannerProps) {
  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-2xl animate-fade-up">
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 shadow-2xl sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Cookie className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Local Cookies &amp; Storage
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--success)]">
                <ShieldCheck className="h-3 w-3" /> No Account / No Tracking
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              SubFlow stores everything directly in your browser using local cookies and storage—so
              you can resume where you left off, keep your last 15 watched videos, saved videos,
              and bookmarked vocabulary after closing the browser.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch lg:flex-row">
          <button
            onClick={onDecline}
            className="rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            Session Only
          </button>
          <button
            onClick={onAccept}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-sm"
          >
            Accept Cookies
          </button>
        </div>
      </div>
    </div>
  );
}
