import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Feather, Mail, Settings } from 'lucide-react';
import { isLocalMode } from '../app/config';
import { useAuth } from '../features/auth/AuthContext';

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh flex flex-col">
      {isLocalMode && (
        <div className="bg-[var(--color-parchment)] border-b border-[var(--color-linen)] px-4 py-1.5 text-center text-xs text-[var(--color-ink-muted)]">
          Local workspace mode — letters are saved privately in this browser until Supabase is connected.
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#faf6ee]/95 backdrop-blur-sm border-b border-[var(--color-linen)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[var(--color-ink)] hover:opacity-85 transition-opacity min-h-[44px]"
          >
            <img
              src="/icons/favicon.svg"
              alt=""
              className="h-8 w-8 rounded-md"
              width={32}
              height={32}
            />
            <span className="font-serif-display text-lg font-medium tracking-tight leading-none">
              The Little Post Office
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-2">
            {user ? (
              <>
                <Link
                  to="/letters"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-3 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)] transition-colors"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">My Letters</span>
                </Link>
                <Link
                  to="/letters/new"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[var(--color-terracotta)] px-3 text-sm font-medium text-[#fffdf9] hover:bg-[var(--color-terracotta-dark)] transition-colors"
                >
                  <Feather className="h-4 w-4" aria-hidden="true" />
                  <span>Write</span>
                </Link>
                <Link
                  to="/settings"
                  aria-label="Settings"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-[var(--color-ink-muted)] hover:bg-[var(--color-parchment)] hover:text-[var(--color-ink)] transition-colors"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <Link
                to="/sign-in"
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-4 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-parchment)] transition-colors"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-[var(--color-linen)] px-4 py-6 text-center text-xs text-[var(--color-ink-muted)]">
        Made for words worth keeping. Your handwriting always stays untouched.
      </footer>
    </div>
  );
}
