import { CheckCircle2, Loader2, X, AlertCircle } from 'lucide-react';
import type { ImportProgressState } from '../types';
import { getLanguageByCode } from '../data/languages';

interface ImportProgressModalProps {
  state: ImportProgressState;
  onCancel: () => void;
}

export function ImportProgressModal({ state, onCancel }: ImportProgressModalProps) {
  if (!state.active) return null;

  const targetLang = getLanguageByCode(state.targetLang);
  const steps = [
    'Parsing YouTube link',
    'Fetching video details',
    'Importing subtitles & timestamps',
    `Translating to ${targetLang.name}`,
    'Syncing bilingual player',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg animate-fade-up rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {state.thumbnail ? (
              <img
                src={state.thumbnail}
                alt={state.title || 'Video thumbnail'}
                className="h-14 w-24 shrink-0 rounded-xl object-cover border border-[var(--border)]"
              />
            ) : (
              <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--accent)]">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
                Importing Video
              </p>
              <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text)]">
                {state.title || 'Connecting to YouTube...'}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Target language: {targetLang.flag} {targetLang.name}
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)] transition-colors cursor-pointer"
            aria-label="Cancel import"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs font-medium mb-2">
            <span className="text-[var(--text-secondary)]">{state.stepLabel}</span>
            <span className="tabular-nums text-[var(--accent)] font-semibold">
              {Math.round(state.percent)}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
            <div
              className="h-full rounded-full transition-all duration-300 progress-shimmer"
              style={{ width: `${Math.min(100, Math.max(4, state.percent))}%` }}
            />
          </div>
        </div>

        {/* Error notice */}
        {state.error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.error}</span>
          </div>
        )}

        {/* Step checklist */}
        <div className="mt-6 space-y-2.5">
          {steps.map((label, idx) => {
            const done = idx < state.stepIndex || state.percent >= 100;
            const current = idx === state.stepIndex && state.percent < 100;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                  current
                    ? 'bg-[var(--accent-soft)] text-[var(--text)] font-medium'
                    : done
                    ? 'text-[var(--text-secondary)]'
                    : 'text-[var(--text-muted)] opacity-60'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                ) : current ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)]" />
                ) : (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-strong)]" />
                )}
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
